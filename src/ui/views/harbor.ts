import { harborText } from '../../content/harbor/conversations';
import type { GameState } from '../../game/types';
import { harborActions } from '../../content/harbor/actions';
import { harborPlace, harborPlaces } from '../../content/harbor/places';
import { inSentence } from '../../content/region';
import {
  HARBOR_CELLS,
  HARBOR_HINTS,
  harborCellBlocked,
  traceHarbor,
} from '../../game/harbor/arrangement';
import { harborGoal } from '../../game/harbor/objectives';
import { chapters, storyStatus } from '../../content/campaign/chapters';
import { escapeHtml as esc } from '../icons';
import { followButton, statusPill, trackButton } from './story-parts';
import { storySteps } from './steps';
import { ownWords } from '../speech';
import type { JournalFilter } from './journal';
const button = (label: string, action: string, value = '', disabled = false) =>
  `<button class="secondary-button" data-action="${action}" data-value="${esc(value)}" ${disabled ? 'disabled' : ''}>${esc(label)}</button>`;
export function harborPlan(s: GameState): string {
  const h = s.harbor,
    result = traceHarbor(h);
  const cells = HARBOR_CELLS.map((c) => {
    const blocked = harborCellBlocked(h, c),
      onPath = h.tested && result.path.some((p) => p.x === c.x && p.z === c.z);
    const cargo =
      c.x === 0 && c.z === 2 && !h.cargo.nets
        ? 'Net cargo'
        : c.x === 2 && c.z === 0 && !h.cargo.jars
          ? 'Jar cargo'
          : '';
    const label =
      cargo ||
      (c.x === 1
        ? !blocked
          ? 'Plank'
          : 'Wet stone'
        : c.x === 0 && c.z === 1
          ? 'Entrance'
          : c.x === 2 && c.z === 1
            ? 'Landing'
            : 'Dry stone');
    const x = 8 + c.x * 80,
      y = 24 + (2 - c.z) * 52,
      ground = onPath ? 'traced' : blocked ? 'blocked' : c.x === 1 ? 'plank' : 'dry';
    return `<g data-harbor-cell="${c.x},${c.z}"><rect x="${x + 1}" y="${y + 1}" width="74" height="46" class="${ground}"/><text x="${x + 38}" y="${y + 28}" text-anchor="middle">${label}</text>${onPath ? `<path class="step" d="M${x + 66} ${y + 6}h4v4h-4z"/>` : ''}</g>`;
  }).join('');
  return `<figure class="harbor-plan"><div class="plan-ground"><svg viewBox="0 0 252 202" style="--plan-wide:252" role="img" aria-label="Landing plan: enter from the west, cross the wet middle strip on the north or south side, and reach the landing to the east."><text x="126" y="16" text-anchor="middle">North ↑ · West entrance → East landing</text>${cells}<text x="126" y="194" text-anchor="middle">${h.cleared ? 'Entrance rope coiled' : 'Loose rope across the entrance'}</text></svg></div><figcaption>Plank: ${h.plank === 'rack' ? 'on the rack' : h.plank + ' crossing'} · ${h.turn === 0 ? 'east–west' : 'north–south'}. Net cargo: ${h.cargo.nets ? 'stored' : 'north approach'}. Jar cargo: ${h.cargo.jars ? 'stored' : 'south approach'}.</figcaption></figure>${h.tested ? `<p class="harbor-test-result" role="status">${esc(result.message)}</p>` : ''}`;
}
export function harborHints(s: GameState): string {
  const h = s.harbor;
  if (h.stage === 'not-started' || h.stage === 'complete') return '';
  return `<details class="work-hints"><summary>Help with the landing</summary><p>${esc(HARBOR_HINTS[h.hint])}</p>${h.hint < 3 ? button('Show a more specific hint', 'harbor-action', 'hint') : ''}</details>`;
}
export function harborContext(
  id: string,
  s: GameState,
): { title: string; body: string } | undefined {
  const p = harborPlace(id);
  if (!p) return;
  const actions = harborActions(s).filter((a) => a.target === id);
  // Once the landing is clear, Eliab is simply company: the plan and the list of places to
  // approach belong to the work, and his window keeps to what he says.
  const settled = id === 'eliab' && s.harbor.stage === 'complete';
  const targets = harborPlaces
    .filter((p) => p.id !== id)
    // Inside the sentence a thing takes a lowercase article: Approach the crossing plank, the marks
    // on the landing; Eliab keeps his name as it is.
    .map((p) =>
      button(
        'Approach ' +
          (p.kind === 'person'
            ? p.name
            : /^(The|A|An) /.test(p.name)
              ? inSentence(p.name)
              : 'the ' + p.name.charAt(0).toLowerCase() + p.name.slice(1)),
        'travel',
        p.id,
      ),
    )
    .join('');
  const actionList = actions
    .map(
      (a) =>
        `<div>${button(a.label, 'harbor-action', a.id + '|' + a.event.expected, !!a.blocker)}${a.blocker ? `<p class="action-blocker">${esc(a.blocker)}</p>` : ''}</div>`,
    )
    .join('');
  return {
    title: p.name,
    body: `<section class="harbor-inspection"><p class="eyebrow">ORIGINAL ${id === 'eliab' ? 'DIALOGUE' : 'NARRATION'} · A CLEAR WAY TO THE WATER</p><p class="panel-lead">${esc(ownWords(harborText(id, s)))}</p><div class="context-actions">${actionList}</div>${
      settled
        ? ''
        : `${harborPlan(s)}${harborHints(s)}<details class="work-targets"><summary>Places around the landing</summary><div class="work-target-list">${targets}</div></details>`
    }${['not-started', 'complete'].includes(s.harbor.stage) ? '' : '<p class="content-note">Either crossing serves the landing equally well.</p>'}</section>`,
  };
}
export function harborSummary(s: GameState, filter: JournalFilter): string {
  if (filter !== 'all' && filter !== 'harbor') return '';
  const goal = harborGoal({ ...s, tracking: 'harbor' })!;
  return `<section class="campaign-stories harbor-summary" aria-label="Working landing story"><article><p class="eyebrow">${esc(chapters.harbor.label)}</p><h3>${goal.title}</h3>${statusPill(storyStatus(s, 'harbor'))}<p>${esc(goal.text)}</p>${storySteps(goal)}${trackButton(s, 'harbor')}${goal.done ? button('Visit Eliab again', 'travel', goal.target) : followButton(s, 'harbor')}${s.harbor.stage !== 'not-started' ? harborPlan(s) : ''}</article></section>`;
}
