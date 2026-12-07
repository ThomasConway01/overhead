// Written by Thomas Conway
// Plain-English explanations for everything that can go wrong with a request,
// shared by the landing screen and the compare-with-a-friend form.

import { ApiError } from '../lib/api';

/** What to tell the visitor when a lookup or a weather request fails. */
export function explainError(error: unknown, placeName?: string): string {
  if (error instanceof ApiError) {
    switch (error.kind) {
      case 'offline':
        return 'Can’t reach the weather archive. Check your connection and try again, or open the saved demo town, which needs no network.';
      case 'timeout':
        return 'The weather archive is taking too long to answer. Try again in a moment, or open the saved demo town meanwhile.';
      case 'rate-limit':
        return 'The weather archive has asked us to slow down. Give it a minute and try again, or open the saved demo town meanwhile.';
      case 'too-early':
        return 'The year has barely started: there isn’t a full day of sky to read yet. The saved demo town shows how it will look.';
      default:
        return `The weather archive sent back something we couldn’t use${placeName ? ` for ${placeName}` : ''}. Try again, or open the saved demo town.`;
    }
  }
  return 'Something went wrong on our side. Try again, or open the saved demo town.';
}

/** The shorter version for the compare form, where the demo town is no help. */
export function explainCompareError(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.kind) {
      case 'offline':
        return 'Can’t reach the weather archive, so no comparison for now. Check your connection and try again.';
      case 'timeout':
        return 'The weather archive is taking too long to answer. Try again in a moment.';
      case 'rate-limit':
        return 'The weather archive has asked us to slow down. Give it a minute, then try again.';
      default:
        return 'The weather archive sent back something we couldn’t use for that place. Try another town.';
    }
  }
  return 'Something went wrong on our side. Try again.';
}
