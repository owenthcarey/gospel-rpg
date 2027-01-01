import { describe, expect, it } from 'vitest';
import { modelVertices } from '../helpers/glb';
import { interactables, trees } from '../../src/content/region';
import { harborPlaces } from '../../src/content/harbor/places';

/** How far a model's crown spreads from its trunk, and how tall it stands. */
const crown = (asset: string) => {
  const vertices = modelVertices(asset);
  return {
    spread: Math.max(...vertices.map((v) => Math.hypot(v.x, v.z))),
    height: Math.max(...vertices.map((v) => v.y)),
  };
};

/**
 * The olive just south of Eliab's working landing stood 2.9 m in front of it as the shore is
 * first seen, north up: the objective arrow over "Working landing" pointed at its leaves. The
 * view looks north down about 45 degrees, so a crown hides the ground up to its own height
 * behind it.
 */
describe('Capernaum’s shore keeps its places in sight from the north-facing view', () => {
  const broad = trees.filter((t) => t.asset === 'olive' || t.asset === 'fig_tree');

  // Things handled on the ground; people stand clear of a crown's underside with their names
  // over them, and the grove's own place is its trees.
  const handled = [...interactables, ...harborPlaces].filter((p) => p.kind === 'object');

  it('covers the landing work', () => {
    expect(handled.map((p) => p.id)).toEqual(
      expect.arrayContaining(['harbor-entrance', 'harbor-plank']),
    );
  });

  it.each(handled.map((p) => [p.id, p] as const))('%s', (_, place) => {
    for (const tree of broad) {
      const { spread, height } = crown(tree.asset);
      const scale = tree.scale ?? 1;
      const behind = place.z - tree.z,
        across = Math.abs(place.x - tree.x);
      const hidden = behind > 0 && behind < height * scale && across < spread * scale;
      expect(hidden, `the olive at ${tree.x}, ${tree.z}`).toBe(false);
    }
  });
});
