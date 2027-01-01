import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { returnedShore } from '../helpers/journey';
import { action, at, completedEpisode, district, gateway } from '../helpers/campaign';
import { transition } from '../../src/game/quest';
import { newGame, type GameState } from '../../src/game/types';
import { lifeActions } from '../../src/content/life/actions';
import {
  actionAllowed,
  actionBlocker,
  actionMotion,
  worldAction,
} from '../../src/content/campaign/actions';
import { lifeJournalIds } from '../../src/game/life/progress';
import { lifePlaces, BENCH_FOOTPRINT } from '../../src/content/life/places';
import { newLife } from '../../src/game/life/types';
import { makeSave, parseSave, importSave, SAVE_VERSION } from '../../src/persistence/schema';
import { campaignGoal } from '../../src/game/campaign/objectives';
import { heldItems, heldReturn } from '../../src/game/life/objectives';
import { lifePresentation } from '../../src/content/life/presentation';
import { lifeJournal } from '../../src/content/life/journal';
import { explorationAssets } from '../../src/content/inventories';
import { campaignLayout, layoutObstacles } from '../../src/content/campaign/layouts';
import { obstacles, isLand } from '../../src/content/region';
import { WalkGrid, distance } from '../../src/game/pathfinding';
import { approachPath } from '../../src/game/navigation';
import { contextView } from '../../src/ui/views/campaign';
import {
  memoryEntries,
  journalPeople,
  journalPlaces,
  threadEvidence,
} from '../../src/ui/views/journal';
import { nearbyActions } from '../../src/ui/views/actions';

function step(s: GameState, id: string): GameState {
  const next = action(s, id);
  expect(next.life, id).not.toBe(s.life);
  expect(importSave(JSON.stringify(makeSave(next))).state, id).toEqual(next);
  return next;
}
function identify(s = district()): GameState {
  for (const id of ['life-thread-accept', 'life-clue-water', 'life-clue-cloth', 'life-identify'])
    s = step(s, id);
  return s;
}
function plan(method: 'lashing' | 'brace', s = district()): GameState {
  return step(step(s, 'life-bench-inspect'), 'life-method-' + method);
}

