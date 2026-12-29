import { harborPlan, harborHints } from './harbor';
import type { GameState } from '../../game/types';
import { journeySuggestions, type StorySuggestion } from '../../content/exploration/suggestions';
import {
  workTarget,
  previewDescription,
  screenCanMove,
  type WorkAction,
  type ScreenPreview,
} from '../../content/exploration/work';
import { DIRECTIONS, SPRING_HINTS } from '../../game/galilee/channel';
import { traceHarbor } from '../../game/harbor/arrangement';
import { REST_SUPPLIES } from '../../game/galilee/types';
import { regions } from '../../content/regions';
import { trackedChapter } from '../../content/campaign/chapters';
import { escapeHtml as esc, icon } from '../icons';
import { heldItemStatus, restSupplyStatus } from './item-status';
import { heldOnward } from './campaign';

const button = (label: string, action: string, value = '', disabled = false, extra = '') =>
  `<button class="secondary-button" data-action="${action}" data-value="${esc(value)}" ${disabled ? 'disabled' : ''} ${extra}>${esc(label)}</button>`;

function suggestionCard(s: StorySuggestion, current = false): string {
  return `<article class="opportunity ${current ? 'current-opportunity' : ''}" data-story="${s.id}" data-story-status="${s.status}"><div class="quest-row-heading"><div><p class="eyebrow">${current ? 'YOUR SELECTED STORY' : esc(s.label)}</p><h3>${esc(s.title)}</h3></div><span class="quest-state">${s.status === 'in-progress' ? 'In progress' : 'Available'}</span></div><div class="quest-row-description"><p>${esc(s.text)}</p><p class="opportunity-place">${icon('pin')} ${esc(regions[s.region as keyof typeof regions].title)}${s.destination ? ` · ${esc(s.destination)}` : ''}</p></div><div class="story-actions">${s.destination ? button('Follow the path', 'follow-story', s.id, !s.available) : button('Review the clues', 'road-guide')}${button('Open story', 'open-story', s.id)}</div></article>`;
}
/**
 * What is in the traveler's hands. A thing carried onward in its own story says where it is
 * going first; setting it back down to free the hands is the way out, offered after.
 */
function heldNotice(s: GameState, held: { text: string; target: string }): string {
  const onward = heldOnward(s);
  return `<aside class="overview-notice"><h4>${esc(heldItemStatus(s))}</h4>${onward ? `<p><strong>${esc(onward.title)}:</strong> ${esc(onward.text)}</p>${button('Find the next stop', 'travel', onward.target)}` : ''}<p>${esc(held.text)}</p>${button('Find the return point', 'travel', held.target)}</aside>`;
}
/** Where the journal's overview stands with no story to continue: a finished one says so. */
function followed(s: GameState): string {
  const chapter = trackedChapter(s);
  return chapter.complete(s)
    ? `<strong>${esc(chapter.title)}</strong> is complete. Choose another story below, or revisit your memories.`
    : 'You are not following a story just now. Choose one below, or revisit your memories.';
}
export function journeyOverview(s: GameState): string {
  const suggestions = journeySuggestions(s);
  return `<section class="journey-overview" aria-label="Your journey now"><div class="overview-intro"><p class="eyebrow">AT YOUR OWN PACE</p><h3>Your journey now</h3><p>Continue a story or see what is nearby.</p></div>${suggestions.replay ? `<aside class="overview-notice"><strong>Replaying ${esc(suggestions.replay)}</strong><p>Your traveler is waiting ${esc(regions[s.region].where)}. Return to them, or keep reading.</p>${button('Return to your traveler', 'scene-leave')}</aside>` : ''}${suggestions.held ? heldNotice(s, suggestions.held) : ''}${suggestions.current ? suggestionCard(suggestions.current, true) : `<p class="overview-notice">${followed(s)}</p>`}<section aria-label="Nearby opportunities"><h3>Here and nearby</h3><div class="opportunity-list">${suggestions.nearby.map((a) => suggestionCard(a)).join('') || '<p>No unfinished invitations begin here. There is still room to explore or return to a familiar face.</p>'}</div></section>${suggestions.elsewhere.length ? `<details class="elsewhere-stories"><summary>Elsewhere on your journey · ${suggestions.elsewhere.length}&nbsp;${suggestions.elsewhere.length === 1 ? 'invitation' : 'invitations'}</summary><div class="opportunity-list">${suggestions.elsewhere.map((a) => suggestionCard(a)).join('')}</div></details>` : ''}<p class="overview-footnote">${suggestions.completed === 0 ? 'No stories remembered yet.' : suggestions.completed === 1 ? '1 story remembered.' : `${suggestions.completed} stories remembered.`} The Stories tab keeps the complete journey, including later chapters and every Gospel transcript.</p>${button('Browse all stories', 'journal-category', 'stories')}</section>`;
}

