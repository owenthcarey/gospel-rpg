import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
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

it('the walls kit builds it, after the Capernaum kit, so its export is the one that ships', () => {
  const build = readFileSync('tools/build_assets.py', 'utf8');
  expect(build).toMatch(/'--walls': \['low_wall'\]/);
  const order = build.match(/for recipe in \[([^\]]*)\]/)![1]!;
  // The first wall is the main kit's (`neighborhood.py`), which runs before every recipe here.
  expect(order).toContain("'walls.py'");
  expect(readFileSync('tools/blender/walls.py', 'utf8')).toMatch(/^def low_wall\(\):/m);
  expect(readFileSync('package.json', 'utf8')).toContain(
    '"assets:build:walls": "python3 tools/build_assets.py --walls"',
  );
});
