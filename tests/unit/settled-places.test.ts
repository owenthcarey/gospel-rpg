import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { localGalileePlaces } from '../../src/content/galilee/places';
import { parseSave } from '../../src/persistence/schema';
import type { GameState } from '../../src/game/types';
import { stormAftermath } from '../helpers/lake';

const fixture = (file: string) =>
  parseSave(JSON.parse(readFileSync(`tests/fixtures/saves/${file}`, 'utf8'))).state;
const roles = (s: ReturnType<typeof fixture>) =>
  Object.fromEntries(localGalileePlaces(s).map((p) => [p.id, p.role]));

describe('Finished work reads as done on the map and in the menus', () => {
  it('names the resting place travelers use, and the one left open', () => {
    const s = fixture('v8-living-galilee-complete.json');
    s.region = 'roadside-farm';
    const site = s.galilee.shelter.site!;
    const other = site === 'shade' ? 'breeze' : 'shade';
    const r = roles(s);
    expect(r['rest-' + site]).toBe('Travelers rest here now');
    expect(r['rest-' + other]).toBe('A place you considered');
    expect(r['rest-supplies']).toMatch(/^Set out in the /);
    // The rack is empty, so its label stops promising supplies.
    const names = Object.fromEntries(localGalileePlaces(s).map((p) => [p.id, p.name]));
    expect(names['rest-supplies']).toBe('The supply rack');
  });

  it('recalls Ezra’s grove only when the resting place is in the shade', async () => {
    const { galileeAcknowledgement } = await import('../../src/content/galilee/conversations');
    const s = fixture('v8-living-galilee-complete.json');
    s.villageMemory = 'olive';
    s.galilee.shelter.site = 'shade';
    expect(galileeAcknowledgement('ruth', s)).toContain('The shade brings back the grove');
    s.galilee.shelter.site = 'breeze';
    expect(galileeAcknowledgement('ruth', s)).toContain('Leah’s resting place');
    expect(galileeAcknowledgement('ruth', s)).not.toContain('shade');
  });

  it('labels the supply rack with what still waits on it', () => {
    const s = fixture('v8-resting-place-unfinished.json');
    s.region = 'roadside-farm';
    s.galilee.shelter.placed = [];
    s.campaign.carrying = null;
    expect(roles(s)['rest-supplies']).toBe('A mat, water and a folding screen');
    s.galilee.shelter.placed = ['mat'];
    expect(roles(s)['rest-supplies']).toBe('Water and a folding screen');
    s.campaign.carrying = 'rest-water';
    expect(roles(s)['rest-supplies']).toBe('A folding screen');
    s.campaign.carrying = null;
    s.galilee.shelter.placed = ['mat', 'water', 'screen'];
    expect(roles(s)['rest-supplies']).toBe('Empty · Its supplies are out');
  });

  it('lets the spring’s channels say which of them the water runs through', async () => {
    const { connectSpring } = await import('../helpers/galilee');
    const s = fixture('v8-living-galilee-complete.json');
    s.region = 'galilean-road';
    for (const [outlet, other] of [
      ['north', 'south'],
      ['south', 'north'],
    ] as const) {
      s.galilee.spring.turns = connectSpring(undefined, outlet).galilee.spring.turns;
      for (const wet of ['entry', 'turn', outlet])
        expect(roles(s)['channel-' + wet], wet).toBe('The water runs through it now');
      expect(roles(s)['channel-' + other], other).toBe('Dry · The water runs the other way');
    }
  });

  it('keeps asking for the work while it is still to do', () => {
    const s = fixture('v8-resting-place-unfinished.json');
    s.region = 'roadside-farm';
    expect(roles(s)['rest-shade']).toBe('Inspect · Arrange a place to rest');
  });
});

describe('The gate at Nain after the account', () => {
  it('reads as witnessed once the account is complete, and as an invitation before', async () => {
    const { localRoadPlaces } = await import('../../src/content/road/places');
    const done = fixture('v7-road-complete.json');
    done.region = 'nain-gate';
    const role = (s: typeof done) =>
      localRoadPlaces(s).find((p) => p.id === 'nain-viewpoint')?.role;
    expect(role(done)).toBe('Luke 7:11–17 witnessed · A place to remember');
    const before = structuredClone(done);
    before.road.chapter.stage = 'not-started';
    expect(role(before)).toBe('Witness Luke 7:11–17');
  });
});

