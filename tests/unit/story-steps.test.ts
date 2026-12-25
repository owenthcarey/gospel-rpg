import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { parseSave } from '../../src/persistence/schema';
import { homeSummary } from '../../src/ui/views/connection';
import { campaignGoal } from '../../src/game/campaign/objectives';
import { campaignQuest, campaignSummary } from '../../src/ui/views/campaign';
import { questView } from '../../src/ui/views/episode';
import { icon } from '../../src/ui/icons';
import { roadSummary } from '../../src/ui/views/road';
import { STORY_TRACKS } from '../../src/game/campaign/types';
import type { Direction } from '../../src/game/galilee/types';

const saves = readdirSync('tests/fixtures/saves').map(
  (name) =>
    [
      name,
      parseSave(JSON.parse(readFileSync('tests/fixtures/saves/' + name, 'utf8'))).state,
    ] as const,
);

describe('story steps', () => {
  it('cross off only the steps behind the traveler, and every step once a story is done', () => {
    for (const [name, saved] of saves)
      for (const tracking of STORY_TRACKS) {
        const goal = campaignGoal({ ...saved, tracking });
        if (!goal) continue;
        const where = `${name} ${tracking}`;
        expect(goal.reached, where).toBeGreaterThanOrEqual(0);
        expect(goal.reached, where).toBeLessThanOrEqual(goal.steps.length);
        if (goal.done) expect(goal.reached, where).toBe(goal.steps.length);
        else expect(goal.reached, where).toBeLessThan(goal.steps.length);
      }
  });

  it('marks the road walked and the account current at the gate of Nain', () => {
    const [, saved] = saves.find(([name]) => name === 'v7-nain-checkpoint.json')!;
    const html = campaignQuest(saved)!;
    const rows = [...html.matchAll(/<li class="(\w*)">/g)].map((m) => m[1]);
    expect(rows).toEqual(['done', 'current', '']);
    expect(html).toContain('Follow the road to Nain');
    expect(html).toContain('<span class="quest-count">1 / 3</span>');
  });

  it('crosses off every step of a finished story', () => {
    let finished = 0;
    for (const [name, saved] of saves)
      for (const tracking of STORY_TRACKS) {
        const state = { ...saved, tracking };
        if (!campaignGoal(state)?.done) continue;
        finished++;
        const rows = [...campaignQuest(state)!.matchAll(/<li class="(\w*)">/g)].map((m) => m[1]);
        expect(new Set(rows), `${name} ${tracking}`).toEqual(new Set(['done']));
      }
    expect(finished).toBeGreaterThan(5);
  });

  it('lists the same steps on the journal page of each story', () => {
    const [, saved] = saves.find(([name]) => name === 'v7-nain-checkpoint.json')!;
    const page = roadSummary(saved, 'nain');
    expect([...page.matchAll(/<li class="(\w*)">/g)].map((m) => m[1])).toEqual([
      'done',
      'current',
      '',
    ]);
    const lanes = campaignSummary(saved, 'roof');
    expect(lanes).toContain('quest-steps');
    expect([...lanes.matchAll(/<li class="(\w*)">/g)].map((m) => m[1])).toEqual([
      'done',
      'done',
      'done',
    ]);
  });

  it('keeps the road to Nain crossed off after the traveler steps back out of the gate', () => {
    const [, saved] = saves.find(([name]) => name === 'v7-nain-checkpoint.json')!;
    const exploring = {
      ...saved,
      tracking: 'nain' as const,
      region: 'galilean-road' as const,
      road: { ...saved.road, chapter: { ...saved.road.chapter, stage: 'exploring' as const } },
    };
    expect(campaignGoal(exploring)!.reached).toBe(1);
    const unvisited = { ...exploring.road.visited };
    delete unvisited['nain-gate'];
    expect(
      campaignGoal({ ...exploring, road: { ...exploring.road, visited: unvisited } })!.reached,
    ).toBe(0);
  });

  it('crosses off an either-order step once both halves are done, before the next step begins', () => {
    const [, repair] = saves.find(([name]) => name === 'v6-interrupted-repair.json')!;
    expect(campaignGoal(repair)!.reached).toBe(2);
    expect(campaignQuest(repair)).toContain('<span class="quest-count">2 / 3</span>');
    // The brace set down again leaves the material still to bring.
    expect(
      campaignGoal({ ...repair, campaign: { ...repair.campaign, carrying: null } })!.reached,
    ).toBe(1);
    const searching = {
      ...repair,
      tracking: 'belonging' as const,
      campaign: { ...repair.campaign, carrying: null },
      life: {
        ...repair.life,
        thread: { stage: 'searching' as const, clues: ['water' as const], ending: null },
      },
    };
    expect(campaignGoal(searching)!.reached).toBe(1);
    const both = {
      ...searching,
      life: {
        ...searching.life,
        thread: { ...searching.life.thread, clues: ['water' as const, 'cloth' as const] },
      },
    };
    expect(campaignGoal(both)!.reached).toBe(2);
  });

  it('keeps the resting supplies current until the screen leaves the approach open', () => {
    const [, unfinished] = saves.find(([name]) => name === 'v8-resting-place-unfinished.json')!;
    const shelter = unfinished.galilee.shelter;
    const placed = (screen: Direction) =>
      campaignGoal({
        ...unfinished,
        galilee: {
          ...unfinished.galilee,
          shelter: { ...shelter, placed: ['mat', 'water', 'screen'], screen },
        },
      })!.reached;
    expect(campaignGoal(unfinished)!.reached).toBe(1);
    expect(placed(2)).toBe(1);
    expect(placed(0)).toBe(2);
  });

  it('crosses off choosing a route before the walk with Amos or Neri begins', () => {
    const [, saved] = saves.find(([name]) => name === 'v7-road-complete.json')!;
    const amos = (route: 'passage' | null) =>
      campaignGoal({
        ...saved,
        tracking: 'neighbors',
        campaign: { ...saved.campaign, walk: { ...saved.campaign.walk, stage: 'invited', route } },
      })!.reached;
    expect(amos(null)).toBe(0);
    expect(amos('passage')).toBe(1);
    const neri = (route: 'shade' | null) =>
      campaignGoal({
        ...saved,
        tracking: 'company',
        road: { ...saved.road, company: { ...saved.road.company, stage: 'invited', route } },
      })!.reached;
    expect(neri(null)).toBe(0);
    expect(neri('shade')).toBe(1);
  });

  it('names only the familiar faces still to visit on the way home', () => {
    const [, saved] = saves.find(([name]) => name === 'v10-return-visits.json')!;
    const after = (visits: typeof saved.connection.home.visits) => ({
      ...saved,
      tracking: 'home' as const,
      connection: { ...saved.connection, home: { ...saved.connection.home, visits } },
    });
    const home = (visits: Parameters<typeof after>[0]) => campaignGoal(after(visits))!.text;
    const page = (visits: Parameters<typeof after>[0]) => homeSummary(after(visits));
    expect(home({})).toBe('Visit Leah, Hannah and Miriam, in any order.');
    expect(home({ farm: 'company' })).toBe('Visit Hannah and Miriam, in any order.');
    // The journal's page names the same faces, and says nothing of visits already made.
    expect(page({ farm: 'company' })).toContain('<p>Visit Hannah and Miriam, in any order. ');
    expect(page({ farm: 'company', table: 'listening', shore: 'beginning' })).not.toContain(
      '<p>Visit ',
    );
    expect(home({ farm: 'company', shore: saved.connection.home.visits.farm })).toBe(
      'Visit Hannah.',
    );
  });
});

