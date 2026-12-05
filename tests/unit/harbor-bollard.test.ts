import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

type Vertex = ReturnType<typeof modelVertices>[number];
const bollard = modelVertices('harbor_bollard');
const tone = (v: Vertex) => v.color.slice(0, 3) as [number, number, number];
// Basalt is a dark green-grey; the bored hole is darker still; the rope is a warm flax brown.
const hole = bollard.filter((v) => Math.max(...tone(v)) < 0.13);
const stone = bollard.filter((v) => {
  const [r, g, b] = tone(v);
  return Math.max(r, g, b) >= 0.13 && g >= r && g >= b;
});
const rope = bollard.filter((v) => {
  const [r, g, b] = tone(v);
  return r > g && g > b && r > 0.3;
});
// Seen from above, which of twelve slices of the circle round the stone a point lies in.
const slice = (v: Vertex) =>
  Math.floor(((Math.atan2(v.z, v.x) + Math.PI) / (2 * Math.PI)) * 12) % 12;

/**
 * The harbour's bollards were a post with a bar across it, which from the camera read as a
 * cross. Each is a mooring stone: a squat block of basalt with a hole bored through it, a
 * boat's line run through the hole toward the water and coiled at its foot.
 */
describe('The harbour moors its boats to pierced stones', () => {
  it('stands a squat stone no wider than a pace, with nothing across its top', () => {
    for (const v of bollard) {
      expect(v.y).toBeGreaterThan(-0.01);
      expect(v.y).toBeLessThan(0.6);
      expect(Math.hypot(v.x, v.z)).toBeLessThan(0.7);
    }
    expect(stone.length).toBeGreaterThan(50);
    expect(Math.max(...stone.map((v) => v.y))).toBeGreaterThan(0.5);
    // No bar: the stone's upper part is no wider than its foot.
    for (const v of stone.filter((v) => v.y > 0.45)) expect(Math.abs(v.x)).toBeLessThan(0.25);
  });

  it('is bored through, the hole dark on both faces', () => {
    for (const side of [-1, 1]) {
      const mouth = hole.filter((v) => Math.sign(v.x) === side && Math.abs(v.x) > 0.2);
      expect(mouth.length).toBeGreaterThan(4);
      for (const v of mouth) expect(v.y).toBeGreaterThan(0.25);
    }
  });

  it('runs a line through the hole toward the water and coils it at the stone’s foot', () => {
    // Game x is Blender's -x: the line leaves toward +x, where the harbour sets the water.
    expect(Math.max(...rope.map((v) => v.x))).toBeGreaterThan(0.55);
    expect(rope.filter((v) => Math.abs(v.x) < 0.2 && v.y > 0.3).length).toBeGreaterThan(5);
    const coil = rope.filter((v) => v.y < 0.08);
    expect(new Set(coil.map(slice)).size).toBe(12);
  });

  it('stays light, as Capernaum places two', () => {
    expect(readFileSync('public/assets/models/harbor_bollard.glb').length).toBeLessThan(19236);
  });

  it('is built by the crops kit', () => {
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--crops': \[[^\]]*'harbor_bollard'/,
    );
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def harbor_bollard\(\):/m);
  });
});
