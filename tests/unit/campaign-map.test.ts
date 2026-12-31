import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseSave } from '../../src/persistence/schema';
import { neighborhoodMap } from '../../src/ui/views/campaign';
import * as region from '../../src/content/region';
import { journeyMap } from '../../src/ui/views/journey';
import { journeyPlaces } from '../../src/content/journey';
import { placeMarkColors, placeMarkRows } from '../../src/ui/place-marks';
import type { ExplorationRegion } from '../../src/game/campaign/types';
import { regions } from '../../src/content/regions';
import { objectiveTarget, transition } from '../../src/game/quest';
import { trackedChapter } from '../../src/content/campaign/chapters';
import { action, completedEpisode, district, gateway } from '../helpers/campaign';
import { completedRoof } from '../helpers/road';

const fixture = (name: string) =>
  parseSave(JSON.parse(readFileSync(`tests/fixtures/saves/${name}`, 'utf8'))).state;
const marker = (svg: string, id: string) =>
  svg.match(new RegExp(`<circle data-map-place="${id}"[^>]+/>`))![0];

describe('campaign map markers', () => {
  it.each([false, true])(
    'renders the unfinished tracked passage immediately (large=%s)',
    (large) => {
      const state = fixture('v7-road-investigation.json');
      state.tracking = 'nain';
      const before = structuredClone(state);
      const svg = neighborhoodMap(state, large)!;
      const passage = marker(svg, 'to-nain');
      expect(passage).toContain('map-target');
      expect(passage).toContain('cx="96" cy="24"');
      expect(passage).toContain(`r="${large ? 3 : 2}"`);
      expect(svg.match(/map-target/g)).toHaveLength(1);
      expect(svg.match(/data-map-place=/g)).toHaveLength(region.activeInteractables(state).length);
      expect(marker(svg, 'road-spring')).not.toContain('map-target');
      expect(state).toEqual(before);
    },
  );

  it('highlights the return passage for an unfinished story inside the bakehouse', () => {
    const state = fixture('v6-interrupted-repair.json');
    const passage = marker(neighborhoodMap(state, true)!, 'bakehouse-exit');
    expect(passage).toContain('map-target');
    expect(passage).toContain('cx="96" cy="168"');
    expect(passage).toContain('data-map-kind="place"');
  });

  it('keeps completed tracking from highlighting its remaining return destination', () => {
    const state = fixture('v7-road-complete.json');
    state.tracking = 'trail';
    const svg = neighborhoodMap(state, true)!;
    expect(marker(svg, 'nain-viewpoint')).toContain('r="3"');
    expect(svg).not.toContain('map-target');
    expect(svg.match(/data-map-place=/g)).toHaveLength(region.activeInteractables(state).length);
  });

  it('follows the next tracked chapter after the completed Nain account', () => {
    const state = fixture('v7-road-complete.json');
    expect(marker(neighborhoodMap(state, true)!, 'nain-exit')).toContain('map-target');
  });
});

function returnedPouch() {
  return [
    'life-thread-accept',
    'life-clue-water',
    'life-clue-cloth',
    'life-identify',
    'life-take-pouch',
    'life-return-pouch',
  ].reduce((state, id) => action(state, id), district());
}
const destinationCommands = (html: string) =>
  [...html.matchAll(/<article class="journey-destination[^"]*">([\s\S]*?)<\/article>/g)].map(
    (match) => match[1]!.match(/data-action="travel" data-value="([^"]+)"/)![1]!,
  );
const passageCommand = (html: string, id: string) =>
  html.includes(
    `class="primary-button" data-action="travel" data-value="${id}">Approach the next passage`,
  );

