import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelTriangles, modelVertices } from '../helpers/glb';
import { modelPieces, outside, type Piece } from '../helpers/pieces';
import { roadLayouts } from '../../src/content/road/layouts';
import { trailEvidence } from '../../src/content/road/journal';
import { gateways } from '../../src/content/campaign/places';

type Vertex = ReturnType<typeof modelVertices>[number];
const span = (vs: Vertex[], k: 'x' | 'y' | 'z') => {
  const values = vs.map((v) => v[k]);
  return [Math.min(...values), Math.max(...values)] as const;
};
const grey = (v: Vertex) => Math.max(...v.color) - Math.min(...v.color) < 0.2;

/**
 * The road's two marks, which Ezra's and Tamar's stories turn on, were bevelled boxes: two
 * pale blocks like cut sugar by the terrace and a dark one standing in a round basin at the
 * spring. They are old standing stones now, with the branch scratched on them where it was.
 */
/** A mark lies on its stone all along, a few millimeters proud, and never past its edge. */
function expectOnStone(asset: string, mark: readonly { x: number; y: number; z: number }[]): void {
  const heights = (piece: Piece) => piece.points.map((p) => p[1]);
  const stone = modelPieces(asset).reduce((tallest, piece) =>
    Math.max(...heights(piece)) > Math.max(...heights(tallest)) ? piece : tallest,
  );
  for (const v of mark) {
    const off = outside([v.x, v.y, v.z], stone);
    expect(off).toBeGreaterThan(0.001);
    expect(off).toBeLessThan(0.0075);
  }
}

describe('The terrace marker is a pair of old standing stones', () => {
  const model = modelVertices('terrace_marker');

  it('stands where the first pair stood, no taller, with only pebbles and grass beyond it', () => {
    const stone = model.filter((v) => v.y > 0.3);
    const [x0, x1] = span(stone, 'x');
    expect(x0).toBeGreaterThan(-0.52);
    expect(x1).toBeLessThan(0.52);
    for (const v of stone) expect(Math.abs(v.z)).toBeLessThan(0.23);
    expect(span(model, 'y')[1]).toBeLessThanOrEqual(0.85);
    expect(span(model, 'y')[1]).toBeGreaterThan(0.8);
    for (const v of model) {
      expect(Math.abs(v.x)).toBeLessThan(0.7);
      expect(Math.abs(v.z)).toBeLessThan(0.3);
    }
    // The taller stone is the one the mark is on, on the east until the road turns the pair about.
    const top = model.reduce((a, b) => (b.y > a.y ? b : a));
    expect(top.x).toBeGreaterThan(0);
    const short = model.filter((v) => v.x < -0.1 && v.y > 0.3);
    expect(span(short, 'y')[1]).toBeLessThan(0.7);
  });

  it('is pale weathered stone, not one flat colour, broken off across its top', () => {
    const standing = model.filter((v) => v.y > 0.3);
    const stone = standing.filter((v) => grey(v) && v.color[0] > 0.4);
    expect(stone.length / standing.length).toBeGreaterThan(0.6);
    const shades = new Set(
      stone.map((v) =>
        v.color
          .slice(0, 3)
          .map((c) => c.toFixed(2))
          .join(),
      ),
    );
    expect(shades.size).toBeGreaterThan(8);
    // The top is not level: each stone's crown is higher on one side than the other.
    const crown = model.filter((v) => v.x > 0.1 && v.y > 0.7);
    expect(span(crown, 'y')[1] - span(crown, 'y')[0]).toBeGreaterThan(0.1);
  });

  it('keeps the branch scratched dark on both faces of the taller stone, pointing the way', () => {
    const scratch = model.filter((v) => Math.max(...v.color) < 0.3 && v.y > 0.35);
    expect(scratch.length).toBeGreaterThanOrEqual(24);
    for (const face of [-1, 1]) {
      const mark = scratch.filter((v) => Math.sign(v.z) === face);
      expect(mark.length).toBeGreaterThanOrEqual(12);
      const [x0, x1] = span(mark, 'x');
      expect(x0).toBeGreaterThan(0.1);
      expect(x1).toBeLessThan(0.46);
      expectOnStone('terrace_marker', mark);
      // The stem is narrow at its tail; its two arms spread from the tip at the outer end.
      const tail = mark.filter((v) => v.x < 0.2);
      const tip = mark.filter((v) => v.x > 0.3);
      expect(span(tail, 'y')[1] - span(tail, 'y')[0]).toBeLessThan(0.06);
      expect(span(tip, 'y')[1] - span(tip, 'y')[0]).toBeGreaterThan(0.15);
    }
  });
});