describe('The table set for neighbors', () => {
  it('names what was set out on the chosen table, once the story is complete', async () => {
    const { localNeighborhoodPlaces } = await import('../../src/content/campaign/places');
    const s = fixture('v6-living-capernaum.json');
    const role = (id: string) => localNeighborhoodPlaces(s).find((p) => p.id === id)?.role;
    expect(role(s.campaign.table.location + '-table')).toBe(
      'Bread and water set out for neighbors',
    );
    s.campaign.walk.stage = 'complete';
    expect(role('water-point')).toBe('A place to draw water');
    s.campaign.table.stage = 'working' as typeof s.campaign.table.stage;
    expect(role('courtyard-table')).toBe('A place for neighbors');
  });
});

describe('A work place once its work is done', () => {
  it('says the spring is finished rather than that nothing is available', async () => {
    const { workSurface } = await import('../../src/ui/views/exploration');
    const s = fixture('v8-living-galilee-complete.json');
    s.region = 'galilean-road';
    s.position = { x: 4, z: -6 };
    const html = workSurface(s, 'channel-turn');
    expect(html).toContain('The spring is finished.');
    expect(html).not.toContain('There is nothing to do here just now');
  });
});

describe('The working landing once it is clear', () => {
  it('says how the landing was left rather than what is still to do', async () => {
    const { activeHarborPlaces } = await import('../../src/content/harbor/places');
    const h = fixture('v11-landing-north.json').harbor;
    const role = (id: string) => activeHarborPlaces(h).find((p) => p.id === id)?.role;
    expect(role('harbor-entrance')).toBe('A clear way to the water');
    expect(role('harbor-plank')).toBe(`Laid at the ${h.plank} crossing`);
    const working = fixture('v11-landing-observed.json').harbor;
    expect(activeHarborPlaces(working).find((p) => p.id === 'harbor-plank')?.role).toBe(
      'Place and turn the plank',
    );
  });
});

describe('The neighbors’ errands once they are done', () => {
  // With the pouch home and the bench mended, the lanes' loose thread still asked to be
  // inspected for a missing pouch, the spare cord to be borrowed and the jug to be filled.
  it('stops asking for the clue, the spare cord and the jug', async () => {
    const { localNeighborhoodPlaces } = await import('../../src/content/campaign/places');
    const s = fixture('v6-living-capernaum.json');
    expect(s.life.thread.stage).toBe('complete');
    expect(s.life.bench).toMatchObject({ stage: 'complete', method: 'lashing' });
    const role = (state: typeof s, id: string) =>
      localNeighborhoodPlaces(state).find((p) => p.id === id)?.role;
    expect(role(s, 'thread-clue')).toBe('A clue followed · Ruth’s pouch is found');
    // The walk with Amos is still to come, so the meeting place is still worth noticing.
    expect(role(s, 'water-point')).toBe('A place to draw water · Notice the meeting place');
    const shore = structuredClone(s);
    shore.region = 'capernaum';
    expect(role(shore, 'cord-basket')).toBe('Its cord holds the landing bench');
    expect(localNeighborhoodPlaces(shore).find((p) => p.id === 'cord-basket')?.name).toBe(
      'The cord basket',
    );
    const bakehouse = structuredClone(s);
    bakehouse.region = 'bakehouse';
    expect(role(bakehouse, 'brace-shelf')).toBe('Left unused · The bench is mended');
    expect(role(bakehouse, 'cloth-clue')).toBe('Ruth’s stitch · Her pouch is found');
    // While the errands are open, the places still ask for them.
    const open = structuredClone(bakehouse);
    open.life.thread.stage = 'searching';
    open.life.thread.clues = [];
    open.life.bench.stage = 'working';
    expect(role(open, 'brace-shelf')).toBe('Borrow · Mend the landing bench');
    expect(role(open, 'cloth-clue')).toBe('Inspect · A distinctive stitch');
  });
});

