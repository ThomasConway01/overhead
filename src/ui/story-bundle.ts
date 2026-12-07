// Written by Thomas Conway
// The heavy half of the app, loaded on demand: the astronomy library, the story maths,
// the star catalogue and the player. The landing screen stays small because none of
// this is needed until a place has been chosen.

import famousJson from '../data/famous.json';
import { buildStory, type FamousData } from '../lib/story';
import type { SkyData, Story } from '../lib/types';
import { createPlayer, type PlayerOptions } from './player';

const famous = famousJson as FamousData;

/** Turns fetched weather into a finished Story. */
export function makeStory(data: SkyData): Story {
  return buildStory(data, { famous });
}

/** Builds the player for a story (and optionally a friend's town to compare against). */
export function openPlayer(options: Omit<PlayerOptions, 'famous'>) {
  return createPlayer({ ...options, famous });
}
