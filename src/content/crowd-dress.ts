/**
 * The people who fill a scene, its unnamed neighbors, listeners and bearers, are a few shared
 * models. Each in the same clothes made a table of three or a crowd at the gate read as one
 * person copied, so each wears one of a few dyes: the robe, the mantle over it and (for the
 * villager) the hair are recoloured from the model's own vertex colours, keeping their baked
 * shading. Named people keep their model as drawn, so they still match their portraits; those
 * drawn on someone else's model wear their own clothes, in their own portraits too.
 */
import type { AssetId } from './assets';

type Rgb = readonly [number, number, number];
type Part = 'robe' | 'mantle' | 'hair';
export type Dress = Partial<Record<Part, Rgb>>;

/** The palette the people were built from (`tools/blender/kit_common.py`, linear). */
const UMBER: Rgb = [0.28, 0.17, 0.1];
const FLAX: Rgb = [0.62, 0.51, 0.31];
const LINEN: Rgb = [0.86, 0.78, 0.57];
const OCHRE: Rgb = [0.57, 0.23, 0.12];
const OLIVE: Rgb = [0.3, 0.31, 0.15];
const SLATE: Rgb = [0.23, 0.28, 0.29];
const FAWN: Rgb = [0.55, 0.46, 0.33];
const TAN: Rgb = [0.52, 0.36, 0.19];
const GREY_HAIR: Rgb = [0.44, 0.42, 0.38];
const TEAL: Rgb = [0.17, 0.36, 0.34];
const BROWN_HAIR: Rgb = [0.12, 0.09, 0.06];

/**
 * A part found by its hue. Shading scales a colour, so its green and blue to red stay within a
 * little of the dye's own: the umber robe apart from the deep skin (green 0.57) and, by its
 * blue alone, the olive-wood belt and sandals (blue 0.34 at most), the flax from the eyes. Told
 * from the wood by its green, a robe kept brown smudges where the shade had moved it a hair.
 */
interface Match {
  from: Rgb;
  green: readonly [number, number];
  blue: readonly [number, number];
}
const match = (from: Rgb, green: Match['green'], blue: Match['blue']): Match => ({
  from,
  green,
  blue,
});
const FLAX_CLOTH = match(FLAX, [0.78, 0.86], [0.45, 0.535]);
const LINEN_CLOTH = match(LINEN, [0.87, 0.94], [0.62, 0.7]);
const OCHRE_CLOTH = match(OCHRE, [0.37, 0.44], [0.18, 0.25]);
const TEAL_CLOTH = match(TEAL, [2, 2.25], [1.88, 2.12]);

export interface Wardrobe {
  parts: Partial<Record<Part, Match>>;
  /** The first is the model as built; the rest are everyday undyed and plant-dyed wools. */
  dresses: readonly Dress[];
  /** The model as built is someone else in the scene, or too like them, so no one wears it. */
  rebuilt?: boolean;
  /**
   * The model is a named person's, standing in for others in a crowd. Only the crowd's
   * neighbors and listeners are dressed, and never in the person's own clothes.
   */
  named?: boolean;
}

export const WARDROBES: Partial<Record<AssetId, Wardrobe>> = {
  // Ezra is the villager as built, so none of the neighbors who share his model wears his
  // clothes: a crowd on his shore never holds his double.
  villager: {
    rebuilt: true,
    parts: {
      robe: match(UMBER, [0.585, 0.64], [0.343, 0.42]),
      mantle: FLAX_CLOTH,
      hair: match(GREY_HAIR, [0.93, 0.99], [0.83, 0.9]),
    },
    dresses: [
      { robe: UMBER, mantle: FLAX, hair: GREY_HAIR },
      // Olive wool under a linen mantle, a younger man with dark hair.
      { robe: OLIVE, mantle: LINEN, hair: [0.045, 0.038, 0.032] },
      // Slate-blue wool under flax, his hair and beard brown.
      { robe: SLATE, mantle: FLAX, hair: [0.12, 0.09, 0.06] },
      // Fawn, undyed wool, under an umber mantle, grey-haired.
      { robe: FAWN, mantle: UMBER, hair: GREY_HAIR },
      // Tan under linen, black-haired.
      { robe: TAN, mantle: LINEN, hair: [0.045, 0.038, 0.032] },
      // Ochre under flax, his hair and beard brown.
      { robe: OCHRE, mantle: FLAX, hair: BROWN_HAIR },
    ],
  },
  // The four who carry the mat to the roof and the bier out of Nain: Mark's four are told
  // apart, and so are they. As built, in flax under linen, a bearer is Jesus's linen under
  // flax turned about, and at the bier he stands among them; so none is dressed as built.
  // Their black hair is as dark as their eyes and stays.
  bearer: {
    rebuilt: true,
    parts: { robe: FLAX_CLOTH, mantle: LINEN_CLOTH },
    dresses: [
      { robe: FLAX, mantle: LINEN },
      { robe: UMBER, mantle: FLAX },
      { robe: OLIVE, mantle: LINEN },
      { robe: TAN, mantle: SLATE },
      { robe: SLATE, mantle: FLAX },
    ],
  },
  // Hannah's model fills out the women at Nain's gate. None takes the widow's slate and indigo,
  // nor a linen robe under a dark mantle: with her long hair, from above, that read as Jesus.
  hannah: {
    named: true,
    parts: { robe: LINEN_CLOTH, mantle: OCHRE_CLOTH },
    dresses: [
      { robe: LINEN, mantle: OCHRE },
      { robe: FLAX, mantle: OLIVE },
      { robe: TAN, mantle: FLAX },
      { robe: OLIVE, mantle: FLAX },
      { robe: FAWN, mantle: LINEN },
    ],
  },
  // Miriam's fills out the women on Capernaum's shore.
  miriam: {
    named: true,
    parts: { robe: OCHRE_CLOTH, mantle: LINEN_CLOTH },
    dresses: [
      { robe: OCHRE, mantle: LINEN },
      { robe: UMBER, mantle: LINEN },
      { robe: SLATE, mantle: FLAX },
      { robe: FAWN, mantle: UMBER },
      { robe: OLIVE, mantle: FLAX },
    ],
  },
  // Ruth's and Amos's are worn only by the travelers below, never by a crowd.
  ruth: {
    named: true,
    parts: { robe: OCHRE_CLOTH, mantle: TEAL_CLOTH },
    dresses: [{ robe: OCHRE, mantle: TEAL }],
  },
  amos: {
    named: true,
    parts: { robe: TEAL_CLOTH, mantle: FLAX_CLOTH },
    dresses: [{ robe: TEAL, mantle: FLAX }],
  },
};

