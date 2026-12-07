// Written by Thomas Conway
// Unit tests for the calendar, time-zone and formatting helpers that everything else rests on.

import { describe, expect, it } from 'vitest';
import {
  capitalise,
  compass,
  coordinates,
  listOf,
  oneDecimal,
  ordinal,
  percent,
  plural,
  roundToFive,
  spelled,
  whole,
} from '../../src/lib/format';
import {
  addDays,
  daysBetween,
  formatDate,
  formatDateLong,
  formatDateShort,
  formatDuration,
  formatRange,
  formatTime,
  isoDate,
  localDateOf,
  localHourOf,
  localMidnightUtc,
  monthOf,
  safeTimeZone,
  tzOffsetMs,
} from '../../src/lib/time';

// ---- Calendar arithmetic ----

describe('ISO date arithmetic', () => {
  it('builds and steps dates across month and year ends', () => {
    expect(isoDate(2026, 2, 3)).toBe('2026-02-03');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
  });

  it('counts days between dates', () => {
    expect(daysBetween('2026-01-01', '2026-12-31')).toBe(364);
    expect(daysBetween('2026-03-10', '2026-03-01')).toBe(-9);
    expect(monthOf('2026-07-04')).toBe(7);
  });
});

// ---- Time zones ----

describe('time zones', () => {
  it('knows the offset on either side of a clock change', () => {
    expect(tzOffsetMs(Date.UTC(2026, 0, 15), 'Europe/London')).toBe(0);
    expect(tzOffsetMs(Date.UTC(2026, 6, 15), 'Europe/London')).toBe(3_600_000);
    // Half-hour zones and zones behind UTC.
    expect(tzOffsetMs(Date.UTC(2026, 0, 15), 'Asia/Kolkata')).toBe(5.5 * 3_600_000);
    expect(tzOffsetMs(Date.UTC(2026, 0, 15), 'America/Los_Angeles')).toBe(-8 * 3_600_000);
  });

  it('finds local midnight, including on the days the clocks change', () => {
    // The UK springs forward on 29 March 2026: that day starts in GMT, the next in BST.
    expect(localMidnightUtc('2026-03-29', 'Europe/London')).toBe(Date.UTC(2026, 2, 29, 0));
    expect(localMidnightUtc('2026-03-30', 'Europe/London')).toBe(Date.UTC(2026, 2, 29, 23));
    // So the day in between is 23 hours long.
    expect(localMidnightUtc('2026-03-30', 'Europe/London') - localMidnightUtc('2026-03-29', 'Europe/London')).toBe(23 * 3_600_000);
    expect(localMidnightUtc('2026-01-01', 'Australia/Sydney')).toBe(Date.UTC(2025, 11, 31, 13));
  });

  it('converts instants to local dates and hours', () => {
    expect(localDateOf(Date.UTC(2026, 5, 30, 23, 30), 'Europe/London')).toBe('2026-07-01');
    expect(localDateOf(Date.UTC(2026, 0, 1, 2), 'America/New_York')).toBe('2025-12-31');
    expect(localHourOf(Date.UTC(2026, 6, 1, 6, 30), 'Europe/London')).toBeCloseTo(7.5, 5);
  });

  it('falls back to UTC for a zone it does not know', () => {
    expect(safeTimeZone('Europe/London')).toBe('Europe/London');
    expect(safeTimeZone('Not/AZone')).toBe('UTC');
    expect(safeTimeZone(undefined)).toBe('UTC');
  });
});

// ---- Display formatting ----

describe('date and time formatting', () => {
  it('writes dates day-first', () => {
    expect(formatDate('2026-02-14')).toBe('14 February');
    expect(formatDateShort('2026-02-14')).toBe('14 Feb');
    expect(formatDateLong('2026-02-14')).toBe('Saturday 14 February');
    expect(formatRange('2026-01-01', '2026-12-06')).toBe('1 Jan to 6 Dec');
  });

  it('writes times on the place’s own 24-hour clock, rounded to the minute', () => {
    expect(formatTime(Date.UTC(2026, 6, 1, 6, 31), 'Europe/London')).toBe('07:31');
    expect(formatTime(Date.UTC(2026, 6, 1, 6, 30, 59), 'Europe/London')).toBe('07:31');
    expect(formatTime(Date.UTC(2026, 0, 1, 0, 5), 'Asia/Kolkata')).toBe('05:35');
  });

  it('writes durations without ever showing 60 minutes', () => {
    expect(formatDuration(17.07)).toBe('17h 04m');
    expect(formatDuration(7.999)).toBe('8h 00m');
  });
});

describe('number and word formatting', () => {
  it('formats numbers', () => {
    expect(whole(1765.4)).toBe('1,765');
    expect(oneDecimal(20.66)).toBe('20.7');
    expect(percent(0.409)).toBe('41%');
    expect(roundToFive(47)).toBe(45);
    expect(roundToFive(1)).toBe(5);
  });

  it('formats words', () => {
    expect(spelled(3)).toBe('three');
    expect(spelled(14)).toBe('14');
    expect(capitalise('five more')).toBe('Five more');
    expect(plural(1, 'night')).toBe('1 night');
    expect(plural(62, 'night')).toBe('62 nights');
    expect(plural(1234, 'wet day')).toBe('1,234 wet days');
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd']);
    expect(listOf([])).toBe('');
    expect(listOf(['Jupiter'])).toBe('Jupiter');
    expect(listOf(['Jupiter', 'Saturn', 'the Plough'])).toBe('Jupiter, Saturn and the Plough');
  });

  it('formats positions and bearings', () => {
    expect(coordinates(54.4877, -0.615)).toBe('54.49°N 0.61°W');
    expect(coordinates(-33.87, 151.21)).toBe('33.87°S 151.21°E');
    expect(compass(0)).toBe('north');
    expect(compass(280)).toBe('west');
    expect(compass(359)).toBe('north');
    expect(compass(-45)).toBe('north-west');
  });
});
