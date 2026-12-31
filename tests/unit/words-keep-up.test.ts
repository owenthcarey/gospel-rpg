import { describe, expect, it } from 'vitest';
import { activeInteractables } from '../../src/content/region';
import { completedPrelude, episodeAction, returnedShore } from '../helpers/journey';
import { examineText } from '../../src/content/examine';
import { allGalileePlaces } from '../../src/content/galilee/places';
import { galileeText } from '../../src/content/galilee/conversations';
import { harborText } from '../../src/content/harbor/conversations';
import { CHANNEL_IDS } from '../../src/game/galilee/types';
import { NAIN_SCENES } from '../../src/game/road/types';
import { transition } from '../../src/game/quest';
import { newGame, type GameState } from '../../src/game/types';
import { roadContext } from '../../src/ui/views/road';
import { contextView } from '../../src/ui/views/campaign';
import { lakeContext } from '../../src/ui/views/lake';
import { neighborhoodText } from '../../src/content/campaign/conversations';
import { roofBeat, roofBeats } from '../../src/content/campaign/scenes';
import { stormBeat } from '../../src/content/lake/scenes';
import { lifeText } from '../../src/content/life/conversations';
import { action, at, district, gateway, witnessed } from '../helpers/campaign';
import { coveStart, lakeAt, lakeStart, sail, stormAftermath, stormStart } from '../helpers/lake';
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
  it('Tamar answers the way that fits, and does not ask for the place all over again', () => {
    let s = roadAction(roadAt(roadStart(), 'tamar'), 'trail-accept');
    for (const id of ['spring', 'terrace'] as const)
      s = transition(roadAt(s, 'road-' + id), { type: 'road-evidence', id });
    s = roadAt(s, 'tamar');
    const says = (state: GameState) => roadContext('tamar', state)!.body;
    expect(says(s)).toContain('Which way fits both markers?');
    // A way that does not fit leaves the question standing, with its own answer beneath.
    const ridge = transition(s, { type: 'road-interpret', id: 'ridge' });
    expect(says(ridge)).toContain('Which way fits both markers?');
    const agreed = transition(s, { type: 'road-interpret', id: 'shelter' });
    expect(agreed.road.trail.stage).toBe('interpreted');
    expect(says(agreed)).toMatch(/class="panel-lead">“The farm to the west, then/);
    // What she remembers is still there to read again, once.
    expect(says(agreed).split('I would like to find that place again').length).toBe(2);
  });
  it('a landmark or a clue already noted says so in its own window', () => {
    const s = sail(lakeStart());
    s.lake.trail.stage = 'exploring';
    const lake = (id: string) => lakeContext(id, s)!.body;
    s.lake.trail.evidence = ['reeds'];
    expect(lake('lake-reeds')).toContain('Noted in your journal.');
    expect(lake('lake-split-rock')).not.toContain('Noted in your journal.');
    s.lake.trail.evidence = ['split-rock'];
    expect(lake('lake-reeds')).not.toContain('Noted in your journal.');
    expect(lake('lake-split-rock')).toContain('Noted in your journal.');
    for (const [region, id] of [
      ['reed-landing', 'reed-shore'],
      ['sheltered-cove', 'cove-shore'],
    ] as const) {
      s.region = region;
      s.lake.notes = [];
      const role = () => activeInteractables(s).find((p) => p.id === id)!.role;
      expect(role()).toMatch(/^Notice /);
      expect(lake(id)).not.toContain('Noted in your journal.');
      s.lake.notes = [id];
      expect(role()).toMatch(/^Noted in your journal · /);
      expect(lake(id)).toContain('Noted in your journal.');
    }
    s.life.thread.stage = 'searching';
    s.life.thread.clues = [];
    expect(lifeText('cloth-clue', s)).toContain('easy to remember once you have looked');
    s.life.thread.clues = ['cloth'];
    expect(lifeText('cloth-clue', s)).toContain('You have remembered the pattern.');
    expect(lifeText('cloth-clue', s)).not.toContain('once you have looked');
  });
  it('the accounts’ descriptions tell what their scenes draw', () => {
    // A rower pulls each of the small boats that follow; only the main boat's oars are drawn in.
    expect(stormBeat('boats').description).toMatch(
      /its oars drawn in.*a rower at the oars of each/,
    );
    // The roof is drawn only while the man is let down through it. After that the view is from
    // above the walls, with the four beside the mat.
    expect(roofBeat('forgiven').description).toMatch(/the four who carried him stand around/);
    for (const beat of roofBeats.filter(({ id }) => id !== 'roof'))
      expect(beat.description, beat.id).not.toMatch(/roof/);
  });
  it('the split olive is not called Tamar’s before the traveler has worked it out', () => {
    const farm = (stage: GameState['road']['trail']['stage']) => {
      const s = roadAt(roadStart(), 'farm-landmark');
      s.road.trail.stage = stage;
      return roadContext('farm-landmark', s)!.body;
    };
    for (const stage of ['not-started', 'exploring'] as const) {
      expect(farm(stage), stage).toContain('An olive trunk divides into two branches');
      expect(farm(stage), stage).not.toContain('Tamar');
    }
    for (const stage of ['interpreted', 'arrived', 'complete'] as const)
      expect(farm(stage), stage).toContain('the details Tamar remembers');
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
  it('the cove’s viewpoint keeps a place in the account, then asks for the visits left', () => {
    const says = (s: GameState) =>
      lakeContext('storm-viewpoint', lakeAt(s, 'storm-viewpoint'))!.body;
    expect(says(coveStart())).toContain('follow a narrated view');
    expect(says(transition(stormStart(), { type: 'storm-leave' }))).toContain(
      'Your place in Mark’s account is kept',
    );
    expect(says(transition(stormStart(), { type: 'storm-leave' }))).toContain(
      '>Resume Mark’s account <svg',
    );
    const s = stormAftermath();
    expect(says(s)).toContain('Visit the landing, the quiet lookout and Dalia. Then choose');
    s.lake.chapter.aftermath = ['landing', 'neighbor'];
    expect(says(s)).toContain('Visit the quiet lookout. Then choose');
    s.lake.chapter.aftermath = ['landing', 'lookout', 'neighbor'];
    expect(says(s)).not.toMatch(/Visit|narrated view/);
  });
  it('a viewpoint is a place to remember from as soon as its account is witnessed', () => {
    let nain = roadAction(gateway(roadStart(), 'to-nain'), 'nain-enter');
    for (const checkpoint of NAIN_SCENES)
      nain = transition(nain, { type: 'nain-next', checkpoint });
    for (const [id, s] of [
      ['viewpoint', returnedShore()],
      ['house-viewpoint', { ...witnessed(), region: 'gathering-house' }],
      ['nain-viewpoint', nain],
      ['storm-viewpoint', stormAftermath()],
    ] as [string, GameState][]) {
      const place = activeInteractables(s).find((p) => p.id === id)!;
      expect(place.role, id).toMatch(/witnessed · A place to remember$/);
      expect(examineText(place, s), id).toMatch(/to remember|and remember/);
    }
  });
  it('the shore stops asking for the rope and the room once they are seen to', () => {
    const role = (s: GameState, id: string) =>
      activeInteractables(s).find((p) => p.id === id)?.role;
    const begun = transition(completedPrelude(), { type: 'start-episode' });
    expect(role(begun, 'mooring')).toBe('Make the path clear');
    expect(role(begun, 'gathering')).toBe('Make room for a neighbor');
    expect(role(episodeAction(begun, 'secure-mooring'), 'mooring')).toContain('Coiled');
    const joined = episodeAction(begun, 'join-gathering');
    expect(role(joined, 'gathering')).toContain('Room made');
    // Nor does the button beside it offer to join what has been joined.
    const verb = (s: GameState) => activeInteractables(s).find((p) => p.id === 'gathering')?.verb;
    expect([verb(begun), verb(joined)]).toEqual(['Join', 'Look-at']);
  });
  it('the gathering house keeps a place in the account, and asks once it has answers', () => {
    const says = (s: GameState) => neighborhoodText('house-viewpoint', s);
    const inside = action(gateway(district(), 'to-house'), 'roof-enter');
    expect(says(inside)).toContain('Your place in Mark’s account is kept');
    const view = (s: GameState) => contextView('house-viewpoint', at(s, 'house-viewpoint'))!.body;
    expect(view(gateway(district(), 'to-house'))).toContain('Witness the account in the house');
    expect(view(transition(inside, { type: 'roof-leave' }))).toContain('>Resume Mark’s account ');
    let s = witnessed();
    expect(says(s)).toContain('Spend time with Ruth, Hannah and the room you remember. Then');
    expect(says(s)).not.toContain('What will you carry');
    for (const id of ['after-ruth', 'after-hannah']) s = action(s, id);
    expect(says(s)).toContain('Stand a while in the room you remember. Then choose');
    expect(says(action(s, 'after-house'))).toContain('What will you carry from this account?');
  });
});
