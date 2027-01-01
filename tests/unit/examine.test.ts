import { expect, it } from 'vitest';
import { activeInteractables, allInteractables } from '../../src/content/region';
import { examinations, examineText } from '../../src/content/examine';
import { lifePresentation } from '../../src/content/life/presentation';
import { action, at, district } from '../helpers/campaign';
import { chosenShelter, galileeAction } from '../helpers/galilee';
import { preparedHarbor } from '../helpers/harbor';
import { roadStart } from '../helpers/road';
import { worldActions } from '../../src/content/campaign/actions';
import { galileeActions } from '../../src/content/galilee/actions';
import { importSave, makeSave } from '../../src/persistence/schema';
import { personTitle } from '../../src/content/presence';
import { readFileSync } from 'node:fs';

it('authors observations only for existing people, objects and places', () => {
  const ids = new Set(allInteractables.map((place) => place.id));
  for (const [id, description] of Object.entries(examinations)) {
    expect(ids.has(id), id).toBe(true);
    expect(description.length).toBeGreaterThan(10);
    expect(description.length).toBeLessThan(150);
  }
});

it('provides an authored observation for every interaction, read on its own, without changing it', () => {
  // A line once read “Tamar: A way remembered · An original traveler story.”: the menu's role
  // standing in for an observation, behind a name that made it look spoken in the chatbox.
  for (const place of allInteractables) {
    const before = structuredClone(place);
    const text = examineText(place);
    expect(examinations[place.id], place.id).toBeDefined();
    expect(text.startsWith(place.name + ':'), place.id).toBe(false);
    expect(text, place.id).not.toContain('·');
    expect(text.endsWith('.')).toBe(true);
    expect(place).toEqual(before);
  }
});

it('observes the pouch at its earned location through carrying, setting back and returning', () => {
  const initial = at(district(), 'sewing-rest');
  let identified = initial;
  for (const id of ['life-thread-accept', 'life-clue-water', 'life-clue-cloth', 'life-identify'])
    identified = action(identified, id);
  const held = action(identified, 'life-take-pouch');
  const setBack = action(held, 'life-set-pouch');
  const returned = action(action(setBack, 'life-take-pouch'), 'life-return-pouch');
  const complete = action(returned, 'life-ending-welcome');

  for (const [earned, location] of [
    [initial, 'shore'],
    [identified, 'shore'],
    [held, 'hands'],
    [setBack, 'shore'],
    [returned, 'Ruth'],
    [complete, 'Ruth'],
  ] as const) {
    const state = at(earned, 'sewing-rest');
    const saved = importSave(JSON.stringify(makeSave(state))).state;
    const place = activeInteractables(saved).find((p) => p.id === 'sewing-rest')!;
    const before = structuredClone(saved);
    const text = examineText(place, saved);
    if (location === 'shore') {
      expect(lifePresentation(saved).pouchAtShore).toBe(true);
      expect(text).toBe(examineText(place));
    } else {
      expect(lifePresentation(saved).pouchAtShore).toBe(false);
      expect(text).toContain('resting place is empty');
      expect(text).toContain(
        location === 'hands' ? 'in your hands' : 'beside her in the courtyard',
      );
    }
    expect(saved).toEqual(before);
    // The pouch's state must leave every other description as it was before the pouch work.
    for (const other of allInteractables.filter((p) => p.id !== 'sewing-rest'))
      expect(examineText(other, saved)).toBe(examineText(other, district()));
  }
});

