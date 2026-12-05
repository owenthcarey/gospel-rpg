import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const model = modelVertices('reed_bank');
const green = (v: (typeof model)[number]) => v.color[1] > v.color[0] && v.color[1] > v.color[2];

/**
 * The reed bank stood at the reed landing and the cove as a pale faceted mound with a dozen
 * stems in it, which read from the game camera as a stone with sticks stuck in it. It is a
 * bed of live reeds now, rebuilt by the shore kit in place of the lake kit's model.
 */
describe('A reed bank is a bed of live reeds at the water’s edge', () => {
  it('stands on dark wet mud, not pale stone', () => {
    const ground = model.filter((v) => v.y < 0.12 && !green(v));
    expect(ground.length).toBeGreaterThan(20);
    for (const v of ground) expect(Math.max(...v.color), JSON.stringify(v)).toBeLessThan(0.3);
  });

  it('is a dense clump of green stems taller than a person’s waist, within its old footprint', () => {
    const tops = model.filter((v) => v.y > 1.1 && green(v));
    // Thirty stems end above a meter, most of them well above.
    expect(tops.length).toBeGreaterThan(40);
    expect(Math.max(...model.map((v) => v.y))).toBeGreaterThan(1.6);
    expect(Math.max(...model.map((v) => v.y))).toBeLessThan(2);
    // Mostly green, with the cattails' brown among it.
    expect(model.filter(green).length / model.length).toBeGreaterThan(0.5);
    const brown = model.filter((v) => v.y > 0.4 && v.color[0] > v.color[1] * 1.4);
    expect(brown.length).toBeGreaterThan(20);
    // What stands above the ground keeps within the first bed's footprint. Only the mud's
    // skirt reaches past it, widening as it runs down into the bank, so a shore that falls to
    // the water shows a slope of mud and not a wall; a pick never finds it under the ground.
    for (const v of model.filter((v) => v.y > -0.1)) {
      expect(Math.abs(v.x)).toBeLessThan(1.8);
      expect(Math.abs(v.z)).toBeLessThan(1.05);
    }
    for (const v of model.filter((v) => Math.abs(v.x) >= 1.8 || Math.abs(v.z) >= 1.05))
      expect(v.y).toBeLessThan(-0.2);
  });
});

const headland = modelVertices('cove_headland');
const grey = (v: (typeof headland)[number]) =>
  Math.max(...v.color) - Math.min(...v.color) < 0.05 && !green(v);

/**
 * The cove's headland was five faceted spheres in a row with a flat green cap on each, which
 * read as crystals. It is a spine of tumbled basalt now, with scrub in its hollows.
 */
describe('The headland is a spine of tumbled rock with scrub in it', () => {
  it('keeps within the first headland’s reach, so its placements stand as they were', () => {
    for (const v of headland) {
      expect(Math.abs(v.x), JSON.stringify(v)).toBeLessThan(1.45);
      expect(Math.abs(v.z), JSON.stringify(v)).toBeLessThan(3.7);
      expect(v.y).toBeLessThan(1.7);
    }
    // It is long and low, a crag standing up out of its middle.
    const xs = headland.map((v) => v.x),
      zs = headland.map((v) => v.z);
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(6.5);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(2.8);
    const crag = headland.filter((v) => v.y > 1.4);
    expect(crag.length).toBeGreaterThan(3);
    // In the middle third of it.
    for (const v of crag) expect(Math.abs(v.z)).toBeLessThan(1.8);
  });

  it('is mostly grey stone, with green only in small clumps', () => {
    expect(headland.filter(grey).length / headland.length).toBeGreaterThan(0.5);
    const scrub = headland.filter(green);
    expect(scrub.length).toBeGreaterThan(30);
    // Counted by corners, which a small faceted lump has as many of as a big block: the stone
    // still outnumbers the scrub.
    expect(headland.filter(grey).length).toBeGreaterThan(scrub.length * 1.3);
  });
});

const split = modelVertices('split_rock');

/**
 * The split rock's two pale faces were bare twenty-face spheres in linen and sandstone, which
 * read as a pair of crystals standing on the island. They are worn limestone stones now, in
 * the same places and with the same gap (`reed-rock-navigation.test.ts` holds its shape).
 */
