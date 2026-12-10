import { describe, it, expect } from 'vitest';
import { transition } from '../../src/game/quest';
import { roadContext, trailEvidenceView } from '../../src/ui/views/road';
import { trailHint } from '../../src/game/road/objectives';
import { roadStart, roadAction, roadAt } from '../helpers/road';
import { contextView } from '../../src/ui/views/campaign';
import { inSentence } from '../../src/content/region';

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
  it('does not quote Tamar’s recollection beneath her saying it', () => {
    const s = roadAction(roadStart(), 'trail-accept');
    const tamar = roadContext('tamar', s)!.body;
    expect(count(tamar, 'two pale stones stood together')).toBe(0);
    expect(count(tamar, 'Two pale stones stood together')).toBe(1);
    expect(trailEvidenceView(s)).toContain('<blockquote>');
  });
  it('does not offer to find Neri while talking with him', () => {
    const s = roadAction(roadStart(), 'company-accept');
    expect(s.road.company.stage).not.toBe('not-started');
    expect(roadContext('neri', s)!.body).not.toContain('Find Neri');
  });
  it('lets Neri move on from the invitation once it is accepted', () => {
    const invited = roadAction(roadStart(), 'company-accept');
    const asked = roadContext('neri', invited)!.body;
    expect(asked).toContain('Shall we follow the olives or take the open terraces?');
    expect(asked).not.toContain('Would you care to walk together?');
    const chosen = transition(invited, { type: 'road-route', id: 'terrace' });
    const ready = roadContext('neri', chosen)!.body;
    expect(ready).toContain('“Across the terraces, then,” Neri says.');
    expect(ready).not.toContain('Shall we follow');
  });
});

describe('doorway windows', () => {
  it('name the next place mid-sentence, and where Neri waits', () => {
    let s = roadAction(roadStart(), 'company-accept');
    s = transition(s, { type: 'road-route', id: 'shade' });
    s = roadAction(s, 'company-start');
    expect(s.road.company.stage).toBe('walking');
    expect(s.region).toBe('roadside-farm');
    const body = contextView('farm-exit', s)!.body;
    // The doorway reads as itself, as Examine sees it, above the button that names the way.
    expect(body).toContain('The farm track, back out to the road.');
    expect(body).toContain('Continue to the Galilean road');
    expect(body).toContain('Neri will stay at the roadside farm.');
    expect(body).not.toMatch(/Continue to The|stay in The/);
  });
  it('keeps a title’s capital where it is not an article', () => {
    expect(inSentence('The gate of Nain')).toBe('the gate of Nain');
    expect(inSentence('Capernaum lanes')).toBe('Capernaum lanes');
    expect(inSentence('Peace, be still')).toBe('Peace, be still');
  });
});

describe('trail hints after one marker', () => {
  it('acknowledge the recorded marker at the first two hint levels', () => {
    let s = roadAction(roadStart(), 'trail-accept');
    s = transition(roadAt(s, 'road-terrace'), { type: 'road-evidence', id: 'terrace' });
    expect(trailHint(s)).toBe(
      'One marker is recorded. Look at the road itself for the other; water may help you remember.',
    );
    s = { ...s, road: { ...s.road, trail: { ...s.road.trail, hint: 1 } } };
    expect(trailHint(s)).toBe('One marker is recorded. The other is near water.');
  });
});

describe('the farm landmark before Tamar has asked', () => {
  it('names Tamar only once her story has begun', () => {
    const before = roadContext('farm-landmark', roadAt(roadStart(), 'farm-landmark'))?.body ?? '';
    expect(before).toContain('Two pale stones mark the approach.');
    expect(before).not.toContain('Tamar remembers');
    const asked =
      roadContext('farm-landmark', roadAt(roadAction(roadStart(), 'trail-accept'), 'farm-landmark'))
        ?.body ?? '';
    expect(asked).toContain('These are the details Tamar remembers.');
  });
});
