import { trackLabel } from '../../content/campaign/chapters';
import type { StoryTrack } from '../../game/campaign/types';
import type { GameState } from '../../game/types';
import { escapeHtml as esc } from '../icons';

/** A story's track button, raised as pressed on the story the card follows. */
export function trackButton(s: GameState, id: StoryTrack): string {
  const label = trackLabel(s, id);
  if (!label) return '';
  const tracked = label !== 'Track this story' && label !== 'Track main story';
  return `<button class="secondary-button${tracked ? ' is-tracked' : ''}" data-action="track-story" data-value="${id}">${esc(label)}</button>`;
}
