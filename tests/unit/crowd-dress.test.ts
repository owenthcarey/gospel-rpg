import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  OWN_DRESSES,
  WARDROBES,
  crowdDress,
  dressColors,
  dressPart,
  ownDress,
} from '../../src/content/crowd-dress';
import type { AssetId } from '../../src/content/assets';
import { modelVertices } from '../helpers/glb';

const models = (['villager', 'bearer', 'hannah', 'miriam'] as const).map((asset) => {
  const vertices = modelVertices(asset);
  const wardrobe = WARDROBES[asset]!;
  return { asset, vertices, wardrobe, parts: vertices.map((v) => dressPart(wardrobe, v.color)) };
});

describe('The dresses of the people in a crowd', () => {
  it('find the robe, the mantle and the hair on each model, and leave the skin and wood', () => {
    // [part, lowest, highest, fewest vertices]: the robe falls from the shoulders to the hem,
    // a man's mantle hangs from the shoulders and a woman's covers her head, the villager's
    // hair and beard are on his head.
    const expected: Record<string, [string, number, number, number][]> = {
      villager: [
        ['robe', 0.2, 1.45, 300],
        ['hair', 1.3, 1.9, 400],
        ['mantle', 0.2, 1.7, 400],
      ],
      bearer: [
        ['robe', 0.2, 1.45, 300],
        ['mantle', 0.2, 1.45, 400],
      ],
      hannah: [
        ['robe', 0.2, 1.45, 400],
        ['mantle', 0.2, 1.95, 800],
      ],
      miriam: [
        ['robe', 0.2, 1.45, 400],
        ['mantle', 0.2, 1.95, 800],
      ],
    };
    for (const { asset, vertices, parts } of models) {
      for (const [part, low, high, least] of expected[asset]!) {
        const ys = vertices.filter((_, i) => parts[i] === part).map((v) => v.y);
        expect(ys.length, asset + ' ' + part).toBeGreaterThan(least);
        expect(Math.min(...ys), asset + ' ' + part).toBeGreaterThan(low);
        expect(Math.max(...ys), asset + ' ' + part).toBeLessThan(high);
      }
      // Nothing below the hem, the sandals and feet, is recoloured, and a third or more of
      // each model, its skin, face, belt and sandals, keeps its colours.
      expect(vertices.filter((v, i) => v.y < 0.15 && parts[i]).length, asset).toBe(0);
      expect(vertices.filter((v) => v.y < 0.15).length, asset).toBeGreaterThan(100);
      expect(parts.filter((p) => !p).length, asset).toBeGreaterThan(vertices.length / 3);
    }
    // The bearers' black hair, eyes and brows stay.
    const bearer = models.find((m) => m.asset === 'bearer')!;
    expect(bearer.vertices.filter((v, i) => v.y > 1.45 && bearer.parts[i]).length).toBe(0);
  });

  it('leave no part of a garment in its old dye', () => {
    // A few vertices of the villager's robe were passed over, and showed as brown stains on
    // everyone who wears another colour.
    for (const { asset, vertices, wardrobe, parts } of models)
      for (const [part, { from }] of Object.entries(wardrobe.parts)) {
        const near = (c: readonly number[], k: 1 | 2) =>
          Math.abs(c[k]! / c[0]! / (from[k] / from[0]) - 1) < 0.04;
        const missed = vertices.filter(
          (v, i) => !parts[i] && v.color[0] > 0.1 && near(v.color, 1) && near(v.color, 2),
        );
        expect(missed.length, `${asset} ${part}`).toBe(0);
      }
  });

  it('recolour only those parts, keeping each vertex’s shading', () => {
    for (const { asset, vertices, wardrobe, parts } of models) {
      const display = new Float32Array(
        vertices.flatMap((v) => [...v.color.map((c) => c ** (1 / 2.2)), 1]),
      );
      // The first dress is the model as built, which the library never copies.
      for (const dress of wardrobe.dresses.slice(1)) {
        const out = dressColors(display, 4, wardrobe, dress);
        for (let i = 0; i < vertices.length; i++) {
          const before = Array.from(display.subarray(i * 4, i * 4 + 4)),
            after = Array.from(out.subarray(i * 4, i * 4 + 4));
          expect(after[3]).toBe(1);
          const target = parts[i] && dress[parts[i]!];
          if (!target) {
            for (let k = 0; k < 3; k++) expect(after[k], asset).toBeCloseTo(before[k]!, 4);
            continue;
          }
          // The same share of light on the new dye: lighter folds stay lighter.
          const linear = after.slice(0, 3).map((c) => c ** 2.2);
          if (linear.some((c) => c > 0.999)) continue;
          const ratio = linear[0]! / target[0];
          for (let k = 1; k < 3; k++) expect(linear[k]! / target[k]!, asset).toBeCloseTo(ratio, 2);
        }
      }
    }
  });

  it('dress a crowd variously, each the same way every visit', () => {
    const crowds: [AssetId, string[], number][] = [
      ['villager', [1, 2, 4, 5, 7, 8].map((i) => 'neighbor-' + i), 3],
      ['villager', [0, 1, 2, 3, 4, 5].map((i) => 'street-neighbor-' + i), 3],
      ['villager', ['life-table-neighbor-0', 'life-table-neighbor-1', 'life-resting-neighbor'], 2],
      // Each row of the roof's crowd, and the four bearers, wear four different dresses.
      ['villager', [0, 1, 2, 3].map((i) => 'neighbor-' + i), 4],
      ['villager', [4, 5, 6, 7].map((i) => 'neighbor-' + i), 4],
      ['bearer', [0, 1, 2, 3].map((i) => 'bearer-' + i), 4],
      ['hannah', [0, 3, 6, 9].map((i) => 'neighbor-' + i), 4],
      ['miriam', [0, 3].map((i) => 'neighbor-' + i), 2],
      ['miriam', [0, 3, 6].map((i) => 'shore-listener-' + i), 3],
      ['villager', [0, 1].map((i) => 'galilee-resting-traveler-' + i), 2],
    ];
    for (const [asset, crowd, least] of crowds) {
      const worn = crowd.map((name) => crowdDress(asset, name));
      expect(new Set(worn).size, asset + ' ' + crowd.join()).toBeGreaterThanOrEqual(least);
      expect(crowd.map((name) => crowdDress(asset, name))).toEqual(worn);
      // Those numbered one after another, side by side at a table, on a bench or in a row,
      // never match.
      const numbered = crowd.map((name) => Number(/\d+$/.exec(name)?.[0] ?? NaN));
      for (let i = 1; i < crowd.length; i++)
        if (numbered[i] === numbered[i - 1]! + 1) expect(worn[i], crowd[i]).not.toBe(worn[i - 1]);
      // A named person's model never wears that person's clothes in a crowd (Ezra's included,
      // for he is the villager as built), nor a bearer the flax and linen of Jesus's double.
      expect(worn, asset).not.toContain(0);
    }
  });

  it('leave named people as drawn, so they match their portraits', () => {
    // Placed without an interaction, a named person's placement is named for them.
    for (const [asset, name] of [
      ['miriam', 'miriam'],
      ['hannah', 'hannah'],
      ['miriam', 'lake-miriam'],
      ['widow', 'mother'],
      ['jesus', 'storm-jesus'],
    ] as const)
      expect(crowdDress(asset, name), name).toBeUndefined();
    const library = readFileSync('src/scene/assets.ts', 'utf8');
    expect(library).toContain('this.dress(id, root, interactionId ?? crowdDress(id, name));');
    for (const name of ['miriam', 'hannah', 'amos', 'ruth', 'villager'] as const)
      expect(ownDress(name, name), name).toBeUndefined();
  });
});

