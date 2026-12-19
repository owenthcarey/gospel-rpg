import { allInteractables } from './region';
import { isActorAsset, type ActorAsset } from './assets';
import type { GameState } from '../game/types';
import { ownDress } from './crowd-dress';

/**
 * Opening guidance comes from existing progress; there is no tutorial save state. Each line
 * fits whole in the desktop chat bar beside its filters, as the classic status line does. A
 * touch screen's lines are shorter still: its hint shares a column barely 70px wide with the
 * camera pad, so each keeps to two lines there rather than four.
 */
export function openingGuidance(state: GameState, touch = false, names = true): string | undefined {
  if (state.region !== 'capernaum' || state.episode.stage !== 'not-started') return;
  // With quieter labels a name shows only up close, so the line points to the people themselves.
  const who = names ? 'a name' : 'a person';
  if (state.quest === 'not-started')
    return touch ? `Tap ${who} to speak.` : `Click ${who} to walk over and speak.`;
  if (state.quest === 'gathering') {
    if (state.inventory.length < 2)
      return touch
        ? 'Find the rest on the map.'
        : 'Your satchel keeps what you collect. Try the map.';
    return touch ? 'Simon is by the boats.' : 'The net and bread are ready. Simon is by the boats.';
  }
  if (state.quest === 'delivered')
    return touch
      ? `Tap ${names ? 'Simon’s name' : 'Simon'} to speak.`
      : `Click ${names ? 'Simon’s name' : 'Simon'} to speak with him.`;
  return;
}

/**
 * Who each person is, in a few words: shown under their name when they speak and beside it in
 * the journal. Their map roles may name a story instead; this names the person.
 */
const PERSON_TITLES: Readonly<Record<string, string>> = {
  simon: 'Fisherman of Capernaum',
  miriam: 'Village baker',
  jesus: 'Teacher from Nazareth',
  ezra: 'Village elder',
  james: 'Fisherman, Simon’s partner',
  john: 'Fisherman, Simon’s partner',
  ruth: 'Neighbor in the courtyard',
  amos: 'Neighbor who knows the lanes',
  hannah: 'Keeper of the bakehouse',
  tamar: 'Traveler on the road',
  // True on the road and after it: he is still the one you walked to Nain with.
  neri: 'Companion on the road to Nain',
  adina: 'Neighbor by the gate of Nain',
  leah: 'Keeper of the roadside farm',
  joel: 'Boatkeeper',
  dalia: 'Neighbor at the cove',
  eliab: 'Dock worker',
};
export function personTitle(id: string): string | undefined {
  return PERSON_TITLES[id];
}

/** Identity is derived from authored people; narration never acquires a fictional speaker. */
export function personIdentity(
  idOrName: string,
): { id: string; name: string; asset: ActorAsset } | undefined {
  const alias: Record<string, string> = {
    'home-farm': 'leah',
    'home-table': 'hannah',
    'home-shore': 'miriam',
  };
  const id = alias[idOrName] ?? idOrName;
  const person = allInteractables.find(
    (p) => p.kind === 'person' && (p.id === id || p.name === id),
  );
  if (!person?.asset || !isActorAsset(person.asset)) return;
  return { id: person.id, name: person.name, asset: person.asset };
}
/** A person's portrait: their model's, or their own when they wear their own clothes on it. */
export function portraitUrl(asset: ActorAsset, person?: string): string {
  const id = person && ownDress(asset, person) ? person : asset;
  return import.meta.env.BASE_URL + 'assets/portraits/' + id + '.webp';
}
