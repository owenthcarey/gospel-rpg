import type { GameState } from '../types';
import type { StoryGoal } from '../campaign/objectives';
import { checkArrangement, REST_LAYOUTS, supplyList } from './arrangement';
import { SPRING_HINTS, traceWater } from './channel';
import { REST_SUPPLIES } from './types';
export function galileeGoal(s: GameState): StoryGoal | undefined {
  if (s.tracking !== 'spring' && s.tracking !== 'shelter') return;
  const spring = s.tracking === 'spring';
  const title = spring ? 'A spring for travelers' : 'Room under the olives';
  if (s.campaign.roof.stage !== 'complete')
    return {
      title,
      text: 'Complete Through the roof to take the road beyond Capernaum.',
      target: 'house-viewpoint',
      done: false,
      steps: ['Complete Through the roof', 'Follow the road beyond Capernaum'],
      reached: 0,
    };
  let text: string, target: string, done: boolean, reached: number;
  if (spring) {
    const p = s.galilee.spring;
    target = 'spring-source';
    done = p.stage === 'complete';
    reached =
      p.stage === 'working'
        ? Number(p.notes.includes('source') && p.notes.includes('basins'))
        : { 'not-started': 0, flowing: 2, complete: 3 }[p.stage];
    text = 'Inspect the small channel east of the Galilean road.';
    if (p.stage === 'working') {
      if (!p.notes.includes('source')) text = 'Inspect the inlet at the spring source.';
      else if (!p.notes.includes('basins')) {
        text = 'Inspect both basins at the east end of the channel.';
        target = 'spring-basins';
      } else if (p.cleared.length < 2) {
        if (s.campaign.carrying === 'channel-scoop') {
          target = p.cleared.includes('inlet') ? 'channel-entry' : 'spring-source';
          text = p.cleared.length
            ? `Use the scoop to clear the ${p.cleared.includes('inlet') ? 'entry silt' : 'inlet stones'}.`
            : 'Use the scoop to clear the inlet stones and the entry silt in either order.';
        } else {
          target = 'spring-tools';
          text = 'Borrow the scoop from its rack south of the channel.';
        }
      } else if (s.campaign.carrying === 'channel-scoop') {
        text = 'Return the scoop, then turn the channel sections with both hands free.';
        target = 'spring-tools';
      } else {
        // A test names the section that stops the water, and the last hint gives every section
        // its place: the way then leads to the next one to turn, and back to the source to test.
        const flow = traceWater(p.turns);
        const known = p.tested || p.hint === 3;
        text = p.tested && p.hint === 0 ? flow.message : SPRING_HINTS[p.hint];
        target = known && flow.stopped ? 'channel-' + flow.stopped : 'spring-source';
      }
    }
    if (p.stage === 'flowing')
      text = 'Water reaches a basin. Choose what to remember at the source.';
    if (done) text = 'Water flows beside the road. Your chosen memory is kept in the journal.';
  } else {
    const r = s.galilee.shelter;
    target = 'leah';
    done = r.stage === 'complete';
    reached =
      r.stage === 'arranging'
        ? r.placed.length < 3 || !checkArrangement(r).ready
          ? 1
          : 2
        : { 'not-started': 0, planning: 0, ready: 2, complete: 3 }[r.stage];
    text = 'Speak with Leah beside the farm path.';
    if (r.stage === 'planning') {
      target = !r.inspected.includes('shade') ? 'rest-shade' : 'rest-breeze';
      text =
        r.inspected.length === 2
          ? 'Choose either resting place. Both offer a useful welcome.'
          : r.inspected.length
            ? `Visit the ${r.inspected.includes('shade') ? 'open resting place' : 'olive shade'} too before choosing.`
            : 'Visit the olive shade and the open resting place before choosing.';
    }
    if (r.stage === 'arranging') {
      target = 'rest-' + r.site;
      const held = REST_SUPPLIES.find((id) => s.campaign.carrying === `rest-${id}`);
      if (held && r.site)
        text = `Place ${supplyList([held])} at ${REST_LAYOUTS[r.site].title.replace(/^The/, 'the')}.`;
      else if (r.placed.length < 3) {
        target = 'rest-supplies';
        const waiting = REST_SUPPLIES.filter((id) => !r.placed.includes(id));
        const which = ['supplies', 'remaining supplies', 'last of the supplies'][r.placed.length];
        text = `Carry the ${which} from the farm rack: ${supplyList(waiting)}.`;
      } else
        text = checkArrangement(r).ready
          ? 'Check the resting place and its clear approach.'
          : checkArrangement(r).message;
    }
    if (r.stage === 'ready') text = 'The resting place is ready. Return to Leah to share a memory.';
    if (done) text = 'Travelers use the resting place you prepared. Leah remembers your welcome.';
  }
  return {
    title,
    text,
    target,
    done,
    reached,
    steps: spring
      ? [
          'Inspect the source and both basins',
          'Clear and connect the channel',
          'Test the water and remember',
        ]
      : [
          'Inspect both resting places',
          'Carry, place and adjust the supplies',
          'Check the approach and return to Leah',
        ],
  };
}