describe('A familiar thread', () => {
  for (const order of [
    ['water', 'cloth'],
    ['cloth', 'water'],
  ])
    for (const ending of ['route', 'welcome']) {
      it(`accepts ${order.join(' then ')} and remembers ${ending} through every interruption`, () => {
        let s = step(district(), 'life-thread-accept');
        const searchingBefore = structuredClone(s),
          searching = threadEvidence(s);
        expect(searching).toContain('Compare both details before claiming the pouch.');
        expect(searching).toContain(
          'data-action="travel" data-value="sewing-rest">Find the shore resting place</button>',
        );
        expect(s).toEqual(searchingBefore);
        const clueLeft = {
          water: 'thread by the water point too',
          cloth: 'cloth in the bakehouse too',
        };
        const reason = {
          water: 'Remember the thread at the water point first.',
          cloth: 'Remember the stitching on the bakehouse cloth first.',
        };
        for (const clue of order) {
          const before = at(s, 'sewing-rest');
          expect(transition(before, { type: 'campaign-action', id: 'life-identify' })).toBe(before);
          expect(action(s, 'life-take-pouch').campaign.carrying).toBeNull();
          s = step(s, 'life-clue-' + clue);
          const window = contextView('sewing-rest', s)!.body;
          expect(window).toContain('both');
          // Its window asks only for the clue still to be remembered.
          const left = (['water', 'cloth'] as const).filter(
            (c) => !s.life.thread.clues.includes(c),
          );
          for (const c of ['water', 'cloth'] as const) {
            expect(window.includes(clueLeft[c])).toBe(left.includes(c));
            expect(window.includes(reason[c])).toBe(left.includes(c));
          }
          expect(window.includes('Before taking')).toBe(left.length > 0);
        }
        s = step(s, 'life-identify');
        // Compared, it is no longer to be compared: it is to be brought, and once held, returned.
        expect(threadEvidence(s)).toContain('Both match the pouch on the shore.');
        expect(threadEvidence(s)).toContain('data-value="sewing-rest">Find the shore');
        s = step(s, 'life-take-pouch');
        expect(threadEvidence(s)).toContain('Both match the pouch in your hands.');
        expect(threadEvidence(s)).toContain('data-value="ruth">Return to Ruth</button>');
        expect(threadEvidence(s)).not.toContain('before claiming');
        expect(lifePresentation(s).pouchAtShore).toBe(false);
        const earlier = structuredClone(s);
        s = step(s, 'life-set-pouch');
        expect(lifePresentation(s).pouchAtShore).toBe(true);
        expect(s.life.thread.stage).toBe('identified');
        s = step(s, 'life-take-pouch');
        expect(s.life).toEqual(earlier.life);
        s = step(s, 'life-return-pouch');
        expect(s.life.thread.stage).toBe('returned');
        expect(s.campaign.carrying).toBeNull();
        s = step(s, 'life-ending-' + ending);
        const completedBefore = structuredClone(s),
          evidence = threadEvidence(s);
        expect(evidence).toContain(
          'Ruth’s pouch is beside her. Your chosen memory is kept in the journal.',
        );
        expect(evidence).not.toContain('Compare both details before claiming the pouch.');
        expect(evidence).not.toContain('Find the shore resting place');
        expect(evidence).toContain(
          'data-action="travel" data-value="sewing-rest">Visit the shore resting place again</button>',
        );
        expect(evidence).toContain(lifeJournal['thread-clue-water']!.text);
        expect(evidence).toContain(lifeJournal['thread-clue-cloth']!.text);
        expect(evidence.match(/data-action="travel" data-value="[^"]+"/g)).toEqual([
          'data-action="travel" data-value="thread-clue"',
          'data-action="travel" data-value="cloth-clue"',
          'data-action="travel" data-value="sewing-rest"',
        ]);
        expect(s).toEqual(completedBefore);
        expect(s.life.thread.ending).toBe(ending);
        expect(lifePresentation(s).pouchWithRuth).toBe(true);
        expect(lifePresentation(s).pouchAtShore).toBe(false);
        expect(s.campaign.roof.stage).toBe('exploring');
        expect(s.life.bench).toEqual(newLife().bench);
        for (const id of [
          'life-thread-accept',
          'life-return-pouch',
          'life-ending-route',
          'life-ending-welcome',
        ]) {
          const local = at(s, 'ruth');
          expect(transition(local, { type: 'campaign-action', id })).toBe(local);
        }
      });
    }
  it('preserves investigation tracking on the first journey and does not gate Chapter II', () => {
    const s = { ...completedEpisode(), tracking: 'belonging' as const };
    expect(gateway(s, 'to-lanes').tracking).toBe('belonging');
    const roof = action(identify(), 'roof-enter');
    expect(roof.region).toBe('roof-account');
    expect(makeSave(roof).state.life.thread.stage).toBe('identified');
  });
});

describe('A place to rest', () => {
  for (const method of ['lashing', 'brace'] as const)
    for (const first of ['clear', 'fetch']) {
      it(`supports ${method}, ${first} first, material return, fitting and testing`, () => {
        let s = plan(method);
        if (first === 'clear') s = step(s, 'life-clear-bench');
        s = step(s, 'life-take-' + method);
        const held = s.campaign.carrying;
        s = step(s, 'life-return-' + method);
        expect(s.campaign.carrying).toBeNull();
        s = step(s, 'life-take-' + method);
        expect(s.campaign.carrying).toBe(held);
        if (first === 'fetch') {
          expect(action(s, 'life-fit-' + method).life.bench.stage).toBe('working');
          s = step(s, 'life-clear-bench');
        }
        expect(action(s, 'life-test-bench').life.bench.stage).toBe('working');
        s = step(s, 'life-fit-' + method);
        expect(s.campaign.carrying).toBeNull();
        expect(lifePresentation(s).benchAsset).toBe(
          method === 'lashing' ? 'bench_lashed' : 'bench_braced',
        );
        expect(lifePresentation(s).benchOccupied).toBe(false);
        s = step(s, 'life-test-bench');
        expect(lifePresentation(s).benchOccupied).toBe(true);
        const completed = at(s, 'landing-bench');
        for (const id of [
          'life-test-bench',
          'life-bench-inspect',
          'life-clear-bench',
          'life-method-lashing',
          'life-method-brace',
        ])
          expect(transition(completed, { type: 'campaign-action', id })).toBe(completed);
        expect(s.life.thread).toEqual(newLife().thread);
      });
    }
  it('can complete entirely on the shore before any neighborhood visit', () => {
    let s = completedEpisode();
    for (const id of [
      'life-bench-inspect',
      'life-method-lashing',
      'life-clear-bench',
      'life-take-lashing',
      'life-fit-lashing',
      'life-test-bench',
    ])
      s = step(s, id);
    expect(s.campaign.roof.stage).toBe('not-started');
    expect(s.life.bench.stage).toBe('complete');
    expect(gateway(s, 'to-lanes').life).toEqual(s.life);
  });
});

