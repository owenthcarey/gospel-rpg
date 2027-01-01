import { describe, expect, it } from 'vitest';
import { ChatterSchedule } from '../../src/ui/chatter';
import {
  BYSTANDER_GREETINGS,
  CHATTER,
  chatterLines,
  commonGreetings,
  ownGreeting,
} from '../../src/content/chatter';
import { sceneryExaminations, TRAVELER_EXAMINE } from '../../src/content/scenery-examine';
import { wildlife } from '../../src/content/wildlife';
import { tamarRecollection } from '../../src/content/road/journal';
import { joelRecollection } from '../../src/content/lake/journal';
import { district } from '../helpers/campaign';
import { allInteractables } from '../../src/content/region';

const lines = { a: ['A one', 'A two'], b: ['B one'], c: ['C one'] };

describe('overhead chatter', () => {
  it('waits before the first remark, then speaks in turn', () => {
    const chatter = new ChatterSchedule(lines, 10_000, 3_000, 2);
    expect(chatter.tick(0, ['a'])).toEqual([]);
    const spoken = [];
    for (let t = 0; t <= 40_000; t += 250)
      spoken.push(...chatter.tick(t, ['a']).map((l) => l.text));
    expect(new Set(spoken)).toEqual(new Set(['A one', 'A two']));
  });

  it('keeps each remark up for its duration and no more', () => {
    const chatter = new ChatterSchedule(lines, 10_000, 3_000, 2);
    let start = -1;
    for (let t = 0; t <= 20_000 && start < 0; t += 50) if (chatter.tick(t, ['b']).length) start = t;
    expect(start).toBeGreaterThan(0);
    expect(chatter.tick(start + 2_900, ['b'])).toHaveLength(1);
    expect(chatter.tick(start + 3_100, ['b'])).toHaveLength(0);
  });

  it('limits how many people speak at once', () => {
    const chatter = new ChatterSchedule(lines, 1_000, 60_000, 2);
    for (let t = 0; t <= 20_000; t += 100)
      expect(chatter.tick(t, ['a', 'b', 'c']).length).toBeLessThanOrEqual(2);
  });

  it('silences people who leave range and ignores people without lines', () => {
    const chatter = new ChatterSchedule(lines, 1_000, 60_000, 3);
    let t = 0;
    while (!chatter.tick(t, ['a', 'z']).length && t < 20_000) t += 100;
    expect(chatter.tick(t, ['a', 'z']).map((l) => l.id)).toEqual(['a']);
    expect(chatter.tick(t + 100, [])).toEqual([]);
    chatter.quiet();
    expect(chatter.tick(t + 200, ['a'])).toEqual([]);
  });

  it('gives remarks only to ordinary neighbors in the world', () => {
    const people = new Set(allInteractables.filter((p) => p.kind === 'person').map((p) => p.id));
    for (const id of Object.keys(CHATTER)) expect(people.has(id), id).toBe(true);
    for (const id of ['jesus', 'simon', 'james', 'john']) expect(CHATTER[id]).toBeUndefined();
    for (const text of Object.values(CHATTER).flat()) expect(text.length).toBeLessThanOrEqual(40);
  });

  it('lets neighbors mention finished work, and only once it is finished', () => {
    const s = district();
    expect(chatterLines('hannah', s)).toEqual(CHATTER.hannah);
    s.campaign.table = { stage: 'complete', location: 'courtyard', delivered: ['bread', 'water'] };
    const lines = chatterLines('hannah', s)!;
    expect(lines.length).toBe(CHATTER.hannah!.length + 1);
    expect(lines[0]).toContain('table');
    for (const text of lines) expect(text.length).toBeLessThanOrEqual(40);
    expect(chatterLines('jesus', s)).toBeUndefined();
  });

  it('reads its lines afresh, so a remark can follow the story', () => {
    let said = ['Before'];
    const chatter = new ChatterSchedule(() => said, 1_000, 60_000, 1);
    let t = 0;
    while (!chatter.tick(t, ['a']).length && t < 20_000) t += 100;
    expect(chatter.tick(t, ['a'])[0]!.text).toBe('Before');
    said = ['After'];
    expect(chatter.tick(t, ['a'])[0]!.text).toBe('After');
  });

  it('keeps every remark about finished work as short as the rest', () => {
    const s = district();
    s.campaign.table.stage = 'complete';
    s.campaign.walk.stage = 'complete';
    s.life.thread.stage = 'complete';
    s.life.bench.stage = 'complete';
    s.harbor.stage = 'complete';
    s.galilee.shelter.stage = 'complete';
    s.road.trail.stage = 'complete';
    s.road.company.stage = 'complete';
    s.lake.trail.stage = 'complete';
    s.villageStory = 'complete';
    s.road.chapter.aftermath = ['neighbor'];
    s.lake.chapter.aftermath = ['neighbor'];
    for (const id of Object.keys(CHATTER)) {
      const lines = chatterLines(id, s)!;
      for (const text of lines) expect(text.length, text).toBeLessThanOrEqual(40);
    }
    expect(chatterLines('miriam', s)!.some((l) => l.includes('bench'))).toBe(true);
    expect(chatterLines('eliab', s)!.some((l) => l.includes('landing is clear'))).toBe(true);
    expect(chatterLines('neri', s)![0]).toBe('Good company made the road short.');
    expect(chatterLines('joel', s)![0]).toBe('You read the lake well, friend.');
    expect(chatterLines('ezra', s)![0]).toBe('You know our shore as we do now.');
    expect(chatterLines('adina', s)![0]).toBe('Stop by the well when you pass.');
    expect(chatterLines('dalia', s)![0]).toBe('Back again? Sit by the fire.');
  });
});

