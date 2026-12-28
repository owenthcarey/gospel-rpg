import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { transition } from '../../src/game/quest';
import { newGame } from '../../src/game/types';
import {
  COMPANY_ROUTES,
  NAIN_REFLECTIONS,
  NAIN_SCENES,
  ROAD_REGIONS,
  TRAIL_ENDINGS,
  newRoad,
} from '../../src/game/road/types';
import { COMPANY_PATHS, companyMeeting } from '../../src/content/road/routes';
import { nainBeats } from '../../src/content/road/scenes';
import { nainVerses } from '../../src/content/road/scripture';
import { roadJournal, trailEvidence } from '../../src/content/road/journal';
import { companyDoorway, roadJournalIds } from '../../src/game/road/progress';
import { roadStart, roadAction, roadAt, completedRoof } from '../helpers/road';
import { gateway, district } from '../helpers/campaign';
import { makeSave, parseSave } from '../../src/persistence/schema';
import { roadLayouts } from '../../src/content/road/layouts';
import { roadGateways, roadPlaces } from '../../src/content/road/places';
import { groundHeight } from '../../src/content/campaign/layouts';
import { WalkGrid, distance, findPath } from '../../src/game/pathfinding';
import { approachPath } from '../../src/game/navigation';
import { localTarget } from '../../src/game/campaign/objectives';
import { roadGoal, trailHint, trailTarget } from '../../src/game/road/objectives';
import { roadSummary, trailEvidenceView } from '../../src/ui/views/road';
import { regions } from '../../src/content/regions';

