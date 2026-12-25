import type { GameState } from '../types';
import type { StoryGoal } from '../campaign/objectives';
import { listed } from '../sentence';
/** The visits still to make at the cove, so the card never asks for one already made. */
function coveVisits(made: GameState['lake']['chapter']['aftermath']): string {
  const places = (['landing', 'lookout'] as const)
    .filter((id) => !made.includes(id))
    .map((id) => (id === 'landing' ? 'landing' : 'quiet lookout'));
  const names = made.includes('neighbor') ? places : [...places, 'Dalia'];
  return `Visit ${places.length ? 'the ' : ''}${listed(names)} after the account.`;
}
export function lakeGoal(s: GameState): StoryGoal | undefined {
  if (
    s.road.chapter.stage !== 'complete' ||
    !['main', 'nain', 'storm', 'crossing'].includes(s.tracking)
  )
    return;
  const t = s.lake.trail,
    c = s.lake.chapter;
  if (s.tracking === 'crossing') {
    let text = 'Speak with Joel at Capernaum’s landing.',
      target = 'joel';
    if (t.stage === 'exploring') {
      target = !t.evidence.includes('reeds')
        ? 'lake-reeds'
        : !t.evidence.includes('split-rock')
          ? 'lake-split-rock'
          : 'joel';
      text =
        t.evidence.length === 2
          ? 'Compare your two observations in the journal to find the sheltered way.'
          : t.evidence.length
            ? `Study the remaining landmark: ${t.evidence.includes('reeds') ? 'the split rock at the turn' : 'the reeds on the open shore'}.`
            : 'Board and study the reed bank and split rock, in either order.';
    }
    if (t.stage === 'interpreted') {
      target = 'cove-shore';
      text = 'Dock at the sheltered cove and confirm its inward-facing landing.';
    }
    if (t.stage === 'arrived') text = 'Return by boat to Joel and share a memory of the crossing.';
    if (t.stage === 'complete') text = 'The sheltered landing Joel remembered is found again.';
    return {
      title: 'A sheltered way',
      text,
      target,
      done: t.stage === 'complete',
      reached: { 'not-started': 0, exploring: 1, interpreted: 2, arrived: 2, complete: 3 }[t.stage],
      steps: [
        'Listen to Joel',
        'Observe both landmarks and compare',
        'Find the cove and return with a memory',
      ],
    };
  }
  let text = `${s.region === 'capernaum' ? 'Go down' : 'Return'} to Capernaum’s landing and board for the sheltered cove.`,
    target = 'storm-viewpoint';
  if (c.stage === 'exploring')
    text =
      s.region === 'sheltered-cove'
        ? 'Approach the view over the lake to witness Mark 4:35–41.'
        : `Dock at the sheltered cove to witness Mark 4:35–41.${s.lake.trail.stage === 'complete' ? '' : ' Joel’s landmarks can wait.'}`;
  if (c.stage === 'witnessing') text = 'Return to the cove’s viewpoint to resume Mark’s account.';
  if (c.stage === 'aftermath') {
    target = !c.aftermath.includes('landing')
      ? 'cove-shore'
      : !c.aftermath.includes('lookout')
        ? 'cove-lookout'
        : !c.aftermath.includes('neighbor')
          ? 'dalia'
          : 'storm-viewpoint';
    text =
      c.aftermath.length === 3 ? 'Choose a reflection at the viewpoint.' : coveVisits(c.aftermath);
  }
  if (c.stage === 'complete')
    text = 'The lake lies calm. Its shores and the people beside them are there to return to.';
  return {
    title: 'Peace, be still',
    text,
    target,
    done: c.stage === 'complete',
    reached: {
      'not-started': 0,
      exploring: s.lake.visited['sheltered-cove'] ? 1 : 0,
      witnessing: 1,
      aftermath: 2,
      complete: 3,
    }[c.stage],
    steps: [
      'Cross to the sheltered cove',
      'Witness Mark 4:35–41',
      'Return, listen and choose a reflection',
    ],
  };
}
