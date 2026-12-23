import type { Point } from '../game/types';
import { shoreline } from './region';

/** A stone or a tuft of reeds at the edge of Capernaum's water. */
export interface ShoreDetail extends Point {
  asset: 'rock' | 'reeds';
  scale: number;
}

/**
 * The stones and reeds along Capernaum's shore: close together by the village, and then more
 * thinly along the beach past its north and south ends, which would otherwise lie bare.
 */
export function shoreDetails(): ShoreDetail[] {
  return Array.from({ length: 54 }, (_, i) => {
    const past = i - 30;
    const z = past < 0 ? -24 + i * 1.7 : past < 12 ? 27.5 + past * 2.8 : -27 - (past - 12) * 2.8;
    return {
      asset: i % 3 ? 'rock' : 'reeds',
      x: shoreline(z) - 0.1 + Math.sin(i * 3) * 0.45,
      z,
      scale: 0.45 + (i % 4) * 0.16,
    };
  });
}