describe('Road unlock and durable investigation', () => {
  it('migrates every v1–v6 fixture without changing any existing state field or earned memory', () => {
    for (const name of readdirSync('tests/fixtures/saves').filter((name) =>
      /^v[1-6]-.*\.json$/.test(name),
    )) {
      const raw = JSON.parse(readFileSync('tests/fixtures/saves/' + name, 'utf8'));
      const before = structuredClone(raw);
      const migrated = parseSave(raw);
      expect(raw, name).toEqual(before);
      expect(migrated.state.road, name).toEqual(newRoad());
      for (const [key, value] of Object.entries(raw.state))
        expect(migrated.state[key as keyof typeof migrated.state], name + '/' + key).toEqual(value);
    }
  });
  it('requires the completed roof reflection, leaves earlier stories intact and starts v7 empty', () => {
    expect(newGame().road).toEqual(newRoad());
    expect(gateway(district(), 'to-road').region).toBe('capernaum-lanes');
    const before = completedRoof(),
      after = gateway(before, 'to-road');
    expect(after.region).toBe('galilean-road');
    expect(after.road.chapter.stage).toBe('exploring');
    expect(after.episode).toEqual(before.episode);
    expect(after.campaign.roof).toEqual(before.campaign.roof);
    expect(makeSave(after).version).toBe(11);
    expect(gateway(after, 'road-to-lanes').region).toBe('capernaum-lanes');
  });
  it('sets the traveler down just past the gateway taken, not where they last stood', () => {
    // On the road by the Capernaum end, then into the farm and back out of its track.
    const road = gateway(completedRoof(), 'to-road');
    expect(road.position).toEqual(roadGateways.find((g) => g.id === 'to-road')!.arrival);
    const farm = gateway(road, 'to-farm'),
      back = gateway(farm, 'farm-exit');
    expect(back.region).toBe('galilean-road');
    expect(back.position).toEqual(roadGateways.find((g) => g.id === 'farm-exit')!.arrival);
    expect(back.road.visited['galilean-road']).toEqual(back.position);
  });
  for (const order of [
    ['spring', 'terrace'],
    ['terrace', 'spring'],
  ] as const)
    for (const ending of TRAIL_ENDINGS)
      it.each([0, 3] as const)(
        `remembers evidence in ${order.join('/')} order and the ${ending} ending with %i hints`,
        (hints) => {
          let s = roadAction(roadStart(), 'trail-accept');
          const beforeInitialRead = structuredClone(s);
          expect(trailEvidenceView(s)).toContain('<h4>Guidance · A direction</h4>');
          expect(s).toEqual(beforeInitialRead);
          expect(transition(s, { type: 'road-interpret', id: 'shelter' })).toBe(s);
          for (const id of order) {
            s = transition(roadAt(s, 'road-' + id), { type: 'road-evidence', id });
            s = makeSave(s).state;
            const atMarker = roadAt(s, 'road-' + id);
            expect(transition(atMarker, { type: 'road-evidence', id })).toBe(atMarker);
          }
          for (const id of ['ridge', 'spring'] as const) {
            s = transition(roadAt(s, 'tamar'), { type: 'road-interpret', id });
            expect(s.road.trail.stage).toBe('exploring');
            expect(makeSave(s).state.road.trail.evidence).toEqual([...order]);
          }
          for (let i = 1; i <= hints; i++) {
            s = transition(s, { type: 'road-hint' });
            expect(s.road.trail.hint).toBe(i);
            const beforeHintRead = structuredClone(s);
            expect(trailEvidenceView(s)).toContain(`<h4>Guidance · Hint ${i} of 3</h4>`);
            expect(s).toEqual(beforeHintRead);
          }
          expect(s.road.trail.hint).toBe(hints);
          if (hints === 3) expect(transition(s, { type: 'road-hint' })).toBe(s);
          s = transition(s, { type: 'road-interpret', id: 'shelter' });
          s = gateway(s, 'to-farm');
          s = roadAction(s, 'trail-arrive');
          s = gateway(s, 'farm-exit');
          s = roadAt(s, 'tamar');
          expect(s.road.trail.stage).toBe('arrived');
          const beforeEndingRead = structuredClone(s);
          const arrivedEvidence = trailEvidenceView(s);
          expect(arrivedEvidence).toContain(
            hints === 0 ? '<h4>Guidance · A direction</h4>' : '<h4>Guidance · Hint 3 of 3</h4>',
          );
          expect(arrivedEvidence).not.toContain('<h4>Story remembered</h4>');
          expect(trailHint(s)).toBe(
            'Tamar is waiting beside the southern part of the Galilean road. Return to share your memory.',
          );
          expect(arrivedEvidence).toContain('Return to share your memory.');
          expect(arrivedEvidence).not.toContain('Visit Tamar again');
          expect(
            [...arrivedEvidence.matchAll(/data-action="travel" data-value="([^"]*)">([^<]*)/g)].map(
              ([, target, label]) => [target, label!.trim()],
            ),
          ).toEqual([['tamar', 'Find the next detail']]);
          expect(trailTarget(s)).toBe('tamar');
          expect(roadSummary(s, 'trail')).toContain(arrivedEvidence);
          expect(s).toEqual(beforeEndingRead);
          s = transition(s, { type: 'road-ending', id: ending });
          expect(s.road.trail.stage).toBe('complete');
          expect(makeSave(s).state.road.trail.ending).toBe(ending);
          expect(s.road.chapter.stage).toBe('exploring');
          expect(s.journal).toContain('trail-ending-' + ending);
          const beforeCompletedRead = structuredClone(s);
          const completedEvidence = trailEvidenceView(s);
          expect(completedEvidence).toContain('<h4>Story remembered</h4>');
          expect(completedEvidence).not.toContain('<h4>Guidance ·');
          const remembered =
            'Tamar’s resting place is found. Your chosen memory is in the journal.';
          expect(trailHint(s)).toBe(remembered);
          expect(completedEvidence).toContain(remembered);
          expect(completedEvidence).not.toContain('Return to share your memory.');
          expect(completedEvidence).not.toContain('Find the next detail');
          expect(
            [
              ...completedEvidence.matchAll(/data-action="travel" data-value="([^"]*)">([^<]*)/g),
            ].map(([, target, label]) => [target, label!.trim()]),
          ).toEqual([['tamar', 'Visit Tamar again']]);
          expect(trailTarget(s)).toBe('tamar');
          expect(roadSummary(s, 'trail')).toContain(completedEvidence);
          expect(s).toEqual(beforeCompletedRead);
        },
      );
  it('rejects remote actions and unknown event IDs', () => {
    const s = roadStart();
    expect(transition(s, { type: 'road-action', id: 'trail-accept' })).toBe(s);
    expect(transition(s, { type: 'road-action', id: 'unknown' } as never)).toBe(s);
    expect(transition(s, { type: 'nain-next', checkpoint: 'wonder' })).toBe(s);
  });
});