describe('People drawn on another’s model', () => {
  it('wear their own clothes, recoloured from that model, and have their own portraits', () => {
    for (const [person, { asset, dress }] of Object.entries(OWN_DRESSES)) {
      const wardrobe = WARDROBES[asset]!;
      expect(ownDress(asset, person), person).toBe(dress);
      // Nobody else wears them: not the model's own person, nor anyone in a crowd.
      for (const worn of wardrobe.dresses) expect(worn, person).not.toEqual(dress);
      for (const [other, own] of Object.entries(OWN_DRESSES))
        if (other !== person) expect(own.dress, person + ' and ' + other).not.toEqual(dress);
      // Each of their dyed parts is a part the model has.
      const vertices = modelVertices(asset);
      for (const part of Object.keys(dress))
        expect(
          vertices.filter((v) => dressPart(wardrobe, v.color) === part).length,
          person + ' ' + part,
        ).toBeGreaterThan(300);
      const bytes = readFileSync('public/assets/portraits/' + person + '.webp');
      expect(bytes.toString('ascii', 8, 12), person).toBe('WEBP');
    }
    // The model's own person, and an unknown one, are left as drawn.
    expect(ownDress('ruth', 'ruth')).toBeUndefined();
    expect(ownDress('amos', 'tamar')).toBeUndefined();
  });

  it('are rendered in the dyes the game uses', () => {
    // The portrait build reads the same dresses from this file; the test keeps them in step.
    const recipe = Object.fromEntries(
      Object.entries(OWN_DRESSES).map(([person, { asset, dress }]) => {
        const wardrobe = WARDROBES[asset]!;
        const parts = Object.fromEntries(
          (Object.keys(dress) as (keyof typeof dress)[]).map((part) => {
            const m = wardrobe.parts[part]!;
            return [part, { from: m.from, green: m.green, blue: m.blue, to: dress[part] }];
          }),
        );
        return [person, { asset, parts }];
      }),
    );
    expect(JSON.parse(readFileSync('tools/blender/own_dresses.json', 'utf8'))).toEqual(recipe);
  });
});
