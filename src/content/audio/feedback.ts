import type { GameEvent } from '../../game/types';
import type { SoundEffect } from '../../audio/types';
import type { ActionMotion } from '../campaign/actions';
import { campaignLayout } from '../campaign/layouts';
import { gateways } from '../campaign/places';

/** A passage through a house's door, into it or back out, rather than along a road. */
function throughDoor(gateway: string): boolean {
  const gate = gateways.find((g) => g.id === gateway);
  return !!gate && [gate.from, gate.to].some((region) => campaignLayout(region)?.inside);
}
/** Work with water in it. Every other reach of the hand moves or tries something dry. */
const WET = ['fill-jug', 'spring-test'];
/** What the hand is heard to do, where an accepted event moves it. */
export function motionSound(motion: ActionMotion, event?: GameEvent): SoundEffect {
  if (motion === 'PickUp') return 'pickup';
  if (motion === 'Repair') return 'repair';
  return motion === 'Use' && event && 'id' in event && WET.includes(event.id) ? 'water' : 'place';
}
/** Something noted on the way: a clue, an observation, or a visit after an account. */
const NOTED = [
  'talk-miriam',
  'talk-ezra',
  'life-clue-water',
  'life-clue-cloth',
  'life-identify',
  'after-ruth',
  'after-hannah',
  'after-house',
  'spring-note-source',
  'spring-note-basins',
  'trail-accept',
  'trail-arrive',
  'nain-after-gate',
  'nain-after-courtyard',
  'nain-after-neighbor',
];
/** The way into each Gospel account, which opens as a page does. */
const opensAccount = (event: GameEvent) =>
  event.type === 'enter-scene' ||
  event.type === 'replay-open' ||
  ('id' in event && ['roof-enter', 'nain-enter'].includes(event.id)) ||
  (event.type === 'lake-action' && event.id === 'enter');
/** Called only after a game transition succeeds; rejected actions stay silent. */
export function feedbackForEvent(event: GameEvent): SoundEffect | undefined {
  if (
    event.type.endsWith('reflect') ||
    (event.type === 'campaign-action' &&
      ['table-finish', 'walk-finish', 'life-ending-route', 'life-ending-welcome'].includes(
        event.id,
      )) ||
    (event.type === 'road-action' && event.id === 'company-finish') ||
    (event.type === 'galilee-action' &&
      [
        'spring-finish-patience',
        'spring-finish-sharing',
        'shelter-finish-welcome',
        'shelter-finish-care',
      ].includes(event.id)) ||
    ['lake-ending', 'road-ending', 'finish-village-story', 'listen', 'remember-village'].includes(
      event.type,
    )
  )
    return 'complete';
  if (event.type === 'harbor-action')
    return event.id.startsWith('remember-')
      ? 'complete'
      : event.id.startsWith('observe-')
        ? 'discovery'
        : event.id === 'test'
          ? 'place'
          : undefined;
  if (event.type === 'journey') return throughDoor(event.gateway) ? 'door' : 'travel';
  if (event.type === 'collect') return 'pickup';
  if (event.type === 'deliver') return 'place';
  if (event.type === 'galilee-action' && event.id === 'spring-test') return 'water';
  if (opensAccount(event)) return 'page';
  if ('id' in event && NOTED.includes(event.id)) return 'discovery';
  if (
    [
      'discover',
      'episode-note',
      'neighbor-note',
      'road-evidence',
      'lake-action',
      'home-remember',
    ].includes(event.type)
  )
    return 'discovery';
  if (
    [
      'advance-scene',
      'roof-next',
      'nain-next',
      'storm-next',
      'replay-next',
      'replay-previous',
    ].includes(event.type)
  )
    return 'page';
  return undefined;
}
