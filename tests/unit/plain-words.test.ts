import { expect, it } from 'vitest';
import { workSurface } from '../../src/ui/views/exploration';
import { harborNotice } from '../../src/content/harbor/actions';
import { roadGoal } from '../../src/game/road/objectives';
import { transition } from '../../src/game/quest';
import { TRAIL_EVIDENCE } from '../../src/game/road/types';
import { at } from '../helpers/campaign';
import { chosenShelter, preparedSpring } from '../helpers/galilee';
import { preparedHarbor } from '../helpers/harbor';
import { roadAction, roadAt, roadStart } from '../helpers/road';

// “Choose a nearby work target. Select a target to approach it. Actions become available within
// reach.” stood in every working window: the program's words for itself, not a traveler's.
it('speaks to a traveler, not of targets, sites and actions', () => {
  const spring = preparedSpring();
  const farm = chosenShelter(roadStart(), 'breeze');
  const windows = [
    ...['spring-source', 'spring-basins', 'spring-tools', 'channel-entry'].map((id) =>
      workSurface(at(spring, id), id),
    ),
    ...['rest-breeze', 'rest-shade', 'rest-supplies'].map((id) => workSurface(at(farm, id), id)),
  ];
  for (const html of windows) {
    const words = html.replace(/<[^>]+>/g, ' ');
    expect(words).toMatch(/Places around the (channel|farm)/);
    expect(words).not.toMatch(/\b(targets?|sites?|actions?|available|selected)\b/i);
  }
  const hint = harborNotice(preparedHarbor(), { type: 'harbor-action', id: 'hint' });
  expect(hint).not.toContain('available');
});

it('sends a traveler back to Tamar without talk of supported routes', () => {
  let s = roadAction(roadStart(), 'trail-accept');
  for (const id of TRAIL_EVIDENCE)
    s = transition(roadAt(s, 'road-' + id), { type: 'road-evidence', id });
  const text = roadGoal({ ...s, tracking: 'trail' })!.text;
  expect(text).toBe(
    'Tell Tamar which way both markers point. If a way doesn’t fit, you can try another.',
  );
});
