import { describe, expect, it } from 'vitest';
import { CREATURE_ASSETS, isCreatureAsset } from '../../src/content/assets';
import { campaignLayout, layoutObstacles } from '../../src/content/campaign/layouts';
import { explorationAssets } from '../../src/content/inventories';
import { isLand, obstacles } from '../../src/content/region';
import { sceneryExamine } from '../../src/content/scenery-examine';
import {
  CREATURE_KINDS,
  CREATURE_TOUCH,
  regionWildlife,
  waters,
  wildlife,
  wildlifeAssets,
  type CreaturePlacement,
} from '../../src/content/wildlife';
import type { ExplorationRegion } from '../../src/game/campaign/types';
import { WalkGrid } from '../../src/game/pathfinding';
import { newGame, type Point } from '../../src/game/types';
import {
  clearWalk,
  creatureSeed,
  keepApart,
  newCreature,
  nextRandom,
  stepAside,
  stepCreature,
  type CreatureState,
  type CreatureTraits,
} from '../../src/game/wildlife';

const open = () => true;
const traits = (over: Partial<CreatureTraits> = {}): CreatureTraits => ({
  home: { x: 0, z: 0 },
  roam: 3,
  speed: 0.7,
  shy: 0.9,
  appetite: 0.5,
  grazeTime: 4,
  ...over,
});
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
function run(
  state: CreatureState,
  t: CreatureTraits,
  seconds: number,
  walkable: (p: Point) => boolean = open,
  traveler?: Point,
  each?: (s: CreatureState, before: CreatureState) => void,
): CreatureState {
  for (let i = 0; i < seconds * 30; i++) {
    const before = state;
    state = stepCreature(state, t, 1 / 30, walkable, traveler);
    each?.(state, before);
  }
  return state;
}
function grid(region: ExplorationRegion): WalkGrid {
  const state = { ...newGame(), region };
  const layout = campaignLayout(region);
  return layout
    ? new WalkGrid(layoutObstacles(state), layout.terrain, layout.bounds.min, layout.bounds.max)
    : new WalkGrid(obstacles, isLand);
}
const kindTraits = (p: CreaturePlacement): CreatureTraits => ({
  home: { x: p.x, z: p.z },
  roam: p.roam,
  speed: CREATURE_KINDS[p.asset].speed,
  shy: CREATURE_KINDS[p.asset].shy,
  appetite: CREATURE_KINDS[p.asset].appetite,
  grazeTime: 4,
});

