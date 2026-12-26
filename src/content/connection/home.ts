import type { GameState } from '../../game/types';
import type { Interactable } from '../region';
import type { ExplorationRegion } from '../../game/campaign/types';
import { HOME_VISITS, HOME_CHOICES, type HomeVisit } from '../../game/connection/types';
export const homePlaces: readonly (Interactable & {
  region: ExplorationRegion;
  visit: HomeVisit;
})[] = [
  {
    id: 'home-farm',
    name: 'Room on the road',
    role: 'The way home · Return to Leah',
    kind: 'place',
    region: 'roadside-farm',
    visit: 'farm',
    x: -5,
    z: -3,
  },
  {
    id: 'home-table',
    name: 'A shared table',
    role: 'The way home · Return to Hannah',
    kind: 'place',
    region: 'bakehouse',
    visit: 'table',
    x: -2,
    z: 1,
  },
  {
    id: 'home-shore',
    name: 'The familiar shore',
    role: 'The way home · Return to Miriam',
    kind: 'place',
    region: 'capernaum',
    visit: 'shore',
    x: -5,
    z: -1,
  },
];
/** How the directory describes a way-home stop: one already visited is there to visit again. */
export function homeRole(id: string, s: GameState): string | undefined {
  const place = homePlaces.find((p) => p.id === id);
  if (!place) return;
  return s.connection.home.visits[place.visit] ? 'The way home · Visit again' : place.role;
}
/** `choice` labels the button; `title` names the memory it leaves in the journal. */
export const homeChoices: Record<string, { choice: string; title: string; text: string }> = {
  room: {
    choice: 'Remember making room',
    title: 'Room for a stranger',
    text: 'A place can offer welcome before anyone arrives. I want to leave room for someone whose journey I do not yet know.',
  },
  company: {
    choice: 'Remember accepting company',
    title: 'Company offered on the road',
    text: 'I have been a guest as often as a helper. On the road, I want to receive the company that is offered to me.',
  },
  listening: {
    choice: 'Remember listening',
    title: 'Time to listen',
    text: 'The people I met had stories beyond the small part I heard. I want to make time to listen when our paths meet again.',
  },
  sharing: {
    choice: 'Remember what is at hand',
    title: 'What is already at hand',
    text: 'An ordinary table can begin with what is already near us. I want to notice what I can share without waiting for a perfect occasion.',
  },
  attention: {
    choice: 'Remember looking closely',
    title: 'A familiar shore, looked at closely',
    text: 'The landing is familiar now, but the water keeps moving. I want familiarity to deepen my attention rather than end it.',
  },
  beginning: {
    choice: 'Remember beginning again',
    title: 'A place to begin again',
    text: 'This shore was once the beginning of an unfamiliar road. I can begin again with the people and places I have come to know.',
  },
  onward: {
    choice: 'Carry the welcome onward',
    title: 'The welcome carried onward',
    text: 'This part of my journey is complete. I will carry the welcome of these places onward: room on the road, a shared table and a familiar shore. There are still paths to walk and people to visit.',
  },
  remain: {
    choice: 'Remain awhile',
    title: 'A while longer among neighbors',
    text: 'This part of my journey is complete, and I choose to remain awhile. The road and lake will still be here. Today there is time for the people nearby, and for any work still unfinished.',
  },
};
export const homeJournal: Record<string, { title: string; text: string }> = Object.fromEntries([
  ...HOME_VISITS.flatMap((visit) =>
    HOME_CHOICES[visit].map((choice) => [
      'home-' + visit + '-' + choice,
      {
        title: homeChoices[choice]!.title,
        text: homeChoices[choice]!.text,
      },
    ]),
  ),
  ...(['onward', 'remain'] as const).map((choice) => [
    'home-reflection-' + choice,
    {
      title: homeChoices[choice]!.title,
      text: homeChoices[choice]!.text,
    },
  ]),
]);
export function homeAvailable(s: GameState): boolean {
  return s.lake.chapter.stage === 'complete';
}
export function homeReady(s: GameState): boolean {
  return HOME_VISITS.every((id) => s.connection.home.visits[id]);
}
export function homeTarget(s: GameState): string {
  return homePlaces.find((p) => !s.connection.home.visits[p.visit])?.id ?? 'home-shore';
}
export interface HomeConversation {
  speaker: string;
  /** The neighbor's own words, all of them, so that they stand together. */
  said: string;
  /** The question the traveler's answers are to; it goes once it has been answered. */
  asks: string;
  /** What the traveler sees and remembers here, read beneath the answers. */
  around: string[];
}
/** Each acknowledgement names only choices actually earned, including unspecified old memories. */
export function homeConversation(s: GameState, visit: HomeVisit): HomeConversation {
  if (visit === 'farm') {
    const r = s.galilee.shelter;
    return {
      speaker: 'Leah',
      said: `You have come back along the road. Sit for a moment, if you like. A return can be a visit of its own. ${
        s.galilee.spring.stage === 'complete'
          ? 'There is water at the channel again. I think of the hands that cleared it whenever a traveler stops there.'
          : 'People arrive with different needs. Sometimes there is work to do, and sometimes someone simply needs company.'
      }`,
      asks: 'When you remember this road, will you think of making room, or of accepting the company offered to you?',
      around: [
        r.stage === 'complete'
          ? `The resting place you arranged ${r.site === 'shade' ? 'under the olive shade' : 'in the open breeze'} is still welcoming company.`
          : 'The farm offers its ordinary shade, and a bench beside the path.',
      ],
    };
  }
  if (visit === 'table')
    return {
      speaker: 'Hannah',
      said: `I wondered whether our paths would meet again. There is time to talk while the bread cools. ${
        s.life.thread.stage === 'complete'
          ? 'Ruth has her pouch beside her again. Something small can hold a great deal of familiar work. '
          : ''
      }We never hear all of another person’s story. But we can listen, and share what is at hand.`,
      asks: 'What will you remember from this table?',
      around: [
        s.campaign.table.stage === 'complete'
          ? `The ${s.campaign.table.location === 'courtyard' ? 'courtyard' : 'indoor'} table you chose remains a place for neighbors.`
          : 'An ordinary table stands nearby, with room enough for two.',
        ...(s.campaign.walk.stage === 'complete'
          ? ['You remember the walk with Amos, and the time it took to arrive together.']
          : []),
        ...(s.road.company.stage === 'complete'
          ? [
              'You tell Hannah that Neri reached Nain with you. His company is part of the road you remember.',
            ]
          : []),
      ],
    };
  const reflection = s.episode.reflection;
  const memory = s.villageMemory;
  return {
    speaker: 'Miriam',
    said: 'The landing is the same place, but you know more paths from it now. Welcome back. A familiar place can teach us to look closely. It can also give us somewhere to begin again.',
    asks: 'Which thought will you carry from the shore?',
    around: [
      reflection === 'wonder'
        ? 'You remember choosing wonder after the catch and calling.'
        : reflection === 'trust'
          ? 'You remember choosing trust after the catch and calling.'
          : reflection === 'community'
            ? 'You remember the partners and the community you chose to carry from the first account.'
            : 'The first account is in your journal.',
      ...(memory
        ? [
            `You recall the ${memory === 'well' ? 'voices at the well' : memory === 'olive' ? 'quiet of the grove' : 'open lake'} you remembered with Ezra.`,
          ]
        : []),
      ...(s.life.bench.stage === 'complete'
        ? [
            `The landing bench is still secured with the ${s.life.bench.method === 'lashing' ? 'lashing' : 'brace'} you fitted.`,
          ]
        : []),
      ...(s.harbor.stage === 'complete'
        ? [
            `The ${s.harbor.plank} crossing at Eliab’s working landing is still clear. You remember ${s.harbor.ending === 'patience' ? 'taking time to understand the work' : 'making room for another person’s passage'}.`,
          ]
        : []),
      'Beyond the landing lies the lake you crossed.',
    ],
  };
}