describe('A companion across region boundaries', () => {
  for (const route of COMPANY_ROUTES)
    it(`walks the ${route} route, saves actual position, and only crosses together`, () => {
      let s = roadAction(gateway(roadStart(), 'to-farm'), 'company-accept');
      s = transition(s, { type: 'road-route', id: route });
      s = roadAction(s, 'company-start');
      const length = COMPANY_PATHS[route].length;
      while (s.road.company.stage === 'walking') {
        const node = companyMeeting(s.road.company)!;
        const before = structuredClone(s.road.company);
        if (node.exit) {
          // Being at the exit without the companion cannot bring him through.
          s.road.company.position = { x: node.x + 4, z: node.z };
          const alone = gateway(s, node.exit);
          expect(alone.road.company.region).toBe(node.region);
          expect(alone.road.company.step).toBe(before.step);
          expect(companyDoorway(s)).toBeUndefined();
          s.road.company.position = { x: node.x, z: node.z };
          // With both at the doorway the way on is through it; a traveler hanging back is not there.
          s.position = { x: node.x, z: node.z };
          expect(companyDoorway(s)?.id).toBe(node.exit);
          expect(companyDoorway({ ...s, position: { x: node.x + 4, z: node.z } })).toBeUndefined();
          s = gateway(s, node.exit);
          expect(s.road.company.region).toBe(s.region);
          expect(s.position).toEqual(s.road.company.position);
        } else {
          s.position = { x: node.x, z: node.z };
          expect(transition(s, { type: 'road-step', step: s.road.company.step + 1 })).toBe(s);
          s.road.company.position = { ...s.position };
          // The route to a stop is over once it is met, though the next stop goes by its name.
          s = transition(s, { type: 'route-select', target: 'neri-meeting' });
          expect(s.connection.route).toEqual({ target: 'neri-meeting' });
          s = transition(s, { type: 'road-step', step: s.road.company.step });
          expect(s.connection.route).toBeNull();
        }
        s = makeSave(s).state;
      }
      expect(s.road.company.step).toBe(length);
      s = roadAction(s, 'company-finish');
      expect(makeSave(s).state.road.company.stage).toBe('complete');
      expect(s.journal).toContain('company-route-' + route);
      expect(gateway(s, 'nain-exit').road.company).toEqual(s.road.company);
    });
  it('gives hints that hold on the quest card, where no journal button can be named', () => {
    const s = roadAction(roadAt(roadStart(), 'tamar'), 'trail-accept');
    s.tracking = 'trail';
    for (const stage of ['exploring', 'interpreted'] as const)
      for (const hint of [0, 1, 2, 3] as const) {
        s.road.trail.stage = stage;
        s.road.trail.hint = hint;
        expect(roadGoal(s)!.text).toBe(trailHint(s));
        expect(trailHint(s)).not.toMatch(/“|”/);
      }
  });
  it('guides a traveler back to the independently saved companion', () => {
    let s = roadAction(gateway(roadStart(), 'to-farm'), 'company-accept');
    s = gateway(s, 'farm-exit');
    expect(localTarget(s, 'neri')).toBe('to-farm');
    s = gateway(s, 'road-to-lanes');
    expect(localTarget(s, 'neri')).toBe('to-road');
    expect(makeSave(s).state.road.company.region).toBe('roadside-farm');
  });
});

