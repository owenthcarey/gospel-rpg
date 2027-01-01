import { describe, expect, it } from 'vitest';
import { gapAround, modelPieces } from '../helpers/pieces';

/**
 * A leaf and a bunch of grapes hung in the air beside the vine, a palm's fronds came apart into
 * arrowheads, and one of the old olive's branches stopped short of the leaves it carries.
 */
describe('Nothing that grows hangs in the air beside its plant', () => {
  it.each(['vine', 'palm', 'fig_tree', 'split_olive', 'loom'])('%s', (model) => {
    const pieces = modelPieces(model);
    const loose = pieces
      // What lies on the ground needs nothing else to hold it.
      .filter((piece) => Math.min(...piece.points.map((p) => p[1])) > 0.03)
      .map((piece) => ({ at: piece.points[0]!, gap: gapAround(piece, pieces) }))
      .filter(({ gap }) => gap > 0.003);
    expect(loose).toEqual([]);
  });
});