describe('how an animal spends its morning', () => {
  it('is the same on every visit', () => {
    const t = traits();
    const first = run(newCreature('goat-1', t), t, 90);
    const second = run(newCreature('goat-1', t), t, 90);
    expect(second).toEqual(first);
    expect(run(newCreature('goat-2', t), t, 90)).not.toEqual(first);
    expect(creatureSeed('goat-1')).not.toBe(creatureSeed('goat-2'));
    const roll = nextRandom(7);
    expect(roll.value).toBeGreaterThanOrEqual(0);
    expect(roll.value).toBeLessThan(1);
    expect(nextRandom(7)).toEqual(roll);
  });
  it('stands, grazes and ambles, and never strays past its ground', () => {
    const t = traits();
    const moods = new Set<string>();
    let furthest = 0;
    run(newCreature('sheep-1', t), t, 600, open, undefined, (s) => {
      moods.add(s.mood);
      furthest = Math.max(furthest, far(s, t.home));
    });
    expect([...moods].sort()).toEqual(['graze', 'idle', 'walk']);
    expect(furthest).toBeGreaterThan(1);
    expect(furthest).toBeLessThanOrEqual(t.roam + 1e-6);
  });
  it('turns toward where it is going and never moves faster than its pace', () => {
    const t = traits();
    run(newCreature('goat-3', t), t, 300, open, undefined, (s, before) => {
      const moved = far(s, before);
      expect(moved).toBeLessThanOrEqual(t.speed / 30 + 1e-9);
      if (moved > 1e-6 && s.target && far(s, s.target) > 0.2) {
        const along = Math.atan2(s.x - before.x, s.z - before.z);
        // Movement is scaled by how squarely the animal faces its way, so it never backs up.
        expect(Math.cos(along - s.heading)).toBeGreaterThan(0);
      }
    });
  });
  it('holds a tethered animal to its place, grazing and resting only', () => {
    const t = traits({ roam: 0, shy: 0 });
    const moods = new Set<string>();
    const end = run(newCreature('donkey-1', t), t, 300, open, { x: 0, z: 0 }, (s) =>
      moods.add(s.mood),
    );
    expect({ x: end.x, z: end.z }).toEqual(t.home);
    expect(moods.has('walk')).toBe(false);
    expect(moods.has('graze')).toBe(true);
  });
  it('steps out of the traveler’s way at a hurry, then settles', () => {
    const t = traits();
    const start = { ...newCreature('hen-1', t), time: 60 };
    const traveler = { x: 0.2, z: 0 };
    const startled = stepCreature(start, t, 1 / 30, open, traveler);
    expect(startled.mood).toBe('walk');
    expect(startled.startled).toBe(true);
    expect(far(startled.target!, traveler)).toBeGreaterThan(t.shy);
    let fastest = 0;
    const end = run(startled, t, 6, open, traveler, (s, before) => {
      fastest = Math.max(fastest, far(s, before) * 30);
    });
    expect(fastest).toBeGreaterThan(t.speed * 1.5);
    expect(far(end, traveler)).toBeGreaterThan(t.shy);
    expect(end.startled).toBe(false);
  });
  it('stays put when there is nowhere to go, rather than walk through a wall', () => {
    const t = traits();
    const pen = (p: Point) => Math.abs(p.x) < 0.3 && Math.abs(p.z) < 0.3;
    const end = run(newCreature('goat-4', t), t, 120, pen, { x: 0.1, z: 0 }, (s) =>
      expect(pen(s)).toBe(true),
    );
    expect(far(end, t.home)).toBeLessThan(0.45);
    expect(clearWalk({ x: 0, z: 0 }, { x: 2, z: 0 }, pen)).toBe(false);
    expect(clearWalk({ x: 0, z: 0 }, { x: 0.2, z: 0.1 }, pen)).toBe(true);
  });
  it('stops where it stands when the ground changes under a walk', () => {
    const t = traits();
    let walking = newCreature('sheep-2', t);
    for (let i = 0; i < 3000 && walking.mood !== 'walk'; i++)
      walking = stepCreature(walking, t, 1 / 30, open);
    expect(walking.mood).toBe('walk');
    const blocked = run(walking, t, 1, () => false);
    expect(blocked.mood).not.toBe('walk');
    expect(far(blocked, walking)).toBeLessThan(0.05);
  });
  it('keeps out of a neighbour, yet can always step away from one', () => {
    let here = { x: 0, z: 0 };
    const neighbour = { x: 1, z: 0, gap: 0.8 };
    const free = keepApart(
      open,
      () => here,
      () => [neighbour],
    );
    expect(free({ x: 0.5, z: 0 })).toBe(false);
    expect(free({ x: 0.1, z: 0 })).toBe(true);
    expect(free({ x: 1, z: 1.2 })).toBe(true);
    // Already too close: toward is closed, away is open.
    here = { x: 0.6, z: 0 };
    expect(free({ x: 0.7, z: 0 })).toBe(false);
    expect(free({ x: 0.5, z: 0 })).toBe(true);
    expect(
      keepApart(
        () => false,
        () => here,
        () => [],
      )({ x: 5, z: 5 }),
    ).toBe(false);
    // Two that share ground never end a long morning on top of each other.
    const t = traits({ roam: 1.6 });
    const pair = [newCreature('pair-1', t), newCreature('pair-2', t, { x: 0.9, z: 0 })];
    const rules = pair.map((_, i) =>
      keepApart(
        open,
        () => pair[i]!,
        () => [{ ...pair[1 - i]!, gap: 0.7 }],
      ),
    );
    let closest = Infinity;
    let moved = 0;
    for (let frame = 0; frame < 600 * 30; frame++)
      for (const i of [0, 1]) {
        const before = pair[i]!;
        pair[i] = stepCreature(before, t, 1 / 30, rules[i]!);
        moved += far(pair[i]!, before);
        closest = Math.min(closest, far(pair[0]!, pair[1]!));
      }
    expect(closest).toBeGreaterThan(0.6);
    expect(moved).toBeGreaterThan(20);
  });
  it('ignores a frame with no time in it', () => {
    const t = traits();
    const state = newCreature('hen-2', t);
    expect(stepCreature(state, t, 0, open)).toBe(state);
    expect(stepCreature(state, t, Number.NaN, open)).toBe(state);
  });
});

