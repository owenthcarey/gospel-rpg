import type { GameEvent, GameState } from '../game/types';
import type { ActionMotion } from './campaign/actions';
import { worldAction, actionMotion } from './campaign/actions';
import { harborActions, harborNotice } from './harbor/actions';
import { galileeActions } from './galilee/actions';
import { roadActions } from './road/actions';
import { actionFor } from './episode/interactions';
import { channelName, DIRECTIONS, ports, traceWater } from '../game/galilee/channel';
import { checkArrangement, REST_LAYOUTS } from '../game/galilee/arrangement';
import { mainTitle } from '../game/episode/objectives';
import { trackedChapter } from './campaign/chapters';
import { journalEntries } from './story';
import type { HomeVisit } from '../game/connection/types';

/** Who each return visit on the way home is with. */
const HOME_NEIGHBORS: Record<HomeVisit, string> = {
  farm: 'Leah',
  table: 'Hannah',
  shore: 'Miriam',
};

/** The page an event has just written in the journal, by the title it is found under there. */
function written(previous: GameState, state: GameState): string | undefined {
  const page = state.journal.find((id) => !previous.journal.includes(id));
  return page && `Added to your journal · ${journalEntries[page]!.title}.`;
}

/** The visible physical motion an accepted event plays, if any. Cosmetic only. */
export function motionFor(
  event: GameEvent,
  previous: GameState,
  state: GameState,
): { motion: ActionMotion; target?: string } | undefined {
  switch (event.type) {
    case 'harbor-action': {
      const action = harborActions(previous).find((a) => a.id === event.id);
      return action?.motion ? { motion: action.motion, target: action.target } : undefined;
    }
    case 'galilee-action': {
      const action = galileeActions.find((a) => a.id === event.id);
      return action?.motion ? { motion: action.motion, target: action.target } : undefined;
    }
    case 'galilee-turn':
      return { motion: 'Repair', target: 'channel-' + event.id };
    case 'galilee-screen':
      return { motion: 'Repair', target: 'rest-' + state.galilee.shelter.site };
    case 'campaign-action': {
      const action = worldAction(event.id);
      const motion = action && actionMotion(action);
      return motion ? { motion, target: action.target } : undefined;
    }
    case 'episode-action': {
      const action = actionFor(event.id);
      return action.motion ? { motion: action.motion, target: action.destination } : undefined;
    }
  }
  return undefined;
}

