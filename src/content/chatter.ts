import type { GameState } from '../game/types';
/**
 * Original overhead remarks for ordinary neighbors, spoken now and then while the traveler
 * is nearby. Gospel figures never receive invented ambient speech.
 */
export const CHATTER: Readonly<Record<string, readonly string[]>> = {
  miriam: [
    'Bread, warm from the oven!',
    'Barley loaves this morning.',
    'Mind your fingers, it’s hot.',
  ],
  ezra: [
    'The olives are heavy this year.',
    'Sit a while, if your feet are tired.',
    'This lane was a goat track once.',
    'The mill will be turning all week.',
    'Good morning to you, friend.',
  ],
  ruth: [
    'Needle, thread and patience.',
    'The courtyard is cool in the shade.',
    'Blue thread is dear this season.',
    'Two spans more and the cloth is done.',
  ],
  hannah: [
    'There’s always room at the table.',
    'Water first, then bread.',
    'Mind the bowls, please!',
    'The flour won’t grind itself.',
  ],
  eliab: [
    'Watch your footing on the landing.',
    'The stones shift after a storm.',
    'A clear way makes light work.',
  ],
  joel: [
    'The wind is turning.',
    'Mind the split rock at the turn.',
    'A boat is only as good as its rope.',
  ],
  leah: [
    'The olives give good shade at noon.',
    'Rest is part of the work.',
    'Travelers always find their way here.',
    'The bees are busy at the wall today.',
  ],
  // Her own, of the cove's driftwood fire, rather than a word from the water tender's “Mind
  // the wet stones.”
  dalia: [
    'The cove is calm today.',
    'Gulls mean fish nearby.',
    'Driftwood burns bright, but fast.',
  ],
  adina: [
    'The gate is busy at this hour.',
    'Nain sees many travelers.',
    'The well water is cold today.',
    'The figs are early this year.',
  ],
  tamar: ['Every road has its landmarks.', 'Roads look different going home.'],
  neri: ['A long road is shorter in company.', 'My sandals have seen better days.'],
  amos: [
    'Slow and steady gets there.',
    'I know a shortcut. Probably.',
    'My knees remember every hill.',
  ],
};

/**
 * What a neighbor with no name says back to Talk-to, taken in turn. Only people set out as
 * village or road company answer: the crowds that stand in a Gospel account are never given
 * words of their own.
 */
export const BYSTANDER_GREETINGS = {
  villager: [
    'Peace to you, traveler.',
    'Good day to you.',
    'You have the dust of the road on you.',
    'The lake is kind today.',
    'Mind the goats. They eat anything.',
    'There is fresh bread at the bakehouse.',
  ],
  traveler: [
    'Peace to you. Is the road dry ahead?',
    'Good walking weather, this.',
    'I am resting my feet a while.',
    'Far to go yet, and glad of the company.',
  ],
} as const;
/** What would be odd to hear in a place: goats indoors, or a road at the end of a crossing. */
const OUT_OF_PLACE: Partial<Record<GameState['region'], readonly string[]>> = {
  bakehouse: ['There is fresh bread at the bakehouse.', 'Mind the goats. They eat anything.'],
  'gathering-house': ['Mind the goats. They eat anything.'],
  'sheltered-cove': ['Peace to you. Is the road dry ahead?'],
};
/** The common greetings that suit where they are said. */
export const commonGreetings = (
  who: keyof typeof BYSTANDER_GREETINGS,
  region: GameState['region'],
): readonly string[] =>
  BYSTANDER_GREETINGS[who].filter((line) => !OUT_OF_PLACE[region]?.includes(line));
/**
 * What some of them say of the place or the work they are at, the first time each is greeted:
 * the bench the traveler mended, the water they cleared, the shade they arranged. After that,
 * and for the neighbors out walking, the common greetings above come in turn.
 */
const OWN_GREETINGS: readonly (readonly [RegExp, string])[] = [
  [/^everyday-water-tender$/, 'Mind the wet stones.'],
  [/^everyday-bread-worker$/, 'The oven wants watching.'],
  [/^everyday-house-company$/, 'Come in out of the sun.'],
  [/^everyday-courtyard-company$/, 'Sit a while, if you like.'],
  [/^life-table-neighbor-0$/, 'There is room on the bench.'],
  [/^life-table-neighbor-\d+$/, 'Good bread, this.'],
  [/^life-resting-neighbor$/, 'A good bench, this. It holds.'],
  [/^home-company-0$/, 'Welcome back, traveler.'],
  [/^home-company-\d+$/, 'You have been far, I hear.'],
  [/^galilee-water-traveler$/, 'Good water, and cold.'],
  [/^galilee-resting-traveler-0$/, 'A kind place to rest, this.'],
  // The traveler may have chosen the open patch, so this one does not speak of shade.
  [/^galilee-resting-traveler-\d+$/, 'I could stay all afternoon.'],
  [/^cove-resting-company$/, 'Quiet water in here.'],
];
export const ownGreeting = (placement: string | undefined): string | undefined =>
  placement ? OWN_GREETINGS.find(([pattern]) => pattern.test(placement))?.[1] : undefined;