it('examines the shelves, rack and plank as they are now', () => {
  const place = (id: string) => allInteractables.find((p) => p.id === id)!;
  const s = district();
  expect(examineText(place('bread-shelf'), s)).toContain('loaves cooling');
  s.campaign.table = { stage: 'preparing', location: 'courtyard', delivered: ['bread'] };
  s.campaign.carrying = 'empty-jug';
  expect(examineText(place('bread-shelf'), s)).toBe(
    'A gap on the shelf. The bread is on your chosen table.',
  );
  expect(examineText(place('jug-shelf'), s)).toBe(
    'A gap on the shelf. The jug is in your hands, waiting to be filled.',
  );
  s.campaign.carrying = 'cart-handle';
  expect(examineText(place('tool-shelf'), s)).toBe(
    'A bare stretch of wall. The handcart handle is in your hands.',
  );
  s.galilee.shelter = { ...s.galilee.shelter, placed: ['mat', 'water'] };
  s.campaign.carrying = 'rest-screen';
  expect(examineText(place('rest-supplies'), s)).toBe(
    'An empty rack. The last of its supplies is in your hands.',
  );
  s.campaign.carrying = null;
  expect(examineText(place('rest-supplies'), s)).toBe(
    'The farm’s rack. It still holds the folding reed screen.',
  );
  s.harbor = { ...s.harbor, plank: 'north' };
  expect(examineText(place('harbor-plank'), s)).toContain('laid at the crossing');
});

it('says of a thing set down only what is so', () => {
  const s = district();
  s.campaign.table = { stage: 'preparing', location: 'courtyard', delivered: [] };
  // An empty jug set back was never filled, so nothing asks to fill it again.
  const jug = worldActions.find((a) => a.id === 'return-jug')!;
  expect(jug.notice).toBe('The jug is back on its shelf, ready to be filled.');
  const mat = galileeActions.find((a) => a.id === 'shelter-place-shade-mat')!;
  expect(mat.notice).toBe('You set the mat down. You can still move it if it does not suit.');
});

it('examines the chosen table by what has been set on it', () => {
  const place = (id: string) => allInteractables.find((p) => p.id === id)!;
  const s = district();
  s.campaign.table = { stage: 'preparing', location: 'courtyard', delivered: ['bread'] };
  expect(examineText(place('courtyard-table'), s)).toContain('A basket of bread waits here');
  // The other table holds nothing of yours.
  expect(examineText(place('bakehouse-table'), s)).toContain('A plain wooden table');
  s.campaign.table = { stage: 'complete', location: 'courtyard', delivered: ['bread', 'water'] };
  expect(examineText(place('courtyard-table'), s)).toBe(
    'Bread and a jug of water wait here for whoever comes by.',
  );
});

it('examines the spring and the resting place as they are once the work is done', () => {
  const place = (id: string) => allInteractables.find((p) => p.id === id)!;
  const s = district();
  expect(examineText(place('channel-turn'), s)).toBe('A short stone channel with open ends.');
  s.galilee.spring = {
    ...s.galilee.spring,
    stage: 'complete',
    turns: { entry: 1, turn: 3, north: 1, south: 2 },
  };
  expect(examineText(place('channel-turn'), s)).toContain('Water runs through it');
  expect(examineText(place('spring-basins'), s)).toContain('filling with clear water');
  s.galilee.shelter = { ...s.galilee.shelter, stage: 'complete', site: 'shade' };
  expect(examineText(place('rest-shade'), s)).toContain('where travelers can rest');
  expect(examineText(place('rest-breeze'), s)).toBe('An open spot where the breeze comes through.');
});

it('examines the drying rack after the mended net is taken', () => {
  const rack = allInteractables.find((p) => p.id === 'nets')!;
  const s = district();
  const fresh = { ...s, quest: 'gathering' as const, inventory: [] };
  expect(examineText(rack, fresh)).toContain('hung up to dry');
  expect(examineText(rack, { ...fresh, inventory: ['net' as const] })).toContain(
    'The net is in your satchel.',
  );
  expect(examineText(rack, { ...fresh, quest: 'complete' as const })).toContain(
    'Simon has the net now.',
  );
});

