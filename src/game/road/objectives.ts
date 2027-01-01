import type { GameState } from '../types';
import type { StoryGoal } from '../campaign/objectives';
import { companyMeeting, COMPANY_PATHS } from '../../content/road/routes';
import { regions } from '../../content/regions';
import { listed } from '../sentence';
/** The moments still to spend at Nain, so the card never asks for one already spent. */
export function nainVisits(made: GameState['road']['chapter']['aftermath']): string {
  const places = (['gate', 'courtyard'] as const).filter((id) => !made.includes(id));
  if (!places.length) return 'Listen to Adina.';
  const remember = 'Remember the ' + listed(places);
  return made.includes('neighbor')
    ? remember + '.'
    : remember + (places.length > 1 ? ',' : '') + ' and listen to Adina.';
}
export function trailTarget(s: GameState): string {
  const t = s.road.trail;
  if (t.stage === 'interpreted') return 'farm-landmark';
  if (t.stage !== 'exploring' || t.evidence.length === 2) return 'tamar';
  return t.evidence.includes('spring') ? 'road-terrace' : 'road-spring';
}
/**
 * Whether what Tamar remembers is still the traveler's to find by its clues. Only the last of the
 * three hints says where it is; until then nothing on the frame or the maps may point there.
 */
export function trailSought(s: GameState): boolean {
  const t = s.road.trail;
  return (
    t.hint < 3 && (t.stage === 'interpreted' || (t.stage === 'exploring' && t.evidence.length < 2))
  );
}
export function trailHint(s: GameState): string {
  const t = s.road.trail;
  if (t.stage === 'complete')
    return 'Tamar’s resting place is found. Your chosen memory is in the journal.';
  if (t.stage === 'interpreted')
    return [
      'Follow the direction in the marks. The resting place is dry.',
      'The branching marks point west, away from the exposed ridge.',
      'Take the western fork to the farm. Look for the split olive beside the shelter.',
      'The path now leads to the resting shelter, beside the split olive at the roadside farm.',
    ][t.hint]!;
  if (t.stage === 'arrived')
    return 'Tamar is waiting beside the southern part of the Galilean road. Return to share your memory.';
  if (t.evidence.length === 2)
    return 'Both markers found. Return to Tamar and choose the way that fits both details.';
  return [
    t.evidence.length
      ? `One marker found. Look along the road for the other; ${t.evidence.includes('spring') ? 'stones where the path turns' : 'water'} may lead you to it.`
      : 'Look at the road itself. Water, stones and a branching mark may help you remember.',
    t.evidence.length
      ? `One marker found. The other is ${t.evidence.includes('spring') ? 'where the path turns across the terraces' : 'near water'}.`
      : 'There are two markers: one near water, another where the path turns across the terraces.',
    t.evidence.length
      ? `One marker remains: ${t.evidence.includes('spring') ? 'the paired terrace stones on the eastern rise' : 'the spring west of the fork'}.`
      : 'The spring is west of the fork. The paired terrace stones are on the eastern rise. You can inspect either first.',
    'The path now leads to the marker you have not found yet. With both, return to Tamar to compare them.',
  ][t.hint]!;
}
export function roadGoal(s: GameState): StoryGoal | undefined {
  if (
    !['nain', 'trail', 'company'].includes(s.tracking) &&
    !(s.tracking === 'main' && s.campaign.roof.stage === 'complete')
  )
    return;
  if (s.campaign.roof.stage !== 'complete')
    return {
      title:
        s.tracking === 'trail'
          ? 'A way remembered'
          : s.tracking === 'company'
            ? 'Company on the road'
            : 'At the gate',
      text: 'Complete Through the roof to take the road beyond Capernaum.',
      target: 'house-viewpoint',
      done: false,
      steps: ['Complete Through the roof', 'Continue to the road beyond Capernaum'],
      reached: 0,
    };
  if (s.tracking === 'trail') {
    const t = s.road.trail;
    const text =
      t.stage === 'not-started'
        ? 'Listen to Tamar beside the Galilean road.'
        : t.stage === 'complete'
          ? 'Tamar’s resting place is found. Your chosen memory is in the journal.'
          : t.stage === 'arrived'
            ? 'Return to Tamar and choose what to remember together.'
            : t.stage === 'exploring' && t.evidence.length === 2
              ? 'Tell Tamar which way both markers point. If a way doesn’t fit, you can try another.'
              : trailHint(s);
    return {
      title: 'A way remembered',
      text,
      target: trailTarget(s),
      done: t.stage === 'complete',
      reached: { 'not-started': 0, exploring: 1, interpreted: 2, arrived: 2, complete: 3 }[t.stage],
      steps: [
        'Listen to Tamar’s recollection',
        'Inspect two markers in either order and interpret the route',
        'Find the shelter and share a memory',
      ],
    };
  }
  if (s.tracking === 'company') {
    const c = s.road.company,
      meeting = companyMeeting(c);
    const text =
      c.stage === 'not-started'
        ? 'Offer Neri company at the roadside farm.'
        : c.stage === 'invited'
          ? c.route
            ? 'Begin the walk with Neri at the farm.'
            : 'Choose shade or the open terraces with Neri. Both routes reach Nain.'
          : c.stage === 'complete'
            ? 'Neri rests on the courtyard bench at Nain, where you arrived together.'
            : c.stage === 'arrived'
              ? 'Share a final moment with Neri beside the courtyard bench.'
              : c.region !== s.region
                ? `Neri is waiting ${regions[c.region].where}. Return to him to continue together.`
                : `${meeting!.description} ${meeting!.description.startsWith('Neri ') ? 'He' : 'Neri'} waits if you go too far. Stop\u00a0${c.step + 1}\u00a0/\u00a0${COMPANY_PATHS[c.route!].length}`;
    return {
      title: 'Company on the road',
      text,
      target: c.stage === 'walking' && c.region === s.region ? 'neri-meeting' : 'neri',
      done: c.stage === 'complete',
      // A chosen route finishes the first step before the walk begins.
      reached:
        c.stage === 'invited' && c.route
          ? 1
          : { 'not-started': 0, invited: 0, walking: 1, arrived: 2, complete: 3 }[c.stage],
      steps: [
        'Choose a route with Neri',
        'Meet at each turn and doorway together',
        'Remember the walk in Nain’s courtyard',
      ],
    };
  }
  const c = s.road.chapter;
  const target =
    c.stage === 'aftermath' && !c.aftermath.includes('courtyard')
      ? 'nain-courtyard'
      : c.stage === 'aftermath' && !c.aftermath.includes('neighbor')
        ? 'adina'
        : 'nain-viewpoint';
  // At the gate, the card speaks of the place to stand and not of the road to it.
  const there = s.region === 'nain-gate';
  const text =
    c.stage === 'not-started'
      ? 'Some days later · Take the road beyond Capernaum’s lanes.'
      : c.stage === 'exploring'
        ? there
          ? 'Approach the place at the gate to witness Luke’s account.'
          : 'Follow the Galilean road to Nain and witness Luke’s account. The farm and its travelers can wait.'
        : c.stage === 'witnessing'
          ? `${there ? 'Approach the place at the gate' : 'Return to Nain’s gate'} to resume Luke’s account.`
          : c.stage === 'aftermath'
            ? c.aftermath.length === 3
              ? 'Choose a reflection at the gate.'
              : nainVisits(c.aftermath)
            : 'Nain’s gate stands quiet. The road leads back past the farm to Capernaum.';
  return {
    title: 'At the gate',
    text,
    target,
    done: c.stage === 'complete',
    reached: {
      'not-started': 0,
      exploring: s.road.visited['nain-gate'] ? 1 : 0,
      witnessing: 1,
      aftermath: 2,
      complete: 3,
    }[c.stage],
    steps: [
      'Follow the road to Nain',
      'Witness Luke 7:11–17',
      'Return, listen and choose a reflection',
    ],
  };
}