describe('At the gate', () => {
  for (const reflection of NAIN_REFLECTIONS)
    it(`supports every checkpoint, leave/resume and the ${reflection} reflection independently`, () => {
      let s = roadAction(gateway(roadStart(), 'to-nain'), 'nain-enter');
      for (const checkpoint of NAIN_SCENES) {
        expect(s.road.chapter.checkpoint).toBe(checkpoint);
        const paused = makeSave(s).state;
        s = transition(s, { type: 'nain-leave' });
        expect(s.region).toBe('nain-gate');
        s = roadAction(s, 'nain-enter');
        expect(s.road.chapter).toEqual(paused.road.chapter);
        s = transition(s, { type: 'nain-next', checkpoint });
      }
      expect(s.road.chapter.stage).toBe('aftermath');
      expect(transition(s, { type: 'nain-reflect', id: reflection })).toBe(s);
      for (const id of ['nain-after-courtyard', 'nain-after-neighbor', 'nain-after-gate'] as const)
        s = roadAction(s, id);
      s = transition(roadAt(s, 'nain-viewpoint'), { type: 'nain-reflect', id: reflection });
      expect(makeSave(s).state.road.chapter.stage).toBe('complete');
      expect(s.road.trail.stage).toBe('not-started');
      expect(s.road.company.stage).toBe('not-started');
      expect(roadJournalIds(s.road).every((id) => roadJournal[id])).toBe(true);
    });
  it('makes the whole source available and guards stale summary requests', () => {
    expect(new Set(nainBeats.flatMap((b) => b.verses))).toEqual(new Set(Object.keys(nainVerses)));
    let s = roadAction(gateway(roadStart(), 'to-nain'), 'nain-enter');
    expect(transition(s, { type: 'nain-summary', checkpoint: 'wonder' })).toBe(s);
    s = transition(s, { type: 'nain-summary', checkpoint: 'approach' });
    expect(s.journal.filter((id) => id.startsWith('nain-scene-'))).toHaveLength(6);
    expect(makeSave(s).state.road.chapter.stage).toBe('aftermath');
  });
});

describe('Road save validation and terrain', () => {
  it('migrates v6 with no invented progress', () => {
    const legacy = { ...makeSave(completedRoof()), version: 6 };
    const s = parseSave(legacy).state;
    expect(s.road).toEqual(newRoad());
    expect(s.journal).toEqual(legacy.state.journal);
  });
  it.each([
    (s: ReturnType<typeof roadStart>) => {
      s.road.visited = {};
    },
    (s: ReturnType<typeof roadStart>) => {
      s.road.trail.stage = 'complete';
    },
    (s: ReturnType<typeof roadStart>) => {
      s.road.company.region = 'nain-gate';
    },
    (s: ReturnType<typeof roadStart>) => {
      s.road.company.position.x = Infinity;
    },
    (s: ReturnType<typeof roadStart>) => {
      s.road.trail.hint = 4 as never;
    },
    (s: ReturnType<typeof roadStart>) => {
      s.road.chapter.checkpoint = 'command';
    },
    (s: ReturnType<typeof roadStart>) => {
      s.position = { x: -5, z: 1 };
    },
    (s: ReturnType<typeof roadStart>) => {
      s.road.visited['roadside-farm'] = { x: 15, z: 15 };
    },
    (s: ReturnType<typeof roadStart>) => {
      s.journal.push('company-complete');
    },
    (s: ReturnType<typeof roadStart>) => {
      s.campaign.visited['nain-gate'] = { x: 0, z: -9 };
    },
  ])('rejects inconsistent progress and unreachable imported positions %#', (mutate) => {
    const save = makeSave(roadStart());
    mutate(save.state);
    expect(() => parseSave(save)).toThrow();
  });
  for (const [region, layout] of Object.entries(roadLayouts))
    it(`connects every ${region} destination and meeting point with bounded slopes`, () => {
      const grid = new WalkGrid(layout.obstacles, layout.terrain, -16, 16),
        start = { x: 0, z: -9 };
      for (const p of [
        ...roadPlaces[region as keyof typeof roadPlaces],
        ...roadGateways.filter((g) => g.from === region),
      ]) {
        const route = approachPath(grid, start, p);
        expect(route.length, p.id).toBeGreaterThan(0);
        expect(distance(route[route.length - 1]!, p), p.id).toBeLessThan(2.8);
      }
      for (const p of Object.values(COMPANY_PATHS)
        .flat()
        .filter((p) => p.region === region)) {
        expect(grid.walkable(p), p.name).toBe(true);
        expect(findPath(grid, start, p).length, p.name).toBeGreaterThan(0);
      }
      for (let x = -13; x <= 13; x++)
        for (let z = -13; z <= 13; z++) {
          const h = groundHeight(region, { x, z });
          expect(Number.isFinite(h)).toBe(true);
          expect(Math.abs(h - groundHeight(region, { x: x + 1, z }))).toBeLessThan(0.2);
          expect(Math.abs(h - groundHeight(region, { x, z: z + 1 }))).toBeLessThan(0.2);
        }
    });
});

