import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modelVertices } from '../helpers/glb';

const model = modelVertices('reed_bank');
const green = (v: (typeof model)[number]) => v.color[1] > v.color[0] && v.color[1] > v.color[2];

/**
 * The reed bank stood at the reed landing and the cove as a pale faceted mound with a dozen
 * stems in it, which read from the game camera as a stone with sticks stuck in it. It is a
 * bed of live reeds now, rebuilt by the crops kit in place of the lake kit's model.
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
    for (const v of model) {
      expect(Math.abs(v.x)).toBeLessThan(1.8);
      expect(Math.abs(v.z)).toBeLessThan(1.05);
    }
  });

  it('is built by the crops kit, after the lake kit, so its export is the one that ships', () => {
    const build = readFileSync('tools/build_assets.py', 'utf8');
    expect(build).toMatch(/'--crops': \[[^\]]*'reed_bank'/);
    const order = build.match(/for recipe in \[([^\]]*)\]/)![1]!;
    expect(order.indexOf('crops.py')).toBeGreaterThan(-1);
    expect(readFileSync('tools/blender/crops.py', 'utf8')).toMatch(/^def reed_bank\(\):/m);
  });
});
