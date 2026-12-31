import { describe, expect, it } from 'vitest';
import { examineText } from '../../src/content/examine';
import { allGalileePlaces } from '../../src/content/galilee/places';
import { galileeText } from '../../src/content/galilee/conversations';
import { harborText } from '../../src/content/harbor/conversations';
import { CHANNEL_IDS } from '../../src/game/galilee/types';
import { NAIN_SCENES } from '../../src/game/road/types';
import { transition } from '../../src/game/quest';
import { newGame } from '../../src/game/types';
import { roadContext } from '../../src/ui/views/road';
import { gateway } from '../helpers/campaign';
import { connectSpring, galileeAction, preparedSpring } from '../helpers/galilee';
import { harborAction, preparedHarbor } from '../helpers/harbor';
import { roadAction, roadAt, roadStart } from '../helpers/road';

/** Whoever gives the work asks for what is left of it, whichever part was done first. */
describe('Words that keep up with the work', () => {
  it('Eliab asks for the reading still to be made', () => {
    const s = harborAction(newGame(), 'accept');
    expect(harborText('eliab', harborAction(s, 'observe-water'))).toMatch(
      /seen the marks.*Look along the passage/,
    );
    expect(harborText('eliab', harborAction(s, 'observe-passage'))).toMatch(
      /looked along the passage.*Look at the marks/,
    );
  });
  it('Eliab does not ask for a plank to be laid that is down', () => {
    const read = preparedHarbor();
    expect(harborText('eliab', read)).toContain('Lay the plank');
    expect(harborText('eliab', harborAction(read, 'plank-north'))).not.toContain('Lay the plank');
    // Where it lies badly is still the traveler's to find.
    expect(harborText('eliab', harborAction(read, 'plank-north'))).toContain('See that both');
  });
  it('Leah asks for a look only at the place not yet seen', () => {
    const s = galileeAction(roadStart(), 'shelter-start');
    const shade = galileeAction(s, 'shelter-inspect-shade');
    expect(galileeText('leah', shade)).toContain('Look at the breezier patch');
    expect(galileeText('leah', galileeAction(s, 'shelter-inspect-breeze'))).toContain(
      'Look at the shade',
    );
    expect(galileeText('leah', galileeAction(shade, 'shelter-inspect-breeze'))).not.toMatch(
      /Look at/,
    );
  });
  it.each(['north', 'south'] as const)('the spring says the water has come: %s', (outlet) => {
    expect(galileeText('spring-source', preparedSpring())).toContain('will only reach a basin if');
    const s = connectSpring(preparedSpring(), outlet);
    expect(s.galilee.spring.stage).toBe('flowing');
    expect(galileeText('spring-source', s)).toContain(`to the ${outlet} basin`);
    expect(galileeText('spring-source', s)).not.toContain('will only reach');
    for (const id of CHANNEL_IDS)
      expect(galileeText('channel-' + id, s), id).toMatch(
        ['entry', 'turn', outlet].includes(id) ? /^Water runs through/ : /stays dry/,
      );
    // And so does a look at each of them.
    const seen = (id: string) =>
      examineText(
        allGalileePlaces.find((p) => p.id === id)!,
        s,
      );
    expect(seen('spring-basins')).toContain(`The ${outlet} one is filling`);
    for (const id of CHANNEL_IDS)
      expect(seen('channel-' + id), id).toMatch(
        ['entry', 'turn', outlet].includes(id) ? /Water runs through it/ : /leaves it dry/,
      );
  });
  it('the gate at Nain asks only for the moments not yet spent', () => {
    let s = roadAction(gateway(roadStart(), 'to-nain'), 'nain-enter');
    for (const checkpoint of NAIN_SCENES) s = transition(s, { type: 'nain-next', checkpoint });
    expect(s.road.chapter.stage).toBe('aftermath');
    const says = () => roadContext('nain-viewpoint', roadAt(s, 'nain-viewpoint'))!.body;
    expect(says()).toContain('Remember the gate and courtyard, and listen to Adina.');
    s = { ...s, road: { ...s.road, chapter: { ...s.road.chapter, aftermath: ['gate'] } } };
    expect(says()).toContain('Remember the courtyard and listen to Adina.');
    s.road.chapter.aftermath = ['gate', 'courtyard', 'neighbor'];
    expect(says()).not.toMatch(/Adina|Remember the/);
  });
});
