import { describe, it, expect } from 'vitest';
import { transition } from '../../src/game/quest';
import { roadContext, trailEvidenceView } from '../../src/ui/views/road';
import { roadStart, roadAction, roadAt } from '../helpers/road';

const count = (html: string, text: string) => html.split(text).length - 1;

describe('road dialogues', () => {
  it('shows Tamar’s reply once and does not send the player to Tamar from her own words', () => {
    let s = roadAction(roadStart(), 'trail-accept');
    for (const id of ['spring', 'terrace'] as const)
      s = transition(roadAt(s, 'road-' + id), { type: 'road-evidence', id });
    s = transition(roadAt(s, 'tamar'), { type: 'road-interpret', id: 'ridge' });
    expect(trailEvidenceView(s)).toContain('Compare with Tamar');
    expect(count(trailEvidenceView(s), 'interpretation-feedback')).toBe(1);
    const tamar = roadContext('tamar', s)!.body;
    expect(tamar).not.toContain('Compare with Tamar');
    expect(count(tamar, 'interpretation-feedback')).toBe(1);
  });
  it('does not offer to find Neri while talking with him', () => {
    const s = roadAction(roadStart(), 'company-accept');
    expect(s.road.company.stage).not.toBe('not-started');
    expect(roadContext('neri', s)!.body).not.toContain('Find Neri');
  });
});