it('examines the loose mooring rope and the carried basket during preparations', () => {
  const find = (id: string) => allInteractables.find((p) => p.id === id)!;
  const s = district();
  const started = {
    ...s,
    episode: {
      ...s.episode,
      stage: 'preparing' as typeof s.episode.stage,
      preparations: [],
      carrying: null,
    },
  };
  expect(examineText(find('mooring'), started)).toContain('A loose length trails');
  expect(
    examineText(find('mooring'), {
      ...started,
      episode: { ...started.episode, preparations: ['mooring'] },
    }),
  ).toBe('Coiled rope for keeping a boat close to shore.');
  expect(
    examineText(find('supply-basket'), {
      ...started,
      episode: { ...started.episode, carrying: 'empty-basket' },
    }),
  ).toContain('The basket is in your hands.');
});

it('examines the landing bench and harbor cargo as they are', () => {
  const find = (id: string) => allInteractables.find((p) => p.id === id)!;
  const s = district();
  expect(examineText(find('landing-bench'), s)).toContain('rocks on a loose support');
  s.life.bench = { ...s.life.bench, stage: 'complete', method: 'brace', cleared: true };
  expect(examineText(find('landing-bench'), s)).toContain('steady on its mended support');
  expect(examineText(find('harbor-jars'), s)).toContain('Jars waiting');
  s.harbor = { ...s.harbor, cargo: { nets: true, jars: true } };
  expect(examineText(find('harbor-nets'), s)).toContain('stowed in its bay');
  expect(examineText(find('harbor-jars'), s)).toContain('stowed in their bay');
});

it('observes Neri as he is once the walk to Nain is done, and titles him truly on both sides of it', () => {
  // Resting in Nain's courtyard, he was still described, and titled, as bound for Nain.
  const read = (file: string) =>
    importSave(readFileSync(`tests/fixtures/saves/${file}.json`, 'utf8')).state;
  const neri = allInteractables.find((p) => p.id === 'neri')!;
  const walking = read('v7-companion-waiting');
  const arrived = read('v7-road-complete');
  expect(arrived.road.company.stage).toBe('complete');
  expect(examineText(neri, walking)).toBe(examinations.neri);
  expect(examineText(neri, arrived)).toContain('resting in Nain');
  expect(personTitle('neri')).not.toMatch(/bound for/);
});

it('describes the handcart across the passage until it is moved, and the viewpoint once witnessed', () => {
  const s = importSave(
    readFileSync('tests/fixtures/saves/v10-way-home-complete.json', 'utf8'),
  ).state;
  const passage = allInteractables.find((p) => p.id === 'passage')!;
  const viewpoint = allInteractables.find((p) => p.id === 'viewpoint')!;
  s.campaign.walk.gateOpen = false;
  expect(examineText(passage, s)).toContain('A handcart stands across it, missing its handle.');
  s.campaign.walk.gateOpen = true;
  expect(examineText(passage, s)).toContain(
    'The handcart stands aside now, its handle in the bed.',
  );
  expect(examineText(viewpoint, s)).toBe(
    'A place to look out over the water and remember the catch and the calling.',
  );
});

it('lets each witnessed viewpoint remember its account when examined', () => {
  const s = importSave(
    readFileSync('tests/fixtures/saves/v10-way-home-complete.json', 'utf8'),
  ).state;
  const text = (id: string) =>
    examineText(
      allInteractables.find((p) => p.id === id)!,
      s,
    );
  expect(text('house-viewpoint')).toBe(
    'A place in the house to remember the man lowered through the roof.',
  );
  expect(text('nain-viewpoint')).toBe(
    'A place by the gate to remember the widow’s son given back to her.',
  );
  expect(text('storm-viewpoint')).toBe(
    'A place to look out over the lake and remember the great calm.',
  );
});

it('lets Tamar’s observation follow her once her resting place is found', () => {
  const s = importSave(readFileSync('tests/fixtures/saves/v7-road-complete.json', 'utf8')).state;
  const tamar = allInteractables.find((p) => p.id === 'tamar')!;
  expect(examineText(tamar, s)).toBe(
    'A traveler who has found again the place she once rested along this road.',
  );
});

