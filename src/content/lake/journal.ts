import type { JournalEntry } from '../campaign/journal';
import { stormBeats } from './scenes';
import { stormVerses } from './scripture';
export const joelRecollection =
  'Reeds stand along the open shore. A split rock marks the turn across the water. Beyond it, a long headland shelters a landing that faces inward. Look for the place protected by the stone, not the first bank you reach.';
export const lakeEvidence = {
  reeds: {
    title: 'Reeds on the open shore',
    text: 'A fan of tall reeds stands east of the crossing. Its landing faces open water; no headland shelters it.',
  },
  'split-rock': {
    title: 'A split rock at the turn',
    text: 'Two pale stone faces rise from the low island. Beyond their gap, to the northeast, a long dark headland conceals an inward-facing landing.',
  },
} as const;
export const interpretations = {
  exposed: {
    label: 'The reed landing on the open shore',
    text: 'The reeds match, but this landing faces the open water. Joel remembers shelter behind a headland. What you saw still holds; think again.',
  },
  island: {
    label: 'The split rock itself',
    text: 'The rock marks the turn, but has no landing. Look beyond the gap toward the headland.',
  },
  sheltered: {
    label: 'The cove behind the northeastern headland',
    text: 'The reeds and the rock agree. Pass around the headland, dock at the sheltered cove and see its inward-facing landing.',
  },
} as const;
export const crossingHints = [
  'Joel remembers an inward-facing landing. Look at the reeds and the split rock from the water.',
  'The reeds mark the exposed eastern bank; the split rock is on the low island. The map can guide your boat to either.',
  'The landing lies beyond the headland, northeast of the split rock. What you saw of both is in the journal.',
  'Study the reed bank and the split rock on the lake map. Choose “The cove behind the northeastern headland,” row to the sheltered cove, dock and see the inward landing. Return to Joel afterward.',
] as const;
export const stormReflections = {
  stillness: {
    title: 'Room for stillness',
    text: 'I remember the great calm in Mark’s account. At the cove, I chose to leave a little space for stillness.',
  },
  trust: {
    title: 'A question carried onward',
    text: 'I remember the words spoken in the boat. I carry the question with me as a traveler, without turning it into a measure of another person’s faith.',
  },
  wonder: {
    title: 'Wonder on the water',
    text: 'I remember the disciples’ question: who then is this? I can read the whole account again whenever I wish.',
  },
} as const;
/** No reference: the journal marks it a traveler's own memory, as it does every other story's. */
const original = (title: string, text: string): JournalEntry => ({ title, text });
export const lakeJournal: Record<string, JournalEntry> = {
  'storm-invitation': original(
    'Across the lake',
    'An ordinary boat opens a new part of the journey. At the sheltered cove, a narrated viewpoint follows Mark 4:35–41. Joel’s way by the landmarks can wait for another day.',
  ),
  ...Object.fromEntries(
    stormBeats.map((b) => [
      'storm-scene-' + b.id,
      {
        title: b.title,
        text: stormVerses[b.verse],
        reference: 'Scripture · WEB · Mark ' + b.verse,
      },
    ]),
  ),
  'storm-after-landing': original(
    'The landing after the account',
    'The ordinary boat is still at its berth, rocking a little where I left it.',
  ),
  'storm-after-lookout': original(
    'A quiet view',
    'The lookout offered room to pause, with the lake open beyond the headland.',
  ),
  'storm-after-neighbor': original(
    'A neighbor at the cove',
    'Dalia welcomed me back, with room beside the shelter if I wished to rest.',
  ),
  ...Object.fromEntries(
    Object.entries(stormReflections).map(([id, entry]) => [
      'storm-reflection-' + id,
      { ...entry, reference: 'Original reflection · Mark 4:35–41' },
    ]),
  ),
  'storm-complete': original(
    'Peace, be still',
    'I followed Mark’s account, returned to the cove and chose a memory. The lake lies calm now, and the boat waits to carry me back across.',
  ),
  'crossing-invitation': original(
    'A sheltered way',
    'Joel shared his recollection: “' +
      joelRecollection +
      '” I can look for the reeds and the split rock from the boat in either order.',
  ),
  ...Object.fromEntries(
    Object.entries(lakeEvidence).map(([id, entry]) => [
      'crossing-evidence-' + id,
      original(entry.title, entry.text),
    ]),
  ),
  'crossing-interpreted': original(
    'Beyond the headland',
    'The reeds and the rock agree. The way leads around the headland to the sheltered cove, where the landing faces inward.',
  ),
  'crossing-arrived': original(
    'The sheltered landing',
    'The inward-facing berth lies behind the headland, as Joel recalled. I can return across the lake to share what I found.',
  ),
  'crossing-ending-attention': original(
    'An attentive crossing',
    'I told Joel how the reeds, split stone and sheltered water fit together. Taking a second look changed the way I saw the crossing.',
  ),
  'crossing-ending-welcome': original(
    'A welcome arrival',
    'I remembered the welcome at the sheltered cove. A route becomes more than its landmarks when there is someone to greet you.',
  ),
  'crossing-complete': original(
    'A sheltered way remembered',
    'The reeds, the split rock and the cove lie just where Joel remembered them, and I can row out to them whenever I like.',
  ),
  'lake-note-reed-shore': original(
    'Reeds beside open water',
    'The reed shore looks straight across the crossing. Wind and water have room here. This is a different kind of resting place from the cove.',
  ),
  'lake-note-cove-shore': original(
    'Behind the headland',
    'Stone reaches out beside the inward-facing berth. The shelter is visible from both the water and the path.',
  ),
};
