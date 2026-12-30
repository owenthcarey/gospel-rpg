import { describe, expect, it } from 'vitest';
import { gapAround, modelPieces } from '../helpers/pieces';

const ANIMALS = ['goat', 'sheep', 'donkey', 'hen', 'duck', 'dog', 'gull', 'cat'];

/**
 * The goat's, sheep's and donkey's ears hung in the air beside their heads, and most of the
 * eyes stood off the face. A close look at a grazing goat showed an ear on its neck.
 */
describe('Every part of an animal is joined to it', () => {
  it.each(ANIMALS)('%s', (animal) => {
    const pieces = modelPieces(animal);
    expect(pieces.length).toBeGreaterThan(8);
    const loose = pieces
      .map((piece) => ({ piece, gap: gapAround(piece, pieces) }))
      .filter(({ gap }) => gap > 0.002)
      .map(({ piece, gap }) => {
        const middle = [0, 1, 2].map(
          (k) => piece.points.reduce((sum, p) => sum + p[k]!, 0) / piece.points.length,
        );
        return `${middle.map((n) => n.toFixed(2)).join()} by ${(gap * 1000).toFixed(0)} mm`;
      });
    expect(loose).toEqual([]);
  });
});
