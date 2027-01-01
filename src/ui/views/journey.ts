import { isLakeRegion } from '../../game/lake/types';
import type { GameState } from '../../game/types';
import type { ExplorationRegion } from '../../game/campaign/types';
import { journeyPlaces, knownRegions, travelerRegion } from '../../content/journey';
import { gateways, nextGateway } from '../../content/campaign/places';
import { regions } from '../../content/regions';
import { isRoadRegion } from '../../game/road/types';
import { markedTarget } from '../../game/quest';
import { trackedChapter } from '../../content/campaign/chapters';
import { toLandmark } from './journal';
import { placeMark } from '../place-marks';
import { escapeHtml as esc, icon } from '../icons';

const labels: Record<ExplorationRegion, string[]> = {
  capernaum: ['Capernaum'],
  'capernaum-lanes': ['Capernaum', 'lanes'],
  'gathering-house': ['Gathering', 'house'],
  bakehouse: ['Bakehouse'],
  'galilean-road': ['Galilean road'],
  'roadside-farm': ['Roadside farm'],
  'nain-gate': ['Nain'],
  'galilee-water': ['Lake crossing'],
  'reed-landing': ['Reed landing'],
  'sheltered-cove': ['Sheltered cove'],
};

/**
 * The lake painted under the boat's places, Capernaum on its north shore. The shore keeps below
 * the names of Capernaum and the bakehouse; land and water run past the map to its chart's edges.
 */
const JOURNEY_SHORE =
  'M-400 178C-60 176 58 170 76 204S86 262 140 264 230 256 290 262 420 268 800 260';
const WAVES = [
  [-70, 286],
  [-34, 326],
  [-20, 292],
  [98, 296],
  [232, 322],
  [352, 284],
  [404, 316],
  [448, 290],
] as const;
type Spot = { x: number; y: number };
/**
 * A way between two places. The boat's own waters lie between its two landings, so neither
 * landing's line runs over the other's, and the way down from Capernaum turns aside to them.
 */
function routeLine(a: Spot, b: Spot): string {
  const [from, to] = a.y < b.y ? [a, b] : [b, a];
  if (from.x === to.x || from.y === to.y) return `M${a.x} ${a.y}L${b.x} ${b.y}`;
  return `M${from.x} ${from.y}V${to.y - 31}H${to.x}V${to.y}`;
}

function journeyLake(bottom: number): string {
  const waves = WAVES.map(([x, y]) => `<path d="M${x - 6} ${y + 1}h3v-1h3v1h3v-1h3"/>`).join('');
  // Past the sides the chart's frame clips it; at the foot the legend follows, which the map
  // would paint over, so the water stops at the map's own edge.
  return `<g class="journey-map-lake" aria-hidden="true"><path class="journey-map-water" d="${JOURNEY_SHORE}V${bottom}H-400Z"/><path class="journey-map-shore" d="${JOURNEY_SHORE}"/><g class="journey-map-waves">${waves}</g><text class="journey-map-sea" x="230" y="292" text-anchor="middle">Sea of Galilee</text></g>`;
}

