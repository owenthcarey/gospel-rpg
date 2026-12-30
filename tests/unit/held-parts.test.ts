import { describe, expect, it } from 'vitest';
import { modelPieces, unheldParts, type Piece } from '../helpers/pieces';

const heights = (part: Piece[]) => part.flatMap((piece) => piece.points.map((p) => p[1]));

/**
 * Parts that touched only each other hung in the air together: the beehives' roof had nothing
 * under it, the well's crank was not joined to its roller, the branches carved on the road's
 * stones stood out past them, and a shelter's fronds hovered over its roof.
 */
describe('Everything on a model is held up by it', () => {
  // A mark lies a few millimeters proud of its stone, and an olive in the mill on others.
  it.each(['beehive', 'olive', 'olive_mill', 'hand_mill', 'terrace_marker', 'spring_marker'])(
    '%s',
    (asset) => expect(unheldParts(modelPieces(asset), 0.0075).map(heights)).toEqual([]),
  );

  it('the well’s crank, rope and bucket', () => {
    // Its stones stand clear of the dark core in the joints, which is as they are laid.
    const loose = unheldParts(modelPieces('well')).filter((p) => Math.max(...heights(p)) > 1);
    expect(loose.map(heights)).toEqual([]);
  });

  it('the fronds on the farm’s shelter', () => {
    const loose = unheldParts(modelPieces('farm_shelter'), 0.012);
    expect(loose.filter((p) => Math.max(...heights(p)) > 2.6).map(heights)).toEqual([]);
  });

  it.each([
    // The clay is this far from the middle where each end of a handle goes in.
    ['jug', 0.17, 0.075],
    ['amphora', 0.25, 0.115],
  ] as const)('both ends of every handle of the %s', (asset, shoulder, neck) => {
    const handles = modelPieces(asset).filter((piece) => {
      const x = piece.points.map((p) => p[0]);
      return Math.min(...x) > 0.02 || Math.max(...x) < -0.02;
    });
    expect(handles).toHaveLength(asset === 'jug' ? 1 : 2);
    for (const { points } of handles) {
      const y = points.map((p) => p[1]);
      const middle = (Math.min(...y) + Math.max(...y)) / 2;
      const reach = (low: boolean) =>
        Math.min(...points.filter((p) => p[1] < middle === low).map((p) => Math.abs(p[0])));
      expect(reach(true)).toBeLessThan(shoulder);
      expect(reach(false)).toBeLessThan(neck);
    }
  });
});
