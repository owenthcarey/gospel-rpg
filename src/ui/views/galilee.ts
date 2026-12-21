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
  traceWater,
} from '../../game/galilee/channel';
import { checkArrangement, REST_LAYOUTS } from '../../game/galilee/arrangement';
import {
  galileeOffered,
  galileeBlocker,
  canTurnChannel,
  galileeInReach,
} from '../../content/galilee/actions';
import { allGalileePlaces, channelName, localGalileePlaces } from '../../content/galilee/places';
import { inSentence } from '../../content/region';
import { galileeText } from '../../content/galilee/conversations';
import { galileeGoal } from '../../game/galilee/objectives';
import { heldReturn } from '../../game/life/objectives';
import { chapters, storyStatus, trackLabel } from '../../content/campaign/chapters';
import type { JournalFilter } from './journal';
import { escapeHtml as esc } from '../icons';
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
  const cell = (id: ChannelId) => {
    const c = CHANNEL_CELLS[id],
      x = 90 + c.x * 95,
      // Rows stand a tile and a label apart, so each name sits clear of the tile below it.
      y = 150 - c.z * 100;
    const delta = [
      [0, -31],
      [31, 0],
      [0, 31],
      [-31, 0],
    ];
    return `<g data-channel="${id}"><rect x="${x - 36}" y="${y - 36}" width="72" height="72" rx="1" fill="#ddd0a3" stroke="#6c6348"/><path d="${ports(
      id,
      p.turns[id],
    )
      .map((d) => `M${x},${y}l${delta[d]![0]},${delta[d]![1]}`)
      .join(
        ' ',
      )}" fill="none" stroke="${wet.has(id) ? '#247784' : '#786e51'}" stroke-width="12"/><text x="${x}" y="${y + 48}" text-anchor="middle">${label(id)}</text></g>`;
  };
  return `<figure class="channel-plan"><svg viewBox="0 0 360 310" role="img" aria-label="Channel plan. Source west of entry; the bending section east of entry; north and south branches each lead east to a basin."><text x="9" y="140">Source</text><path d="M7 150H54" stroke="#247784" stroke-width="9"/>${CHANNEL_IDS.map(cell).join('')}${(['north', 'south'] as const).map((id) => `<g><rect x="246" y="${id === 'north' ? 26 : 226}" width="67" height="48" rx="1" fill="${p.tested && flow.outlet === id ? '#247784' : '#a8916a'}" stroke="#6c6348"/><text x="279" y="${id === 'north' ? 94 : 294}" text-anchor="middle">${id === 'north' ? 'North' : 'South'} basin</text></g>`).join('')}<text x="338" y="18">N ↑</text></svg><figcaption>Open ends must meet. Blue marks the water from your latest test.</figcaption></figure><ul class="channel-directions">${CHANNEL_IDS.map(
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
  // A reason that holds back several answers alike is said once, under them all, rather
  // than under each in turn.
  const blockers = actions.map((a) => galileeBlocker(s, a));
  const shared = (blocker: string | undefined) =>
    !!blocker && blockers.filter((other) => other === blocker).length > 1;
  const held = heldReturn(s);
  const rotation =
    id.startsWith('channel-') && CHANNEL_IDS.includes(id.slice(8) as ChannelId)
      ? (id.slice(8) as ChannelId)
      : null;
  return {
    title: place.name,
    body: `<div class="galilee-work"><p class="eyebrow">ORIGINAL ${place.kind === 'person' ? 'CONVERSATION' : 'NARRATION'} · ${spring ? 'A SPRING FOR TRAVELERS' : 'ROOM UNDER THE OLIVES'}</p><p class="panel-lead">${esc(galileeText(id, s))}</p>${held && held.target !== id ? `<aside class="held-notice"><p>${esc(held.text)}</p>${button('Find the return point', 'travel', held.target)}</aside>` : ''}${spring && p.stage !== 'not-started' ? channelPlan(s) : ''}${id === 'rest-shade' || id === 'rest-breeze' ? restPlan(s, id === 'rest-shade' ? 'shade' : 'breeze') : ''}<div class="context-actions">${actions
      .map((a, i) => {
        const blocker = blockers[i];
        return `<div>${button(a.label, 'galilee-action', a.id, !!blocker)}${blocker && !shared(blocker) ? `<p class="action-blocker">${esc(blocker)}</p>` : ''}</div>`;
      })
      .join('')}${[...new Set(blockers.filter(shared))]
      .map((blocker) => `<p class="action-blocker">${esc(blocker!)}</p>`)
      .join(
        '',
      )}${rotation && p.stage !== 'complete' ? `${button('Turn this section clockwise', 'galilee-turn', rotation + ':' + p.turns[rotation], !canTurnChannel(s, id))}<p>Turn with free hands after inspecting and clearing both ends.</p>` : ''}${(id === 'rest-shade' || id === 'rest-breeze') && r.site === id.slice(5) && r.stage === 'arranging' && r.placed.includes('screen') ? button('Move the screen clockwise', 'galilee-screen', String(r.screen), !!s.campaign.carrying || !galileeInReach(s, id)) : ''}</div>${spring && p.tested ? `<p class="work-result" role="status">${esc(traceWater(p.turns).message)}</p>` : ''}${spring && !['not-started', 'complete'].includes(p.stage) ? `<details class="work-hints"><summary>Help with the channel</summary><p>${esc(SPRING_HINTS[p.hint])}</p>${p.hint < 3 ? button('Show a more specific hint', 'galilee-hint', '') : ''}</details>` : ''}${r.stage === 'ready' && !spring && id !== 'leah' ? button('Return to Leah to remember', 'travel', 'leah') : ''}</div>`,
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
      return `<article><p class="eyebrow">${esc(c.label)}</p><h3>${esc(c.title)}</h3><span class="status-pill">${storyStatus(s, id).replaceAll('-', ' ')}</span><p>${esc(goal.text)}</p>${storySteps(goal)}${c.available(s) ? (trackLabel(s, id) ? button(trackLabel(s, id)!, 'track-story', id) : '') + button(goal.done ? (id === 'spring' ? 'Visit the spring again' : 'Visit Leah again') : 'Find the next stop', 'travel', goal.target) : ''}</article>`;
    })
    .join('')}</section>`;
}