describe('The split rock is two worn pale stones, not crystals', () => {
  const stone = split.filter((v) => v.y > 0.3);

  it('stays pale against the dark headland the clue sets it by', () => {
    const lightness = (vs: typeof split) =>
      vs.reduce((sum, v) => sum + (v.color[0] + v.color[1] + v.color[2]) / 3, 0) / vs.length;
    expect(lightness(stone)).toBeGreaterThan(0.45);
    expect(lightness(stone)).toBeGreaterThan(lightness(headland.filter(grey)) * 1.5);
    // In a few shades, not one flat colour.
    expect(
      new Set(
        stone.map((v) =>
          v.color
            .slice(0, 3)
            .map((c) => c.toFixed(2))
            .join(),
        ),
      ).size,
    ).toBeGreaterThan(10);
  });

  it('is broken off across each top rather than coming to a point', () => {
    for (const side of [-1, 1]) {
      const shard = stone.filter((v) => Math.sign(v.x) === side);
      const top = Math.max(...shard.map((v) => v.y));
      // A worn top has a face across it; a crystal's point is one corner.
      const crown = new Set(
        shard.filter((v) => v.y > top - 0.08).map((v) => `${v.x.toFixed(2)},${v.z.toFixed(2)}`),
      );
      expect(crown.size, `side ${side}`).toBeGreaterThanOrEqual(3);
    }
  });
});

const field = modelVertices('rock');

describe('The field stone is a bedded block, not a gem', () => {
  it('keeps the first stone’s footprint and height', () => {
    for (const v of field) {
      expect(Math.abs(v.x)).toBeLessThan(0.7);
      expect(Math.abs(v.z)).toBeLessThan(0.6);
    }
    const top = Math.max(...field.map((v) => v.y));
    expect(top).toBeGreaterThan(0.45);
    expect(top).toBeLessThan(0.7);
  });

  it('is sandstone in several shades with a basalt stone at its foot', () => {
    const sand = field.filter((v) => v.color[0] > v.color[2] * 1.3);
    expect(sand.length).toBeGreaterThan(field.length / 2);
    const shades = new Set(
      sand.map((v) =>
        v.color
          .slice(0, 3)
          .map((c) => c.toFixed(2))
          .join(),
      ),
    );
    expect(shades.size).toBeGreaterThan(3);
    expect(field.some((v) => v.color[0] < 0.35 && v.color[0] <= v.color[2] * 1.15)).toBe(true);
  });

  it('has an uneven outline and a low crown rather than a point', () => {
    // A twenty-face sphere has five corners round its shoulder; this has seven, unevenly set.
    const big = field.filter((v) => v.y > 0.3);
    const corners = new Set(big.map((v) => `${v.x.toFixed(2)},${v.z.toFixed(2)}`));
    expect(corners.size).toBeGreaterThanOrEqual(8);
    const top = Math.max(...big.map((v) => v.y));
    const shoulder = big.filter((v) => v.y < top - 0.001);
    expect(top - Math.max(...shoulder.map((v) => v.y))).toBeLessThan(0.15);
  });
});

it('the shore kit builds all five, after the lake kit and the trees, so its exports ship', () => {
  const build = readFileSync('tools/build_assets.py', 'utf8');
  expect(build).toMatch(
    /'--shore': \['reed_bank', 'cove_headland', 'split_rock', 'rock', 'stone_seat'\]/,
  );
  const order = build.match(/for recipe in \[([^\]]*)\]/)![1]!;
  // The lake kit is part of the main kit, which runs before every recipe in this list; the
  // first rock is the vegetation recipe's, which must run before this one.
  expect(order).toContain("'shore.py'");
  expect(order.indexOf("'vegetation.py'")).toBeGreaterThan(-1);
  expect(order.indexOf("'vegetation.py'")).toBeLessThan(order.indexOf("'shore.py'"));
  const recipe = readFileSync('tools/blender/shore.py', 'utf8');
  expect(recipe).toMatch(/^def reed_bank\(\):/m);
  expect(recipe).toMatch(/^def cove_headland\(\):/m);
  expect(recipe).toMatch(/^def split_rock\(\):/m);
  expect(recipe).toMatch(/^def field_rock\(\):/m);
  expect(recipe).toMatch(/^def stone_seat\(\):/m);
  expect(readFileSync('tools/blender/crops.py', 'utf8')).not.toMatch(/def reed_bank/);
});