/**
 * The people met on the road, the harbor and the lake who are drawn on a neighbor's model.
 * Each wears clothes of their own, and their portrait (`portraits/<id>.webp`) shows them, so
 * Tamar is not Ruth again, nor Dalia at the cove Miriam.
 */
export const OWN_DRESSES: Readonly<Record<string, { asset: AssetId; dress: Dress }>> = {
  tamar: { asset: 'ruth', dress: { robe: OLIVE, mantle: LINEN } },
  neri: { asset: 'amos', dress: { robe: OCHRE, mantle: LINEN } },
  adina: { asset: 'hannah', dress: { robe: UMBER, mantle: FLAX } },
  dalia: { asset: 'miriam', dress: { robe: TAN, mantle: LINEN } },
  eliab: { asset: 'villager', dress: { robe: OLIVE, mantle: UMBER, hair: GREY_HAIR } },
  joel: { asset: 'villager', dress: { robe: FLAX, mantle: SLATE, hair: BROWN_HAIR } },
};

/** A named person's own clothes when they are drawn on another's model, else undefined. */
export function ownDress(asset: AssetId, person: string): Dress | undefined {
  const own = OWN_DRESSES[person];
  return own?.asset === asset ? own.dress : undefined;
}

/** Names given to the people who make up a crowd for a model that is also a named person. */
const CROWD = /(^|-)(neighbor|listener)(-|$)/;

/**
 * Which dress a placement wears, stable by its name so a neighbor keeps theirs every visit;
 * undefined for a model without a wardrobe, or a named person's model outside a crowd.
 * People placed in a numbered group step through the dresses from a start their group's name
 * picks, so two that stand or sit side by side never match.
 */
export function crowdDress(asset: AssetId, name: string): number | undefined {
  const wardrobe = WARDROBES[asset];
  if (!wardrobe || (wardrobe.named && !CROWD.test(name))) return undefined;
  const skip = wardrobe.named || wardrobe.rebuilt ? 1 : 0;
  if (wardrobe.dresses.length <= skip) return undefined;
  const [, group = name, index = '0'] = /^(.*?)(\d+)$/.exec(name) ?? [];
  let hash = 2166136261;
  for (let i = 0; i < group.length; i++) hash = Math.imul(hash ^ group.charCodeAt(i), 16777619);
  return skip + (((hash >>> 0) + Number(index)) % (wardrobe.dresses.length - skip));
}

/** Which of a wardrobe's parts a linear vertex colour belongs to. */
export function dressPart(wardrobe: Wardrobe, [r, g, b]: Rgb): Part | undefined {
  if (Math.max(r, g, b) < 0.1) return undefined;
  const green = g / r,
    blue = b / r;
  for (const [part, m] of Object.entries(wardrobe.parts) as [Part, Match][])
    if (green >= m.green[0] && green < m.green[1] && blue > m.blue[0] && blue < m.blue[1])
      return part;
  return undefined;
}

/**
 * A model's display colours (gamma 2.2, as loaded for the matte material) in a new dress.
 * Each recoloured vertex keeps the share of light its own shading gave it.
 */
export function dressColors(
  colors: Float32Array,
  stride: number,
  wardrobe: Wardrobe,
  dress: Dress,
): Float32Array {
  const out = new Float32Array(colors);
  for (let i = 0; i + 2 < colors.length; i += stride) {
    const linear: Rgb = [
      Math.pow(colors[i]!, 2.2),
      Math.pow(colors[i + 1]!, 2.2),
      Math.pow(colors[i + 2]!, 2.2),
    ];
    const part = dressPart(wardrobe, linear);
    const to = part && dress[part];
    if (!to) continue;
    const from = wardrobe.parts[part]!.from;
    const light = (linear[0] + linear[1] + linear[2]) / (from[0] + from[1] + from[2]);
    for (let k = 0; k < 3; k++) out[i + k] = Math.pow(Math.min(1, to[k]! * light), 1 / 2.2);
  }
  return out;
}