describe('where the animals are', () => {
  const regions = Object.keys(wildlife) as ExplorationRegion[];
  it('keeps interiors and open water empty, and every name its own', () => {
    for (const region of ['gathering-house', 'bakehouse', 'galilee-water'] as const) {
      expect(regionWildlife(region)).toEqual([]);
      expect(explorationAssets(region).some(isCreatureAsset)).toBe(false);
    }
    const ids = regions.flatMap((region) => regionWildlife(region).map((c) => c.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(regions.length).toBeGreaterThanOrEqual(7);
  });
  it.each(regions)('%s loads exactly the kinds it shows', (region) => {
    const shown = new Set(regionWildlife(region).map((c) => c.asset));
    expect(new Set(wildlifeAssets(region))).toEqual(shown);
    expect(explorationAssets(region).filter(isCreatureAsset).sort()).toEqual([...shown].sort());
    // The blob-shadow pool is shared with people and props; swimmers cast none.
    const shadows = regionWildlife(region).filter((c) => !CREATURE_KINDS[c.asset].swims);
    expect(shadows.length).toBeLessThanOrEqual(12);
  });
  /** Open ground for a walker; open water for a swimmer. */
  const footing = (region: ExplorationRegion) => {
    const walk = grid(region);
    return (c: CreaturePlacement) =>
      CREATURE_KINDS[c.asset].swims ? waters[region]!.open : (p: Point) => walk.walkable(p);
  };
  it.each(regions)('%s starts every animal on open ground or water with room to turn', (region) => {
    const under = footing(region);
    for (const c of regionWildlife(region)) {
      const open = under(c);
      expect(open(c), c.id).toBe(true);
      for (const [dx, dz] of [
        [0.5, 0],
        [-0.5, 0],
        [0, 0.5],
        [0, -0.5],
      ] as const)
        expect(open({ x: c.x + dx, z: c.z + dz }), c.id).toBe(true);
      if (c.scale !== undefined) {
        expect(c.scale).toBeGreaterThan(0.4);
        expect(c.scale).toBeLessThan(1);
      }
      for (const other of regionWildlife(region))
        if (other !== c) expect(far(c, other), c.id + '/' + other.id).toBeGreaterThan(0.6);
    }
  });
  it.each(regions)('%s animals keep to their ground or water through ten minutes', (region) => {
    const under = footing(region);
    const land = grid(region);
    for (const c of regionWildlife(region)) {
      const t = kindTraits(c);
      const open = under(c);
      const swims = CREATURE_KINDS[c.asset].swims;
      let wandered = 0;
      run(newCreature(c.id, t), t, 600, open, undefined, (s) => {
        if (!open(s)) throw new Error(`${c.id} left its place at ${s.x},${s.z}`);
        // No duck ever comes ashore, and no walker wades.
        if (swims && land.walkable(s)) throw new Error(`${c.id} came ashore at ${s.x},${s.z}`);
        wandered = Math.max(wandered, far(s, t.home));
      });
      expect(wandered, c.id).toBeLessThanOrEqual(c.roam + 1e-6);
      // A roaming animal that can never find a clear way is a bad placement.
      if (c.roam > 0) expect(wandered, c.id).toBeGreaterThan(0.6);
    }
  });
  it('keeps ducks to regions with water, clear of the land', () => {
    for (const region of regions) {
      const ducks = regionWildlife(region).filter((c) => CREATURE_KINDS[c.asset].swims);
      if (!waters[region]) expect(ducks, region).toEqual([]);
      else {
        const land = grid(region);
        for (let x = -24; x <= 24; x += 0.5)
          for (let z = -24; z <= 24; z += 0.5)
            if (waters[region].open({ x, z }))
              expect(land.walkable({ x, z }), `${region} ${x},${z}`).toBe(false);
      }
    }
    expect(Object.keys(waters).sort()).toEqual(['capernaum', 'reed-landing', 'sheltered-cove']);
  });
  it('lets the traveler pet what can be reached, and only that', () => {
    for (const asset of CREATURE_ASSETS) {
      const touch = CREATURE_TOUCH[asset];
      // A duck on the water is out of reach; everything on land can be approached.
      expect(Boolean(touch), asset).toBe(!CREATURE_KINDS[asset].swims);
      if (!touch) continue;
      expect(touch.verb).toBe('Pet');
      expect(touch.text).toMatch(/^(You|The) .+\.$/);
      // An animal that flees must be one that moves and minds being crowded.
      if (touch.flees) expect(CREATURE_KINDS[asset].shy).toBeGreaterThan(0);
    }
    const t = traits();
    const hen = { ...newCreature('hen-9', t), time: 60 };
    const away = stepAside(hen, t, open, { x: 1.2, z: 0 })!;
    expect(away.mood).toBe('walk');
    expect(away.startled).toBe(true);
    expect(far(away.target!, { x: 1.2, z: 0 })).toBeGreaterThan(far(hen, { x: 1.2, z: 0 }));
    expect(stepAside(hen, t, () => false, { x: 1.2, z: 0 })).toBeUndefined();
  });
  it('gives every kind its habits and a living Examine line', () => {
    for (const asset of CREATURE_ASSETS) {
      const kind = CREATURE_KINDS[asset];
      expect(kind.speed).toBeGreaterThan(0.3);
      expect(kind.speed).toBeLessThan(1.2);
      expect(kind.stride).toBeGreaterThan(0);
      expect(kind.appetite).toBeGreaterThan(0);
      expect(kind.appetite).toBeLessThan(1);
      const line = sceneryExamine(asset);
      expect(line?.living, asset).toBe(true);
      expect(line!.text.length).toBeGreaterThan(12);
    }
  });
});