describe('Company on the road', () => {
  it('says of each meeting place what stands there', () => {
    // The sheltered bend named a terrace wall; what shelters it is the broad fig tree.
    const road = [...COMPANY_PATHS.shade, ...COMPANY_PATHS.terrace];
    const at = (name: string) => road.find((p) => p.name === name)!;
    const near = (p: { x: number; z: number }, asset: string) =>
      roadLayouts['galilean-road'].decor.some((d) => d.asset === asset && distance(d, p) < 4.5);
    const bend = at('The sheltered bend');
    expect(bend.description).toMatch(/fig tree/);
    expect(bend.description).not.toMatch(/wall/);
    expect(near(bend, 'fig_tree')).toBe(true);
    expect(near(at('Olive shade'), 'olive')).toBe(true);
    // No path leaves the paired stones eastward, over the grass of the ridge.
    expect(trailEvidence.terrace.detail).toMatch(/only the open ridge/);
    expect(trailEvidence.terrace.detail).not.toMatch(/path/);
    // The terrace way climbs, as its description says.
    const heights = ['The open crossing', 'The terrace view', 'The upper bend'].map((name) =>
      groundHeight('galilean-road', at(name)),
    );
    expect(heights[1]! - heights[0]!).toBeGreaterThan(0.3);
    expect(heights[2]! - heights[1]!).toBeGreaterThan(0.3);
  });

  it('names the place Neri waits as part of the sentence', () => {
    // The card once read “Neri is waiting in The roadside farm.”
    const save = readFileSync('tests/fixtures/saves/v7-companion-waiting.json', 'utf8');
    const state = parseSave(JSON.parse(save)).state;
    expect(roadGoal(state)!.text).toBe(
      'Neri is waiting at the roadside farm. Return to him to continue together.',
    );
    for (const region of ROAD_REGIONS) {
      const away = structuredClone(state);
      away.road.company.region = region;
      away.region = region === 'galilean-road' ? 'roadside-farm' : 'galilean-road';
      expect(roadGoal(away)!.text).toMatch(/^Neri is waiting (at|on) the [^.]+\. Return/);
    }
  });
  it('gives every place a phrase that ends a sentence, so no title lands mid-sentence', () => {
    // The journey map once read “You are at The roadside farm.”
    for (const region of Object.values(regions)) {
      expect(region.where).toMatch(/^(at|on|in) /);
      expect(region.where).not.toMatch(/\bThe\b/);
    }
  });
});
