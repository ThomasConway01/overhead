// Written by Thomas Conway
// The fixed astronomical calendar for the story: the year's meteor showers and the
// traditional names of the full moons. Sources: the International Meteor Organization's
// shower calendar for peak times, rates and radiants; the names are the long-standing
// almanac ones.

// ---- Meteor showers ----

export interface Shower {
  name: string;
  /** Approximate instant of the peak, UTC. The story picks the night nearest to it. */
  peakUtc: string;
  /** Zenithal hourly rate: meteors per hour under a perfect sky with the radiant overhead. */
  zhr: number;
  /** Radiant position, degrees. */
  ra: number;
  dec: number;
  /** Month-day bounds of the period the shower is active, inclusive. */
  activeFrom: string;
  activeTo: string;
}

export const SHOWERS: Shower[] = [
  { name: 'Quadrantids', peakUtc: '2026-01-03T21:00Z', zhr: 80, ra: 230, dec: 49, activeFrom: '12-28', activeTo: '01-12' },
  { name: 'Lyrids', peakUtc: '2026-04-22T20:00Z', zhr: 18, ra: 271, dec: 34, activeFrom: '04-14', activeTo: '04-30' },
  { name: 'Eta Aquariids', peakUtc: '2026-05-06T03:00Z', zhr: 50, ra: 338, dec: -1, activeFrom: '04-19', activeTo: '05-28' },
  { name: 'Delta Aquariids', peakUtc: '2026-07-31T00:00Z', zhr: 25, ra: 340, dec: -16, activeFrom: '07-12', activeTo: '08-23' },
  { name: 'Perseids', peakUtc: '2026-08-13T02:00Z', zhr: 100, ra: 48, dec: 58, activeFrom: '07-17', activeTo: '08-24' },
  { name: 'Orionids', peakUtc: '2026-10-21T12:00Z', zhr: 20, ra: 95, dec: 16, activeFrom: '10-02', activeTo: '11-07' },
  { name: 'Leonids', peakUtc: '2026-11-17T23:00Z', zhr: 15, ra: 152, dec: 22, activeFrom: '11-06', activeTo: '11-30' },
  { name: 'Geminids', peakUtc: '2026-12-14T14:00Z', zhr: 150, ra: 112, dec: 33, activeFrom: '12-04', activeTo: '12-20' },
  { name: 'Ursids', peakUtc: '2026-12-22T15:00Z', zhr: 10, ra: 217, dec: 76, activeFrom: '12-17', activeTo: '12-26' },
];

/** Whether a shower is active on a given ISO date (handles windows that wrap the new year). */
export function showerActiveOn(shower: Shower, iso: string): boolean {
  const monthDay = iso.slice(5);
  return shower.activeFrom <= shower.activeTo
    ? monthDay >= shower.activeFrom && monthDay <= shower.activeTo
    : monthDay >= shower.activeFrom || monthDay <= shower.activeTo;
}

// ---- Full moon names ----

const MOON_NAMES = [
  'Wolf', 'Snow', 'Worm', 'Pink', 'Flower', 'Strawberry',
  'Buck', 'Sturgeon', 'Harvest', "Hunter's", 'Beaver', 'Cold',
];

/**
 * Names a list of full-moon instants by month. A second full moon in the same
 * calendar month is the Blue Moon, as the modern convention has it.
 */
export function nameFullMoons(instants: number[]): string[] {
  let previousMonth = -1;
  return instants.map((ms) => {
    const month = new Date(ms).getUTCMonth();
    const name = month === previousMonth ? 'Blue' : MOON_NAMES[month];
    previousMonth = month;
    return name;
  });
}