// Tamar wondered aloud about a fig tree and a well, neither of which she remembers, and Joel
// told the traveler to keep reeds on the left that lie to the right of the way out.
it('has Tamar wonder only about what she remembers of the resting place', () => {
  const s = district();
  const [wonder] = chatterLines('tamar', s)!;
  expect(tamarRecollection).toContain('split olive');
  expect(tamarRecollection).toContain('pale stones');
  expect(wonder).toMatch(/split olive.*pale stones/);
  expect(chatterLines('tamar', s)!.join(' ')).not.toMatch(/fig|well/i);
  s.road.trail.stage = 'exploring';
  expect(chatterLines('tamar', s)).toContain(wonder);
  // She went on wondering when the way was worked out, and when the place had been found.
  for (const stage of ['interpreted', 'arrived', 'complete'] as const) {
    s.road.trail.stage = stage;
    expect(chatterLines('tamar', s), stage).not.toContain(wonder);
    expect(chatterLines('tamar', s)!.length, stage).toBeGreaterThan(1);
  }
});
it('gives Joel no steering advice his recollection does not', () => {
  expect(CHATTER.joel!.join(' ')).not.toMatch(/\b(left|right)\b/);
  expect(CHATTER.joel).toContain('Mind the split rock at the turn.');
  expect(joelRecollection).toContain('split rock marks the turn');
});

describe('Ruth’s chatter while her pouch is lost', () => {
  it('turns from needle and thread to the search, and back once it is found', () => {
    const s = district();
    // Lost before anyone asks after it, so she never speaks of sewing first.
    expect(chatterLines('ruth', s)).toContain('Where could that pouch have gone?');
    expect(chatterLines('ruth', s)!.join()).not.toMatch(/needle|cloth is done/i);
    s.life.thread.stage = 'searching';
    const searching = chatterLines('ruth', s)!;
    expect(searching).toContain('Where could that pouch have gone?');
    expect(searching).not.toContain('Needle, thread and patience.');
    for (const text of searching) expect(text.length).toBeLessThanOrEqual(40);
    s.life.thread.stage = 'complete';
    expect(chatterLines('ruth', s)![0]).toBe('My pouch, safe and dry again.');
  });
});

