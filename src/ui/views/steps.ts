import type { StoryGoal } from '../../game/campaign/objectives';
import { escapeHtml as esc, icon } from '../icons';

/** A story's steps as a quest journal lists them: those behind the traveler struck through and
 *  ticked, the next one marked, the rest still ahead. */
export function storySteps(goal: StoryGoal): string {
  return `<ol class="quest-steps">${goal.steps
    .map((step, i) => {
      const done = goal.done || i < goal.reached;
      return `<li class="${done ? 'done' : i === goal.reached ? 'current' : ''}"><span class="step-mark">${done ? icon('check') : ''}</span>${done ? '<span class="sr-only">Done: </span>' : i === goal.reached ? '<span class="sr-only">Next: </span>' : ''}${esc(step)}</li>`;
    })
    .join('')}</ol>`;
}