describe('The spring marker is a spring in a ring of stones with a dark stone behind it', () => {
  const model = modelVertices('spring_marker');
  const water = model.filter((v) => v.color[2] > v.color[0] * 1.5 && v.color[1] > v.color[0] * 1.5);
  const dark = model.filter((v) => v.y > 0.3 && grey(v) && Math.max(...v.color) < 0.4);

  it('keeps about the first basin’s reach, and the stone its place and height', () => {
    // The first basin reached 0.72 from the middle; a rim block's corner may stand a little out.
    for (const v of model) {
      expect(Math.hypot(v.x, v.z)).toBeLessThan(0.78);
      expect(v.y).toBeLessThan(1.04);
    }
    expect(span(model, 'y')[1]).toBeGreaterThan(0.98);
    const [x0, x1] = span(dark, 'x');
    expect(x0).toBeGreaterThan(-0.3);
    expect(x1).toBeLessThan(0.3);
    const [z0, z1] = span(dark, 'z');
    expect(z0).toBeGreaterThan(-0.5);
    expect(z1).toBeLessThan(-0.15);
  });

  it('holds its water in front of the stone, on the side the road comes by', () => {
    expect(water.length).toBeGreaterThan(20);
    const middle = water.reduce((sum, v) => sum + v.z, 0) / water.length;
    expect(middle).toBeGreaterThan(0.05);
    // No more than a hand's breadth of it runs in under the stone's foot.
    for (const v of water) expect(v.z).toBeGreaterThan(-0.26);
    // Ringed by fitted stones round its front and sides.
    const rim = model.filter((v) => v.y > 0.05 && v.y < 0.3 && v.color[0] > v.color[2] * 1.3);
    const sides = new Set(rim.map((v) => Math.round(Math.atan2(v.z - 0.12, v.x) / (Math.PI / 4))));
    expect(sides.size).toBeGreaterThanOrEqual(6);
  });

  it('keeps the branch scratched pale on both faces of the dark stone', () => {
    const scratch = model.filter((v) => v.y > 0.5 && v.color[0] > 0.5);
    for (const face of [-1, 1]) {
      const centre = -0.32;
      const mark = scratch.filter((v) => Math.sign(v.z - centre) === face);
      expect(mark.length).toBeGreaterThanOrEqual(12);
      expectOnStone('spring_marker', mark);
      const tail = mark.filter((v) => v.x < -0.05);
      // The arms run back from the tip at 0.18 to about 0.05.
      const tip = mark.filter((v) => v.x > 0.03);
      expect(span(tail, 'y')[1] - span(tail, 'y')[0]).toBeLessThan(0.06);
      expect(span(tip, 'y')[1] - span(tip, 'y')[0]).toBeGreaterThan(0.18);
    }
  });
});

/**
 * The loader turns a model's x about, so the branch carved toward the west in Blender pointed
 * east in the game, away from the farm its clue sends the traveler to.
 */
describe('The branch carved on each of the road’s marks', () => {
  const road = roadLayouts['galilean-road'].decor;
  it.each(['spring_marker', 'terrace_marker'] as const)('points west on the %s', (asset) => {
    const placed = road.find((d) => d.asset === asset)!;
    const model = modelVertices(asset);
    // The mark stands apart from its stone in tone: pale on the dark one, dark on the pale.
    const mark = model.filter((v) =>
      asset === 'spring_marker'
        ? v.y > 0.5 && v.color[0] > 0.5
        : v.y > 0.35 && Math.max(...v.color) < 0.3,
    );
    const turn = placed.rotation ?? 0;
    const east = mark.map((v) => v.x * Math.cos(turn) + v.z * Math.sin(turn));
    const middle = (Math.min(...east) + Math.max(...east)) / 2;
    const reach = (side: number) => {
      const heights = mark.filter((_, i) => Math.sign(east[i]! - middle) === side).map((v) => v.y);
      return Math.max(...heights) - Math.min(...heights);
    };
    // Its two arms spread at the tip, and its tail is a single stroke.
    expect(reach(-1)).toBeGreaterThan(reach(1) * 2);
    expect(gateways.find((g) => g.id === 'to-farm')!.x).toBeLessThan(placed.x);
  });

  it('is described as pointing west', () => {
    expect(trailEvidence.spring.detail).toContain('A carved branch points west');
    expect(trailEvidence.terrace.detail).toContain('points back toward the western farm');
  });

  it('is not grown over: no lichen on the broad faces it is cut in', () => {
    for (const asset of ['spring_marker', 'terrace_marker']) {
      const lichen = modelTriangles(asset).filter((corners) =>
        corners.every(({ color: [r, g, b] }) => g > r && g > b * 1.4 && r > 0.4),
      );
      expect(lichen.length, asset).toBeGreaterThan(0);
      for (const [a, b, c] of lichen) {
        const nx = (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y),
          ny = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z),
          nz = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
        expect(Math.abs(nz) / Math.hypot(nx, ny, nz), asset).toBeLessThan(0.95);
      }
    }
  });
});

it('the marks kit builds both, after the road kit, so its exports are the ones that ship', () => {
  const build = readFileSync('tools/build_assets.py', 'utf8');
  expect(build).toMatch(/'--markers': \['terrace_marker', 'spring_marker'\]/);
  const order = build.match(/for recipe in \[([^\]]*)\]/)![1]!;
  // The road kit is part of the main kit, which runs before every recipe in this list.
  expect(order).toContain("'markers.py'");
  const recipe = readFileSync('tools/blender/markers.py', 'utf8');
  expect(recipe).toMatch(/^def terrace_marker\(\):/m);
  expect(recipe).toMatch(/^def spring_marker\(\):/m);
  expect(readFileSync('package.json', 'utf8')).toContain(
    '"assets:build:markers": "python3 tools/build_assets.py --markers"',
  );
});
