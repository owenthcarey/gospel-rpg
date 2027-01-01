import { harborPlace } from './harbor/places';
import { harborText } from './harbor/conversations';
import { harborJournal } from './harbor/journal';
import { homeJournal } from './connection/home';
import { lakeJournal } from './lake/journal';
import { galileeAcknowledgement } from './galilee/conversations';
import { galileeJournal } from './galilee/journal';
import { campaignJournal } from './campaign/journal';
import { lifeJournal } from './life/journal';
import { roadJournal } from './road/journal';
import { episodeDialogue } from './episode/dialogue';
import { preparationsReady } from '../game/episode/progress';
import { PREPARATIONS } from '../game/episode/types';
import { episodeJournal } from './episode/journal';
import { hasMemories, hasSupplies } from '../game/quest';
import type { DiscoveryId, GameEvent, GameState, ItemId } from '../game/types';

export interface Choice {
  label: string;
  /** The traveler says this answer aloud on a page of its own before the reply, as in the classic chatbox. */
  say?: boolean;
  next?: string;
  event?: GameEvent;
  close?: boolean;
}
export interface Dialogue {
  speaker: string;
  subtitle: string;
  text: string;
  provenance: 'Original dialogue' | 'Original narration' | 'Scripture · WEB';
  reference?: string;
  /** An object's own picture, shown where a person's chathead would be. */
  art?: string;
  choices: Choice[];
}
/**
 * The traveler speaks the chosen answer aloud before the conversation goes on to `next`. An option reads as a heading, "Tell me about the
 * teacher", but said aloud it is a sentence and ends as one.
 */
export function travelerSays(text: string, next: string): Dialogue {
  return {
    speaker: 'Traveler',
    subtitle: 'You',
    text: /[.?!…”]$/.test(text) ? text : text + '.',
    provenance: 'Original dialogue',
    choices: [{ label: 'Click here to continue', next }],
  };
}
export const items: Record<ItemId, { name: string; description: string; icon: string }> = {
  net: {
    name: 'Mended fishing net',
    description: 'Flax cord, carefully knotted. Ready for another morning on the lake.',
    icon: 'net',
  },
  bread: {
    name: 'Barley loaves',
    description: 'A small bundle of fresh bread from Miriam, wrapped in linen.',
    icon: 'bread',
  },
};
export const journalEntries: Record<
  string,
  {
    title: string;
    text: string;
    /** The same moment as the world tells it: the journal says “I”, and the world says “you”. */
    seen?: string;
    reference?: string;
  }
> = {
  ...harborJournal,
  ...homeJournal,
  ...galileeJournal,
  ...lifeJournal,
  ...roadJournal,
  ...lakeJournal,
  ...episodeJournal,
  ...campaignJournal,
  arrival: {
    title: 'A village waking',
    text: 'I arrived in Capernaum as the fishermen came ashore. There is a quiet sense of expectation in the village.',
  },
  simon: {
    title: 'A little help for Simon',
    text: 'Simon asked me to fetch the mended net from the drying rack and some bread from Miriam. Small acts of care make room for others.',
  },
  net: {
    title: 'The work of many hands',
    text: 'The net is mended, each knot tied by hand. Life along this shore is shaped by patience and shared work.',
  },
  bread: {
    title: 'Bread to share',
    text: 'Miriam sent barley loaves for the people gathering by the lake. She reminded me that hospitality can begin with something simple.',
  },
  delivered: {
    title: 'Room by the water',
    text: 'The supplies are with Simon. Jesus is by the shore, and the people are gathering to listen.',
    reference: 'Luke 5:1–3',
  },
  // Not the trust reflection's own title, which a traveler who chooses it reads beside this.
  complete: {
    title: 'A first errand done',
    text: 'My first errand is finished. The Gospel account continues through the catch and calling. Simon can begin Into the deep with me, or I can remain in the village a little longer.',
    reference: 'Luke 5:1–11',
  },
  shore: {
    title: 'One lake, many names',
    text: 'The Sea of Galilee is also called the lake of Gennesaret in Luke. Here, water connects villages, livelihoods and the journeys of Jesus.',
    reference: 'Luke 5:1',
  },
  well: {
    title: 'At the village well',
    text: 'The well is where the village meets. A pause in the daily work becomes a chance to hear a neighbor’s story.',
  },
  olive: {
    title: 'Under the olive trees',
    text: 'Silver-green leaves stir above the path. I rested here a moment. There is no need to hurry through this place.',
    seen: 'Silver-green leaves stir above the path. There is shade enough to rest a moment, and no need to hurry through this place.',
  },
  'ezra-invitation': {
    title: 'An ordinary morning',
    text: 'Ezra invited me to notice three places: the village well, the olive grove and the shore. When I have remembered each in my journal, he would like to hear what I found. There is no hurry, and the places I have already seen count as well.',
  },
  'ezra-memory': {
    title: 'A place among neighbors',
    text: 'I returned to Ezra with memories of water, shade and the lake. We sat together beneath the olives. A village that was unfamiliar this morning now holds faces I know, and paths I can find again. I came as a traveler; for a little while, I was a neighbor.',
  },
};

