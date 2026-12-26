import type { GameState } from '../../game/types';
import {
  CHANNEL_IDS,
  REST_SUPPLIES,
  type ChannelId,
  type RestSite,
} from '../../game/galilee/types';
import {
  CHANNEL_CELLS,
  DIRECTIONS,
  ports,
  SPRING_HINTS,
  channelName,
  traceWater,
} from '../../game/galilee/channel';
import { checkArrangement, REST_LAYOUTS } from '../../game/galilee/arrangement';
import {
  galileeOffered,
  galileeBlocker,
  turnBlocker,
  galileeInReach,
} from '../../content/galilee/actions';
import { allGalileePlaces, localGalileePlaces } from '../../content/galilee/places';
import { inSentence } from '../../content/region';
import { galileeText } from '../../content/galilee/conversations';
import { galileeGoal } from '../../game/galilee/objectives';
import { heldReturn } from '../../game/life/objectives';
import { chapters, storyStatus } from '../../content/campaign/chapters';
import type { JournalFilter } from './journal';
import { escapeHtml as esc } from '../icons';
import { statusPill, trackButton } from './story-parts';
import { restSupplyStatus } from './item-status';
import { storySteps } from './steps';
import { itemArtwork } from '../item-art';
const button = (label: string, action: string, value: string, disabled = false) =>
  `<button class="secondary-button" data-action="${action}" data-value="${esc(value)}" ${disabled ? 'disabled' : ''}>${esc(label)}</button>`;

