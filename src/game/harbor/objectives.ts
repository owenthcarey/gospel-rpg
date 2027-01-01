import type { GameState } from '../types';
import type { StoryGoal } from '../campaign/objectives';
import { HARBOR_HINTS, traceHarbor } from './arrangement';
export function harborGoal(s: GameState): StoryGoal | undefined {
  if (s.tracking !== 'harbor') return;
  const h = s.harbor;
  let target = 'eliab',
    text = 'Speak with Eliab beside the working landing on the southern shore.';
  if (h.stage === 'working') {
    if (!h.notes.includes('passage')) {
      target = 'harbor-entrance';
      text = 'Inspect the western passage into the working landing.';
    } else if (!h.notes.includes('water')) {
      target = 'harbor-water';
      text = 'Study the marks on the wet stone at the eastern landing.';
    } else {
      // A test names what stops the passage, and the last hint gives a whole arrangement: the
      // way then leads to the next thing to move, and back to the entrance to test it.
      const trace = traceHarbor(h);
      target = (h.tested || h.hint === 3 ? trace.stopped : undefined) ?? 'harbor-entrance';
      text = h.tested ? trace.message : HARBOR_HINTS[h.hint];
    }
  }
  if (h.stage === 'ready')
    text = 'The passage is clear. Return to Eliab to choose what to remember.';
  if (h.stage === 'complete')
    text =
      'The ' +
      h.plank +
      ' crossing stays clear. Eliab remembers your ' +
      (h.ending === 'patience' ? 'patient work.' : 'care in making room.');
  return {
    title: 'A clear way to the water',
    target,
    text,
    done: h.stage === 'complete',
    reached:
      h.stage === 'complete'
        ? 3
        : h.stage === 'ready'
          ? 2
          : h.notes.includes('passage') && h.notes.includes('water')
            ? 1
            : 0,
    steps: [
      'Inspect the passage and water marks',
      'Arrange a dry crossing with open approaches',
      'Test the passage and remember with Eliab',
    ],
  };
}