it('asks nothing more of the passage or the handle’s place once the cart is moved', async () => {
  const { contextView } = await import('../../src/ui/views/campaign');
  const s = district();
  s.campaign.walk = { ...s.campaign.walk, stage: 'invited', route: 'passage', gateOpen: true };
  expect(contextView('passage', s)?.body).not.toContain('Bring the handcart handle');
  expect(contextView('passage', s)?.body).toContain(
    'The handcart stands beside the wall with its handle in the bed',
  );
  s.region = 'bakehouse';
  expect(contextView('tool-shelf', s)?.body).not.toContain('Choose the passage with Amos');
  expect(contextView('tool-shelf', s)?.body).toContain(
    'Its handle lies in the bed of the handcart',
  );
});

it('sends the traveller to Amos before the handle, and lets the handle be once the outer lane is chosen', async () => {
  const { contextView } = await import('../../src/ui/views/campaign');
  const s = district();
  expect(contextView('passage', s)?.body).toContain('Choose this way with Amos first');
  s.campaign.walk = { ...s.campaign.walk, stage: 'invited', route: 'passage' };
  expect(contextView('passage', s)?.body).toContain(
    'Bring the handcart handle from Hannah’s bakehouse.',
  );
  s.campaign.walk = { ...s.campaign.walk, stage: 'complete', route: 'outer' };
  expect(contextView('passage', s)?.body).not.toContain('handcart handle from');
  s.region = 'bakehouse';
  expect(contextView('tool-shelf', s)?.body).not.toContain('Choose the passage with Amos');
});

// The boat read the same at all three landings, and the bakehouse's door a word from the house's.
it('tells one thing in several places by where it is, and two doors apart', () => {
  const boat = ['board-capernaum', 'board-reed-landing', 'board-sheltered-cove'].map(
    (id) => examinations[id],
  );
  expect(new Set(boat).size).toBe(3);
  expect(examinations['board-reed-landing']).toContain('reeds');
  expect(examinations['board-sheltered-cove']).toContain('cove');
  const words = (text: string) => new Set(text.toLowerCase().match(/[a-z’']+/g));
  const house = words(examinations['house-exit']!),
    bakehouse = words(examinations['bakehouse-exit']!);
  const shared = [...house].filter((word) => bakehouse.has(word)).length;
  expect(shared / (house.size + bakehouse.size - shared)).toBeLessThan(0.6);
});

it('sees what has been set out so far at the chosen resting place, and only there', () => {
  let s = chosenShelter(roadStart(), 'breeze');
  const look = (id: string) =>
    examineText(
      allInteractables.find((p) => p.id === id)!,
      s,
    );
  expect(look('rest-breeze')).toBe('An open spot where the breeze comes through.');
  s = galileeAction(galileeAction(s, 'shelter-take-mat'), 'shelter-place-breeze-mat');
  expect(look('rest-breeze')).toBe(
    'An open spot where the breeze comes through. The woven mat is set out here.',
  );
  s = galileeAction(galileeAction(s, 'shelter-take-water'), 'shelter-place-breeze-water');
  expect(look('rest-breeze')).toContain(
    'The woven mat and the resting water jar are set out here.',
  );
  expect(look('rest-shade')).toBe('Shade under the olive trees. Cool, even at midday.');
  // Picked up again, it is no longer there to be seen.
  s = galileeAction(s, 'shelter-recover-breeze-mat');
  expect(look('rest-breeze')).toContain('The resting water jar is set out here.');
});

it('no longer sees cargo beside a crossing it has been cleared from', () => {
  const landing = allInteractables.find((p) => p.id === 'harbor-entrance')!;
  let s = preparedHarbor();
  expect(examineText(landing, s)).toContain('cargo on either side');
  s = { ...s, harbor: { ...s.harbor, cargo: { nets: true, jars: false } } };
  expect(examineText(landing, s)).not.toContain('either side');
  s = { ...s, harbor: { ...s.harbor, cargo: { nets: true, jars: true } } };
  expect(examineText(landing, s)).toContain('stowed');
});