describe('Through the roof once it is witnessed', () => {
  // The house's place to stand still asked the traveler to witness the account, and the way up
  // from the shore still named the chapter, long after both were done.
  it('names the room as a place to remember and the way up as the way to the lanes', async () => {
    const { localNeighborhoodPlaces } = await import('../../src/content/campaign/places');
    const s = fixture('v7-beyond-capernaum.json');
    expect(s.campaign.roof.stage).toBe('complete');
    const role = (state: typeof s, id: string) =>
      localNeighborhoodPlaces(state).find((p) => p.id === id)?.role;
    const house = structuredClone(s);
    house.region = 'gathering-house';
    expect(role(house, 'house-viewpoint')).toBe('Mark 2:1–12 witnessed · A place to remember');
    expect(role(house, 'beam-note')).not.toMatch(/interpretation/i);
    const shore = structuredClone(s);
    shore.region = 'capernaum';
    expect(role(shore, 'to-lanes')).toBe('The lanes, house and bakehouse');
    const before = structuredClone(house);
    before.campaign.roof.stage = 'not-started';
    expect(role(before, 'house-viewpoint')).toBe('Witness Mark 2:1–12');
    before.region = 'capernaum';
    expect(role(before, 'to-lanes')).toBe('Chapter II · Through the roof');
  });
});

describe('Into the deep once it is witnessed', () => {
  it('names the shore’s viewpoint as a place to remember', async () => {
    const { activeInteractables } = await import('../../src/content/region');
    const s = fixture('v9-across-the-lake-complete.json');
    const role = (state: typeof s) =>
      activeInteractables(state).find((p) => p.id === 'viewpoint')?.role;
    expect(role(s)).toBe('Luke 5:1–11 witnessed · A place to remember');
    const witnessing = structuredClone(s);
    witnessing.episode.stage = 'witnessing';
    expect(role(witnessing)).toBe('Witness Luke 5:1–11');
  });
});

describe('Peace, be still once it is witnessed', () => {
  it('names the cove’s view as a place to remember', async () => {
    const { localLakePlaces } = await import('../../src/content/lake/places');
    const s = fixture('v10-saved-route.json');
    s.region = 'sheltered-cove';
    const role = (state: typeof s) =>
      localLakePlaces(state).find((p) => p.id === 'storm-viewpoint')?.role;
    s.lake.chapter.stage = 'complete';
    expect(role(s)).toBe('Mark 4:35–41 witnessed · A place to remember');
    s.lake.chapter.stage = 'witnessing';
    expect(role(s)).toBe('Witness Mark 4:35–41');
  });
});

describe('The mended net once it is taken down', () => {
  it('says where the mended net hung, and where it has gone', async () => {
    const { activeInteractables } = await import('../../src/content/region');
    const role = (state: ReturnType<typeof fixture>) =>
      activeInteractables(state).find((p) => p.id === 'nets')?.role;
    expect(role(fixture('v1-arrival.json'))).toBe('Drying by the shore');
    const taken = fixture('v1-arrival.json');
    taken.inventory = ['net'];
    expect(role(taken)).toBe('Where the mended net hung · Now in your satchel');
    expect(role(fixture('v9-across-the-lake-complete.json'))).toBe(
      'Where the mended net hung · Simon has it now',
    );
  });
});

describe('Ruth’s pouch’s place on the shore', () => {
  it('stops promising a pouch once it has been taken up, in its label and its window', async () => {
    const { activeInteractables } = await import('../../src/content/region');
    const { contextView } = await import('../../src/ui/views/campaign');
    const carrying = fixture('v6-carrying-pouch.json');
    const name = (s: typeof carrying) =>
      activeInteractables(s).find((p) => p.id === 'sewing-rest')?.name;
    expect(name(carrying)).toBe('The pouch’s resting place');
    expect(contextView('sewing-rest', carrying)?.title).toBe('The pouch’s resting place');
    const waiting = structuredClone(carrying);
    waiting.campaign.carrying = null;
    // Compared, it is known for hers and waits to be carried home.
    waiting.life.thread.stage = 'identified';
    expect(name(waiting)).toBe('Ruth’s sewing pouch');
    waiting.life.thread.stage = 'searching';
    expect(name(waiting)).toBe('A pouch by the shore');
  });
});

describe('The journal’s people', () => {
  it('calls the travelers on the road travelers, not neighbors', async () => {
    const { journalPeople } = await import('../../src/ui/views/journal');
    const html = journalPeople(fixture('v10-way-home-complete.json'));
    const entry = (name: string) =>
      html.split('<article>').find((a) => a.includes(`<h3>${name}</h3>`)) ?? '';
    expect(entry('Neri')).toContain('Original fictional traveler.');
    expect(entry('Leah')).toContain('Original fictional neighbor.');
  });
});

