import { describe, expect, it } from 'vitest';
import {
  capernaumMapIcons,
  regionMapIcons,
  MAP_ICON_LABELS,
  mapIconGlyph,
  mapIconNames,
  mapIconPalette,
  mapIconRows,
} from '../../src/ui/map-icons';
import { isLand } from '../../src/content/region';
import { campaignLayout } from '../../src/content/campaign/layouts';
import { EXPLORATION_REGIONS } from '../../src/game/campaign/types';
import { neighborhoodMap } from '../../src/ui/views/campaign';
import { district } from '../helpers/campaign';

describe('minimap place icons', () => {
  it('are 9 × 9 glyphs drawn only from their palette, each with a legend label', () => {
    for (const name of mapIconNames) {
      const rows = mapIconRows(name);
      expect(rows, name).toHaveLength(9);
      for (const row of rows) {
        expect(row, name).toHaveLength(9);
        for (const cell of row) expect(cell === '.' || cell in mapIconPalette, name).toBe(true);
      }
      expect(MAP_ICON_LABELS[name].length).toBeGreaterThan(0);
      expect(mapIconGlyph(name)).toContain('<circle r="7"');
    }
  });

  it('mark Capernaum places inside the map, with fish on the water and the rest on land', () => {
    const icons = capernaumMapIcons();
    expect(icons.map((icon) => icon.name).sort()).toEqual([...mapIconNames].sort());
    for (const { name, at } of icons) {
      expect(Math.abs(at.x), name).toBeLessThan(24);
      expect(Math.abs(at.z), name).toBeLessThan(24);
      expect(isLand(at), name).toBe(name !== 'fishing');
    }
  });

  it('mark the well and spring of every other region, and the bakery in the lanes', () => {
    const named = Object.fromEntries(
      EXPLORATION_REGIONS.map((region) => [
        region,
        regionMapIcons(region)
          .map((icon) => icon.name)
          .sort(),
      ]),
    );
    expect(named).toMatchObject({
      capernaum: [...mapIconNames].sort(),
      'capernaum-lanes': ['bakery', 'water'],
      'galilean-road': ['water'],
      'nain-gate': ['water'],
      bakehouse: [],
      'gathering-house': [],
    });
    for (const region of EXPLORATION_REGIONS) {
      const layout = campaignLayout(region);
      if (!layout) continue;
      for (const { name, at } of regionMapIcons(region)) {
        // Inside the map, a step off the place it marks, so that place's marker still shows.
        expect(at.x, `${region} ${name}`).toBeGreaterThan(layout.bounds.min + 1);
        expect(at.x, `${region} ${name}`).toBeLessThan(layout.bounds.max - 1);
        expect(at.z, `${region} ${name}`).toBeGreaterThan(layout.bounds.min + 1);
        expect(at.z, `${region} ${name}`).toBeLessThan(layout.bounds.max - 1);
        const source = layout.decor.filter(
          (d) => d.asset === 'well' || d.asset === 'spring_marker',
        );
        if (name === 'water')
          expect(source.some((d) => Math.hypot(d.x - at.x, d.z - at.z) < 2.5)).toBe(true);
      }
    }
  });

  it("are drawn on the lanes map, in glyphs the minimap keeps upright as it does Capernaum's", () => {
    const state = { ...district(), region: 'capernaum-lanes' as const };
    for (const large of [false, true]) {
      const svg = neighborhoodMap(state, large)!;
      expect(svg.match(/data-map-icon="water"/g)).toHaveLength(1);
      expect(svg.match(/data-map-icon="bakery"/g)).toHaveLength(1);
      expect(svg.match(/class="map-icon-glyph"/g)).toHaveLength(2);
    }
  });
});