describe('Journey map respects the tracked story completion boundary', () => {
  it.each(['route', 'welcome'] as const)(
    'stops directing the completed Ruth %s ending from the shore without cancelling another route',
    (ending) => {
      const ended = action(returnedPouch(), 'life-ending-' + ending);
      const shore = gateway(ended, 'to-shore');
      const state = transition(shore, { type: 'route-select', target: 'hannah' });
      expect(state.tracking).toBe('belonging');
      expect(state.life.thread).toMatchObject({ stage: 'complete', ending });
      expect(state.region).toBe('capernaum');
      expect(state.connection.route?.target).toBe('hannah');
      expect(objectiveTarget(state)).toBe('to-lanes');
      expect(trackedChapter(state).complete(state)).toBe(true);
      const before = structuredClone(state),
        html = journeyMap(state);
      expect(html).toContain('Your tracked story is complete. Choose any destination to explore.');
      expect(html).not.toContain('Next passage for your tracked story:');
      expect(html).not.toContain('Approach the next passage');
      expect(html).not.toContain('class="journey-map-route tracked"');
      expect(destinationCommands(html)).toEqual([
        'shore',
        'water-point',
        'house-viewpoint',
        'hannah',
      ]);
      expect(html).toContain('Walk to the Sea of Galilee');
      expect(state).toEqual(before);
    },
  );

  it('does not imply a remaining local task when a completed story is viewed beside Ruth', () => {
    const state = action(returnedPouch(), 'life-ending-route');
    expect(state.region).toBe('capernaum-lanes');
    expect(objectiveTarget(state)).toBe('ruth');
    const before = structuredClone(state),
      html = journeyMap(state);
    expect(html).toContain('Your tracked story is complete. Choose any destination to explore.');
    expect(html).not.toContain('Your tracked destination is within this region.');
    expect(destinationCommands(html)).toContain('water-point');
    expect(html).toContain('Walk to the water point');
    expect(state).toEqual(before);
  });

  it('keeps the real return passage after pouch return until an ending is chosen', () => {
    const state = gateway(returnedPouch(), 'to-shore');
    expect(state.life.thread.stage).toBe('returned');
    expect(state.tracking).toBe('belonging');
    expect(trackedChapter(state).complete(state)).toBe(false);
    expect(objectiveTarget(state)).toBe('to-lanes');
    const before = structuredClone(state),
      html = journeyMap(state);
    expect(passageCommand(html, 'to-lanes')).toBe(true);
    expect(html).toContain('Next passage for your tracked story: Continue to the lanes.');
    // Each place's card names the way out from where the traveler stands, not a next task.
    expect(html).toContain('<p class="journey-next-passage">From here: Continue to the lanes</p>');
    expect(html).not.toContain('Next: ');
    expect(html).toContain('class="journey-map-route tracked"');
    expect(html).not.toContain('Your tracked story is complete.');
    expect(state).toEqual(before);
  });

  it('keeps Main automatically directing the unfinished Roof chapter after the actual Chapter I reflection', () => {
    const state = completedEpisode();
    expect(state.tracking).toBe('main');
    expect(state.episode.stage).toBe('complete');
    expect(trackedChapter(state).id).toBe('roof');
    expect(trackedChapter(state).complete(state)).toBe(false);
    expect(objectiveTarget(state)).toBe('to-lanes');
    const before = structuredClone(state),
      html = journeyMap(state);
    expect(passageCommand(html, 'to-lanes')).toBe(true);
    expect(html).toContain('class="journey-map-route tracked"');
    expect(html).not.toContain('Your tracked story is complete.');
    expect(state).toEqual(before);
  });

  it('keeps Main automatically directing Nain after the actual Roof reflection and return to the shore', () => {
    const main = transition(completedRoof(), { type: 'track-story', story: 'main' });
    const state = gateway(gateway(main, 'house-exit'), 'to-shore');
    expect(state.tracking).toBe('main');
    expect(state.campaign.roof.stage).toBe('complete');
    expect(trackedChapter(state).id).toBe('nain');
    expect(trackedChapter(state).complete(state)).toBe(false);
    expect(objectiveTarget(state)).toBe('to-lanes');
    const before = structuredClone(state),
      html = journeyMap(state);
    expect(passageCommand(html, 'to-lanes')).toBe(true);
    expect(html).toContain('class="journey-map-route tracked"');
    expect(html).not.toContain('Your tracked story is complete.');
    expect(state).toEqual(before);
  });

  it('labels each place on the journey map with a short form of its own title', () => {
    const html = journeyMap(fixture('v7-road-complete.json'));
    const places = [
      ...html.matchAll(
        /<title>([^<·]+) · [^<]*<\/title>.*?<text class="journey-map-label"[^>]*>(.*?)<\/text>/g,
      ),
    ];
    expect(places.length).toBeGreaterThanOrEqual(6);
    for (const [, title, label] of places) {
      const short = label!
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      // "The shore" for Capernaum and "Reed shore" for the reed landing named places the
      // list beside the map called otherwise.
      expect(title!.trim().toLowerCase(), short).toContain(short.toLowerCase());
    }
  });

  // The key explained "Not yet visited" to a traveler who had been everywhere.
  it('keys only the marks the journey map has', () => {
    const keyed = (name: string, everywhere = false) => {
      const state = fixture(name);
      if (everywhere)
        for (const id of Object.keys(regions) as (keyof typeof regions)[])
          Object.assign(state.campaign.visited, { [id]: true });
      const html = journeyMap(state);
      const drawn = new Set(
        [...html.matchAll(/class="journey-map-place ([a-z]+)/g)].map(([, status]) => status!),
      );
      const key = [...html.matchAll(/class="journey-key-(here|visited|unvisited)"/g)].map(
        ([, status]) => status!,
      );
      expect(new Set(key), name).toEqual(drawn);
      return key;
    };
    expect(keyed('v1-arrival.json')).toEqual(['here']);
    expect(keyed('v10-way-home-complete.json')).toEqual(['here', 'visited', 'unvisited']);
    expect(keyed('v10-way-home-complete.json', true)).toEqual(['here', 'visited']);
    expect(keyed('v7-road-investigation.json')).toContain('unvisited');
  });

  /**
   * The journey map was boxes and lines on bare parchment, the lake's places a row along
   * its foot, though Capernaum stands on the lake and the boat crosses open water.
   */
  it('paints the lake under the boat’s places once the lake is open, Capernaum on its shore', () => {
    const before = journeyMap(fixture('v7-road-investigation.json'));
    expect(before).not.toContain('journey-map-lake');
    const html = journeyMap(fixture('v9-across-the-lake-complete.json'));
    expect(html.match(/class="journey-map-lake"/g)).toHaveLength(1);
    expect(html).toContain('>Sea of Galilee</text>');
    // Painted beneath the routes and the places.
    expect(html.indexOf('journey-map-lake')).toBeLessThan(html.indexOf('journey-map-route'));
    const afloat = [
      ...html.matchAll(/class="journey-map-place [a-z]+ afloat"[^>]*><title>([^·<]+)/g),
    ];
    expect(afloat.map((m) => m[1]!.trim())).toEqual([
      regions['galilee-water'].title,
      regions['reed-landing'].title,
      regions['sheltered-cove'].title,
    ]);
    expect(html.match(/ afloat"/g)).toHaveLength(3);
  });

  /**
   * The crossing's way to the cove ran along its way to the reeds, so the cove seemed to lie
   * beyond them, and where only one landing had been seen its solid line hid the other's dashes.
   */
  it('draws no way over another, or over a place it does not lead to', () => {
    const html = journeyMap(fixture('v10-way-home-complete.json'));
    const ways = [...html.matchAll(/class="journey-map-route [^"]*" d="([^"]+)"/g)].map(([, d]) => {
      let x = 0,
        y = 0;
      const corners = [...d!.matchAll(/([MLHV])([\d.-]+)(?: ([\d.-]+))?/g)].map(([, to, a, b]) => {
        if (to === 'V') y = +a!;
        else {
          x = +a!;
          if (to !== 'H') y = +b!;
        }
        return { x, y };
      });
      // Every pixel along it, for these run only along rows and columns.
      const points = new Set<string>();
      corners.slice(1).forEach((end, i) => {
        const start = corners[i]!;
        expect(start.x === end.x || start.y === end.y, d).toBe(true);
        const steps = Math.abs(end.x - start.x) + Math.abs(end.y - start.y);
        for (let k = 0; k <= steps; k++)
          points.add(
            `${start.x + Math.sign(end.x - start.x) * k},${start.y + Math.sign(end.y - start.y) * k}`,
          );
      });
      return { points, ends: [corners[0]!, corners.at(-1)!].map((p) => `${p.x},${p.y}`) };
    });
    const middles = Object.values(journeyPlaces).map((p) => `${p.x},${p.y}`);
    expect(ways.length).toBeGreaterThan(8);
    ways.forEach((way, i) => {
      for (const middle of middles)
        expect(way.points.has(middle), `${way.ends.join(' to ')} over ${middle}`).toBe(
          way.ends.includes(middle),
        );
      for (const other of ways.slice(i + 1)) {
        const shared = [...way.points].filter((p) => other.points.has(p) && !middles.includes(p));
        expect(shared, `${way.ends.join(' to ')} along ${other.ends.join(' to ')}`).toEqual([]);
      }
    });
  });

  it('gives each place a drawing of its own, sixteen cells a side', () => {
    const drawn = Object.keys(journeyPlaces).map((id) => {
      const rows = placeMarkRows(id as ExplorationRegion);
      expect(rows, id).toHaveLength(16);
      for (const row of rows) {
        expect(row, id).toHaveLength(16);
        for (const cell of row) if (cell !== '.') expect(placeMarkColors, id).toHaveProperty(cell);
      }
      return rows.join();
    });
    expect(new Set(drawn).size).toBe(drawn.length);
  });

  it('fits its chart at one pixel a unit, or two while few places are known', () => {
    for (const [save, most, wide, high] of [
      ['v1-arrival', 2, 180, 265],
      ['v5-carrying-water', 2, 182, 265],
      ['v10-way-home-complete', 1, 364, 380],
    ] as const) {
      const html = journeyMap(fixture(`${save}.json`));
      expect(html, save).toContain(`--journey-map-most:${most}"`);
      const box = html
        .match(/class="journey-map"[^>]*viewBox="([^"]+)"/)![1]!
        .split(' ')
        .map(Number);
      // Whole numbers all, so every cell of its drawings lies on whole pixels.
      for (const n of box) expect(Number.isInteger(n), save).toBe(true);
      expect(box[2], save).toBeLessThanOrEqual(wide);
      expect(box[3], save).toBeLessThanOrEqual(high);
    }
  });
});
