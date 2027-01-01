import { expect, it } from 'vitest';
import { noteTargets } from '../../src/content/campaign/actions';
import { noticeFor } from '../../src/content/notices';
import { activeInteractables } from '../../src/content/region';
import { journalEntries } from '../../src/content/story';
import { NEIGHBOR_NOTES } from '../../src/game/campaign/types';
import { transition } from '../../src/game/quest';
import type { GameEvent, GameState } from '../../src/game/types';
import { toastKind } from '../../src/ui/hud';
import { contextView } from '../../src/ui/views/campaign';
import { at, district } from '../helpers/campaign';
import { completedPrelude } from '../helpers/journey';
import { lakeAt, lakeStart } from '../helpers/lake';

/** What an event says, checked against the page it writes. */
const noted = (before: GameState, event: GameEvent) => {
  const after = transition(before, event);
  const pages = after.journal.filter((id) => !before.journal.includes(id));
  expect(pages, JSON.stringify(event)).toHaveLength(1);
  const { title } = journalEntries[pages[0]!]!;
  const notice = noticeFor(event, before, after)!;
  expect(notice).toBe(`Added to your journal · ${title}.`);
  expect(toastKind(notice), notice).toBe('memory');
  return { after, title };
};
const role = (state: GameState, id: string) =>
  activeInteractables(state).find((p) => p.id === id)!.role;

it('names the page that an observation on the shore writes, and says so on the map after', () => {
  let s = transition(completedPrelude(), { type: 'start-episode' });
  for (const [id, place] of [
    ['landing', 'landing'],
    ['boat', 'boat-study'],
    ['net', 'net-study'],
  ] as const) {
    expect(role(s, place)).not.toContain('journal');
    const { after, title } = noted(s, { type: 'episode-note', id });
    s = after;
    expect(role(s, place)).toBe(`Noted in your journal · ${title}`);
  }
  for (const id of ['well', 'olive', 'shore'] as const)
    s = noted(s, { type: 'discover', id }).after;
});
it('names the page that a place in the lanes writes, and says so there after', () => {
  let s = district();
  for (const id of NEIGHBOR_NOTES) {
    const place = Object.entries(noteTargets).find(([, note]) => note === id)![0];
    s = at(s, place);
    const { after, title } = noted(s, { type: 'neighbor-note', id });
    s = after;
    expect(contextView(place, s)!.body).toContain(
      '<p class="remembered-detail">Noted in your journal.</p>',
    );
    // The water point and the tables have work of their own, and the map goes on saying so.
    if (!['water', 'table'].includes(id))
      expect(role(s, place)).toBe(`Noted in your journal · ${title}`);
  }
});
it('names the page that a shore across the lake writes', () => {
  const s = lakeStart();
  for (const [region, id] of [
    ['reed-landing', 'reed-shore'],
    ['sheltered-cove', 'cove-shore'],
  ] as const)
    noted(lakeAt({ ...s, region }, id), { type: 'lake-action', id });
});
