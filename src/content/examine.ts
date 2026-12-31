import type { Interactable } from './region';
import type { GameState } from '../game/types';
import { suppliesOnRack, supplyList } from '../game/galilee/arrangement';
import { traceWater } from '../game/galilee/channel';
import { REST_SUPPLIES } from '../game/galilee/types';
import { villagePresentation } from '../game/episode/presentation';

/**
 * Original observational text, read on its own in the chatbox as the classic game's Examine is.
 * Examining never supplies evidence or performs story work.
 */
export const examinations: Readonly<Record<string, string>> = {
  simon: 'A fisherman beside the boats. There is still work to do after a night on the lake.',
  miriam: 'The village baker. A morning on the shore would be poorer without her bread.',
  jesus: 'The teacher by the water.',
  ezra: 'A village elder with time for a passing traveler.',
  eliab: 'A dock worker keeping an eye on the working landing.',
  nets: 'A fishing net hung up to dry. Even nets need a morning out of the water.',
  well: 'A well where the village paths meet.',
  shore: 'The lake reaches beyond the houses and the boats drawn up on its stones.',
  olive: 'A little shade among the olive trees.',
  'supply-basket': 'An empty basket. It looks ready to make itself useful.',
  landing: 'A working landing beside the fishing boats.',
  mooring: 'Coiled rope for keeping a boat close to shore.',
  gathering: 'Room beside the shore for people to gather.',
  viewpoint: 'A place to look out from the shore and follow the account on the lake.',
  'harbor-entrance': 'A small working landing, with cargo on either side of the crossing.',
  'harbor-water': 'Dark marks show where the water reaches the landing stones.',
  'harbor-plank': 'A broad wooden plank. Useful for keeping your sandals dry.',
  'harbor-nets': 'Fishing gear waiting at the edge of the landing.',
  'harbor-jars': 'Jars waiting at the edge of the landing. A busy shore needs a little room.',
  'landing-bench': 'A low wooden bench beside the landing.',
  'cord-basket': 'Spare cord, wound and ready for a small repair.',
  'sewing-rest': 'A small sewing pouch near the water.',
  'thread-clue': 'A loose thread beside the water.',
  'cloth-clue': 'A piece of carefully mended cloth.',
  'brace-shelf': 'A spare wooden brace. There may be another useful day in it.',
  'water-point': 'The lanes’ well, where the neighbors draw their water.',
  'courtyard-table': 'A table in the courtyard. A place is better with company.',
  'bakehouse-table':
    'A plain wooden table in Hannah’s bakehouse, with room to share bread and water.',
  'road-spring': 'A dark stone stands beside the shallow spring.',
  'road-terrace': 'Two pale stones stand beside the turning path.',
  'board-capernaum': 'A wooden boat with broad seats, waiting beside the landing.',
  'board-reed-landing': 'A wooden boat with broad seats, tied up among the reeds.',
  'board-sheltered-cove': 'A wooden boat with broad seats, rocking gently in the cove.',
  'spring-source': 'A spring feeding a little stone channel beside the road.',
  'spring-basins': 'Stone basins at the end of the water channel.',
  'spring-tools': 'A wooden scoop lies on a low rack beside the channel.',
  'rest-supplies': 'A mat, water and a folding screen, ready for a resting place.',
  'boat-study': 'A fishing boat drawn up to rest after the night’s work.',
  'net-study': 'Knotted cord, mended by patient hands.',
  james: 'One of Simon’s partners, working beside his brother John.',
  john: 'One of Simon’s partners, working beside his brother James.',
  'home-farm': 'Leah’s farm, where there is always room for a traveler.',
  'home-table': 'Hannah’s table, where neighbors share bread.',
  'home-shore': 'Down the lane lies the shore where this journey began.',
  'to-road': 'The road climbs away from Capernaum toward the hills.',
  'road-to-lanes': 'The road back down into Capernaum.',
  'to-farm': 'A farm track bends off the road toward the olive trees.',
  'farm-exit': 'The farm track, back out to the road.',
  'to-nain': 'The road runs on toward the town of Nain.',
  'nain-exit': 'The road back toward the farm and Capernaum.',
  'dock-capernaum': 'The Capernaum landing. Bring the boat in slowly.',
  'dock-reed-landing': 'A quiet landing among the reeds.',
  'dock-sheltered-cove': 'A small landing in the cove.',
  'to-lanes': 'The road up into the lanes of Capernaum.',
  'to-shore': 'The way back down to the shore and the boats.',
  'to-house': 'The doorway of the gathering house.',
  'house-exit': 'The doorway back out to the lanes.',
  'to-bakehouse': 'Hannah’s bakehouse. It smells of warm bread.',
  'bakehouse-exit': 'The door back out to the lanes. The smell of bread follows you.',
  ruth: 'A neighbor taking her ease in the courtyard.',
  amos: 'An unhurried neighbor who knows every turn of these lanes.',
  passage: 'A narrow passage between the walls.',
  'lane-note': 'The long way around. Slower, but it gets there.',
  'amos-waypoint': 'The next turn in the lane.',
  'house-viewpoint': 'A place in the house to stand and listen.',
  'house-note': 'The threshold of the gathering house, worn smooth by many feet.',
  'beam-note': 'Roof beams overhead, laid with branches and packed earth.',
  hannah: 'Hannah keeps the bakehouse warm and the table full.',
  'bread-shelf': 'A basket of loaves cooling on the shelf. They smell wonderful.',
  'jug-shelf': 'An empty jug. It would be more use with water in it.',
  'tool-shelf': 'The handle of a handcart, leaning against the wall.',
  'oven-note': 'A clay oven, its fire kept low and steady for the day’s bread.',
  tamar: 'A traveler who once rested somewhere along this road.',
  'lake-view': 'The lake lies below the road, blue to the hills beyond.',
  'farm-landmark':
    'A field shelter beside an old olive split down the middle, and two pale stones.',
  neri: 'A traveler bound for Nain, glad of company on the road.',
  'nain-viewpoint': 'A place by the gate to stand and watch.',
  'nain-courtyard': 'A quiet courtyard inside the town gate.',
  adina: 'A neighbor who lives by the gate of Nain.',
  'neri-meeting': 'The next place to meet Neri.',
  'channel-entry': 'A short stone channel with open ends.',
  'channel-turn': 'A short stone channel with open ends.',
  'channel-north': 'A short stone channel with open ends.',
  'channel-south': 'A short stone channel with open ends.',
  leah: 'Leah keeps the farm, and a welcome for whoever comes up the road.',
  'rest-shade': 'Shade under the olive trees. Cool, even at midday.',
  'rest-breeze': 'An open spot where the breeze comes through.',
  joel: 'A boatkeeper who knows the lake’s moods.',
  'lake-reeds': 'Reeds along the shore, swaying in the shallows.',
  'lake-split-rock': 'A rock split clean in two.',
  'reed-shore': 'Here the reeds give way to open water.',
  'cove-shore': 'A narrow beach curving inward.',
  'storm-viewpoint': 'A place to look out over the lake.',
  'cove-lookout': 'A quiet spot above the water.',
  dalia: 'A neighbor who lives by the cove.',
};

