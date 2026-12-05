import type { GameEvent } from '../../game/types';
import type { SoundEffect } from '../../audio/types';
import { campaignLayout } from '../campaign/layouts';
import { gateways } from '../campaign/places';

/** A passage through a house's door, into it or back out, rather than along a road. */
function throughDoor(gateway: string): boolean {
  const gate = gateways.find((g) => g.id === gateway);
  return !!gate && [gate.from, gate.to].some((region) => campaignLayout(region)?.inside);
}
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