describe('interleaved actions and useful guidance', () => {
  const holding = (): GameState[] => {
    const t = action(action(district(), 'table-accept'), 'table-courtyard');
    const w = action(action(district(), 'walk-accept'), 'walk-passage');
    return [
      action(t, 'take-bread'),
      action(t, 'take-jug'),
      action(action(t, 'take-jug'), 'fill-jug'),
      action(w, 'borrow-handle'),
      action(identify(), 'life-take-pouch'),
      action(plan('lashing'), 'life-take-lashing'),
      action(plan('brace'), 'life-take-brace'),
    ];
  };
  const STORIES = ['neighbors', 'table', 'belonging', 'rest'] as const;
  /** Each story brought to a step that takes empty hands. */
  const wanting: Record<(typeof STORIES)[number], (s: GameState) => GameState> = {
    neighbors: (s) => action(action(s, 'walk-accept'), 'walk-passage'),
    table: (s) => action(action(s, 'table-accept'), 'table-courtyard'),
    belonging: (s) => identify(s),
    rest: (s) => plan('lashing', s),
  };
  it('routes each foreign held object to its actual return point in every practical story', () => {
    for (const s of holding())
      for (const tracking of STORIES) {
        const item = heldItems[s.campaign.carrying!];
        if (item.story === tracking) continue;
        const local = {
          ...wanting[tracking](s),
          tracking,
          region: 'gathering-house' as const,
          position: { x: 0, z: -2 },
        };
        expect(campaignGoal(local)!.text).toContain(item.place);
        expect(campaignGoal(local)!.target).toBe('house-exit');
        expect(heldReturn(s)!.target).toBe(item.target);
        expect(makeSave(local).state.campaign.carrying).toBe(s.campaign.carrying);
      }
  });
  it('leaves the pouch’s place for the search to find, and names the clue still to come', () => {
    let s = action(district(), 'life-thread-accept');
    const note = () =>
      contextView('ruth', at(s, 'ruth'))!.body.match(/content-note">([^<]*)</)?.[1];
    expect(note()).toBe('Look by the water point and in Hannah’s bakehouse, in either order.');
    // From the first clue on, her own words name what is left, and nothing repeats them.
    s = action(s, 'life-clue-water');
    expect(note()).toBeUndefined();
    expect(contextView('ruth', at(s, 'ruth'))!.body).toContain('Her mending in the bakehouse');
    s = action(s, 'life-clue-cloth');
    expect(note()).toBeUndefined();
    expect(contextView('ruth', at(s, 'ruth'))!.body).toContain('The shore is the place left');
    s = action(s, 'life-identify');
    expect(note()).toBe('Bring Ruth’s pouch from its resting place on the shore.');
  });
  it('sends nobody to put a thing down before a talk, a look or a walk', () => {
    const first = { neighbors: 'amos', table: 'hannah', belonging: 'ruth', rest: 'landing-bench' };
    for (const s of holding())
      for (const tracking of STORIES) {
        if (heldItems[s.campaign.carrying!].story === tracking) continue;
        const goal = campaignGoal({ ...s, tracking })!;
        expect(goal.destination, tracking).toBe(first[tracking]);
        expect(goal.text).not.toContain('return');
      }
    // Beside Amos with Hannah's jug, the walk goes on to the next turn.
    const file = new URL('../fixtures/saves/v5-carrying-water.json', import.meta.url);
    const walking = parseSave(JSON.parse(readFileSync(file, 'utf8'))).state;
    expect(walking.campaign.carrying).toBe('water-jug');
    expect(campaignGoal({ ...walking, tracking: 'neighbors' })!.destination).toBe('amos-waypoint');
  });
  it('cannot overwrite old held items by borrowing new ones, or new items with old ones', () => {
    for (let s of holding()) {
      const held = s.campaign.carrying;
      if (s.life.thread.stage === 'not-started') s = identify(s);
      if (s.life.bench.stage === 'not-started') s = plan('lashing', s);
      if (s.campaign.table.stage === 'not-started')
        s = action(action(s, 'table-accept'), 'table-courtyard');
      for (const id of ['take-bread', 'take-jug', 'life-take-pouch', 'life-take-lashing']) {
        const next = action(s, id);
        expect(next.campaign.carrying).toBe(held);
        expect(actionBlocker(worldAction(id)!, s)).toBeDefined();
      }
      expect(makeSave(s).state.campaign.carrying).toBe(held);
    }
  });
  it('uses the same guard and semantic motions for tray, full context, stale and far events', () => {
    const s = plan('lashing');
    const local = at(s, 'landing-bench');
    expect(nearbyActions(local)).toContain('data-value="life-clear-bench"');
    expect(contextView('landing-bench', local)!.body).toContain('life-clear-bench');
    expect(actionMotion(worldAction('life-clear-bench')!)).toBe('Repair');
    expect(actionMotion(worldAction('life-test-bench')!)).toBe('SitDown');
    for (const id of lifeActions.map((a) => a.id)) {
      const far = { ...local, position: { x: -22, z: -22 } };
      expect(actionAllowed(far, id)).toBe(false);
      expect(transition(far, { type: 'campaign-action', id })).toBe(far);
      const early = newGame();
      expect(transition(early, { type: 'campaign-action', id })).toBe(early);
    }
  });
});

describe('v6 compatibility and impossible states', () => {
  it('migrates every legacy fixture without mutating it or inventing discoveries', () => {
    for (const file of readdirSync('tests/fixtures/saves').filter((f) =>
      /^v[1-5]-.*json$/.test(f),
    )) {
      const raw = JSON.parse(readFileSync('tests/fixtures/saves/' + file, 'utf8'));
      const before = structuredClone(raw),
        save = parseSave(raw);
      expect(raw).toEqual(before);
      expect(save.version).toBe(SAVE_VERSION);
      expect(save.state.life).toEqual(newLife());
      expect(save.state.journal).toEqual(raw.state.journal);
      if (raw.version === 5) expect(save.state.campaign).toEqual(raw.state.campaign);
    }
  });
  it('rejects unknown, contradictory, premature and forged earned records', () => {
    const save = makeSave(district());
    const edits: ((s: typeof save) => void)[] = [
      (s) => {
        s.state.life.thread.stage = 'identified';
      },
      (s) => {
        s.state.life.thread.clues = ['water'];
      },
      (s) => {
        s.state.life.thread.ending = 'route';
      },
      (s) => {
        s.state.life.thread.clues = ['water', 'water'];
      },
      (s) => {
        s.state.life.bench.stage = 'complete';
      },
      (s) => {
        s.state.life.bench.method = 'brace';
      },
      (s) => {
        s.state.life.bench.cleared = true;
      },
      (s) => {
        s.state.campaign.carrying = 'sewing-pouch';
      },
      (s) => {
        s.state.campaign.carrying = 'lashing-cord';
      },
      (s) => {
        s.state.journal.push('thread-invitation');
      },
    ];
    for (const edit of edits) {
      const raw = structuredClone(save);
      edit(raw);
      expect(() => parseSave(raw)).toThrow();
    }
    const material = makeSave(action(plan('lashing'), 'life-take-lashing'));
    material.state.campaign.carrying = 'wood-brace';
    expect(() => parseSave(material)).toThrow(/bench progress/);
    const pouch = makeSave(action(identify(), 'life-take-pouch'));
    pouch.state.life.thread.stage = 'returned';
    expect(() => parseSave(pouch)).toThrow(/investigation/);
    const missing = makeSave(identify());
    missing.state.journal = missing.state.journal.filter((id) => id !== 'thread-clue-water');
    expect(() => parseSave(missing)).toThrow(/journal/);
  });
  it('round-trips every reachable combination of the two new story states', () => {
    const queue = [district()],
      visited = new Set<string>();
    while (queue.length) {
      const s = queue.shift()!;
      const key = JSON.stringify([s.life, s.campaign.carrying]);
      if (visited.has(key)) continue;
      visited.add(key);
      expect(makeSave(s).state).toEqual(s);
      expect(lifeJournalIds(s.life).every((id) => Boolean(lifeJournal[id]))).toBe(true);
      for (const a of lifeActions)
        if (actionAllowed(at(s, a.target), a.id)) queue.push(action(s, a.id));
    }
    expect(visited.size).toBeGreaterThan(100);
    expect(visited.size).toBeLessThan(2000);
  });
});

describe('world and journal continuity', () => {
  it('gives every clue, source and bench a reachable approach and keeps the bench footprint', () => {
    expect(obstacles).toContainEqual(BENCH_FOOTPRINT);
    for (const [region, places] of Object.entries(lifePlaces)) {
      const s = { ...district(), region: region as GameState['region'] },
        layout = campaignLayout(region);
      const grid = layout
        ? new WalkGrid(layoutObstacles(s), layout.terrain, layout.bounds.min, layout.bounds.max)
        : new WalkGrid(obstacles, isLand);
      const start = region === 'capernaum' ? { x: -1, z: -3 } : { x: 0, z: -5 };
      for (const p of places) {
        const path = approachPath(grid, start, p);
        expect(path.length, p.id).toBeGreaterThan(0);
        expect(distance(path.at(-1)!, p), p.id).toBeLessThan(2.8);
      }
    }
  });
  it('loads explicit regional inventories and includes every local life asset', () => {
    expect(explorationAssets('gathering-house')).not.toContain('oven');
    expect(explorationAssets('gathering-house')).not.toContain('handcart');
    // The original 20-model allowance plus four small shelf/storage furnishings.
    expect(explorationAssets('gathering-house').length).toBeLessThanOrEqual(24);
    expect(explorationAssets('bakehouse')).toContain('mending_cloth');
    expect(explorationAssets('capernaum')).toContain('bench_lashed');
  });
  it('keeps evidence, references and reachable directories separately accessible', () => {
    let s = identify();
    s = step(step(step(s, 'life-take-pouch'), 'life-return-pouch'), 'life-ending-route');
    expect(threadEvidence(s)).toContain('two short stitches');
    expect(memoryEntries(s, 'belonging')).toContain('thread-ending-route');
    expect(memoryEntries(s, 'belonging')).not.toContain('roof-invitation');
    expect(memoryEntries(s, 'main')).toContain('Luke 5');
    expect(journalPeople(s)).toContain('Her sewing pouch is back at her side');
    expect(journalPeople(returnedShore())).not.toContain('Find Jesus');
    expect(journalPeople(returnedShore())).not.toContain('Find Simon');
    // Each who has gone on reads as themselves, not as the fishermen together.
    expect(journalPeople(returnedShore())).toContain(
      'Jesus has gone on, and the fishermen with him.',
    );
    expect(journalPeople(returnedShore())).toContain('Simon has left the boats to follow Jesus.');
    // Only Simon talks with the traveler; Jesus, James and John are never given invented words.
    const people = journalPeople(returnedShore());
    const note = (name: string) => people.split(`<h3>${name}</h3>`)[1]!.split('</article>')[0]!;
    expect(note('Simon')).toContain('Traveler conversations are dramatized.');
    for (const name of ['Jesus', 'James', 'John']) {
      if (!people.includes(`<h3>${name}</h3>`)) continue;
      expect(note(name)).toContain('never invented words');
      expect(note(name)).not.toContain('dramatized');
    }
    expect(people).toContain('<h3>Jesus</h3>');
    // Every card reads alike: who they are, where they come from, then what is remembered.
    const ruth = journalPeople(s).split('<h3>Ruth</h3>')[1]!.split('</article>')[0]!;
    expect(ruth.indexOf('Original fictional neighbor.')).toBeLessThan(
      ruth.indexOf('Her sewing pouch is back at her side'),
    );
    expect(journalPlaces(s)).toContain('data-value="hannah"');
    const oldPosition = { ...s.campaign.walk.position };
    lifePresentation(s);
    expect(s.campaign.walk.position).toEqual(oldPosition);
  });
});

// The cord basket said "Borrow it if you chose that method" with no method chosen yet, and
// went on saying it, and asking for the method to be chosen, once the brace was chosen.
describe('the repair materials at the landing', () => {
  const places = { lashing: 'cord-basket', brace: 'brace-shelf' } as const;
  const said = (id: string, s: GameState) => contextView(id, at(s, id))?.body ?? '';
  it('ask for a method to be chosen before either is borrowed', () => {
    const planning = step(district(), 'life-bench-inspect');
    for (const id of Object.values(places)) {
      expect(said(id, planning), id).toContain('Choose');
      expect(said(id, planning), id).not.toMatch(/Borrow it|if you chose/);
    }
  });
  it('offer the chosen material, and say the other is not needed', () => {
    for (const method of ['lashing', 'brace'] as const) {
      const other = method === 'lashing' ? 'brace' : 'lashing';
      let s = plan(method);
      expect(said(places[method], s), method).toContain('Borrow it');
      expect(said(places[other], s), method).toContain('not needed');
      expect(said(places[other], s), method).not.toMatch(/Borrow|Choose/);
      for (const id of ['life-clear-bench', 'life-take-' + method, 'life-fit-' + method])
        s = step(s, id);
      expect(said(places[other], s), method).toContain('unused');
      expect(said(places[other], s), method).not.toMatch(/Borrow|Choose/);
    }
  });
});