/** Keep stable authored command names for readable and focused alternatives. */
export function workCommand(action: WorkAction): { name: string; value: string } {
  const e = action.event;
  if (e.type === 'harbor-action') return { name: e.type, value: e.id + '|' + (e.expected ?? '') };
  if (e.type === 'galilee-turn') return { name: e.type, value: e.id + ':' + e.expected };
  if (e.type === 'galilee-screen') return { name: e.type, value: String(e.expected) };
  if (e.type === 'galilee-action' || e.type === 'campaign-action' || e.type === 'lake-action')
    return { name: e.type, value: e.id };
  if (e.type === 'journey') return { name: e.type, value: e.gateway };
  return { name: 'work-act', value: action.id };
}
/** What a work place says once its work is done and nothing is left to do there. */
function finishedWork(family: string, s: GameState): string | undefined {
  if (family === 'spring' && s.galilee.spring.stage === 'complete')
    return 'The spring is finished. Water runs through the channel to the basins.';
  if (family === 'shelter' && s.galilee.shelter.stage === 'complete')
    return 'Your work with Leah is finished. Travelers rest in the place you prepared.';
  if (family === 'harbor' && s.harbor.stage === 'complete')
    return 'The landing is clear. Your work with Eliab is finished.';
  return undefined;
}
/** The list of a work’s other places, named for where the traveler is. */
const placesAround = {
  spring: 'Places around the channel',
  shelter: 'Places around the farm',
  harbor: 'Places around the landing',
  ordinary: 'Places close by',
} as const;
export function workSurface(
  s: GameState,
  targetId: string,
  feedback = '',
  preview?: ScreenPreview,
): string {
  const target = workTarget(s, targetId);
  if (!target) return '';
  const spring = s.galilee.spring,
    shelter = s.galilee.shelter;
  // A reason that holds back several actions alike is said once, under them all, rather than
  // under each in turn.
  const shared = (blocker: string | undefined) =>
    !!blocker && target.actions.filter((other) => other.blocker === blocker).length > 1;
  const actionButtons =
    target.actions
      .map((a) => {
        const command = workCommand(a);
        return `<div class="work-action">${button(a.label, command.name, command.value, !!a.blocker, `data-work-id="${esc(a.id)}"`)}${a.blocker && !shared(a.blocker) ? `<p class="action-blocker">${esc(a.blocker)}</p>` : ''}</div>`;
      })
      .join('') +
    [...new Set(target.actions.map((a) => a.blocker).filter(shared))]
      .map((blocker) => `<p class="action-blocker">${esc(blocker!)}</p>`)
      .join('');
  const hint =
    target.family === 'spring' && spring.stage !== 'not-started' && spring.stage !== 'complete'
      ? `<details class="work-hints"><summary>Help with the channel</summary><p>${esc(SPRING_HINTS[spring.hint])}</p>${spring.hint < 3 ? button('Show a more specific hint', 'galilee-hint') : ''}</details>`
      : '';
  const screen =
    target.site && screenCanMove(s, target.id)
      ? `<details class="screen-preview-controls" ${preview ? 'open' : ''}><summary>Preview a screen position</summary><p>A dotted frame shows the proposal. Your placed screen stays where it is until you apply it.</p><div class="screen-directions" role="group" aria-label="Preview direction">${DIRECTIONS.map((direction, i) => button(direction[0]!.toUpperCase() + direction.slice(1), 'work-preview', String(i), false, `aria-pressed="${preview?.direction === i}"`)).join('')}</div>${preview ? `<p class="preview-description" role="status">${esc(previewDescription(s, preview))}</p><div class="preview-choices">${button('Use this position', 'work-preview-apply', '', preview.direction === shelter.screen)}${button('Discard preview', 'work-preview-cancel')}</div>` : ''}</details>`
      : '';
  const supplies = target.site
    ? `<div class="work-supplies" aria-label="Supplies at this site">${REST_SUPPLIES.map((id) => `<span class="rest-socket"><strong>${id}</strong> ${esc(restSupplyStatus(s, id, target.site!))}</span>`).join('')}</div>`
    : '';
  // A tested landing reports beside its plan; the status line does not repeat it.
  const harborResult =
    target.family === 'harbor' && s.harbor.tested ? traceHarbor(s.harbor).message : undefined;
  const state = target.status === harborResult ? '' : target.status;
  const related = target.related.length
    ? `<details class="work-targets"><summary>${placesAround[target.family]}</summary><p>Choose one to walk there. Its work waits until you are within reach.</p><div class="work-target-list">${target.related.map((p) => button(p.title + (p.status ? ' · ' + p.status : ''), 'work-visit', p.id, p.id === targetId)).join('')}</div></details>`
    : '';
  return `<section class="work-panel" role="dialog" aria-modal="false" aria-labelledby="work-title" data-work-target="${esc(target.id)}"><header class="work-header"><div><p class="eyebrow">${target.family === 'harbor' ? 'A CLEAR WAY TO THE WATER' : target.family === 'spring' ? 'A SPRING FOR TRAVELERS' : target.family === 'shelter' ? 'ROOM UNDER THE OLIVES' : 'WITHIN REACH'}</p><h2 id="work-title">${esc(target.title)}</h2></div><button class="icon-button" data-action="close" aria-label="Close menu">${icon('close')}</button></header><div class="work-body">${state ? `<p class="work-state">${esc(state)}</p>` : ''}${supplies}<div class="work-actions">${actionButtons || `<p>${esc(finishedWork(target.family, s) ?? 'There is nothing to do here just now.')}</p>`}</div><p class="work-result" role="status" aria-live="polite">${esc(feedback)}</p>${target.family === 'harbor' ? harborPlan(s) : ''}${screen}${hint}${target.family === 'harbor' ? harborHints(s) : ''}${related}</div><footer class="work-footer"><div class="reading-more" aria-hidden="true" hidden>More below ↓</div>${button('Read the full inspection', 'work-inspect', target.id)}${button(target.actions.some((a) => a.event.type === 'journey') ? 'Frame the landing' : 'Frame the work', 'work-frame', target.id)}<span>Walk away<span class="pointer-key"> or press Escape</span> to leave.</span></footer></section>`;
}
