// Written by Thomas Conway
// Turns what someone typed into a Place. Towns and most postal codes go to Open-Meteo's
// geocoder; UK postcodes, which it does not know, go to postcodes.io. Both are free and keyless.

import { getJson, ApiError } from './api';
import { GEOCODING_URL, POSTCODES_URL } from './config';
import { safeTimeZone } from './time';
import type { Place } from './types';

// ---- Open-Meteo geocoder result ----
interface GeoResult {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  elevation?: number;
  timezone?: string;
  country?: string;
  country_code?: string;
  admin1?: string;
  admin2?: string;
  admin3?: string;
  population?: number;
}

function placeFromGeo(result: GeoResult): Place {
  // Prefer the county-level name where it adds something ("Whitby, North Yorkshire").
  const admin = [result.admin2, result.admin1].find((part) => part && part !== result.name);
  return {
    id: `om:${result.id}`,
    name: result.name,
    admin,
    country: result.country,
    countryCode: result.country_code,
    lat: result.latitude,
    lon: result.longitude,
    tz: safeTimeZone(result.timezone),
    elevation: result.elevation,
  };
}

// ---- UK postcodes ----

const UK_FULL_POSTCODE = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;
const UK_OUTCODE = /^[A-Z]{1,2}\d[A-Z\d]?$/i;

/** True for "YO21 1DH", "yo211dh" and outward codes like "YO21". */
export function looksLikeUkPostcode(query: string): boolean {
  const trimmed = query.trim();
  return UK_FULL_POSTCODE.test(trimmed) || UK_OUTCODE.test(trimmed);
}

interface PostcodeResult {
  postcode?: string;
  outcode?: string;
  latitude: number | null;
  longitude: number | null;
  parish?: string | string[] | null;
  admin_district?: string | string[] | null;
  country?: string | string[] | null;
}

const first = (value: string | string[] | null | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : (value ?? undefined);

async function lookupUkPostcode(query: string, signal?: AbortSignal): Promise<Place | null> {
  const compact = query.trim().toUpperCase().replace(/\s+/g, '');
  const isFull = UK_FULL_POSTCODE.test(query.trim());
  const path = isFull ? 'postcodes' : 'outcodes';
  try {
    const json = await getJson<{ result?: PostcodeResult }>(`${POSTCODES_URL}/${path}/${compact}`, signal);
    const result = json.result;
    if (!result || result.latitude == null || result.longitude == null) return null;
    const code = result.postcode ?? result.outcode ?? compact;
    // A full postcode knows its parish; an outward code covers too many to pick one.
    const parish = isFull ? first(result.parish) : undefined;
    const usableParish = parish && !/unparished/i.test(parish) ? parish : undefined;
    return {
      id: `pc:${compact}`,
      name: usableParish ?? code,
      admin: usableParish ? code : first(result.admin_district),
      country: 'United Kingdom',
      countryCode: 'GB',
      lat: result.latitude,
      lon: result.longitude,
      tz: 'Europe/London',
    };
  } catch (error) {
    // A 404 means "no such postcode", and an outage here should not block a town search,
    // so every API failure simply hands the query on to the geocoder.
    if (error instanceof ApiError) return null;
    throw error;
  }
}

// ---- Town search ----

/**
 * Splits "Whitby, North Yorkshire" into the name to search for and the hints to rank by.
 * The geocoder only matches on the name, so the rest is used to reorder its answers.
 */
export function parseQuery(query: string): { name: string; hints: string[] } {
  const parts = query
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  return { name: parts[0] ?? '', hints: parts.slice(1).map((part) => part.toLowerCase()) };
}

/** Moves results whose region or country matches a hint to the front, keeping the original order otherwise. */
export function rankByHints(results: GeoResult[], hints: string[]): GeoResult[] {
  if (hints.length === 0) return results;
  const score = (result: GeoResult): number => {
    const haystack = [result.admin1, result.admin2, result.admin3, result.country, result.country_code]
      .filter(Boolean)
      .map((part) => part!.toLowerCase());
    return hints.filter((hint) => haystack.some((part) => part === hint || part.includes(hint))).length;
  };
  return results
    .map((result, index) => ({ result, index, score: score(result) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.result);
}

/** Finds places matching a typed query. Returns an empty list when nothing matches. */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<Place[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  // UK postcodes first: the geocoder would either miss them or guess wrongly.
  if (looksLikeUkPostcode(trimmed)) {
    const place = await lookupUkPostcode(trimmed, signal);
    if (place) return [place];
  }

  const { name, hints } = parseQuery(trimmed);
  if (name.length < 2) return [];
  const url = `${GEOCODING_URL}/search?${new URLSearchParams({
    name,
    count: '8',
    language: 'en',
    format: 'json',
  }).toString()}`;
  const json = await getJson<{ results?: GeoResult[] }>(url, signal);
  return rankByHints(json.results ?? [], hints)
    .slice(0, 6)
    .map(placeFromGeo);
}

/** Resolves a place id from a share link back into a Place. */
export async function getPlaceById(id: string, signal?: AbortSignal): Promise<Place | null> {
  if (id.startsWith('pc:')) return lookupUkPostcode(id.slice(3), signal);
  if (id.startsWith('om:') && /^\d+$/.test(id.slice(3))) {
    try {
      const result = await getJson<GeoResult>(`${GEOCODING_URL}/get?id=${id.slice(3)}`, signal);
      return result?.name ? placeFromGeo(result) : null;
    } catch (error) {
      if (error instanceof ApiError && error.kind === 'server') return null;
      throw error;
    }
  }
  return null;
}

/** "North Yorkshire, United Kingdom", the secondary line under a place name. */
export function placeContext(place: Place): string {
  return [place.admin, place.country].filter(Boolean).join(', ');
}