describe('Tamar once the farm has been reached', () => {
  it('wonders whether the traveler passed the place she remembers', async () => {
    const { roadContext } = await import('../../src/ui/views/road');
    const s = fixture('v8-channel-prepared.json');
    expect(s.road.trail.stage).toBe('not-started');
    expect(roadContext('tamar', s)?.body).not.toContain('Perhaps you passed it');
    s.road.visited['roadside-farm'] = { x: -4, z: 3 };
    expect(roadContext('tamar', s)?.body).toContain('Perhaps you passed it.');
  });
});

describe('Ruth after the gathering house', () => {
  it('keeps you company first and asks about her pouch after a while', async () => {
    const { contextView } = await import('../../src/ui/views/campaign');
    const s = fixture('v10-way-home-complete.json');
    expect(s.life.thread.stage).toBe('not-started');
    const body = contextView('ruth', s)!.body;
    expect(body.indexOf('I came with so many thoughts')).toBeLessThan(
      body.indexOf('By and by she turns an empty fold'),
    );
    // Once the pouch is home she does not make room for you twice.
    const home = structuredClone(s);
    home.life.thread.stage = 'complete';
    home.life.thread.ending = 'welcome';
    const again = contextView('ruth', home)!.body;
    expect(again.match(/makes room/g)).toHaveLength(1);
  });
});

describe('Ruth before the gathering house', () => {
  it('points the way and asks about her pouch, then speaks only of the pouch', async () => {
    const { contextView } = await import('../../src/ui/views/campaign');
    const { action, at, district } = await import('../helpers/campaign');
    const first = at(district(), 'ruth');
    const says = (s: GameState) =>
      contextView('ruth', s)!.body.match(/<p class="panel-lead">(.*?)<\/p>/s)![1]!;
    expect(says(first)).toContain('She turns an empty fold of her shawl');
    // The days since the lake were told after all this, in a speech that ran to nine lines.
    expect(says(first).length).toBeLessThan(360);
    const searching = says(action(first, 'life-thread-accept'));
    expect(searching).toContain('My pouch has blue edging');
    expect(searching).not.toContain('gathering house');
  });
});

describe('Hannah after the gathering house', () => {
  it('asks you to sit, and once you have, asks for help with a table', async () => {
    const { neighborhoodText } = await import('../../src/content/campaign/conversations');
    const s = fixture('v10-way-home-complete.json');
    expect(s.campaign.table.stage).toBe('not-started');
    s.campaign.roof.stage = 'aftermath';
    s.campaign.roof.aftermath = [];
    expect(neighborhoodText('hannah', s)).toMatch(/“Will you sit for a moment\?” Hannah asks\.$/);
    s.campaign.roof.aftermath = ['hannah'];
    for (const stage of ['aftermath', 'complete'] as const) {
      s.campaign.roof.stage = stage;
      const said = neighborhoodText('hannah', s);
      expect(said).toMatch(/Would you help me set a table for the neighbors\?”$/);
      expect(said).not.toContain('sit for a moment');
    }
  });
});

describe('News between neighbors', () => {
  it('is told once they have nothing to ask', async () => {
    const { roadContext } = await import('../../src/ui/views/road');
    const { roadAt, roadStart } = await import('../helpers/road');
    const s = roadAt(roadStart(), 'tamar');
    s.galilee.spring.stage = 'complete';
    const says = (state: GameState) => roadContext('tamar', state)!.body;
    expect(says(s)).toContain('I would like to find that place again.');
    expect(says(s)).not.toContain('water now reaching a basin');
    s.road.trail.stage = 'complete';
    expect(says(s)).toContain('water now reaching a basin');
  });
});

