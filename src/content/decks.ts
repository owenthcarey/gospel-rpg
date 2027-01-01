import type { Point } from '../game/types';
import { campaignLayout, groundHeight } from './campaign/layouts';
import { JETTY } from './region';

/** A lake landing's jetty, about its own middle before it is turned, and its boards' tops. */
const PIER = { halfWidth: 0.95, halfDepth: 1.05, top: 0.185 };
/** Metres short of a deck over which a step rises to its boards. */
const STEP = 0.35;

interface Deck extends Point {
  halfWidth: number;
  halfDepth: number;
  rotation: number;
  /** Where the boards' tops lie, as the ground's own heights are measured. */
  top: number;
}
const decks = new Map<string, readonly Deck[]>();
function decksOf(region: string): readonly Deck[] {
  let list = decks.get(region);
  if (!list) {
    list =
      region === 'capernaum'
        ? [
            {
              x: (JETTY.minX + JETTY.maxX) / 2,
              z: JETTY.z,
              halfWidth: (JETTY.maxX - JETTY.minX) / 2,
              halfDepth: JETTY.depth / 2,
              rotation: 0,
              top: JETTY.top,
            },
          ]
        : (campaignLayout(region)?.decor ?? [])
            .filter((d) => d.asset === 'landing_pier')
            .map((d) => {
              const scale = d.scale ?? 1;
              return {
                x: d.x,
                z: d.z,
                halfWidth: PIER.halfWidth * scale,
                halfDepth: PIER.halfDepth * scale,
                rotation: d.rotation ?? 0,
                top: groundHeight(region, d) + PIER.top * scale,
              };
            });
    decks.set(region, list);
  }
  return list;
}
/** How far a point lies outside a deck's boards: 0 over them. */
function beside(deck: Deck, p: Point): number {
  // Back into the jetty's own frame, as it was modelled before it was turned.
  const a = -deck.rotation;
  const dx = p.x - deck.x,
    dz = p.z - deck.z;
  const x = Math.abs(dx * Math.cos(a) + dz * Math.sin(a)) - deck.halfWidth,
    z = Math.abs(-dx * Math.sin(a) + dz * Math.cos(a)) - deck.halfDepth;
  return Math.hypot(Math.max(0, x), Math.max(0, z));
}
/** Whether a jetty's boards are underfoot. */
export const onDeck = (region: string, p: Point): boolean =>
  decksOf(region).some((deck) => beside(deck, p) === 0);
/**
 * The height feet stand at over ground of a given height: a jetty's boards, where there are
 * any, with a step up to them. On the ground below them the traveler waded in the planks.
 */
export function footHeight(region: string, p: Point, ground = groundHeight(region, p)): number {
  let height = ground;
  for (const deck of decksOf(region)) {
    const near = 1 - beside(deck, p) / STEP;
    if (near > 0) height = Math.max(height, ground + (deck.top - ground) * near);
  }
  return height;
}
