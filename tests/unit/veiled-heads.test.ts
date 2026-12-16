import { describe, expect, it } from 'vitest';
import { modelTriangles, modelVertices, type ModelVertex } from '../helpers/glb';

type Triangle = [ModelVertex, ModelVertex, ModelVertex];
interface Hit {
  depth: number;
  tint: number[];
  at: { y: number; z: number };
}

const tint = (t: Triangle) =>
  [0, 1, 2].map((k) => (t[0].color[k]! + t[1].color[k]! + t[2].color[k]!) / 3);
/** A colour's hue as its green and its blue against its red, which baked light scales alike. */
const hue = (c: number[]) => [c[1]! / Math.max(c[0]!, 1e-3), c[2]! / Math.max(c[0]!, 1e-3)];

/**
 * What an orthographic camera sees of a model, looking from `yaw` round from its front and
 * `pitch` above it: the nearest triangle at every 4 mm of the picture, with the point it is hit.
 */
function seen(triangles: Triangle[], yaw: number, pitch: number): Hit[] {
  const toward = [
    Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(yaw) * Math.cos(pitch),
  ];
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up = [
    toward[1]! * right[2]! - toward[2]! * right[1]!,
    toward[2]! * right[0]! - toward[0]! * right[2]!,
    toward[0]! * right[1]! - toward[1]! * right[0]!,
  ];
  const along = (v: ModelVertex, axis: number[]) =>
    v.x * axis[0]! + v.y * axis[1]! + v.z * axis[2]!;
  const step = 0.004;
  const nearest = new Map<number, Hit>();
  for (const t of triangles) {
    // The head and what hangs about it; the body below cannot stand in front of it from above.
    if (Math.max(t[0].y, t[1].y, t[2].y) < 1.2) continue;
    const [a, b, c] = t.map((v) => ({ u: along(v, right), v: along(v, up), d: along(v, toward) }));
    const area = (b!.u - a!.u) * (c!.v - a!.v) - (c!.u - a!.u) * (b!.v - a!.v);
    if (Math.abs(area) < 1e-12) continue;
    const us = [a!.u, b!.u, c!.u],
      vs = [a!.v, b!.v, c!.v];
    for (let i = Math.ceil(Math.min(...us) / step); i <= Math.floor(Math.max(...us) / step); i++)
      for (
        let j = Math.ceil(Math.min(...vs) / step);
        j <= Math.floor(Math.max(...vs) / step);
        j++
      ) {
        const u = i * step,
          v = j * step;
        const wb = ((u - a!.u) * (c!.v - a!.v) - (c!.u - a!.u) * (v - a!.v)) / area;
        const wc = ((b!.u - a!.u) * (v - a!.v) - (u - a!.u) * (b!.v - a!.v)) / area;
        const wa = 1 - wb - wc;
        if (wa < 0 || wb < 0 || wc < 0) continue;
        const depth = wa * a!.d + wb * b!.d + wc * c!.d;
        const key = i * 100_000 + j;
        if ((nearest.get(key)?.depth ?? -Infinity) >= depth) continue;
        nearest.set(key, {
          depth,
          tint: tint(t),
          at: {
            y: wa * t[0].y + wb * t[1].y + wc * t[2].y,
            z: wa * t[0].z + wb * t[1].z + wc * t[2].z,
          },
        });
      }
  }
  return [...nearest.values()];
}

/**
 * Miriam, Hannah and the widow wear a mantle drawn up over the head. From behind, the bun
 * of hair under it pushed out through the back as a dark knot, and the hair at the temples
 * showed through the veil's flat sides as two flecks. From the front the face and its framing
 * hair are open, and from high behind the eye passes over the crown to them; but the back
 * half of the head, from the crown down to the shoulders, is the veil alone.
 */