export function channelPlan(s: GameState): string {
  const p = s.galilee.spring,
    flow = traceWater(p.turns);
  const wet = new Set(p.tested ? flow.path : []);
  // Each section is named as it is in the world and on its button: the bending channel is Bending.
  const label = (id: ChannelId) => {
    const name = channelName(id).replace(/^The | channel$/g, '');
    return name[0]!.toUpperCase() + name.slice(1);
  };
  // Laid out in even numbers, so its lines lie on whole pixels at one, one and a half and two.
  const tile = 52,
    trough = (d: string, water: boolean) =>
      `<path class="trough" d="${d}"/><path class="${water ? 'water' : 'bed'}" d="${d}"/>`;
  const cell = (id: ChannelId) => {
    const c = CHANNEL_CELLS[id],
      x = 66 + c.x * 60,
      // Rows stand a tile and a label apart, so each name sits clear of the tile below it.
      y = 104 - c.z * 74;
    // From one open end through the middle to the other, so a bend keeps its outer corner.
    const [from, to] = ports(id, p.turns[id]).map((d) =>
      [
        [x, y - tile / 2],
        [x + tile / 2, y],
        [x, y + tile / 2],
        [x - tile / 2, y],
      ][d]!.join(' '),
    );
    return `<g data-channel="${id}"><rect class="slab" x="${x - 25}" y="${y - 25}" width="50" height="50"/>${trough(`M${from}L${x} ${y}L${to}`, wet.has(id))}<text x="${x}" y="${y + 39}" text-anchor="middle">${label(id)}</text></g>`;
  };
  const basin = (id: 'north' | 'south') => {
    const y = id === 'north' ? 30 : 178,
      filled = p.tested && flow.outlet === id;
    return `<g><rect class="slab" x="161" y="${y - 25}" width="54" height="50"/><rect class="basin${filled ? ' filled' : ''}" x="167" y="${y - 19}" width="42" height="38"/><text x="188" y="${y + 39}" text-anchor="middle">${id === 'north' ? 'North' : 'South'} basin</text></g>`;
  };
  return `<figure class="channel-plan"><svg viewBox="0 0 228 224" style="--plan-wide:228" role="img" aria-label="Channel plan. Source west of entry; the bending section east of entry; north and south branches each lead east to a basin."><text x="2" y="90">Source</text>${trough('M2 104H40', true)}${CHANNEL_IDS.map(cell).join('')}${basin('north')}${basin('south')}<text x="2" y="14">North ↑</text></svg><figcaption>Open ends must meet. Blue marks the water from your latest test.</figcaption></figure><ul class="channel-directions">${CHANNEL_IDS.map(
    (id) =>
      `<li><span><strong>${label(id)}</strong>: ${ports(id, p.turns[id])
        .map((d) => DIRECTIONS[d])
        .join(
          ' / ',
        )}</span>${button('Approach ' + inSentence(channelName(id)), 'travel', 'channel-' + id)}</li>`,
  ).join('')}</ul>`;
}
function restPlan(s: GameState, site: RestSite): string {
  const r = s.galilee.shelter,
    selected = r.site === site;
  return `<section class="rest-plan" aria-label="Resting place plan"><h3>${esc(REST_LAYOUTS[site].title)}</h3><p>Approach from the south. ${selected && r.placed.includes('screen') ? 'Screen on the ' + DIRECTIONS[r.screen] + ' side.' : 'The screen has not been placed here.'}</p><div class="rest-sockets">${REST_SUPPLIES.map((id) => `<div class="rest-socket ${selected && r.placed.includes(id) ? 'filled' : ''}"><span class="rest-supply-art" aria-hidden="true">${itemArtwork('rest-' + id)}</span><strong>${id}</strong><small>${esc(restSupplyStatus(s, id, site))}</small></div>`).join('')}</div>${selected && r.checked ? `<p class="work-result" role="status">${esc(checkArrangement(r).message)}</p>` : ''}</section>`;
}
export function galileeContext(
  id: string,
  s: GameState,
): { title: string; body: string } | undefined {
  // As the place stands now, so a renamed one is headed by its present name.
  const place =
    localGalileePlaces(s).find((p) => p.id === id) ?? allGalileePlaces.find((p) => p.id === id);
  if (!place || s.campaign.roof.stage !== 'complete') return;
  const spring = id.startsWith('spring-') || id.startsWith('channel-'),
    p = s.galilee.spring,
    r = s.galilee.shelter;
  const actions = galileeOffered(s, id);
  const held = heldReturn(s);
  const rotation =
    id.startsWith('channel-') && CHANNEL_IDS.includes(id.slice(8) as ChannelId)
      ? (id.slice(8) as ChannelId)
      : null;
  // Empty hands are asked for only where something here takes them.
  const wantsHands =
    actions.some((a) => a.freeHands) ||
    (!!rotation && p.stage === 'working' && p.cleared.length === 2);
  const aside = held && held.target !== id && wantsHands;
  // Where the held thing goes is said above the work, so the work says only that it waits.
  const reason = (blocker: string | undefined) =>
    aside && blocker === held.text ? 'Your hands are full.' : blocker;
  const turning = rotation && reason(turnBlocker(s, id));
  // A reason that holds back several answers alike is said once, under them all, rather
  // than under each in turn.
  const blockers = actions.map((a) => reason(galileeBlocker(s, a)));
  const shared = (blocker: string | undefined) =>
    !!blocker && blockers.filter((other) => other === blocker).length > 1;
  return {
    title: place.name,
    body: `<div class="galilee-work"><p class="eyebrow">ORIGINAL ${place.kind === 'person' ? 'CONVERSATION' : 'NARRATION'} · ${spring ? 'A SPRING FOR TRAVELERS' : 'ROOM UNDER THE OLIVES'}</p><p class="panel-lead">${esc(galileeText(id, s))}</p>${aside ? `<aside class="held-notice"><p>${esc(held.text)}</p>${button('Find the return point', 'travel', held.target)}</aside>` : ''}${spring && p.stage !== 'not-started' ? channelPlan(s) : ''}${id === 'rest-shade' || id === 'rest-breeze' ? restPlan(s, id === 'rest-shade' ? 'shade' : 'breeze') : ''}<div class="context-actions">${actions
      .map((a, i) => {
        const blocker = blockers[i];
        return `<div>${button(a.label, 'galilee-action', a.id, !!blocker)}${blocker && !shared(blocker) ? `<p class="action-blocker">${esc(blocker)}</p>` : ''}</div>`;
      })
      .join('')}${[...new Set(blockers.filter(shared))]
      .map((blocker) => `<p class="action-blocker">${esc(blocker!)}</p>`)
      .join(
        '',
      )}${rotation && p.stage !== 'complete' ? `<div>${button('Turn this section clockwise', 'galilee-turn', rotation + ':' + p.turns[rotation], !!turning)}${turning ? `<p class="action-blocker">${esc(turning)}</p>` : ''}</div>` : ''}${(id === 'rest-shade' || id === 'rest-breeze') && r.site === id.slice(5) && r.stage === 'arranging' && r.placed.includes('screen') ? button('Move the screen clockwise', 'galilee-screen', String(r.screen), !!s.campaign.carrying || !galileeInReach(s, id)) : ''}</div>${spring && p.tested ? `<p class="work-result" role="status">${esc(traceWater(p.turns).message)}</p>` : ''}${spring && !['not-started', 'complete'].includes(p.stage) ? `<details class="work-hints"><summary>Help with the channel</summary><p>${esc(SPRING_HINTS[p.hint])}</p>${p.hint < 3 ? button('Show a more specific hint', 'galilee-hint', '') : ''}</details>` : ''}${r.stage === 'ready' && !spring && id !== 'leah' ? button('Return to Leah to remember', 'travel', 'leah') : ''}</div>`,
  };
}
export function galileeSummary(s: GameState, filter: JournalFilter): string {
  // A journal filtered to another story shows no empty, named section of Galilee's.
  if (filter !== 'all' && filter !== 'spring' && filter !== 'shelter') return '';
  return `<section class="campaign-stories" aria-label="Living Galilee stories">${(
    ['spring', 'shelter'] as const
  )
    .filter((id) => filter === 'all' || filter === id)
    .map((id) => {
      const goal = galileeGoal({ ...s, tracking: id })!,
        c = chapters[id];
      return `<article><p class="eyebrow">${esc(c.label)}</p><h3>${esc(c.title)}</h3>${statusPill(storyStatus(s, id))}<p>${esc(goal.text)}</p>${storySteps(goal)}${c.available(s) ? trackButton(s, id) + button(goal.done ? (id === 'spring' ? 'Visit the spring again' : 'Visit Leah again') : 'Find the next stop', 'travel', goal.target) : ''}</article>`;
    })
    .join('')}</section>`;
}
