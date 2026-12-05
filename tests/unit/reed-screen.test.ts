import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

type Vertex = ReturnType<typeof modelVertices>[number];
const screen = modelVertices('reed_screen');
const tone = (v: Vertex) => v.color.slice(0, 3) as [number, number, number];
// Cut reed is a dry green-gold; the teal band and the ochre knots mark the face to the seat.
const reed = screen.filter((v) => {
  const [r, g, b] = tone(v);
  return g >= r * 0.85 && b < g * 0.6 && g > 0.3;
});
const teal = screen.filter((v) => {
  const [r, g, b] = tone(v);
  return b > r * 1.5 && g > r * 1.5;
});
const ochre = screen.filter((v) => {
  const [r, g, b] = tone(v);
  return r > g * 1.4 && b < r * 0.35;
});

/**
 * The reed screen was fifteen square slats between three posts, which read as a wooden fence.
 * It is reeds cut at the shore, set side by side and twined together in two rows of cord,
 * lashed to two poles on crossed feet. It is carried, so it stays as light as the first one.
 */
describe('The reed screen is cut reeds twined together', () => {
  it('keeps the first screen’s span, depth and height, and its weight', () => {
    for (const v of screen) {
      expect(Math.abs(v.x)).toBeLessThan(0.84);
      expect(Math.abs(v.z)).toBeLessThan(0.28);
      expect(v.y).toBeGreaterThan(-0.01);
      expect(v.y).toBeLessThan(1.66);
    }
    // Every region loads it, so it may cost no more than the first one's 21,052 bytes.
    expect(readFileSync('public/assets/models/reed_screen.glb').length).toBeLessThanOrEqual(21052);
  });

  it('stands many reeds side by side, their tops left ragged', () => {
    const tops = new Map<number, number>();
    for (const v of reed) {
      if (Math.abs(v.x) > 0.73) continue;
      const k = Math.round(v.x * 50);
      tops.set(k, Math.max(tops.get(k) ?? 0, v.y));
    }
    expect(tops.size).toBeGreaterThan(30);
    const heights = [...tops.values()];
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.08);
  });

  it('shows which face is toward the seat by its teal band and knots', () => {
    expect(teal.length).toBeGreaterThan(5);
    expect(ochre.length).toBeGreaterThan(5);
    // Game z is Blender's -y: the band and the knots are on the -z face.
    for (const v of [...teal, ...ochre]) expect(v.z).toBeLessThan(0);
    expect(Math.min(...teal.map((v) => v.y))).toBeGreaterThan(1.35);
  });

  it('is built by the crops kit', () => {
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--crops': \[[^\]]*'reed_screen'/,
    );
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def reed_screen\(\):/m);
  });
});
