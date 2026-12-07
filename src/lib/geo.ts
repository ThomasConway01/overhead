// Written by Thomas Conway
// Turns what someone typed into a Place. Towns and most postal codes go to Open-Meteo's
// geocoder; UK postcodes, which it does not know, go to postcodes.io. Both are free and keyless.

import { getJson, ApiError } from './api';
import { GEOCODING_URL, POSTCODES_URL } from './config';
import { safeTimeZone } from './time';
import { TZ_COUNTRY } from './tz-country';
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
  feature_code?: string;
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
    population: result.population,
    featureCode: result.feature_code,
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

// ---- Choosing the default match ----

export interface Visitor {
  /** IANA time zone of the browser, e.g. "Europe/London". */
  timeZone?: string;
  /** Browser languages, most preferred first, e.g. ["en-GB", "en"]. */
  languages?: readonly string[];
}

/** Reads the browser's time zone and languages. Empty outside a browser. */
export function browserVisitor(): Visitor {
  let timeZone: string | undefined;
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    timeZone = undefined;
  }
  const languages = typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language]).filter(Boolean);
  return { timeZone, languages };
}

const regionOf = (language: string): string | undefined => {
  try {
    const locale = new Intl.Locale(language);
    // Only trust a region the browser actually states ("en-GB"), not one guessed from "en".
    return locale.region?.toUpperCase();
  } catch {
    return undefined;
  }
};

/** The visitor's likely country, from their time zone first, then from a region in their language. */
export function visitorCountry(visitor: Visitor): string | undefined {
  const fromZone = visitor.timeZone ? TZ_COUNTRY[visitor.timeZone] : undefined;
  if (fromZone) return fromZone;
  for (const language of visitor.languages ?? []) {
    const region = regionOf(language);
    if (region) return region;
  }
  return undefined;
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Picks the place to use when someone presses Look up (or Compare) without choosing a suggestion.
 * 1. Results that match a typed hint ("Heywood, Wiltshire") come first.
 * 2. Then results in the visitor's own country.
 * 3. Then the exact name typed ("Heywood" before "Heywoods"), then towns before mountains and such.
 * 4. Then the most populous, then the geocoder's own order.
 * The suggestion list itself keeps the geocoder's order; only this default choice changes.
 */
export function pickDefaultPlace(places: Place[], query: string, visitor: Visitor = browserVisitor()): Place | undefined {
  if (places.length === 0) return undefined;
  const { name, hints } = parseQuery(query);
  const country = visitorCountry(visitor);
  const hintScore = (place: Place): number => {
    if (hints.length === 0) return 0;
    const haystack = [place.admin, place.country, place.countryCode].filter(Boolean).map((part) => part!.toLowerCase());
    return hints.filter((hint) => haystack.some((part) => part === hint || part.includes(hint))).length;
  };
  const ranked = places
    .map((place, index) => ({
      place,
      index,
      hints: hintScore(place),
      home: country && place.countryCode?.toUpperCase() === country ? 1 : 0,
      exact: sameName(place.name, name) ? 1 : 0,
      settled: place.featureCode && !/^(PPL|PPLA|PPLC|PPLX|PPLL|PPLS)/.test(place.featureCode) ? 0 : 1,
      population: place.population ?? 0,
    }))
    .sort(
      (a, b) =>
        b.hints - a.hints ||
        b.home - a.home ||
        b.exact - a.exact ||
        b.settled - a.settled ||
        b.population - a.population ||
        a.index - b.index,
    );
  return ranked[0].place;
}
