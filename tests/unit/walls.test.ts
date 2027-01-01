import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { campaignLayout } from '../../src/content/campaign/layouts';
import { capernaumScenery } from '../../src/content/harbor/scenery';
import { modelVertices } from '../helpers/glb';

const wall = modelVertices('low_wall');
const shade = (v: (typeof wall)[number]) =>
  v.color
    .slice(0, 3)
    .map((c) => c.toFixed(2))
    .join();

describe('The low wall is laid stone, not a poured kerb', () => {
  it('keeps the first wall’s length, thickness and height', () => {
    for (const v of wall) {
      expect(Math.abs(v.x)).toBeLessThan(1.56);
      expect(Math.abs(v.z)).toBeLessThan(0.24);
    }
    const top = Math.max(...wall.map((v) => v.y));
    expect(top).toBeGreaterThan(0.9);
    expect(top).toBeLessThan(1.0);
  });

  it('shows dark joints between stones of several shades', () => {
    const face = wall.filter((v) => v.y > 0.05 && v.y < 0.8 && Math.abs(v.z) > 0.2);
    // The stones' faces stand proud of the core, so the joints between them show.
    const grey = face.filter((v) => Math.abs(v.color[0] - v.color[2]) < 0.06);
    expect(new Set(grey.map(shade)).size).toBeGreaterThan(3);
    const joints = wall.filter((v) => Math.max(...v.color.slice(0, 3)) < 0.18);
    expect(joints.length).toBeGreaterThan(0);
    // Each face is three courses of stones of uneven length, about six to a course.
    const corners = new Set(face.filter((v) => v.z < 0).map((v) => v.x.toFixed(2)));
    expect(corners.size).toBeGreaterThan(24);
  });

  it('has a row of coping stones on top, paler than the wall', () => {
    const coping = wall.filter((v) => v.y > 0.9);
    expect(coping.length).toBeGreaterThan(0);
    for (const v of coping) expect(v.color[0]).toBeGreaterThan(v.color[2]);
    const ends = new Set(coping.map((v) => v.x.toFixed(2)));
    expect(ends.size).toBeGreaterThanOrEqual(10);
  });
});

const stair = modelVertices('exterior_steps');

describe('The outside stair is coursed stone with worn treads', () => {
  it('stands along the big house’s side, foot to roof, and clear of the front and the window', () => {
    // It had been set into the house's front, half over a window, and ended a metre and a half
    // short of the roof that Examine says it goes up to.
    const lanes = campaignLayout('capernaum-lanes')!;
    const steps = lanes.decor.find((d) => d.asset === 'exterior_steps')!;
    const house = lanes.decor.find((d) => d.asset === 'house_large' && d.scale)!;
    expect(steps.rotation).toBe(Math.PI);
    // Turned half round, the stair's far end (-z in the model) is the world's north.
    const placed = stair.map((v) => ({ x: steps.x - v.x, y: v.y, z: steps.z - v.z }));
    const east = house.x + 2.35 * house.scale!,
      front = house.z - 2 * house.scale!,
      back = house.z + 2 * house.scale!,
      roof = 3.42 * house.scale!;
    const near = Math.min(...placed.map((v) => v.x));
    expect(near).toBeGreaterThan(east - 0.05);
    expect(near).toBeLessThan(east + 0.01);
    for (const v of placed) {
      expect(v.z).toBeGreaterThan(front);
      expect(v.z).toBeLessThan(back + 0.05);
    }
    const top = Math.max(...placed.map((v) => v.y));
    expect(Math.abs(top - roof)).toBeLessThan(0.1);
    // The high end is up at the back, and is walled there.
    for (const v of placed.filter((v) => v.y > top - 0.1)) expect(v.z).toBeGreaterThan(back - 0.5);
    expect(placed.filter((v) => v.z > back - 0.03 && v.y < top - 0.2).length).toBeGreaterThan(40);
    // The side window's opening runs from 2.35 up, between z 13 and 13.7.
    for (const v of placed.filter((v) => v.z < 13.3)) expect(v.y).toBeLessThan(2.35);
  });

  it('leaves nothing of the smaller house’s dressing about', () => {
    const lanes = campaignLayout('capernaum-lanes')!;
    const house = lanes.decor.find((d) => d.asset === 'house_large' && d.scale)!;
    const [half, deep] = [2.35 * house.scale!, 2 * house.scale!];
    // A buried run of footing stuck out past both corners of the house.
    for (const p of capernaumScenery['capernaum-lanes']!.filter((p) => p.asset === 'wall_footing'))
      expect(Math.abs(p.x - house.x) > half + 0.8 || p.z < house.z - deep).toBe(true);
    // Its mats lie in front of it, not out in the street, and none under the planter.
    const planter = capernaumScenery['capernaum-lanes']!.filter(
      (p) => p.asset === 'courtyard_planter',
    );
    for (const mat of lanes.decor.filter((d) => d.asset === 'landing_mat')) {
      expect(Math.abs(mat.x - house.x)).toBeLessThan(half - 0.3);
      for (const p of planter) expect(Math.abs(p.x - mat.x)).toBeGreaterThan(0.85);
    }
  });

  it('has a pale tread on each of its fourteen steps over dark joints and grey stones', () => {
    const pale = stair.filter((v) => v.color[0] > v.color[2] * 1.3);
    const treads = new Set(pale.map((v) => Math.round(v.y / 0.32)));
    expect(treads.size).toBe(14);
    expect(stair.some((v) => Math.max(...v.color.slice(0, 3)) < 0.18)).toBe(true);
    const grey = stair.filter((v) => Math.abs(v.color[0] - v.color[2]) < 0.06 && v.color[0] > 0.18);
    expect(new Set(grey.map(shade)).size).toBeGreaterThan(2);
    // Coursed a step high up each side: many stones, not a block to each.
    const side = new Set(
      grey.filter((v) => v.x > 0.7).map((v) => `${v.z.toFixed(2)},${v.y.toFixed(2)}`),
    );
    expect(side.size).toBeGreaterThan(60);
  });
});