describe('A visit the chapter asks for', () => {
  it('leaves the cove’s card and comes first at its landing', async () => {
    const { campaignGoal } = await import('../../src/game/campaign/objectives');
    const { lakePracticalActions } = await import('../../src/content/lake/actions');
    const s = stormAftermath();
    s.tracking = 'main';
    const asks = (...made: string[]) => {
      Object.assign(s.lake.chapter, { aftermath: made });
      return campaignGoal(s)!.text;
    };
    expect(asks('landing')).toBe('Visit the quiet lookout and Dalia after the account.');
    expect(asks('landing', 'lookout')).toBe('Visit Dalia after the account.');
    expect(asks('landing', 'neighbor')).toBe('Visit the quiet lookout after the account.');
    expect(asks('neighbor')).toBe('Visit the landing and the quiet lookout after the account.');
    expect(asks()).toBe('Visit the landing, the quiet lookout and Dalia after the account.');
    const landing = () =>
      lakePracticalActions(s)
        .filter((a) => a.target === 'cove-shore')
        .map((a) => a.id);
    expect(landing()).toEqual(['lake:after-landing', 'lake:cove-shore']);
    s.tracking = 'crossing';
    expect(landing()).toEqual(['lake:cove-shore', 'lake:after-landing']);
  });
  it('is asked for on the quest card only while it is still to be made', async () => {
    const { campaignGoal } = await import('../../src/game/campaign/objectives');
    const roof = fixture('v5-interrupted-roof.json');
    Object.assign(roof.campaign.roof, { stage: 'aftermath', checkpoint: null });
    roof.tracking = 'main';
    const asks = (...made: string[]) => {
      Object.assign(roof.campaign.roof, { aftermath: made });
      return campaignGoal(roof)!.text;
    };
    expect(asks()).toBe('Spend time with Ruth, Hannah and the room you remember.');
    expect(asks('ruth')).toBe('Spend time with Hannah and the room you remember.');
    expect(asks('house')).toBe('Spend time with Ruth and Hannah.');
    expect(asks('ruth', 'house')).toBe('Spend time with Hannah.');
    expect(asks('ruth', 'hannah')).toBe('Return to the gathering house and the room you remember.');
    expect(asks('ruth', 'hannah', 'house')).toBe('Choose a reflection in the gathering house.');
    const nain = fixture('v7-nain-checkpoint.json');
    Object.assign(nain.road.chapter, { stage: 'aftermath', checkpoint: null });
    nain.tracking = 'nain';
    const left = (...made: string[]) => {
      Object.assign(nain.road.chapter, { aftermath: made });
      return campaignGoal(nain)!.text;
    };
    expect(left()).toBe('Remember the gate and courtyard, and listen to Adina.');
    expect(left('courtyard')).toBe('Remember the gate and listen to Adina.');
    expect(left('courtyard', 'neighbor')).toBe('Remember the gate.');
    expect(left('gate', 'courtyard')).toBe('Listen to Adina.');
  });
  it('is not asked for as a journey to where the traveler already stands', async () => {
    const { campaignGoal } = await import('../../src/game/campaign/objectives');
    const roof = fixture('v5-interrupted-roof.json');
    const nain = fixture('v7-nain-checkpoint.json');
    const says = (
      s: typeof roof,
      region: typeof roof.region,
      chapter: { stage: string },
      change: object,
    ) => {
      Object.assign(chapter, change);
      return campaignGoal({ ...s, region, tracking: 'main' })!.text;
    };
    const house = roof.campaign.roof;
    const early = { stage: 'exploring', checkpoint: null };
    expect(says(roof, 'capernaum-lanes', house, early)).toContain('Enter the gathering house');
    expect(says(roof, 'gathering-house', house, early)).toMatch(/^Approach the place in the house/);
    expect(says(roof, 'gathering-house', house, { stage: 'witnessing' })).toBe(
      'Approach the place in the house to resume Mark’s account.',
    );
    const visited = { stage: 'aftermath', aftermath: ['ruth', 'hannah'] };
    expect(says(roof, 'gathering-house', house, visited)).toBe(
      'Stand a while in the room you remember.',
    );
    const gate = nain.road.chapter;
    expect(says(nain, 'galilean-road', gate, early)).toContain('Follow the Galilean road to Nain');
    expect(says(nain, 'nain-gate', gate, early)).toBe(
      'Approach the place at the gate to witness Luke’s account.',
    );
    expect(says(nain, 'nain-gate', gate, { stage: 'witnessing' })).toBe(
      'Approach the place at the gate to resume Luke’s account.',
    );
  });
  it('is offered before an errand while the chapter is followed', async () => {
    const { contextView } = await import('../../src/ui/views/campaign');
    const s = fixture('v5-interrupted-roof.json');
    Object.assign(s, { region: 'capernaum-lanes' });
    Object.assign(s.campaign.roof, { stage: 'aftermath', checkpoint: null, aftermath: [] });
    const answers = (id: string) =>
      [...contextView(id, s)!.body.matchAll(/data-action="campaign-action" data-value="([^"]*)"/g)]
        .map((m) => m[1]!)
        .filter((action) => /accept|after-/.test(action));
    for (const tracking of ['main', 'roof'] as const) {
      s.tracking = tracking;
      expect(answers('ruth')).toEqual(['after-ruth', 'life-thread-accept']);
      expect(answers('hannah')).toEqual(['after-hannah', 'table-accept']);
    }
    // Followed for herself, her errand keeps its place.
    s.tracking = 'belonging';
    expect(answers('ruth')).toEqual(['life-thread-accept', 'after-ruth']);
  });
});