/** Whether a chapter's account has been witnessed, whatever is still to be visited after it. */
const seen = ({ stage }: { stage: string }): boolean => ['aftermath', 'complete'].includes(stage);

export function examineText(place: Interactable, state?: GameState): string {
  let observation = examinations[place.id];
  if (place.id === 'sewing-rest' && state) {
    if (['returned', 'complete'].includes(state.life.thread.stage))
      observation = 'The resting place is empty. Ruth’s pouch is safe beside her in the courtyard.';
    else if (state.campaign.carrying === 'sewing-pouch')
      observation = 'The dry resting place is empty. Ruth’s pouch is in your hands.';
  } else if (place.id === 'cord-basket' && state?.life.bench.method === 'lashing') {
    if (['fitted', 'complete'].includes(state.life.bench.stage))
      observation = 'The basket is empty. Its spare cord holds the landing bench support.';
    else if (state.campaign.carrying === 'lashing-cord')
      observation = 'The basket is empty. Its spare cord is in your hands.';
  } else if (place.id === 'brace-shelf' && state?.life.bench.method === 'brace') {
    if (['fitted', 'complete'].includes(state.life.bench.stage))
      observation = 'The place on the shelf is empty. Its wooden brace supports the landing bench.';
    else if (state.campaign.carrying === 'wood-brace')
      observation = 'The place on the shelf is empty. Its wooden brace is in your hands.';
  } else if (
    state &&
    ['flowing', 'complete'].includes(state.galilee.spring.stage) &&
    (place.id.startsWith('channel-') ||
      place.id === 'spring-source' ||
      place.id === 'spring-basins')
  ) {
    // Once the channels are turned true, the water runs one way, and leaves the other branch dry.
    const { path, outlet } = traceWater(state.galilee.spring.turns);
    observation =
      place.id === 'spring-source'
        ? 'A spring feeding the stone channel beside the road. The water runs clear and steady.'
        : place.id === 'spring-basins'
          ? `Stone basins at the end of the channel. The ${outlet} one is filling with clear water.`
          : path.some((section) => place.id === 'channel-' + section)
            ? 'A short stone channel. Water runs through it toward the basins.'
            : 'A short stone channel. The water turns aside before it, and leaves it dry.';
  } else if (
    state?.galilee.shelter.stage === 'complete' &&
    place.id === 'rest-' + state.galilee.shelter.site
  ) {
    observation =
      'A mat, a jar of water and a reed screen, set out where travelers can rest a while.';
  } else if (
    state?.galilee.shelter.placed.length &&
    place.id === 'rest-' + state.galilee.shelter.site
  ) {
    // What has been set out so far lies there to be seen.
    const placed = REST_SUPPLIES.filter((id) => state.galilee.shelter.placed.includes(id));
    const list = supplyList(placed);
    observation += ` ${list[0]!.toUpperCase()}${list.slice(1)} ${placed.length > 1 ? 'are' : 'is'} set out here.`;
  } else if (place.id === 'tamar' && state?.road.trail.stage === 'complete') {
    observation = 'A traveler who has found again the place she once rested along this road.';
  } else if (place.id === 'neri' && state?.road.company.stage === 'complete') {
    observation = 'A traveler resting in Nain after the road. He was glad of the company.';
  } else if (place.id === 'spring-tools' && state?.campaign.carrying === 'channel-scoop') {
    observation = 'The low rack is empty. The wooden scoop is in your hands.';
  } else if (place.id === 'mooring' && state) {
    const p = villagePresentation(state);
    if (p.episodeStarted && !p.ropeCoiled)
      observation =
        'Rope for keeping a boat close to shore. A loose length trails across the stones.';
  } else if (place.id === 'supply-basket' && state && villagePresentation(state).carrying) {
    observation = 'An empty space beside the stall. The basket is in your hands.';
  } else if (place.id === 'landing-bench' && state) {
    observation = ['fitted', 'complete'].includes(state.life.bench.stage)
      ? 'A low wooden bench beside the landing, steady on its mended support.'
      : 'A low wooden bench beside the landing. It rocks on a loose support.';
  } else if (
    place.id === 'harbor-entrance' &&
    (state?.harbor.cargo.nets || state?.harbor.cargo.jars)
  ) {
    observation =
      state.harbor.cargo.nets && state.harbor.cargo.jars
        ? 'A small working landing, its cargo stowed clear of the crossing.'
        : 'A small working landing, with some of its cargo stowed out of the way.';
  } else if (place.id === 'harbor-nets' && state?.harbor.cargo.nets) {
    observation = 'Fishing gear stowed in its bay, clear of the northern approach.';
  } else if (place.id === 'harbor-jars' && state?.harbor.cargo.jars) {
    observation =
      'Jars stowed in their bay. A busy shore needs a little room, and now it has some.';
  } else if (place.id === 'nets' && state && villagePresentation(state).tookNet) {
    observation = state.inventory.includes('net')
      ? 'A drying rack with a gap where the mended net hung. The net is in your satchel.'
      : 'A drying rack with a gap where the mended net hung. Simon has the net now.';
  } else if (place.id === 'bread-shelf' && state) {
    if (state.campaign.table.delivered.includes('bread'))
      observation = 'A gap on the shelf. The bread is on your chosen table.';
    else if (state.campaign.carrying === 'bread-basket')
      observation = 'A gap on the shelf. The basket of bread is in your hands.';
  } else if (place.id === 'jug-shelf' && state) {
    if (state.campaign.table.delivered.includes('water'))
      observation = 'A gap on the shelf. The jug is on your chosen table, full of water.';
    else if (state.campaign.carrying === 'water-jug')
      observation = 'A gap on the shelf. The jug is in your hands, full of water.';
    else if (state.campaign.carrying === 'empty-jug')
      observation = 'A gap on the shelf. The jug is in your hands, waiting to be filled.';
  } else if (
    (place.id === 'courtyard-table' || place.id === 'bakehouse-table') &&
    state &&
    state.campaign.table.location + '-table' === place.id &&
    state.campaign.table.delivered.length
  ) {
    // What you set on the chosen table stays there for neighbors.
    const delivered = state.campaign.table.delivered;
    observation =
      delivered.length === 2
        ? 'Bread and a jug of water wait here for whoever comes by.'
        : delivered[0] === 'bread'
          ? 'A basket of bread waits here, with room beside it for water.'
          : 'A jug of water waits here, with room beside it for bread.';
  } else if (place.id === 'tool-shelf' && state?.campaign.carrying === 'cart-handle') {
    observation = 'A bare stretch of wall. The handcart handle is in your hands.';
  } else if (place.id === 'tool-shelf' && state?.campaign.walk.gateOpen) {
    observation =
      'A bare stretch of wall. The handle that leaned here lies in the handcart in the lanes now.';
  } else if (place.id === 'rest-supplies' && state) {
    const waiting = suppliesOnRack(state);
    if (!waiting.length)
      observation = state.campaign.carrying?.startsWith('rest-')
        ? 'An empty rack. The last of its supplies is in your hands.'
        : 'An empty rack. Its supplies have gone to the resting place.';
    else if (waiting.length < REST_SUPPLIES.length)
      observation = `The farm’s rack. It still holds ${supplyList(waiting)}.`;
  } else if (place.id === 'passage' && state) {
    observation = state.campaign.walk.gateOpen
      ? 'A narrow passage between the walls. The handcart stands aside now, its handle in the bed.'
      : 'A narrow passage between the walls. A handcart stands across it, missing its handle.';
  } else if (place.id === 'house-viewpoint' && state && seen(state.campaign.roof)) {
    observation = 'A place in the house to remember the man lowered through the roof.';
  } else if (place.id === 'nain-viewpoint' && state && seen(state.road.chapter)) {
    observation = 'A place by the gate to remember the widow’s son given back to her.';
  } else if (place.id === 'storm-viewpoint' && state && seen(state.lake.chapter)) {
    observation = 'A place to look out over the lake and remember the great calm.';
  } else if (place.id === 'viewpoint' && state && seen(state.episode)) {
    observation = 'A place to look out over the water and remember the catch and the calling.';
  } else if (place.id === 'harbor-plank' && state && state.harbor.plank !== 'rack') {
    observation = 'A broad wooden plank laid at the crossing. Useful for keeping your sandals dry.';
  }
  const description =
    observation ??
    (place.id.startsWith('channel-')
      ? 'A short stone channel with open ends.'
      : place.role.trim().replace(/[.!?]$/, '') + '.');
  return description;
}