/** The placements of unnamed people who greet: street, courtyard and work company, and travelers. */
export const greets = (placement: string | undefined): boolean =>
  !!placement &&
  /^(street-neighbor-|everyday-|life-(table|resting)-neighbor|home-company-|galilee-(water|resting)-traveler|cove-resting-company$)/.test(
    placement,
  );

/** Chatter is heard within this distance of the traveler, in meters. */
export const CHATTER_RANGE = 11;

/**
 * Remarks that notice what the traveler helped with, heard alongside the ordinary ones once
 * that work is done. Like the rest, they belong only to ordinary neighbors.
 */
const SETTLED: Readonly<
  Record<string, { done: (s: GameState) => boolean; lines: readonly string[] }>
> = {
  hannah: {
    done: (s) => s.campaign.table.stage === 'complete',
    lines: ['The table’s set. Sit, if you like.'],
  },
  ruth: {
    done: (s) => s.life.thread.stage === 'complete',
    lines: ['My pouch, safe and dry again.'],
  },
  amos: {
    done: (s) => s.campaign.walk.stage === 'complete',
    lines: ['Good walking with you, friend.'],
  },
  eliab: {
    done: (s) => s.harbor.stage === 'complete',
    lines: ['The landing is clear, thanks to you.'],
  },
  miriam: {
    done: (s) => s.life.bench.stage === 'complete',
    lines: ['That bench won’t rock again.'],
  },
  leah: {
    done: (s) => s.galilee.shelter.stage === 'complete',
    lines: ['Two travelers rested here at noon.'],
  },
  tamar: {
    done: (s) => s.road.trail.stage === 'complete',
    lines: ['The pale stones. I remember now.'],
  },
  neri: {
    done: (s) => s.road.company.stage === 'complete',
    lines: ['Good company made the road short.'],
  },
  joel: {
    done: (s) => s.lake.trail.stage === 'complete',
    lines: ['You read the lake well, friend.'],
  },
  ezra: {
    done: (s) => s.villageStory === 'complete',
    lines: ['You know our shore as we do now.'],
  },
  // The two neighbors met after a Gospel account remember only the traveler's company, and
  // never speak for the people in it.
  adina: {
    done: (s) => s.road.chapter.aftermath.includes('neighbor'),
    lines: ['Stop by the well when you pass.'],
  },
  dalia: {
    done: (s) => s.lake.chapter.aftermath.includes('neighbor'),
    lines: ['Back again? Sit by the fire.'],
  },
};

/**
 * Remarks that stand in for the ordinary ones while a neighbor's own trouble is unresolved:
 * Ruth cannot talk of needle and thread with her sewing pouch lost, and Tamar wonders where her
 * resting place was only until the way to it is worked out.
 */
const UNSETTLED: Readonly<
  Record<string, { now: (s: GameState) => boolean; lines: readonly string[] }>
> = {
  ruth: {
    // It is lost before she is first asked about it.
    now: (s) => ['not-started', 'searching', 'identified'].includes(s.life.thread.stage),
    lines: [
      'Where could that pouch have gone?',
      'Blue edging, and my own double stitch…',
      'The courtyard is cool in the shade.',
    ],
  },
  tamar: {
    now: (s) => ['not-started', 'exploring'].includes(s.road.trail.stage),
    // What she remembers is a split olive and two pale stones, so that is what she wonders about.
    lines: ['A split olive, and two pale stones…', 'Every road has its landmarks.'],
  },
};

/** What someone might say overhead now: their ordinary lines, and any about finished work. */
export function chatterLines(id: string, s?: GameState): readonly string[] | undefined {
  const unsettled = UNSETTLED[id];
  if (s && unsettled?.now(s)) return unsettled.lines;
  const lines = CHATTER[id];
  const settled = SETTLED[id];
  return lines && s && settled?.done(s) ? [...settled.lines, ...lines] : lines;
}
