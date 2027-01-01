import { expect, it } from 'vitest';
import { feedbackForEvent } from '../../src/content/audio/feedback';
import { noticeFor } from '../../src/content/notices';
import type { GameEvent } from '../../src/game/types';
import { newGame } from '../../src/game/types';
import { toastKind } from '../../src/ui/hud';

const said = (event: GameEvent) => noticeFor(event, newGame(), newGame())!;
const visits = {
  Miriam: { type: 'episode-action', id: 'talk-miriam' },
  Ezra: { type: 'episode-action', id: 'talk-ezra' },
  Ruth: { type: 'campaign-action', id: 'after-ruth' },
  Hannah: { type: 'campaign-action', id: 'after-hannah' },
  Adina: { type: 'road-action', id: 'nain-after-neighbor' },
  Dalia: { type: 'lake-action', id: 'after-neighbor' },
} as const;
const places = {
  'open room': { type: 'campaign-action', id: 'after-house' },
  gate: { type: 'road-action', id: 'nain-after-gate' },
  'quiet moment': { type: 'road-action', id: 'nain-after-courtyard' },
  landing: { type: 'lake-action', id: 'after-landing' },
  lookout: { type: 'lake-action', id: 'after-lookout' },
} as const;

it('names the neighbor visited after an account, whichever account it was', () => {
  for (const [name, event] of Object.entries(visits)) {
    expect(said(event)).toMatch(new RegExp(`^${name}’s \\w+ remembered\\.`));
    expect(toastKind(said(event)), name).toBe('memory');
    expect(feedbackForEvent(event), name).toBe('discovery');
  }
});
it('says where the traveler stood, and that the journal has a new page', () => {
  const lines = Object.entries(places).map(([name, event]) => {
    expect(said(event)).toContain(name);
    expect(said(event)).toMatch(/ Your journal has been updated\.$/);
    expect(toastKind(said(event)), name).toBe('memory');
    expect(feedbackForEvent(event), name).toBe('discovery');
    return said(event);
  });
  expect(new Set(lines).size).toBe(lines.length);
});