export function journeyMap(s: GameState): string {
  const known = knownRegions(s),
    here = travelerRegion(s),
    target = markedTarget(s),
    finished = trackedChapter(s).complete(s),
    next = finished ? undefined : gateways.find((g) => g.id === target);
  const visible = Object.keys(journeyPlaces).filter(
    (id) =>
      id === 'capernaum' ||
      (isLakeRegion(id)
        ? s.road.chapter.stage === 'complete'
        : isRoadRegion(id)
          ? s.campaign.roof.stage === 'complete'
          : s.episode.stage === 'complete'),
  ) as ExplorationRegion[];
  const connections = gateways
    .filter((g) => visible.includes(g.from) && visible.includes(g.to))
    .filter(
      (g, i, all) =>
        all.findIndex(
          (other) =>
            (other.from === g.from && other.to === g.to) ||
            (other.to === g.from && other.from === g.to),
        ) === i,
    );
  const points = visible.map((id) => journeyPlaces[id]),
    left = Math.min(...points.map((p) => p.x)),
    right = Math.max(...points.map((p) => p.x)),
    top = Math.min(...points.map((p) => p.y)),
    bottom = Math.max(...points.map((p) => p.y)),
    // Room for a name each side, for the badge above and for two lines of a name below.
    width = Math.max(180, right - left + 92),
    height = Math.max(150, bottom - top + 88),
    minX = Math.round((left + right - width) / 2),
    minY = Math.round(top - 36 - (height - (bottom - top + 88)) / 2),
    // Its letters and drawings are bitmaps, so it is shown at one pixel a unit, or at two.
    most = height > 265 ? 1 : 2;
  const routes = connections
    .map((g) => {
      const a = journeyPlaces[g.from],
        b = journeyPlaces[g.to],
        tracked = next && (next.id === g.id || (next.from === g.to && next.to === g.from)),
        visited = known.includes(g.from) && known.includes(g.to);
      return `<path class="journey-map-route ${tracked ? 'tracked' : ''}" d="${routeLine(a, b)}" ${visited ? '' : 'stroke-dasharray="5 4"'}/>`;
    })
    .join('');
  const places = visible
    .map((id, index) => {
      const p = journeyPlaces[id],
        status = id === here ? 'here' : known.includes(id) ? 'visited' : 'unvisited',
        badge = index < 9 ? 16 : 22,
        name = (part: string) =>
          `<text class="${part}" text-anchor="middle" y="29">${labels[id].map((line, row) => `<tspan x="0" dy="${row ? '14' : '0'}">${esc(line)}</tspan>`).join('')}</text>`;
      return `<g class="journey-map-place ${status}${isLakeRegion(id) ? ' afloat' : ''}" transform="translate(${p.x} ${p.y})"><title>${esc(regions[id].title)} · ${id === here ? 'You are here' : known.includes(id) ? 'Visited' : 'Not yet visited'}</title>${name('journey-map-halo')}<rect class="journey-map-marker" x="-14.5" y="-14.5" width="29" height="29"/>${id === here ? '<rect class="journey-map-current" x="-17" y="-17" width="34" height="34"/>' : ''}${placeMark(id)}<g class="journey-map-badge"><rect class="journey-map-number-back" x="8.5" y="-21.5" width="${badge - 1}" height="15"/><text class="journey-map-number" x="${8 + badge / 2}" y="-10" text-anchor="middle">${index + 1}</text></g>${name('journey-map-label')}</g>`;
    })
    .join('');
  return `<section class="journey-atlas-surface" aria-label="Journey map"><div class="journey-guidance"><div>${icon('compass')}<div><strong>You are ${esc(regions[here].where)}.</strong><p>${next ? 'Next passage for your tracked story: ' + esc(next.name) + '.' : finished ? 'Your tracked story is complete. Choose any destination to explore.' : target ? 'Your tracked destination is within this region.' : 'Your tracked story is a search. Look for the place yourself, or review your clues in the journal.'}</p></div></div>${next ? `<button class="primary-button" data-action="travel" data-value="${next.id}">Approach the next passage ${icon('arrow')}</button>` : ''}</div><div class="journey-atlas"><figure class="journey-chart"><div class="journey-chart-title"><span>GALILEE</span><span>${visible.filter((id) => known.includes(id)).length} / ${visible.length} places visited</span></div><svg class="journey-map" style="--journey-map-units:${width};--journey-map-most:${most}" viewBox="${minX} ${minY} ${width} ${height}" role="img" aria-label="Connected places. You are ${esc(regions[here].where)}. ${visible.map((id) => esc(regions[id].title)).join(', ')}."><desc>Solid paths join visited places. Dashed paths lead to places still to discover. Numbers match the destination list.</desc>${visible.some(isLakeRegion) ? journeyLake(minY + height) : ''}${routes}${places}</svg><figcaption class="journey-map-legend"><span><i class="journey-key-here" aria-hidden="true"></i>You are here</span>${visible.some((id) => id !== here && known.includes(id)) ? '<span><i class="journey-key-visited" aria-hidden="true"></i>Visited</span>' : ''}${visible.some((id) => id !== here && !known.includes(id)) ? '<span><i class="journey-key-unvisited" aria-hidden="true"></i>Not yet visited</span>' : ''}<span class="journey-key-paths">Numbers match the destination list</span></figcaption></figure><div class="journey-destinations" aria-label="Connected destinations">${visible
    .map((id, index) => {
      const p = journeyPlaces[id],
        doorway = nextGateway(here, id);
      return `<article class="journey-destination ${id === here ? 'current' : ''}"><header><span class="journey-destination-number" aria-hidden="true">${index + 1}</span><div><h3>${esc(regions[id].title)}</h3><span class="journey-destination-status">${id === here ? 'You are here' : known.includes(id) ? 'Visited' : 'Not yet visited'}</span></div></header><p>${esc(p.description)}</p>${doorway ? `<p class="journey-next-passage">From here: ${esc(gateways.find((g) => g.id === doorway)!.name)}</p>` : ''}<button class="secondary-button" data-action="travel" data-value="${p.destination}">${id === here ? esc(toLandmark(id)) : 'Follow the path'} ${icon('arrow')}</button></article>`;
    })
    .join(
      '',
    )}</div></div>${s.road.company.stage !== 'not-started' ? `<aside class="journey-companion"><h3>Neri&nbsp;· ${esc(regions[s.road.company.region].title)}</h3><p>${s.road.company.stage === 'complete' ? 'Resting in the courtyard after your walk.' : 'Waiting or walking at your shared pace. He stays here if you take another exit.'}</p><button class="secondary-button" data-action="travel" data-value="neri">Find Neri</button><button class="secondary-button" data-action="road-company">See your route together</button></aside>` : ''}<p class="content-note">Travel takes place on foot or aboard your ordinary boat. Solid lines join visited places. Dashed lines lead to places still to discover. This is a schematic of the game’s imagined, compressed journey; it does not show historical distances or the exact chronology of the Gospel accounts.</p></section>`;
}