const goodbye: Choice = { label: 'Until we speak again', close: true };
/** Ezra's “visit the well and rest beneath the olive trees”, naming only places not yet remembered. */
function remainingPlaces(found: readonly DiscoveryId[]): string {
  const places = (['well', 'olive', 'shore'] as const)
    .filter((id) => !found.includes(id))
    .map(
      (id) =>
        ({
          well: 'visit the well',
          olive: 'rest beneath the olive trees',
          shore: 'look out over the lake',
        })[id],
    );
  const text =
    places.length > 1
      ? places.slice(0, -1).join(', ') + ' and ' + places.at(-1)
      : (places[0] ?? '');
  return text[0]!.toUpperCase() + text.slice(1);
}
/** Miriam at her stall: before her bread is with Simon, and after, when his basket stands there. */
function miriamOnTheMorning({ quest, episode }: GameState): string {
  if (quest !== 'delivered' && quest !== 'complete')
    return 'Peace to you. The morning’s bread is cooling, and everyone seems to be going down to the water. If you are looking for Simon, you will find him by the boats.';
  if (
    episode.stage === 'preparing' &&
    !episode.carrying &&
    !episode.preparations.includes('basket')
  )
    return 'Peace to you again. That empty basket beside the stall is the one Simon spoke of. Take it down to the landing, and welcome.';
  return 'So the bread is with Simon. I am glad. There will be hungry people on the shore before long, and everyone seems to be going down to the water this morning.';
}
/** By the water with the first errand done: what comes next, as far as the morning has gone. */
function besideTheWater({ episode }: GameState): string {
  if (episode.stage === 'not-started')
    return 'The water catches the morning light. Your first errand is complete. Speak with Simon to continue into the catch and calling, or linger with the villagers.';
  return episode.stage === 'preparing' && !preparationsReady(episode)
    ? `People are gathering near Jesus to hear the word of God. There ${
        episode.preparations.length === PREPARATIONS.length - 1
          ? 'is still one small thing'
          : 'are still a few small things'
      } to put in order on the shore, so that there is room for them all.`
    : 'The shore is ready, and people are gathered near Jesus to hear the word of God. The shoreline viewpoint, close by, opens the account on the lake.';
}
export function dialogueFor(id: string, state: GameState): Dialogue {
  const harbor = harborPlace(id);
  if (harbor)
    return {
      speaker: harbor.name,
      subtitle: harbor.role,
      text: harborText(id, state),
      provenance: harbor.kind === 'person' ? 'Original dialogue' : 'Original narration',
      choices: [{ label: 'Return to the landing', close: true }],
    };
  if (id === 'ezra-village') id = 'ezra';
  else {
    const episode = episodeDialogue(id, state);
    if (episode) return episode;
  }
  const original = 'Original dialogue' as const;
  const narration = 'Original narration' as const;
  switch (id) {
    case 'simon':
      if (state.quest === 'not-started')
        return {
          speaker: 'Simon',
          subtitle: 'Fisherman of Capernaum',
          provenance: original,
          reference: 'Inspired by Luke 5:1–3',
          text: 'Peace to you, traveler. A long night on the water, and nothing to show for it. Now people are gathering to hear the teacher. Would you lend a hand while I ready the boat?',
          choices: [
            { label: 'Of course. What do you need?', say: true, next: 'simon-request' },
            { label: 'Tell me about the teacher', say: true, next: 'simon-teacher' },
            { label: 'I’ll return in a moment', close: true },
          ],
        };
      if (state.quest === 'gathering' && hasSupplies(state))
        return {
          speaker: 'Simon',
          subtitle: 'Fisherman of Capernaum',
          provenance: original,
          text: 'A sound net and bread to share. Thank you, friend. Set them here. The teacher is just along the shore; there is room for you to listen, too.',
          choices: [
            { label: 'Give Simon the net and bread', event: { type: 'deliver' }, close: true },
          ],
        };
      if (state.quest === 'gathering')
        return {
          speaker: 'Simon',
          subtitle: 'Fisherman of Capernaum',
          provenance: original,
          text: state.inventory.includes('net')
            ? 'You have the mended net. Miriam has bread at her stall by the village path. When you have that as well, bring both back to me.'
            : state.inventory.includes('bread')
              ? 'You have Miriam’s bread. The mended net is still on the drying rack south of here. When you have that as well, bring both back to me.'
              : 'The mended net is on the drying rack south of here. Miriam has a stall by the village path. When you have both the net and the bread, bring them back to me.',
          choices: [goodbye],
        };
      return {
        speaker: 'Simon',
        subtitle: 'Fisherman of Capernaum',
        provenance: original,
        text: 'Thank you for your help. Stay a while, if you can. Jesus is just north of the boats, beside the water.',
        choices: [goodbye],
      };
    case 'simon-request':
      return {
        speaker: 'Simon',
        subtitle: 'A place by the water',
        provenance: original,
        text: 'There is a mended net on the drying rack, south along the shore. And Miriam, at the market stall, has bread for those gathering here. Bring them to me when you are ready.',
        choices: [
          { label: 'I’ll bring the net and bread', event: { type: 'accept-quest' }, close: true },
          { label: 'Let me think about it', close: true },
        ],
      };
    case 'simon-teacher':
      return {
        speaker: 'Simon',
        subtitle: 'Fisherman of Capernaum',
        provenance: original,
        text: 'Jesus of Nazareth. People have come from the village to hear him. See for yourself; he is here beside the lake.',
        choices: [{ label: 'How can I help?', say: true, next: 'simon-request' }, goodbye],
      };
    case 'miriam':
      if (state.quest === 'gathering' && !state.inventory.includes('bread'))
        return {
          speaker: 'Miriam',
          subtitle: 'Village baker',
          provenance: original,
          text: 'Simon sent you? Here, take these barley loaves. There will be hungry people on the shore before long. It is a small thing, but small things shared become enough for a neighbor.',
          choices: [
            {
              label: 'Take the bread for Simon',
              event: { type: 'collect', item: 'bread' },
              close: true,
            },
            { label: 'Tell me about the village', say: true, next: 'miriam-village' },
          ],
        };
      return {
        speaker: 'Miriam',
        subtitle: 'Village baker',
        provenance: original,
        text: galileeAcknowledgement('miriam', state) || miriamOnTheMorning(state),
        choices: [
          { label: 'Tell me about the village', say: true, next: 'miriam-village' },
          goodbye,
        ],
      };
    case 'miriam-village':
      return {
        speaker: 'Miriam',
        subtitle: 'Life in Capernaum',
        provenance: original,
        text: 'The lake gives us fish, and the fields give us grain. We depend on one another for the rest. Speak with Ezra near the olive trees; he is always glad of company.',
        // While she has the loaves to give, asking leads back to them.
        choices: [
          {
            label: 'About the bread…',
            say: true,
            next:
              state.quest === 'gathering' && !state.inventory.includes('bread')
                ? 'miriam'
                : 'miriam-bread',
          },
          goodbye,
        ],
      };
    case 'miriam-bread':
      return {
        speaker: 'Miriam',
        subtitle: 'Village baker',
        provenance: original,
        text:
          state.quest === 'not-started'
            ? 'Barley loaves, and I was up before the sun to bake them. I have set some aside for the people gathering by the water. Simon will know who can carry them.'
            : state.inventory.includes('bread')
              ? 'Those are barley loaves, still a little warm. Keep the linen over them as you walk. Simon is waiting for them by the boats.'
              : 'Barley loaves, and I am up before the sun to bake them. There will be more tomorrow. Someone is always hungry, and someone is always willing to carry them.',
        choices: [
          { label: 'Tell me about the village', say: true, next: 'miriam-village' },
          goodbye,
        ],
      };
    case 'nets':
      return {
        speaker: 'The drying rack',
        subtitle: 'Along the southern shore',
        art: 'net',
        provenance: narration,
        text:
          state.inventory.includes('net') ||
          state.quest === 'delivered' ||
          state.quest === 'complete'
            ? 'You have already taken the mended net for Simon. The remaining cords sway gently in the lake breeze.'
            : state.quest === 'not-started'
              ? 'A mended flax net hangs between wooden posts, its knots still pale from careful repair. Someone by the boats will be glad of it.'
              : 'A mended flax net hangs between wooden posts, its knots still pale from careful repair. This is the net Simon needs.',
        choices:
          state.quest === 'gathering' && !state.inventory.includes('net')
            ? [
                {
                  label: 'Take the mended net',
                  event: { type: 'collect', item: 'net' },
                  close: true,
                },
              ]
            : [{ label: 'Leave the rack', close: true }],
      };
    case 'jesus':
      if (state.quest === 'delivered')
        return {
          speaker: 'By the water',
          subtitle: 'An invitation to listen',
          provenance: narration,
          reference: 'Luke 5:1–11',
          text: 'You find a place among those gathered along the shore. Your first errand is finished. There is room to listen. Afterward, Simon will be glad of help preparing the shore.',
          choices: [
            { label: 'Stay a moment and listen', event: { type: 'listen' }, close: true },
            { label: 'Return to the village', close: true },
          ],
        };
      return {
        speaker: 'By the water',
        subtitle: 'Jesus and the gathering crowd',
        provenance: narration,
        reference: 'Luke 5:1–3',
        text:
          state.quest === 'complete'
            ? besideTheWater(state)
            : 'People are gathering near Jesus to hear the word of God. Simon is preparing by the boats. Perhaps you can help him make ready.',
        choices: [{ label: 'Return to the shore', close: true }],
      };
    case 'jesus-scripture':
      return {
        speaker: 'Jesus',
        subtitle: 'Luke 5:4 · World English Bible',
        provenance: 'Scripture · WEB',
        reference: 'Luke 5:4',
        text: '“Put out into the deep and let down your nets for a catch.”',
        choices: [{ label: 'Return to your journey', close: true }],
      };
    case 'ezra':
      if (state.villageStory === 'complete')
        return {
          speaker: 'Ezra',
          subtitle: 'A familiar face',
          provenance: original,
          text: 'There you are, friend. I was thinking of our morning. The shade is still here, and there is still room beside me. You know your way around our little village now.',
          choices: [
            {
              label: 'Remember our morning',
              next: state.villageMemory ? 'ezra-' + state.villageMemory : 'ezra-choose-memory',
            },
            ...(state.episode.stage === 'aftermath' || state.episode.stage === 'complete'
              ? [{ label: 'About the boats and the morning', say: true, next: 'ezra-after' }]
              : []),
            goodbye,
          ],
        };
      if (state.villageStory === 'exploring' && hasMemories(state))
        return {
          speaker: 'Ezra',
          subtitle: 'An ordinary morning',
          provenance: original,
          text: 'You have walked a little slower, I think. Tell me, what will you carry with you when you leave? The voices at the well, the quiet of the grove, or the open water?',
          choices: [
            {
              label: 'The voices at the well',
              event: { type: 'remember-village', id: 'well' },
              next: 'ezra-well',
            },
            {
              label: 'The quiet beneath the olives',
              event: { type: 'remember-village', id: 'olive' },
              next: 'ezra-olive',
            },
            {
              label: 'The wide, open water',
              event: { type: 'remember-village', id: 'shore' },
              next: 'ezra-shore',
            },
          ],
        };
      if (state.villageStory === 'exploring')
        return {
          speaker: 'Ezra',
          subtitle: `${state.discoveries.length} of 3 places remembered`,
          provenance: original,
          text: state.discoveries.length
            ? `There is no hurry. ${remainingPlaces(state.discoveries)}. Come back when you have a memory of each, and we will sit a while.`
            : 'There is no hurry. Visit the well, rest beneath the olive trees and look out over the lake. Write down what you notice. Come back when you have a memory of each, and we will sit a while.',
          choices: [{ label: 'I’ll keep exploring', close: true }, goodbye],
        };
      return {
        speaker: 'Ezra',
        subtitle: 'A neighbor along the way',
        provenance: original,
        text: 'A traveler sees what those of us at home can forget to notice. The water, the shade of the olives, a friend at the well. Look around. There are gifts in an ordinary morning.',
        choices: [
          { label: 'What should I look for?', say: true, next: 'ezra-invitation' },
          { label: 'What is this place?', say: true, next: 'ezra-place' },
          { label: 'I’ll return another time', close: true },
        ],
      };
    case 'ezra-choose-memory':
      return {
        speaker: 'Ezra',
        subtitle: 'A memory of our morning',
        provenance: original,
        text: 'What stayed with you when you walked the village? Tell me again, if you would like. I am glad to remember it with you.',
        choices: [
          {
            label: 'The voices at the well',
            event: { type: 'remember-village', id: 'well' },
            next: 'ezra-well',
          },
          {
            label: 'The quiet beneath the olives',
            event: { type: 'remember-village', id: 'olive' },
            next: 'ezra-olive',
          },
          {
            label: 'The wide, open water',
            event: { type: 'remember-village', id: 'shore' },
            next: 'ezra-shore',
          },
        ],
      };
    case 'ezra-invitation':
      return {
        speaker: 'Ezra',
        subtitle: 'An ordinary morning · Optional village story',
        provenance: original,
        // The traveler may have stopped at some of them before ever asking.
        text: hasMemories(state)
          ? 'You have stopped at the well, rested beneath the olives and looked out over the lake already. There is nothing I could add to that. I would be glad to hear what stayed with you.'
          : state.discoveries.length
            ? `You have begun already, I think. ${remainingPlaces(state.discoveries)}. Keep a memory of each in your journal. When you return, I would be glad to hear what stayed with you.`
            : 'Start at the well, where neighbors cross paths. Then rest in the olive grove and look out over the shore. Keep a memory of each in your journal. When you return, I would be glad to hear what stayed with you.',
        choices: [
          hasMemories(state)
            ? {
                label: 'I have a few memories to share',
                event: { type: 'accept-village-story' },
                next: 'ezra',
              }
            : {
                label: 'I’ll bring back a few memories',
                event: { type: 'accept-village-story' },
                close: true,
              },
          { label: 'Perhaps another time', close: true },
        ],
      };
    case 'ezra-well':
    case 'ezra-olive':
    case 'ezra-shore': {
      const reflections = {
        'ezra-well':
          'A familiar voice can make a place feel like home. Tomorrow someone will need water again, and someone else will have news to share. I am glad you stopped to listen.',
        'ezra-olive':
          'I have rested beneath those branches on many warm mornings. Sometimes the best part of a walk is the place where you stop. I am glad you found a little quiet.',
        'ezra-shore':
          'I have lived beside this water for years, and I still stop to look. Boats leave and boats return. Today the lake brought us a new neighbor. I am glad it was you.',
      };
      return {
        speaker: 'Ezra',
        subtitle: 'A place among neighbors',
        provenance: original,
        text: reflections[id],
        choices: [{ label: 'Sit with Ezra a little longer', next: 'ezra-reflection' }],
      };
    }
    case 'ezra-reflection':
      return {
        speaker: 'Beneath the olive trees',
        subtitle: 'A place among neighbors',
        provenance: narration,
        text: 'For a while, the two of you watch the village go about its morning. You know the path to the well, the baker’s name, the sound of water beneath the boats. This small place has become a little less unfamiliar.',
        choices: [
          {
            label:
              state.villageStory === 'complete' ? 'Return to the path' : 'Remember this morning',
            event: { type: 'finish-village-story' },
            close: true,
          },
        ],
      };
    case 'ezra-place':
      return {
        speaker: 'Ezra',
        subtitle: 'A village beside the lake',
        provenance: original,
        text: 'Capernaum, on the northern shore of Galilee. Boats come and go, and news travels with them. You are welcome to rest here before the road calls you on.',
        choices: [
          { label: 'What should I look for?', say: true, next: 'ezra-invitation' },
          goodbye,
        ],
      };
    case 'well':
    case 'shore':
    case 'olive': {
      const entry = journalEntries[id]!;
      return {
        speaker: entry.title,
        subtitle: 'A moment along the way',
        provenance: narration,
        reference: entry.reference,
        text: entry.seen ?? entry.text,
        choices: [
          {
            label: state.discoveries.includes(id)
              ? 'Return to the path'
              : 'Remember this in your journal',
            event: { type: 'discover', id },
            close: true,
          },
        ],
      };
    }
    default:
      throw new Error(`Unknown conversation: ${id}`);
  }
}
