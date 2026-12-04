/**
 * The villager model is the village's everyman, used for every unnamed neighbor. One robe on
 * every one of them made a table of three or a crowd at the gate read as clones, so each
 * unnamed villager wears one of a few dyes: the robe, the mantle over it and the hair are
 * recoloured from the model's own vertex colours, keeping their baked shading. Named people
 * keep the model as drawn, so they still match their portraits.
 */

type Rgb = readonly [number, number, number];

/** The palette the villager model was built from (`tools/blender/kit_common.py`, linear). */
const UMBER: Rgb = [0.28, 0.17, 0.1];
const FLAX: Rgb = [0.62, 0.51, 0.31];
const GREY_HAIR: Rgb = [0.44, 0.42, 0.38];

export interface Dress {
  robe: Rgb;
  mantle: Rgb;
  hair: Rgb;
}

/** The first is the model as built; the rest are everyday undyed and plant-dyed wools. */
export const VILLAGER_DRESSES: readonly Dress[] = [
  { robe: UMBER, mantle: FLAX, hair: GREY_HAIR },
  // Olive wool under a linen mantle, a younger man with dark hair.
  { robe: [0.3, 0.31, 0.15], mantle: [0.86, 0.78, 0.57], hair: [0.045, 0.038, 0.032] },
  // Slate-blue wool under flax, his hair and beard brown.
  { robe: [0.23, 0.28, 0.29], mantle: FLAX, hair: [0.12, 0.09, 0.06] },
  // Fawn, undyed wool, under an umber mantle, grey-haired.
  { robe: [0.55, 0.46, 0.33], mantle: UMBER, hair: GREY_HAIR },
];

/** A stable choice of dress for a placement's name, so a neighbor keeps theirs every visit. */
export function villagerDress(name: string): number {
  let hash = 2166136261;
  for (let i = 0; i < name.length; i++) hash = Math.imul(hash ^ name.charCodeAt(i), 16777619);
  return (hash >>> 0) % VILLAGER_DRESSES.length;
}

type Part = keyof Dress;
const source: Record<Part, Rgb> = { robe: UMBER, mantle: FLAX, hair: GREY_HAIR };

/**
 * Which part of the villager a linear vertex colour belongs to. Shading scales a colour, so
 * its hue ratios tell the parts apart: the umber robe from the deep skin (green to red 0.57)
 * and the olive-wood belt and sandals (green 0.62 and more, blue to red 0.33), the flax mantle
 * from the linen stitching.
 */
export function villagerPart([r, g, b]: Rgb): Part | undefined {
  const top = Math.max(r, g, b);
  if (top < 0.1) return undefined;
  const saturation = (top - Math.min(r, g, b)) / top;
  if (saturation < 0.2) return top > 0.25 ? 'hair' : undefined;
  const green = g / r,
    blue = b / r;
  if (green >= 0.585 && green < 0.618 && blue > 0.34 && blue < 0.42) return 'robe';
  if (green > 0.78 && green < 0.86 && blue > 0.45 && blue < 0.56) return 'mantle';
  return undefined;
}

/**
 * The model's display colours (gamma 2.2, as loaded for the matte material) in a new dress.
 * Each recoloured vertex keeps the share of light its own shading gave it.
 */
export function dressColors(colors: Float32Array, stride: number, dress: Dress): Float32Array {
  const out = new Float32Array(colors);
  for (let i = 0; i + 2 < colors.length; i += stride) {
    const linear: Rgb = [
      Math.pow(colors[i]!, 2.2),
      Math.pow(colors[i + 1]!, 2.2),
      Math.pow(colors[i + 2]!, 2.2),
    ];
    const part = villagerPart(linear);
    if (!part) continue;
    const from = source[part],
      to = dress[part];
    const light = (linear[0] + linear[1] + linear[2]) / (from[0] + from[1] + from[2]);
    for (let k = 0; k < 3; k++) out[i + k] = Math.pow(Math.min(1, to[k]! * light), 1 / 2.2);
  }
  return out;
}
