import { escapeHtml as esc, icon } from '../icons';

/** Where a transcript's Scripture can be read whole, said and drawn alike in all four. */
export const sourceLink = (url: string, passage: string) =>
  `<a class="source-link" href="${url}" target="_blank" rel="noopener noreferrer">${passage} · World English Bible ${icon('arrow')}</a>`;

interface Beat {
  title: string;
  reference: string;
  narration: string;
  scripture: string;
  description: string;
  observation?: string;
}
const original = (text: string) =>
  `<p class="caption-source">Original narration</p><p>${esc(text)}</p>`;

/** What a scene draws, folded under its words in every account's transcript. */
export const sceneDescription = (description: string) =>
  `<details><summary>Describe this scene</summary><p>${esc(description)}</p></details>`;

/**
 * An account's scenes to be read. What is the game's own and what is Scripture is said over each,
 * in every account: one of them once ran the two together with neither named.
 */
export const transcriptBeats = (beats: readonly Beat[]) =>
  `<div class="transcript">${beats
    .map(
      (beat) =>
        `<article class="transcript-beat"><span class="eyebrow">${esc(beat.reference)}</span><h3>${esc(beat.title)}</h3>${original(beat.narration)}<p class="caption-source">Scripture · WEB</p><blockquote>${esc(beat.scripture)}</blockquote>${beat.observation ? original(beat.observation) : ''}${sceneDescription(beat.description)}</article>`,
    )
    .join('')}</div>`;