it('the walls kit builds both, after the Capernaum kit, so its exports are the ones that ship', () => {
  const build = readFileSync('tools/build_assets.py', 'utf8');
  expect(build).toMatch(/'--walls': \['low_wall', 'exterior_steps'/);
  const order = build.match(/for recipe in \[([^\]]*)\]/)![1]!;
  // The first wall is the main kit's (`neighborhood.py`), which runs before every recipe here.
  expect(order).toContain("'walls.py'");
  const recipe = readFileSync('tools/blender/walls.py', 'utf8');
  expect(recipe).toMatch(/^def low_wall\(\):/m);
  expect(recipe).toMatch(/^def exterior_steps\(\):/m);
  expect(readFileSync('package.json', 'utf8')).toContain(
    '"assets:build:walls": "python3 tools/build_assets.py --walls"',
  );
});

const quay = modelVertices('quay_stones');

describe('The landing is paved with flagstones, not tiled', () => {
  it('keeps the first cell’s square and stands no higher', () => {
    for (const v of quay) {
      expect(Math.abs(v.x)).toBeLessThanOrEqual(0.531);
      expect(Math.abs(v.z)).toBeLessThanOrEqual(0.531);
      expect(v.y).toBeGreaterThan(-0.01);
      expect(v.y).toBeLessThan(0.1);
    }
  });

  it('lays seven stones of uneven outline and several shades over dark joints', () => {
    const tops = quay.filter((v) => v.y > 0.075);
    // A stone's top is its own flat face: corners at one height within a few millimetres.
    const stones = new Set(
      tops.map((v) =>
        v.color
          .slice(0, 3)
          .map((c) => c.toFixed(2))
          .join(),
      ),
    );
    expect(stones.size).toBeGreaterThanOrEqual(3);
    // The four boxes of the first cell had their corners on four lines each way; these do not.
    expect(new Set(tops.map((v) => v.x.toFixed(2))).size).toBeGreaterThan(12);
    expect(quay.some((v) => Math.max(...v.color.slice(0, 3)) < 0.18)).toBe(true);
  });

  it('is built by the walls kit, and each landing cell is turned its own way', () => {
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--walls': \[[^\]]*'quay_stones'/,
    );
    expect(readFileSync('src/scene/harbor.ts', 'utf8')).toMatch(/m\.root\.rotation\.y = /);
  });
});

const opened = modelVertices('roof_opening');
const panel = modelVertices('roof_panel');

describe('The roof is mud over brushwood and beams, as the friends dug through it', () => {
  it('keeps the first roof’s square, thickness and opening', () => {
    for (const roof of [opened, panel])
      for (const v of roof) {
        // The beams' ends stand out a little past the walls, as a flat roof's do.
        expect(Math.abs(v.x)).toBeLessThanOrEqual(3.01);
        expect(Math.abs(v.z)).toBeLessThan(3.3);
        expect(v.y).toBeGreaterThan(-0.26);
        expect(v.y).toBeLessThan(0.45);
      }
    // Nothing of the roof's top lies inside the opening, which keeps the first one's size.
    const top = opened.filter((v) => v.y > 0.08 && v.y < 0.12);
    expect(top.some((v) => Math.abs(v.x) < 0.85 && Math.abs(v.z) < 1.05)).toBe(false);
    expect(panel.some((v) => v.y > 0.08 && Math.abs(v.x) < 0.3 && Math.abs(v.z) < 0.3)).toBe(true);
  });

  it('is mud in patched shades on top, with the beams’ ends showing past the walls', () => {
    const top = opened.filter((v) => v.y > 0.08 && v.y < 0.12);
    expect(new Set(top.map((v) => v.color[0].toFixed(2))).size).toBeGreaterThanOrEqual(3);
    const ends = opened.filter((v) => Math.abs(v.z) > 3.1);
    expect(new Set(ends.map((v) => Math.round(v.x * 2))).size).toBeGreaterThanOrEqual(6);
  });

  it('heaps what was dug out beside the opening', () => {
    expect(opened.some((v) => v.y > 0.3)).toBe(true);
    expect(panel.some((v) => v.y > 0.15)).toBe(false);
  });
});
