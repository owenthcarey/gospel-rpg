import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseSave } from '../../src/persistence/schema';
import { destinationMarker, storyStarts } from '../../src/ui/interface';
import { objectiveTarget } from '../../src/game/quest';
import { activeInteractables } from '../../src/content/region';

const state = parseSave(
  JSON.parse(readFileSync('tests/fixtures/saves/v7-road-investigation.json', 'utf8')),
).state;

/**
 * The local map's destination list gave every person a pale round badge with a figure in it and
 * every place one with a pin, so it did not read against the map's own yellow dots, rings and
 * blue story marks beside it.
 */
describe('The local map’s destinations', () => {
  const marker = (id: string, kind: string) =>
    destinationMarker({ id, kind }, state, storyStarts(state));

  it('wear the marker each has on the map', () => {
    expect(marker('tamar', 'person')).toBe(
      '<i class="destination-marker person" aria-hidden="true"></i>',
    );
    // The story waiting at the spring channel, and the next stop ringed.
    expect(storyStarts(state).has('spring-source')).toBe(true);
    expect(marker('spring-source', 'place')).toContain('destination-marker place quest');
    const next = objectiveTarget(state);
    expect(next).not.toBe('spring-source');
    // What the traveler is looking for is ringed only once the last hint has told where it is.
    expect(marker(next, 'place')).not.toContain('target');
    const told = structuredClone(state);
    told.road.trail.hint = 3;
    expect(destinationMarker({ id: next, kind: 'place' }, told, storyStarts(told))).toContain(
      'destination-marker place target',
    );
  });

  it('are drawn in the map’s own colours, without the old badge', () => {
    const minimap = readFileSync('src/ui/minimap.css', 'utf8');
    expect(minimap).toMatch(/\.destination-marker\.person \{\s*background: #ffe435;/);
    expect(minimap).toMatch(/\.destination-marker\.quest \{\s*background: #2a58d6;/);
    expect(readFileSync('src/ui/styles.css', 'utf8')).not.toMatch(
      /\.map-destinations button > \.icon:first-child/,
    );
  });
});

/**
 * Carrying Ruth's pouch, three waiting stories first ask for it to be set back on the shore,
 * and the map marked that resting place "A story to begin" in blue, as if a story opened there.
 */
describe('A carried thing’s resting place', () => {
  const carrying = parseSave(
    JSON.parse(readFileSync('tests/fixtures/saves/v6-carrying-pouch.json', 'utf8')),
  ).state;

  it('is not marked as where a story begins', () => {
    expect(carrying.campaign.carrying).toBe('sewing-pouch');
    const starts = storyStarts(carrying);
    expect(starts.has('sewing-rest')).toBe(false);
    expect(starts.has('ezra')).toBe(true);
    expect(destinationMarker({ id: 'sewing-rest', kind: 'place' }, carrying, starts)).toBe(
      '<i class="destination-marker place" aria-hidden="true"></i>',
    );
  });
});

// With the pouch in hand, its empty resting place still asked to be compared.
describe('Ruth’s pouch’s resting place', () => {
  it('says what it is once the pouch has left it', () => {
    const carrying = parseSave(
      JSON.parse(readFileSync('tests/fixtures/saves/v6-carrying-pouch.json', 'utf8')),
    ).state;
    const rest = (s: typeof carrying) =>
      activeInteractables(s).find((p) => p.id === 'sewing-rest')!.role;
    expect(rest(carrying)).toBe('Where it rested · Set it back to free your hands');
    const returned = structuredClone(carrying);
    returned.campaign.carrying = null;
    returned.life.thread.stage = 'complete';
    expect(rest(returned)).toBe('Where it rested · Back with Ruth');
    const waiting = structuredClone(carrying);
    waiting.campaign.carrying = null;
    expect(rest(waiting)).toBe('Carry · Bring it back to Ruth');
    waiting.life.thread.stage = 'searching';
    expect(rest(waiting)).toBe('Compare · A familiar thread');
  });
});