describe('A woman veiled by her mantle', () => {
  for (const asset of ['miriam', 'hannah', 'widow']) {
    it(`${asset} shows only the veil over the back of her head, from any angle behind`, () => {
      const triangles = modelTriangles(asset);
      for (const yaw of [125, 150, 180, 210, 235])
        for (const pitch of [0, 30, 50]) {
          const back = seen(triangles, (yaw * Math.PI) / 180, (pitch * Math.PI) / 180).filter(
            (hit) => hit.at.y > 1.56 && hit.at.z < 0,
          );
          expect(back.length).toBeGreaterThan(2000);
          // The veil is the most of what is seen; anything of another hue shows through it.
          const hues = back.map((hit) => hue(hit.tint));
          const veil = [0, 1].map(
            (k) => hues.map((h) => h[k]!).sort((p, q) => p - q)[hues.length >> 1]!,
          );
          const through = back.filter((_, i) =>
            hues[i]!.some((h, k) => Math.abs(h - veil[k]!) > 0.1),
          );
          expect(
            through.map((hit) => hit.tint.map((n) => n.toFixed(2)).join()),
            `${asset} from ${yaw}° round and ${pitch}° above`,
          ).toEqual([]);
        }
    });
  }

  it('still shows a face, so the test sees the head it means to', () => {
    const front = seen(modelTriangles('miriam'), 0, 0).filter((hit) => hit.at.y > 1.5);
    const veil = hue(front.find((hit) => hit.at.y > 1.86)!.tint);
    expect(
      front.filter((hit) => Math.abs(hue(hit.tint)[0]! - veil[0]!) > 0.1).length,
    ).toBeGreaterThan(1000);
  });
});

/**
 * Ruth and Leah tie a scarf over the crown, its tail at the nape. The tail was a band drawn
 * wider than the crown, so it stood round the back of the head like a pail's rim with a gap
 * inside it. Every part of the scarf above the brow now lies within the crown's own round.
 */
describe('A scarf tied over the crown', () => {
  for (const asset of ['ruth', 'leah']) {
    it(`${asset}'s scarf stands no wider than her crown above the brow`, () => {
      const vertices = modelVertices(asset);
      const top = vertices.reduce((high, v) => (v.y > high.y ? v : high));
      const scarf = hue([...top.color]);
      const high = vertices.filter(
        (v) => v.y > 1.7 && hue([...v.color]).every((h, k) => Math.abs(h - scarf[k]!) <= 0.1),
      );
      expect(high.length).toBeGreaterThan(20);
      // The crown cap: centred over the skull, a little behind its middle, 0.19 by 0.185 by 0.14.
      const outside = high.filter(
        (v) =>
          (v.x / 0.19) ** 2 + ((v.z + 0.035) / 0.185) ** 2 + ((v.y - 1.755) / 0.14) ** 2 > 1.001,
      );
      expect(outside.map((v) => [v.x, v.y, v.z].map((n) => n.toFixed(3)).join())).toEqual([]);
    });
  }
});

/**
 * Amos and the village elder wear their grey hair receding: it leaves the brow and keeps to the
 * crown, the ears and the back of the head. From behind, the crown sat over bare skin from the
 * ears down, a quarter of the back of the head, where the fringe runs round from ear to ear.
 */
describe('A receding fringe', () => {
  for (const asset of ['amos', 'villager']) {
    it(`runs round the back of ${asset}’s head`, () => {
      const triangles = modelTriangles(asset);
      for (const pitch of [0, 20, 40]) {
        const back = seen(triangles, Math.PI, (pitch * Math.PI) / 180).filter(
          (hit) => hit.at.y > 1.55 && hit.at.y < 1.68 && hit.at.z < -0.06,
        );
        expect(back.length).toBeGreaterThan(1000);
        // Skin is a warm brown, its blue under four fifths of its red; the grey hair is not.
        const skin = back.filter((hit) => hue(hit.tint)[1]! < 0.8);
        expect(skin.length / back.length, `${asset} from behind at ${pitch}°`).toBeLessThan(0.02);
      }
    });
  }
});