describe('a finished story’s card', () => {
  const card = (name: string, change = {}) =>
    questView({ ...saves.find(([file]) => file === name)![1], ...change });

  it('leads on to the chapter ahead, with its memories among the opened steps', () => {
    const roof = card('v7-beyond-capernaum.json');
    expect(roof).toContain('data-action="track-story" data-value="main">Follow Chapter III ');
    expect(roof).toContain('class="village-shortcut" data-action="journal"');
    expect(roof).toContain('data-value="memories:roof"');
    const morning = card('v3-complete-village.json', { tracking: 'village' });
    expect(morning).toContain('data-action="track-story" data-value="main">Follow Chapter I ');
    expect(morning).toContain('data-value="memories:village"');
  });

  it('leads from the last chapter to the way home it opens', () => {
    const storm = card('v9-across-the-lake-complete.json', { tracking: 'storm' });
    expect(storm).toContain('data-action="track-story" data-value="home">Take the way home ');
    expect(storm).toContain('class="village-shortcut" data-action="journal"');
    expect(storm).toContain('data-value="memories:storm"');
  });

  it('offers its memories first once the way home is walked too', () => {
    const home = card('v10-way-home-complete.json');
    expect(home).not.toMatch(/>(Follow|Take) /);
    expect(home).toContain('class="secondary-button" data-action="journal"');
  });

  it('ticks its steps with the same small mark in every story', () => {
    const tick = icon('tick');
    for (const html of [
      card('v7-beyond-capernaum.json'),
      card('v3-complete-village.json', { tracking: 'village' }),
    ])
      expect(html).toContain(`<span class="step-mark">${tick}</span>`);
  });
});
