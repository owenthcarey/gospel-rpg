import type { AccountId } from '../../game/connection/types';
import { escapeHtml as esc, icon } from '../icons';
import { ornamentRule } from '../logo';
import { wholeParts } from '../parts';
import { keepWhole } from '../references';
export interface GospelReading {
  id: string;
  chapter: string;
  title: string;
  index: number;
  total: number;
  captions: { label: string; text: string; scripture?: boolean }[];
  description?: string;
  observation: string;
  noticeLabel?: string;
  continueLabel: string;
  nextAction: string;
  returnLabel: string;
  transcriptLabel?: string;
  summaryLabel?: string;
}
/** One keyboard-scrollable, user-paced reading surface for every Gospel account. */
export function gospelControls(
  reading: GospelReading,
  paused: boolean,
  replay?: AccountId,
): string {
  return `<header class="scene-heading"><div><p class="eyebrow">${wholeParts(`${replay ? 'REPLAY · ' : ''}${esc(reading.chapter.toUpperCase())} · SCENE ${reading.index + 1} OF ${reading.total}`)}</p><h1 id="scene-title">${esc(reading.title)}</h1>${ornamentRule('scene-ornament')}</div><button class="scene-pause" data-action="scene-pause" aria-pressed="${paused}">${paused ? 'Resume motion' : 'Pause motion'}</button></header><div class="scene-progress" aria-label="Scene ${reading.index + 1} of ${reading.total}">${Array.from({ length: reading.total }, (_, i) => `<span class="${i < reading.index ? 'reached' : i === reading.index ? 'reached current' : ''}"></span>`).join('')}</div><div class="scene-reading" tabindex="0" aria-label="Scene text">${reading.captions.map((c, i) => `<article class="scene-caption reveal ${c.scripture ? 'scripture-caption' : 'narration-caption'}" style="--i:${i}"><p class="caption-source">${icon(c.scripture ? 'scroll' : 'memory')}<span>${keepWhole(esc(c.label))}</span></p><p class="${c.scripture ? 'scene-scripture' : 'scene-narration'}">${esc(c.text)}</p></article>`).join('')}<details class="scene-observation"><summary>${esc(reading.noticeLabel ?? 'Describe this scene')}</summary>${reading.description ? `<p>${esc(reading.description)}</p>` : ''}<p>${esc(reading.observation)}</p></details></div><p class="scene-more" aria-hidden="true" hidden></p><footer class="scene-footer"><button class="primary-button scene-continue" data-action="${replay ? 'replay-next' : reading.nextAction}" data-value="${esc(replay ? replay + ':' + reading.id : reading.id)}">${esc(replay && reading.index === reading.total - 1 ? 'Finish replay and return' : reading.continueLabel)} ${icon('arrow')}</button><div class="scene-secondary"><button class="text-button" data-action="transcript">${esc(reading.transcriptLabel ?? 'Read transcript')}</button>${replay ? `<button class="text-button" data-action="replay-previous" data-value="${replay}:${reading.id}" ${reading.index === 0 ? 'disabled' : ''}>Previous scene</button><button class="text-button" data-action="replay-library">Choose a scene</button>` : `<button class="text-button" data-action="scene-summary">${esc(reading.summaryLabel ?? 'Finish with a summary')}</button>`}<button class="text-button" data-action="scene-leave">${esc(replay ? 'Return to your journey' : reading.returnLabel)}</button></div>${replay ? '<p class="scene-save-note">Replay keeps your ordinary journey and its memories unchanged.</p>' : ''}</footer>`;
}
