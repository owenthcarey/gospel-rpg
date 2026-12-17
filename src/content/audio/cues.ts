import type { GameState } from '../../game/types';
import type { RegionId } from '../../game/episode/types';
import { presentationState } from '../../game/connection/accounts';
import type { AmbienceTiming, Soundscape } from '../../audio/types';
import type { TrackId } from './music';
import { knownRegions } from '../journey';
import { STORM_TIMING } from '../lake/storm-timing';

export interface AudioCue {
  track: TrackId;
  ambience: Soundscape;
  /** A Gospel scene's own timing for the change into this soundscape, matched to its picture. */
  ambienceTiming?: AmbienceTiming;
}
/**
 * Where each score is first heard, read in the chatbox when a track still ahead is chosen,
 * as the classic music list answers a locked tune.
 */
export const trackPlaces: Record<TrackId, string> = {
  'first-light': 'on the Capernaum shore',
  'lantern-lanes': 'in the lanes of Capernaum',
  'bread-and-embers': 'in Hannah’s bakehouse',
  'olive-path': 'along the Galilean road',
  'small-sails': 'out on the lake',
  'open-door': 'in the gathering house',
  'at-the-gate': 'at the gate of Nain',
  'gathering-wind': 'when a storm rises on the lake',
  'a-great-calm': 'in the sheltered cove',
};
export const regionAudio: Record<RegionId, AudioCue> = {
  capernaum: { track: 'first-light', ambience: 'shore' },
  'capernaum-lanes': { track: 'lantern-lanes', ambience: 'village' },
  bakehouse: { track: 'bread-and-embers', ambience: 'hearth' },
  'gathering-house': { track: 'open-door', ambience: 'room' },
  'roof-account': { track: 'open-door', ambience: 'room' },
  'galilean-road': { track: 'olive-path', ambience: 'country' },
  'roadside-farm': { track: 'olive-path', ambience: 'country' },
  'nain-gate': { track: 'at-the-gate', ambience: 'country' },
  'nain-account': { track: 'at-the-gate', ambience: 'country' },
  'galilee-water': { track: 'small-sails', ambience: 'lake' },
  'reed-landing': { track: 'small-sails', ambience: 'shore' },
  'sheltered-cove': { track: 'a-great-calm', ambience: 'shore' },
  'lake-gennesaret': { track: 'open-door', ambience: 'lake' },
  'storm-account': { track: 'small-sails', ambience: 'lake' },
};
/** Resolve the displayed account, including replay, without modifying durable progress. */
export function cueForState(state: GameState): AudioCue {
  const view = presentationState(state);
  if (view.region === 'storm-account') {
    // The squall is heard to build, and at the command the wind holds while he rises from the
    // cushion and then ceases, with the storm account's own picture.
    if (['storm', 'waking'].includes(view.lake.chapter.checkpoint ?? ''))
      return {
        track: 'gathering-wind',
        ambience: 'storm',
        ambienceTiming: { after: 0, over: STORM_TIMING.squall },
      };
    if (view.lake.chapter.checkpoint === 'command')
      return {
        track: 'a-great-calm',
        ambience: 'lake',
        ambienceTiming: { after: STORM_TIMING.rise, over: STORM_TIMING.calm },
      };
    if (['calm', 'question'].includes(view.lake.chapter.checkpoint ?? ''))
      return { track: 'a-great-calm', ambience: 'lake' };
  }
  if (
    (view.region === 'nain-account' &&
      ['restored', 'wonder'].includes(view.road.chapter.checkpoint ?? '')) ||
    (view.region === 'nain-gate' && ['aftermath', 'complete'].includes(view.road.chapter.stage)) ||
    (view.region === 'roof-account' &&
      ['rise', 'amazement'].includes(view.campaign.roof.checkpoint ?? '')) ||
    (view.region === 'lake-gennesaret' &&
      ['abundance', 'partners', 'astonishment', 'calling', 'return'].includes(
        view.episode.checkpoint ?? '',
      ))
  )
    return { track: 'a-great-calm', ambience: regionAudio[view.region].ambience };
  return regionAudio[view.region];
}

/**
 * The scores this journey has already played: each place it has visited, and each finished
 * account's own music. As the classic list keeps its unlocks with the character, a journey
 * carried to another browser or imported there finds them waiting, not locked.
 */
export function journeyTracks(state: GameState): Set<TrackId> {
  const tracks = new Set<TrackId>(knownRegions(state).map((region) => regionAudio[region].track));
  const ended = (stage: string, ...more: TrackId[]) => {
    if (stage !== 'complete') return;
    tracks.add('a-great-calm');
    for (const track of more) tracks.add(track);
  };
  ended(state.episode.stage, 'open-door');
  ended(state.campaign.roof.stage, 'open-door');
  ended(state.road.chapter.stage, 'at-the-gate');
  ended(state.lake.chapter.stage, 'gathering-wind', 'small-sails');
  return tracks;
}
