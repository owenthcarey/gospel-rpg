import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  VILLAGER_DRESSES,
  dressColors,
  villagerDress,
  villagerPart,
} from '../../src/content/villager-dress';
import { modelVertices } from '../helpers/glb';

const villager = modelVertices('villager');
const parts = villager.map((v) => villagerPart(v.color));
const heights = (part: string) => villager.filter((_, i) => parts[i] === part).map((v) => v.y);

describe('The dresses of unnamed villagers', () => {
  it('find the robe, the mantle and the hair on the model, and leave the skin and wood', () => {
    // The robe falls from the shoulders to the hem, the hair and beard are on the head, and
    // the mantle hangs between and edges the hem.
    for (const [part, low, high, least] of [
      ['robe', 0.2, 1.45, 300],
      ['hair', 1.3, 1.9, 400],
      ['mantle', 0.2, 1.7, 400],
    ] as const) {
      const ys = heights(part);
      expect(ys.length, part).toBeGreaterThan(least);
      expect(Math.min(...ys), part).toBeGreaterThan(low);
      expect(Math.max(...ys), part).toBeLessThan(high);
    }
    // Nothing below the hem, the sandals and feet, is recoloured; nor the face or hands.
    const untouched = villager.filter((_, i) => !parts[i]);
    expect(untouched.filter((v) => v.y < 0.15).length).toBeGreaterThan(100);
    expect(villager.filter((v, i) => v.y < 0.15 && parts[i]).length).toBe(0);
    expect(untouched.length).toBeGreaterThan(villager.length / 3);
  });

  it('recolour only those parts, keeping each vertex’s shading', () => {
    const display = new Float32Array(
      villager.flatMap((v) => [...v.color.map((c) => c ** (1 / 2.2)), 1]),
    );
    for (const [choice, dress] of VILLAGER_DRESSES.entries()) {
      const out = dressColors(display, 4, dress);
      for (let i = 0; i < villager.length; i++) {
        const before = Array.from(display.subarray(i * 4, i * 4 + 4)),
          after = Array.from(out.subarray(i * 4, i * 4 + 4));
        expect(after[3]).toBe(1);
        // The first dress is the model as built, which the library never copies.
        if (choice === 0) break;
        if (!parts[i]) {
          for (let k = 0; k < 3; k++) expect(after[k]).toBeCloseTo(before[k]!, 4);
          continue;
        }
        // The same share of light on the new dye: lighter folds stay lighter.
        const linear = after.slice(0, 3).map((c) => c ** 2.2);
        const target = dress[parts[i]!];
        const ratio = linear[0]! / target[0];
        for (let k = 1; k < 3; k++) expect(linear[k]! / target[k]!).toBeCloseTo(ratio, 2);
      }
    }
  });

  it('dress a crowd variously, each neighbor the same way every visit', () => {
    expect(VILLAGER_DRESSES).toHaveLength(4);
    for (const crowd of [
      [1, 2, 4, 5, 7, 8].map((i) => 'neighbor-' + i),
      [0, 1, 2, 3, 4, 5].map((i) => 'street-neighbor-' + i),
      ['life-table-neighbor-0', 'life-table-neighbor-1', 'life-resting-neighbor'],
    ]) {
      const worn = crowd.map(villagerDress);
      expect(new Set(worn).size, crowd.join()).toBeGreaterThanOrEqual(crowd.length > 3 ? 3 : 2);
      expect(crowd.map(villagerDress)).toEqual(worn);
    }
  });

  it('is applied by the asset library to unnamed villagers only, so named people match their portraits', () => {
    const library = readFileSync('src/scene/assets.ts', 'utf8');
    expect(library).toContain("if (id === 'villager' && !interactionId) this.dress(");
  });
});
