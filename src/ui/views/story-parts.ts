import { storyStatus, trackLabel } from '../../content/campaign/chapters';
import type { StoryTrack } from '../../game/campaign/types';
import type { GameState } from '../../game/types';
import { escapeHtml as esc, icon } from '../icons';

/** A story's track button, raised as pressed on the story the card follows. */
export function trackButton(s: GameState, id: StoryTrack): string {
  const label = trackLabel(s, id);
  if (!label) return '';
  const tracked = label !== 'Track this story' && label !== 'Track main story';
  return `<button class="secondary-button${tracked ? ' is-tracked' : ''}" data-action="track-story" data-value="${id}">${esc(label)}</button>`;
}

/** A chapter's transcript, offered the same way under each chapter's card. */
export function transcriptButton(title: string, id: 'lake' | 'roof' | 'nain' | 'storm'): string {
  return `<button class="secondary-button" data-action="transcript" data-value="${id}">${icon('journal')}Read ${esc(title)} transcript</button>`;
}

/**
 * A story's status, in the quest list's colors wherever it stands: red to begin, yellow underway,
 * green complete. A page may say more than the status does ("1 / 3").
 */
export function statusPill(
  status: ReturnType<typeof storyStatus>,
  words = status.replaceAll('-', ' '),
): string {
  return `<span class="status-pill" data-status="${status}">${esc(words)}</span>`;
}