describe('The gathering house once the reflection is chosen', () => {
  it('names the reflection kept instead of asking for one with nothing to choose', async () => {
    const { contextView } = await import('../../src/ui/views/campaign');
    const s = fixture('v7-beyond-capernaum.json');
    s.region = 'gathering-house';
    expect(s.campaign.roof.stage).toBe('complete');
    const body = contextView('house-viewpoint', s)!.body;
    expect(body).not.toContain('What will your traveler carry');
    expect(body).toContain('is kept in your journal');
  });
});

describe('The landing’s wet stone once the way is clear', () => {
  it('says the plank crosses it rather than asking to be noticed', async () => {
    const { activeHarborPlaces } = await import('../../src/content/harbor/places');
    const h = fixture('v11-landing-north.json').harbor;
    expect(h.stage).toBe('complete');
    expect(activeHarborPlaces(h).find((p) => p.id === 'harbor-water')?.role).toBe(
      'The wet stone, crossed by the plank',
    );
  });
});

describe('Tamar’s markers once recorded', () => {
  it('stop asking to be inspected, and the shelter is named as the place she remembered', async () => {
    const { localRoadPlaces } = await import('../../src/content/road/places');
    const s = fixture('v8-living-galilee-complete.json');
    s.region = 'galilean-road';
    s.road.trail.stage = 'complete';
    s.road.trail.evidence = ['spring'];
    const road = localRoadPlaces(s);
    expect(road.find((p) => p.id === 'road-spring')?.role).toBe(
      'Noted in your journal · Water and a carved branch',
    );
    expect(road.find((p) => p.id === 'road-terrace')?.role).toBe(
      'Inspect · Two stones and a turning path',
    );
    s.region = 'roadside-farm';
    expect(localRoadPlaces(s).find((p) => p.id === 'farm-landmark')?.role).toBe(
      'The place Tamar remembered · Found again',
    );
  });
});

describe('The way to the farm once its stories are done', () => {
  it('names the farm rather than the errands it once promised', async () => {
    const { localNeighborhoodPlaces } = await import('../../src/content/campaign/places');
    const s = fixture('v7-road-complete.json');
    s.region = 'galilean-road';
    const role = () => localNeighborhoodPlaces(s).find((p) => p.id === 'to-farm')?.role;
    s.road.company.stage = 'not-started';
    expect(role()).toBe('Tamar’s resting place · Company for the road');
    s.road.company.stage = 'complete';
    expect(role()).toBe('The olives and the resting shelter');
    // Before Tamar's question is answered, no map writes its answer beside the way there.
    for (const stage of ['not-started', 'exploring'] as const) {
      s.road.trail.stage = stage;
      s.road.company.stage = 'complete';
      expect(role(), stage).toBe('The olives and Leah’s house');
      s.road.company.stage = 'not-started';
      expect(role(), stage).toBe('Leah’s olives · Company for the road');
    }
    s.road.trail.stage = 'interpreted';
    expect(role()).toBe('Tamar’s resting place · Company for the road');
  });
});

describe('The way out of the lanes to the road', () => {
  it('points toward Nain, then names the places along it once the gate is witnessed', async () => {
    const { localNeighborhoodPlaces } = await import('../../src/content/campaign/places');
    const s = fixture('v10-way-home-complete.json');
    s.region = 'capernaum-lanes';
    const role = () => localNeighborhoodPlaces(s).find((p) => p.id === 'to-road')?.role;
    expect(s.road.chapter.stage).toBe('complete');
    expect(role()).toBe('The road, the farm and Nain');
    s.road.chapter.stage = 'not-started';
    expect(role()).toBe('Toward Nain · Chapter III');
  });
});

describe('The lanes’ other ways out', () => {
  it('name the shore by its places, and the house as a place to remember once witnessed', async () => {
    const { localNeighborhoodPlaces } = await import('../../src/content/campaign/places');
    const s = fixture('v10-way-home-complete.json');
    s.region = 'capernaum-lanes';
    const role = (id: string) => localNeighborhoodPlaces(s).find((p) => p.id === id)?.role;
    expect(role('to-shore')).toBe('The landing, the boats and the well');
    expect(role('to-house')).toBe('Through the roof · A place to remember');
  });
});

