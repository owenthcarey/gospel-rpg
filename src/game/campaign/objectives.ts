import { harborGoal } from '../harbor/objectives';
import { homeAvailable, homeReady, homeTarget } from '../../content/connection/home';
import { lakeGoal } from '../lake/objectives';
import { galileeGoal } from '../galilee/objectives';
import type { GameState } from '../types';
import { HOME_VISITS, type HomeVisit } from '../connection/types';
import { nextGateway, placeRegion, WALK_ROUTES } from '../../content/campaign/places';
import { heldItems, lifeGoal, withHeldGuidance } from '../life/objectives';
import { roadGoal } from '../road/objectives';
import { listed } from '../sentence';
export interface StoryGoal {
  title: string;
  text: string;
  target: string;
  destination?: string;
  done: boolean;
  steps: string[];
  /** How many of the steps lie behind the traveler: the next one is current, those before it are struck through. */
  reached: number;
}
/** The visits still to make after the account, so the card never asks for one already made. */
export function roofVisits(
  made: GameState['campaign']['roof']['aftermath'],
  inside: boolean,
): string {
  const people = (['ruth', 'hannah'] as const).filter((id) => !made.includes(id));
  if (!people.length)
    return inside
      ? 'Stand a while in the room you remember.'
      : 'Return to the gathering house and the room you remember.';
  const names: string[] = people.map((id) => (id === 'ruth' ? 'Ruth' : 'Hannah'));
  if (!made.includes('house')) names.push('the room you remember');
  return `Spend time with ${listed(names)}.`;
}
export function localTarget(s: GameState, target: string): string {
  const region = placeRegion(target, s) ?? 'capernaum';
  return region === s.region ? target : (nextGateway(s.region, region) ?? target);
}
const HOME_FACES: Record<HomeVisit, string> = { farm: 'Leah', table: 'Hannah', shore: 'Miriam' };
/** The way home names only the faces still to visit, so a finished visit drops away. */
function homeStillToVisit(s: GameState): string {
  const left = HOME_VISITS.filter((visit) => !s.connection.home.visits[visit]).map(
    (visit) => HOME_FACES[visit],
  );
  return `Visit ${listed(left)}${left.length > 1 ? ', in any order' : ''}.`;
}
export function campaignGoal(s: GameState): StoryGoal | undefined {
  const harbor = harborGoal(s);
  if (harbor) {
    const goal = withHeldGuidance(s, harbor);
    return { ...goal, destination: goal.target, target: localTarget(s, goal.target) };
  }
  if (s.episode.stage !== 'complete' || s.tracking === 'village') return;
  if (s.tracking === 'home' && homeAvailable(s))
    return {
      title: 'The way home',
      text: s.connection.home.reflection
        ? 'Capernaum is familiar ground now, its paths and people there to return to.'
        : homeReady(s)
          ? 'Return to the familiar shore and choose what to carry from this journey.'
          : homeStillToVisit(s),
      target: localTarget(s, homeTarget(s)),
      destination: homeTarget(s),
      done: !!s.connection.home.reflection,
      reached: s.connection.home.reflection ? 3 : homeReady(s) ? 2 : 0,
      steps: [
        'Return to three familiar faces',
        'Remember each visit',
        'Choose a closing reflection at the shore',
      ],
    };
  const lake = lakeGoal(s);
  if (lake) return { ...lake, destination: lake.target, target: localTarget(s, lake.target) };
  const galilee = galileeGoal(s);
  if (galilee) {
    const goal = withHeldGuidance(s, galilee);
    return { ...goal, destination: goal.target, target: localTarget(s, goal.target) };
  }
  const road = roadGoal(s);
  if (road) return { ...road, destination: road.target, target: localTarget(s, road.target) };
  const life = lifeGoal(s);
  if (life) {
    const goal = withHeldGuidance(s, life);
    return { ...goal, destination: goal.target, target: localTarget(s, goal.target) };
  }
  const c = s.campaign;
  let goal: StoryGoal;
  if (s.tracking === 'neighbors') {
    const w = c.walk;
    let target = 'amos',
      text = 'Offer Amos your company by the water point.';
    if (w.stage === 'invited') {
      text = !w.route
        ? 'Choose a route with Amos.'
        : w.route === 'passage' && !w.gateOpen
          ? c.carrying === 'cart-handle'
            ? 'Move the cart from the narrow passage.'
            : 'Borrow the handcart handle from the bakehouse.'
          : 'Return to Amos and begin the walk.';
      target =
        w.route === 'passage' && !w.gateOpen
          ? c.carrying === 'cart-handle'
            ? 'passage'
            : 'tool-shelf'
          : 'amos';
    }
    if (w.stage === 'walking') {
      target = 'amos-waypoint';
      text = `Stay near Amos; he waits if you go too far. Meet at the next turn\u00a0·\u00a0${w.step + 1}\u00a0/\u00a0${WALK_ROUTES[w.route!].length}`;
    }
    if (w.stage === 'arrived') text = 'Share a final moment with Amos in the courtyard.';
    if (w.stage === 'complete')
      text = 'A way together remembered. Amos rests in the shade by the courtyard wall.';
    goal = {
      title: 'A way together',
      text,
      target,
      done: w.stage === 'complete',
      // A chosen route finishes the first step before the walk begins.
      reached:
        w.stage === 'invited' && w.route
          ? 1
          : { 'not-started': 0, invited: 0, walking: 1, arrived: 2, complete: 3 }[w.stage],
      steps: [
        'Offer company and choose a route',
        'Walk at Amos’s pace',
        'Remember the walk in the courtyard',
      ],
    };
  } else if (s.tracking === 'table') {
    const t = c.table;
    let text = 'Speak with Hannah in the bakehouse.',
      target = 'hannah';
    if (t.stage === 'preparing') {
      if (!t.location) text = 'Choose a place to welcome neighbors with Hannah.';
      else if (t.delivered.length === 2) text = 'Tell Hannah the table is ready.';
      else if (c.carrying === 'empty-jug') {
        text = 'Fill the jug at the water point.';
        target = 'water-point';
      } else if (c.carrying === 'bread-basket' || c.carrying === 'water-jug') {
        text = `Set the ${heldItems[c.carrying].name} on the ${t.location} table.`;
        target = t.location + '-table';
      } else if (c.carrying === 'cart-handle') {
        text = 'Return the handle or clear the passage to free your hands.';
        target = 'tool-shelf';
      } else {
        const bread = !t.delivered.includes('bread');
        text = !bread
          ? 'Carry the empty jug from the bakehouse shelf.'
          : t.delivered.includes('water')
            ? 'Carry bread from the bakehouse shelf.'
            : 'Carry bread from the bakehouse shelf. Water can come first, if you prefer.';
        target = bread ? 'bread-shelf' : 'jug-shelf';
      }
    }
    if (t.stage === 'complete')
      text = `Neighbors share bread and water at the ${t.location === 'courtyard' ? 'courtyard' : 'bakehouse'} table.`;
    goal = {
      title: 'A table for neighbors',
      text,
      target,
      done: t.stage === 'complete',
      reached: t.stage === 'complete' ? 3 : !t.location ? 0 : t.delivered.length === 2 ? 2 : 1,
      steps: [
        'Choose a table with Hannah',
        'Bring bread and water in either order',
        'Return to Hannah',
      ],
    };
  } else {
    const r = c.roof;
    // Inside the house, the card speaks of the place to stand and not of the way in.
    const inside = s.region === 'gathering-house';
    let text = 'Some days later · Follow the road into the neighborhood.',
      target = 'to-lanes';
    if (r.stage === 'exploring') {
      text = `${inside ? 'Approach the place in the house to' : 'Enter the gathering house and'} witness Mark’s account. Your neighbors’ errands can wait.`;
      target = 'house-viewpoint';
    }
    if (r.stage === 'witnessing') {
      text = `${inside ? 'Approach the place in the house' : 'Return to the gathering house'} to resume Mark’s account.`;
      target = 'house-viewpoint';
    }
    if (r.stage === 'aftermath') {
      target = !r.aftermath.includes('ruth')
        ? 'ruth'
        : !r.aftermath.includes('hannah')
          ? 'hannah'
          : 'house-viewpoint';
      text =
        r.aftermath.length === 3
          ? 'Choose a reflection in the gathering house.'
          : roofVisits(r.aftermath, inside);
    }
    if (r.stage === 'complete') {
      text =
        'The gathering house is quiet again. Your neighbors are about the lanes and the shore.';
      target = 'house-viewpoint';
    }
    goal = {
      title: 'Through the roof',
      text,
      target,
      done: r.stage === 'complete',
      reached: {
        'not-started': 0,
        exploring: s.campaign.visited['gathering-house'] ? 1 : 0,
        witnessing: 1,
        aftermath: 2,
        complete: 3,
      }[r.stage],
      steps: [
        'Visit the gathering house',
        'Witness Mark 2:1–12',
        'Listen, remember and choose a reflection',
      ],
    };
  }
  goal = withHeldGuidance(s, goal);
  return { ...goal, destination: goal.target, target: localTarget(s, goal.target) };
}