// Dalia's “Mind the wet rocks.” was a word from the water tender's “Mind the wet stones.”
it('gives each neighbor remarks of their own, not a near copy of another’s', () => {
  const placements = [
    'everyday-water-tender',
    'everyday-bread-worker',
    'everyday-house-company',
    'everyday-courtyard-company',
    'life-table-neighbor-0',
    'life-table-neighbor-1',
    'life-resting-neighbor',
    'home-company-0',
    'home-company-1',
    'galilee-water-traveler',
    'galilee-resting-traveler-0',
    'galilee-resting-traveler-1',
    'cove-resting-company',
  ];
  const said: (readonly [string, string])[] = [
    ...Object.entries(CHATTER).flatMap(([who, ls]) => ls.map((l) => [who, l] as const)),
    ...Object.entries(BYSTANDER_GREETINGS).flatMap(([who, ls]) => ls.map((l) => [who, l] as const)),
    ...placements.map((p) => [p, ownGreeting(p)!] as const),
  ];
  const words = (text: string) => new Set(text.toLowerCase().match(/[a-z’']+/g));
  for (const [who, line] of said) expect(line, who).toBeTruthy();
  for (let i = 0; i < said.length; i++)
    for (let j = i + 1; j < said.length; j++) {
      const a = words(said[i]![1]),
        b = words(said[j]![1]);
      const shared = [...a].filter((word) => b.has(word)).length;
      expect(shared / (a.size + b.size - shared), `${said[i]![1]} / ${said[j]![1]}`).toBeLessThan(
        0.6,
      );
    }
});

it('gives the travelers at Leah’s resting place nothing to say of shade, whichever patch was chosen', () => {
  for (const n of [0, 1, 2])
    expect(ownGreeting('galilee-resting-traveler-' + n)).not.toMatch(/shade/i);
});

it('says nothing of an animal or a wayfarer that is untrue where they are', () => {
  // The goats keep to the road, the farm and the far shores, where no nets hang; the gulls
  // go wherever there is water; and one wayfarer sits by the fire at the cove, reached by boat.
  const nets = Object.entries(wildlife).filter(([region]) => region !== 'capernaum');
  const away = new Set(nets.flatMap(([, animals]) => animals.map((animal) => animal.asset)));
  expect(away).toContain('goat');
  expect(away).toContain('gull');
  for (const asset of away) expect(sceneryExaminations[asset]!.text, asset).not.toMatch(/nets/);
  expect(TRAVELER_EXAMINE.text).not.toMatch(/road/);
  // The same model shelters the cove's beach and the farm's olives.
  expect(sceneryExaminations.farm_shelter!.text).not.toMatch(/field|farm|beach/);
});

it('gives nobody a common greeting that is wrong where they stand', () => {
  // A neighbor in the bakehouse sent the traveler to the bakehouse for bread, and warned of goats.
  const inside = commonGreetings('villager', 'bakehouse').join(' ');
  expect(inside).not.toMatch(/at the bakehouse|goats/);
  expect(commonGreetings('villager', 'gathering-house').join(' ')).not.toMatch(/goats/);
  // The cove is reached by water, and its company sits by a fire toward evening.
  expect(commonGreetings('traveler', 'sheltered-cove').join(' ')).not.toMatch(/road|shade/);
  // Leah's open patch has a breeze and no shade.
  expect(commonGreetings('traveler', 'roadside-farm').join(' ')).not.toMatch(/shade/);
  // There is always something left to say, and nothing is lost out of doors.
  expect(commonGreetings('villager', 'capernaum-lanes')).toEqual(BYSTANDER_GREETINGS.villager);
  expect(commonGreetings('villager', 'bakehouse').length).toBeGreaterThan(2);
  expect(commonGreetings('traveler', 'sheltered-cove').length).toBeGreaterThan(2);
});