describe('Joel’s landmarks once studied, and the cove once reached', () => {
  it('stop asking to be studied or confirmed', async () => {
    const { localLakePlaces } = await import('../../src/content/lake/places');
    const s = fixture('v10-way-home-complete.json');
    const role = (region: string, id: string) => {
      s.region = region as never;
      return localLakePlaces(s).find((p) => p.id === id)?.role;
    };
    s.lake.trail.evidence = ['reeds'];
    expect(role('galilee-water', 'lake-reeds')).toBe('Noted in your journal · The exposed shore');
    expect(role('galilee-water', 'lake-split-rock')).toBe('Study the turning landmark');
    s.lake.trail.stage = 'not-started';
    expect(role('sheltered-cove', 'cove-shore')).toBe('Notice the inward landing');
    s.lake.trail.stage = 'interpreted';
    expect(role('sheltered-cove', 'cove-shore')).toBe('Confirm the shelter behind the headland');
    s.lake.trail.stage = 'arrived';
    expect(role('sheltered-cove', 'cove-shore')).toBe('The shelter confirmed · Tell Joel');
    s.lake.trail.stage = 'complete';
    expect(role('sheltered-cove', 'cove-shore')).toBe('The shelter Joel remembered');
    expect(role('capernaum', 'joel')).toBe('A sheltered way remembered · Boatkeeper');
  });
});

describe('Hannah’s shelves once their things are taken', () => {
  it('say where the bread, jug and handle have gone, and Hannah’s table is shared', async () => {
    const { localNeighborhoodPlaces } = await import('../../src/content/campaign/places');
    const s = fixture('v11-lane-amphora-crossing-low.json');
    s.region = 'bakehouse';
    const place = (id: string) => localNeighborhoodPlaces(s).find((p) => p.id === id);
    expect(s.campaign.table.stage).toBe('complete');
    expect(place('bread-shelf')).toMatchObject({
      name: 'The bread shelf',
      role: 'Its bread is on your chosen table',
    });
    expect(place('jug-shelf')).toMatchObject({
      name: 'The jug shelf',
      role: 'Its jug is on your chosen table',
    });
    expect(place('hannah')?.role).toBe('Bread and water shared · Keeper of the bakehouse');
    s.campaign.walk.gateOpen = false;
    s.campaign.carrying = 'cart-handle';
    expect(place('tool-shelf')).toMatchObject({
      name: 'The handle’s place',
      role: 'Its handle is in your hands',
    });
    s.campaign.carrying = null;
    s.campaign.walk.gateOpen = true;
    expect(place('tool-shelf')).toMatchObject({
      name: 'The handle’s place',
      role: 'Its handle is with the handcart now',
    });
    s.campaign.walk.gateOpen = false;
    s.campaign.walk.route = 'outer';
    expect(place('tool-shelf')?.role).toBe('Leaning against the wall');
    s.campaign.walk.route = null;
    s.campaign.walk.stage = 'not-started';
    expect(place('tool-shelf')?.role).toBe('Borrow · Clear the passage');
  });
});

describe('The landing bench before it is mended', () => {
  it('says its support is loose, then asks to be tried, then is a place to rest', async () => {
    const { localNeighborhoodPlaces } = await import('../../src/content/campaign/places');
    const s = fixture('v6-living-capernaum.json');
    s.region = 'capernaum';
    const role = (stage: typeof s.life.bench.stage) => {
      s.life.bench.stage = stage;
      return localNeighborhoodPlaces(s).find((p) => p.id === 'landing-bench')?.role;
    };
    for (const stage of ['not-started', 'planning', 'working'] as const)
      expect(role(stage), stage).toBe('Inspect · One support is loose');
    expect(role('fitted')).toBe('Its support is mended · Sit and check it');
    expect(role('complete')).toBe('A place to rest');
  });
});