/** The journal ribbon for an accepted event: authored text only, derived from saved state. */
export function noticeFor(
  event: GameEvent,
  previous: GameState,
  state: GameState,
): string | undefined {
  switch (event.type) {
    case 'harbor-action':
      return harborNotice(state, event);
    case 'galilee-action':
      return event.id === 'spring-test'
        ? traceWater(state.galilee.spring.turns).message
        : event.id.startsWith('shelter-check-')
          ? checkArrangement(state.galilee.shelter).message
          : galileeActions.find((a) => a.id === event.id)?.notice;
    case 'galilee-turn': {
      const rotation = state.galilee.spring.turns[event.id];
      if (rotation === previous.galilee.spring.turns[event.id]) return undefined;
      const openings = ports(event.id, rotation).map((direction) => DIRECTIONS[direction]);
      return `${channelName(event.id)} turned. Open ends: ${openings.join(' / ')}.`;
    }
    case 'galilee-screen': {
      const shelter = state.galilee.shelter;
      if (!shelter.site || shelter.screen === previous.galilee.shelter.screen) return undefined;
      return `${REST_LAYOUTS[shelter.site].title} · Screen moved to the ${DIRECTIONS[shelter.screen]} side.`;
    }
    case 'journey':
      return event.gateway.startsWith('board-')
        ? 'Choose a point on the water or a map destination to steer. Approach a landing to dock.'
        : undefined;
    case 'lake-action':
      if (event.id === 'enter') return undefined;
      return event.id.startsWith('evidence-')
        ? state.lake.trail.evidence.length >= 2
          ? 'Both landmarks found. Compare your clues in A sheltered way in the journal.'
          : `You note the landmark. One remains: ${state.lake.trail.evidence.includes('reeds') ? 'the split rock at the turn' : 'the reeds on the open shore'}.`
        : event.id === 'accept'
          ? 'Joel’s recollection is in your journal. Look for the reeds and the split rock from the boat.'
          : event.id === 'arrive'
            ? 'The sheltered landing fits both clues. Return to Joel when you are ready.'
            : event.id === 'after-neighbor'
              ? 'Dalia’s welcome remembered.'
              : event.id.startsWith('after-')
                ? `You stand a while by the ${event.id === 'after-lookout' ? 'lookout' : 'landing'}. Your journal has been updated.`
                : written(previous, state);
    case 'lake-interpret':
      return state.lake.trail.stage === 'interpreted' && previous.lake.trail.stage !== 'interpreted'
        ? 'Both clues point to the sheltered cove. Pass the headland and dock there.'
        : undefined;
    case 'storm-next':
    case 'storm-summary':
      return state.lake.chapter.stage === 'aftermath' && previous.lake.chapter.stage !== 'aftermath'
        ? 'Mark’s account is witnessed. Visit the landing, the lookout and Dalia at the cove.'
        : undefined;
    case 'home-remember':
      return `${HOME_NEIGHBORS[event.visit]}’s company remembered.`;
    case 'storm-reflect':
      return '“Peace, be still” complete · The way home opens in your journal.';
    case 'lake-ending':
      return 'A sheltered way complete · Your memory is in the journal.';
    case 'road-action':
      // The account's own title card names it as it opens, as the lake's two accounts do.
      if (event.id === 'nain-enter') return undefined;
      return roadActions.find((a) => a.id === event.id)?.notice ?? 'Remembered.';
    case 'road-evidence':
      return state.road.trail.evidence.length >= 2
        ? 'Both markers found. Return to Tamar to compare them.'
        : // It says where the other is only to a traveler whose hints have come to that already.
          state.road.trail.hint < 2
          ? 'You note the marker. One more remains along the road.'
          : `You note the marker. One remains: ${state.road.trail.evidence.includes('spring') ? 'the paired stones on the eastern rise' : 'the spring west of the fork'}.`;
    case 'road-step':
      return state.road.company.stage === 'arrived'
        ? 'You have arrived together. Speak with Neri beside the bench.'
        : undefined;
    case 'nain-reflect':
      return 'At the gate complete · Your reflection is in the journal.';
    case 'road-ending':
      return 'A way remembered complete · Your shared memory is in the journal.';
    case 'campaign-action':
      if (event.id === 'roof-enter') return undefined;
      return worldAction(event.id)?.notice ?? 'Remembered.';
    case 'roof-reflect':
      return 'Through the roof complete · Your reflection is in the journal.';
    case 'walk-step':
      return state.campaign.walk.stage === 'arrived'
        ? 'You have arrived together. Speak with Amos.'
        : undefined;
    case 'neighbor-note':
      return written(previous, state);
    case 'episode-action':
      return actionFor(event.id).notice;
    case 'start-episode':
      return 'Into the deep · Make room on the shore.';
    case 'episode-note':
      return written(previous, state);
    case 'reflect':
      return 'Into the deep complete · Your reflection is in the journal.';
    case 'leave-scene':
      return 'Your place on the lake is kept. Resume at the shoreline viewpoint.';
    case 'advance-scene':
    case 'skip-scene':
      return state.region === 'capernaum'
        ? 'Back on shore · Help at the landing, then visit Miriam and Ezra.'
        : undefined;
    case 'track-story': {
      // Name what the chapter card now follows: the main story goes on to its next chapter.
      // A side story's title stands after the mark too, where one led a sentence of its own.
      // The opening errand goes by its own name, as it does on the card beside this.
      const chapter = trackedChapter(state),
        title = chapter.id === 'main' ? mainTitle(state) : chapter.title;
      return `${event.story === 'main' ? 'Main story' : 'Story'} tracked · ${title}.`;
    }
    case 'collect':
      return previous.inventory.includes(event.item)
        ? undefined
        : `${event.item === 'net' ? 'Mended fishing net' : 'Barley loaves'} added to your satchel.`;
    case 'accept-quest':
      return previous.quest === 'not-started' ? 'Chapter begun · A place by the water.' : undefined;
    case 'deliver':
      return state.quest === 'delivered'
        ? 'Supplies delivered · Jesus is waiting by the water.'
        : undefined;
    case 'discover':
      return written(previous, state);
    case 'listen':
      return previous.quest === 'delivered'
        ? 'A place by the water complete · Speak with Simon about the morning.'
        : undefined;
    case 'accept-village-story':
      return 'Village story begun · An ordinary morning. Find your next stop in the journal.';
    case 'finish-village-story':
      return 'An ordinary morning complete · Your memory is in the journal.';
  }
  return undefined;
}
