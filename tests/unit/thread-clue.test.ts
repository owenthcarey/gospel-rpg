import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

type Vertex = ReturnType<typeof modelVertices>[number];
const clue = modelVertices('thread_clue');
const tone = (v: Vertex) => v.color.slice(0, 3) as [number, number, number];
// The pouch's deep blue: blue well above red.
const isBlue = (v: Vertex) => {
  const [r, , b] = tone(v);
  return b > r * 2;
};
const thread = clue.filter(isBlue);
const stone = clue.filter((v) => !isBlue(v));

/**
 * "A blue thread caught on the low stone beside the water point." The stone was a bevelled
 * sandstone box with a blue zigzag laid on its top. It is a low block of limestone worn round,
 * darker where it is bedded, and the thread lies across its top, is snagged over its near edge,
 * hangs down its side and trails on the ground, its end frayed, toward the camera where the
 * lanes set it.
 */
describe('The thread is caught on a low stone', () => {
  it('keeps the first stone’s height and about its reach', () => {
    for (const v of stone) {
      expect(v.y).toBeGreaterThan(-0.03);
      expect(v.y).toBeLessThanOrEqual(0.2001);
      expect(Math.abs(v.x)).toBeLessThan(0.36);
      expect(Math.abs(v.z)).toBeLessThan(0.25);
    }
    // Worn round: its top is narrower than its foot, which is darker where it is bedded.
    const top = stone.filter((v) => v.y > 0.19);
    expect(Math.max(...top.map((v) => Math.abs(v.x)))).toBeLessThan(0.25);
    const brightness = (vs: Vertex[]) =>
      vs.reduce((s, v) => s + tone(v).reduce((a, b) => a + b), 0) / vs.length;
    expect(brightness(stone.filter((v) => v.y < 0))).toBeLessThan(brightness(top));
  });

  it('lays the thread over its top and down its near side to the ground', () => {
    expect(thread.length).toBeGreaterThan(30);
    expect(Math.max(...thread.map((v) => v.y))).toBeGreaterThan(0.2);
    // Game z is Blender's -y: the near side is toward -z.
    const ground = thread.filter((v) => v.y < 0.03);
    expect(ground.length).toBeGreaterThan(5);
    for (const v of ground) expect(v.z).toBeLessThan(-0.2);
    for (const v of thread) expect(v.z).toBeLessThan(0.1);
  });

  it('is built by the crops kit', () => {
    expect(readFileSync('public/assets/models/thread_clue.glb').length).toBeLessThan(12000);
    expect(readFileSync('tools/build_assets.py', 'utf8')).toMatch(
      /'--crops': \[[^\]]*'thread_clue'/,
    );
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def thread_clue\(\):/m);
  });
});