describe('Ruth’s clues once they are remembered', () => {
  // As the road's markers and the lake's landmarks do. Each speaks only for itself.
  it('stop asking to be inspected', async () => {
    const { localNeighborhoodPlaces } = await import('../../src/content/campaign/places');
    const s = fixture('v6-living-capernaum.json');
    s.life.thread.stage = 'searching';
    const role = (region: typeof s.region, id: string) => {
      s.region = region;
      return localNeighborhoodPlaces(s).find((p) => p.id === id)?.role;
    };
    s.life.thread.clues = ['water'];
    expect(role('capernaum-lanes', 'thread-clue')).toBe(
      'Noted in your journal · A deep blue thread',
    );
    expect(role('bakehouse', 'cloth-clue')).toBe('Inspect · A distinctive stitch');
    s.life.thread.clues = ['cloth'];
    expect(role('capernaum-lanes', 'thread-clue')).toBe('Inspect · Ruth’s missing pouch');
    expect(role('bakehouse', 'cloth-clue')).toBe('Noted in your journal · Two stitches together');
  });
});

describe('Ruth’s clues before she asks for help', () => {
  it('do not name her missing pouch on the map', async () => {
    const { localNeighborhoodPlaces } = await import('../../src/content/campaign/places');
    const s = fixture('v11-opened-cart-crossing-high.json');
    expect(s.life.thread.stage).toBe('not-started');
    s.region = 'capernaum-lanes';
    expect(localNeighborhoodPlaces(s).find((p) => p.id === 'thread-clue')?.role).toBe(
      'Inspect · Caught on a low stone',
    );
    s.region = 'capernaum';
    expect(localNeighborhoodPlaces(s).find((p) => p.id === 'sewing-rest')?.role).toBe(
      'Inspect · Left near the water',
    );
    s.life.thread.stage = 'searching';
    expect(localNeighborhoodPlaces(s).find((p) => p.id === 'sewing-rest')?.role).toBe(
      'Compare · A familiar thread',
    );
  });
});

describe('Eliab and the bakehouse door once their stories are done', () => {
  it('say how things were left rather than name the story again', async () => {
    const { activeHarborPlaces } = await import('../../src/content/harbor/places');
    const { localNeighborhoodPlaces } = await import('../../src/content/campaign/places');
    const landed = fixture('v11-landing-north.json');
    expect(activeHarborPlaces(landed.harbor).find((p) => p.id === 'eliab')?.role).toBe(
      'The way kept clear · Dock worker',
    );
    const s = fixture('v11-lane-amphora-crossing-low.json');
    expect(s.campaign.table.stage).toBe('complete');
    expect(localNeighborhoodPlaces(s).find((p) => p.id === 'to-bakehouse')?.role).toBe(
      'A warm oven and a shared table',
    );
  });
});

describe('A quest card with part of its step done', () => {
  it('names only the part still to do', async () => {
    const { campaignGoal } = await import('../../src/game/campaign/objectives');
    const { villageObjective } = await import('../../src/game/quest');
    const s = fixture('v7-beyond-capernaum.json');
    s.tracking = 'belonging';
    Object.assign(s.life.thread, { stage: 'searching', clues: [] });
    expect(campaignGoal(s)!.text).toContain('The bakehouse cloth can come first.');
    Object.assign(s.life.thread, { clues: ['cloth'] });
    expect(campaignGoal(s)!.text).toBe('Inspect the thread by the water point.');

    s.tracking = 'spring';
    Object.assign(s.galilee.spring, { stage: 'working', notes: ['source', 'basins'] });
    s.campaign.carrying = 'channel-scoop';
    const silt = (...cleared: string[]) => {
      Object.assign(s.galilee.spring, { cleared });
      return campaignGoal(s)!.text;
    };
    expect(silt()).toContain('in either order');
    expect(silt('inlet')).toBe('Use the scoop to clear the entry silt.');
    expect(silt('silt')).toBe('Use the scoop to clear the inlet stones.');

    s.campaign.carrying = null;
    s.tracking = 'shelter';
    const visit = (...inspected: string[]) => {
      Object.assign(s.galilee.shelter, { stage: 'planning', inspected });
      return campaignGoal(s)!.text;
    };
    expect(visit('shade')).toBe('Visit the open resting place too before choosing.');
    expect(visit('breeze')).toBe('Visit the olive shade too before choosing.');

    const morning = (...discoveries: string[]) =>
      villageObjective({ ...s, villageStory: 'exploring', discoveries: discoveries as never });
    expect(morning()).toMatch(/^Remember the well, the grove and the shore\u00a0/);
    expect(morning('olive')).toMatch(/^Remember the well and the shore\u00a0/);
    expect(morning('well', 'olive')).toMatch(/^Remember the shore\u00a0/);
  });
});
