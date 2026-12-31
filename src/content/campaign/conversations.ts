import type { GameState } from '../../game/types';
import { roofVisits } from '../../game/campaign/objectives';
import { roofReadyReflection, roofReturned } from '../../game/campaign/progress';
import { roofReflections } from './journal';
/** What the traveler sees first at a place kept for its note, which says what it may mean. */
const NOTICED: Record<string, string> = {
  'water-point': 'The lanes’ well stands in the open. The water below its rim is cool and still.',
  'lane-note': 'The way is wide here, and the ground is worn by carts as well as feet.',
  'house-note': 'The threshold is worn smooth in the middle, where everyone steps.',
  'beam-note': 'Roof beams cross overhead, laid with branches and packed earth.',
  'oven-note': 'The clay oven’s fire is kept low and steady for the day’s bread.',
};

/** Every voice here is an original fictional neighbor or traveler narration. */
export function neighborhoodText(id: string, s: GameState): string {
  const c = s.campaign;
  if (id === 'amos') {
    if (c.walk.stage === 'complete')
      return 'Amos rests in the shade. “A familiar lane feels different with company. Stay a while, if you have nowhere else to be.”';
    if (c.walk.stage === 'arrived')
      return '“Here we are,” Amos says. He looks back along the lane. “Thank you for letting the walk take the time it needed.”';
    if (c.walk.stage === 'walking')
      return 'Amos looks toward the next turn. “I am with you. Let us meet just ahead.” He will pause if you leave the lane or move too far away.';
    if (c.walk.route === 'passage')
      return c.walk.gateOpen
        ? '“The passage is clear now,” Amos says. “We can take that way when you are ready.” The handcart stands beside the wall.'
        : c.carrying === 'cart-handle'
          ? '“You have the handle,” Amos says. “Fit it to the cart and we can move it aside without rushing anyone.”'
          : '“The passage is shorter,” Amos says, “but that handcart is across it. Hannah keeps its removable handle in the bakehouse, against the wall. We can move it aside without rushing anyone.”';
    if (c.walk.route === 'outer')
      return '“The outer lane is a little longer. There is room for two to walk there.” Amos waits until you are ready.';
    if (c.walk.stage === 'invited')
      return '“Which way shall we go?” Amos asks. “The narrow passage is shorter; the outer lane has more room. Either suits me.”';
    return '“I was going to sit in the courtyard,” Amos says. “Would you walk with me? We can take the narrow passage, or go around by the outer lane. Either way suits me.”';
  }
  if (id === 'hannah') {
    const prior =
      (s.episode.reflection
        ? {
            wonder: ' You remember the astonishment you carried from the lake.',
            trust: ' You remember Simon’s response and your reflection on trust.',
            community:
              ' You remember the partners who came from the other boat to help, and your reflection on shared work.',
          }[s.episode.reflection]
        : '') +
      (s.villageMemory
        ? ' The memory of the ' +
          (s.villageMemory === 'olive' ? 'olive grove' : s.villageMemory) +
          ' that you shared with Ezra stays with you here.'
        : '');
    if (c.table.stage === 'complete')
      return (
        'Hannah glances toward the ' +
        (c.table.location === 'bakehouse' ? 'table' : c.table.location) +
        '. “Bread and water, and a place to stop. That is a welcome I know how to make.”' +
        (roofReturned(s) ? ' The afternoon holds a quiet amazement.' : ' The oven is cooling.')
      );
    // Just after the roof account she would have you sit a while, until you have.
    const visit = c.roof.stage === 'aftermath' && !c.roof.aftermath.includes('hannah');
    // The table's progress answers first otherwise.
    if (c.table.stage === 'preparing' && c.table.location && !visit) {
      const has = (item: 'bread' | 'water') => c.table.delivered.includes(item);
      const bread = has('bread')
        ? ''
        : c.carrying === 'bread-basket'
          ? 'the bread is in your hands'
          : 'the bread waits on the shelf';
      const water = has('water')
        ? ''
        : c.carrying === 'water-jug'
          ? 'the filled jug is in your hands'
          : c.carrying === 'empty-jug'
            ? 'the jug in your hands still needs filling at the water point'
            : 'the jug still needs filling at the water point';
      const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);
      const need =
        bread && water
          ? `${cap(bread)}, and ${water}. Bring them in whichever order suits your walk.`
          : bread || water
            ? `The ${bread ? 'water' : 'bread'} is already there. ${cap(bread || water)}.`
            : 'Bread and water, both in place. Tell me when you are ready to call it done.';
      return `“The ${c.table.location} table it is,” Hannah says. “${need}”`;
    }
    // What she asks comes last, and is what the answers beneath it answer: she asked you to sit
    // after you had, over an answer about setting a table.
    if (visit)
      return `Hannah sets down a cloth. “I keep thinking of the room before, and the room after. I have no clever words for it.”${prior} “Will you sit for a moment?” Hannah asks.`;
    if (roofReturned(s) && c.table.stage === 'not-started')
      return 'Hannah sets down a cloth. “I keep thinking of the room before, and the room after. I have no clever words for it, but there is bread to share. Would you help me set a table for the neighbors?”';
    return '“There is bread on the shelf and an empty jug opposite it,” Hannah says. “We could set a table here, or out in the courtyard. If you would like to help, choose the place. Bring bread and water in whichever order suits your walk.”';
  }
  if (id === 'ruth' && c.table.stage === 'complete')
    return (
      'Ruth smiles toward the ' +
      (c.table.location === 'courtyard' ? 'table' : c.table.location) +
      '. “You have made a place for us. I will sit there when the afternoon is quiet.”' +
      // Before the account, the note beneath says she will have more to say after it.
      (roofReturned(s) ? ' She leaves room for you to reflect on the account together.' : '')
    );
  if (id === 'ruth')
    return roofReturned(s)
      ? 'Ruth makes room beside her. “I came with so many thoughts. For a little while, I only want to listen.” She does not try to explain what happened; she only keeps you company while you think it over.'
      : 'Ruth looks toward the gathering house. “There is a room full of people up ahead. You can go in, or stay among the lanes a while.”';
  if (id === 'house-viewpoint')
    return c.roof.stage === 'complete' && c.roof.reflection
      ? `The room is quiet now. You remember the words, the opened roof and a man walking away with his mat. Your reflection, “${roofReflections[c.roof.reflection].title},” is kept in your journal with the full account.`
      : roofReturned(s)
        ? `The room is quiet now. You remember the words, the opened roof and a man walking away with his mat. ${
            // The question waits for its answers, which come once the visits have been made.
            roofReadyReflection(s)
              ? 'What will you carry from this account?'
              : `${roofVisits(c.roof.aftermath, true)} Then choose here what stays with you.`
          }`
        : c.roof.stage === 'witnessing'
          ? 'Your place in Mark’s account is kept. Resume where you left off.'
          : 'This room opens a narrated presentation of Mark 2:1–12. Your traveler observes the account; no errand, route choice, or gift causes the healing. You may leave and return to the same scene.';
  if (id === 'passage')
    return c.walk.gateOpen
      ? 'The handcart stands beside the wall with its handle in the bed, and the way through is clear.'
      : c.carrying === 'cart-handle'
        ? 'A handcart rests across the narrow passage. The handle in your hands fits the iron sockets at its front, and with it the cart can be moved aside. The outer lane stays open.'
        : 'A handcart rests across the narrow passage. Its handle is stored in the bakehouse. The outer lane stays open.';
  if (id === 'amos-waypoint')
    return 'This is the next meeting point. Stay near Amos as he walks; the next turn appears once you have both arrived. Menus pause the walk.';
  if (id.endsWith('-table')) {
    const chosen = c.table.location && id === c.table.location + '-table';
    // Each table says where it stands, so the choice between them is a choice of place.
    if (!c.table.location)
      return `${
        id === 'bakehouse-table'
          ? 'A plain table indoors, a few steps from Hannah’s oven.'
          : 'A plain table out in the courtyard, under the open sky.'
      } It offers a place to share bread and water, and Hannah can help you choose where to prepare a welcome.`;
    if (!chosen)
      return `A plain table. You chose the ${c.table.location} table for your welcome; this one stays as it is.`;
    const on = (['bread', 'water'] as const).filter((i) => c.table.delivered.includes(i));
    return `You chose the ${c.table.location} table. ${
      on.length === 2
        ? 'Bread and water stand on it together.'
        : on.length
          ? `The ${on[0] === 'bread' ? 'bread basket' : 'filled jug'} is already here, waiting for the ${on[0] === 'bread' ? 'water' : 'bread'}.`
          : 'It is still bare. Whatever you set here will be waiting when you return.'
    }`;
  }
  if (id === 'bread-shelf')
    return c.table.delivered.includes('bread')
      ? `There is a gap on the shelf. Its basket of bread is on the ${c.table.location} table.`
      : c.carrying === 'bread-basket'
        ? 'There is a gap on the shelf while you carry its basket of bread.'
        : 'A woven basket holds fresh bread.';
  if (id === 'jug-shelf')
    return c.table.delivered.includes('water')
      ? `There is a gap on the shelf. Its jug, filled with water, is on the ${c.table.location} table.`
      : c.carrying === 'empty-jug' || c.carrying === 'water-jug'
        ? `There is a gap on the shelf while you carry its jug${c.carrying === 'water-jug' ? ', now filled' : ''}. ${c.carrying === 'water-jug' ? 'Bring it to your chosen table.' : 'Fill it at the water point in the lanes.'}`
        : c.table.location
          ? 'An earthenware jug stands ready for water. Take it to the water point in the lanes, then bring it to your chosen table.'
          : 'An earthenware jug stands ready for water. Once a table is chosen with Hannah, fill it at the water point in the lanes and bring it there.';
  if (id === 'tool-shelf' && c.carrying === 'cart-handle')
    return 'The place by the wall is bare while you carry the handcart handle. Use it on the cart in the passage, or return it here to free your hands.';
  if (id === 'tool-shelf' && c.walk.gateOpen)
    return 'The place by the wall is bare. Its handle lies in the bed of the handcart, drawn aside to the wall in the lanes, and the passage stays open.';
  if (
    id === 'tool-shelf' &&
    c.walk.route === 'outer' &&
    ['walking', 'arrived', 'complete'].includes(c.walk.stage)
  )
    return 'The handle of the handcart outside leans against the wall. You took the outer lane with Amos, so the cart can stay where it is.';
  if (id === 'tool-shelf')
    return 'The removable handle fits the handcart outside. Borrow it after choosing the passage with Amos, then use it at the cart.';
  return NOTICED[id] ?? 'You stop for a moment and look around.';
}
