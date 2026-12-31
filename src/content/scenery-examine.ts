import type { AssetId } from './assets';

/**
 * Names and original examine lines for ordinary scenery, so every visible thing answers a
 * right-click as in the classic games. Scenery is never interactive: examining it only adds
 * a line to the chatbox and never supplies evidence or performs story work.
 */
export interface SceneryExamine {
  name: string;
  text: string;
  /** People and animals read in yellow in Choose Option, as creatures do in the classic games. */
  living?: true;
}

export const sceneryExaminations: Readonly<Partial<Record<AssetId, SceneryExamine>>> = {
  villager: {
    name: 'Villager',
    text: 'One of the people of Capernaum, about the day’s business.',
    living: true,
  },
  goat: { name: 'Goat', text: 'It would eat your satchel, if you let it.', living: true },
  sheep: { name: 'Sheep', text: 'A fat-tailed sheep, wearing next winter’s cloak.', living: true },
  donkey: { name: 'Donkey', text: 'Patient, sturdy and in no hurry at all.', living: true },
  hen: { name: 'Hen', text: 'She is quite sure something here is worth eating.', living: true },
  duck: { name: 'Duck', text: 'It paddles about as though the lake were its own.', living: true },
  gull: { name: 'Gull', text: 'It hangs on the wind with one eye on the water.', living: true },
  cat: {
    name: 'Cat',
    text: 'It keeps the mice out of the grain, when it feels like it.',
    living: true,
  },
  dog: { name: 'Dog', text: 'Nobody’s dog, and everybody’s.', living: true },
  house: {
    name: 'House',
    text: 'Mud plaster on a stone footing. The flat roof is half the living space.',
  },
  house_large: { name: 'House', text: 'A family house. The room on the roof is kept for guests.' },
  market: { name: 'Market stall', text: 'A striped awning keeps the sun off the goods.' },
  olive: { name: 'Olive tree', text: 'Old, gnarled and still bearing fruit.' },
  split_olive: { name: 'Olive tree', text: 'Split by age, and still growing anyway.' },
  cypress: { name: 'Cypress tree', text: 'A tall, dark tree, pointing straight up.' },
  palm: { name: 'Palm tree', text: 'A palm tree, leaning toward the water.' },
  beehive: {
    name: 'Beehives',
    text: 'Clay hives under thatch. The bees take no notice of you.',
  },
  well: { name: 'Well', text: 'A stone well. The water comes up cold from far below.' },
  hand_mill: {
    name: 'Hand mill',
    text: 'Two basalt stones. Grain goes in the top; flour comes out the side.',
  },
  loom: {
    name: 'Loom',
    text: 'A loom leaned on the wall. Clay weights hold the threads taut.',
  },
  olive_mill: {
    name: 'Olive mill',
    text: 'A basalt millstone. It crushes the olives before they go to the press.',
  },
  fish_rack: {
    name: 'Drying fish',
    text: 'The catch, split and salted, drying in the wind off the lake.',
  },
  fig_tree: { name: 'Fig tree', text: 'Broad leaves for shade, and the first figs of the year.' },
  boat: { name: 'Fishing boat', text: 'A wooden fishing boat, drawn up on the stones.' },
  nets: { name: 'Nets', text: 'Nets hung out to dry. Most of the holes are meant to be there.' },
  crate: { name: 'Crate', text: 'A sturdy slatted crate, its lid shut tight.' },
  amphora: { name: 'Jar', text: 'A clay jar. Oil or water, it keeps either one cool.' },
  reeds: { name: 'Reeds', text: 'Reeds at the water’s edge. Something small rustles in them.' },
  reed_bank: { name: 'Reeds', text: 'A thick bank of reeds along the shore.' },
  rock: { name: 'Rocks', text: 'Weathered stones, bedded too deep for anyone to shift.' },
  split_rock: { name: 'Rock', text: 'A boulder cracked clean in two.' },
  stone_seat: {
    name: 'Stone seat',
    text: 'A flat stone laid across two others. A good place to watch the water.',
  },
  cove_headland: { name: 'Headland', text: 'A rocky point sheltering the cove.' },
  lampstand: { name: 'Lamp', text: 'A clay lamp on its stand, where it lights the whole room.' },
  campfire: { name: 'Fire', text: 'Driftwood, well alight. Someone means to cook supper.' },
  quay_stones: { name: 'Quay', text: 'Dressed stones where boats can come alongside.' },
  landing_pier: { name: 'Jetty', text: 'A wooden jetty reaching out over the water.' },
  harbor_bollard: {
    name: 'Mooring stone',
    text: 'Basalt, bored through for a boat’s line.',
  },
  door_awning: { name: 'Awning', text: 'A little shade over the doorway.' },
  courtyard_planter: {
    name: 'Planter',
    text: 'Mint and thyme in a stone planter, picked a leaf at a time.',
  },
  low_wall: { name: 'Wall', text: 'A low dry-stone wall. Not one stone of it is mortared.' },
  terrace_wall: { name: 'Terrace wall', text: 'Stone terraces hold the hillside in place.' },
  // The farm's pair, by the shelter; the road's own pair is Tamar's to inspect.
  terrace_marker: {
    name: 'Pale stones',
    text: 'Two pale stones, a branch scratched on them pointing the way.',
  },
  town_gate: { name: 'Town gate', text: 'The gate of Nain, open for the day.' },
  gate: { name: 'Gate', text: 'A simple wooden gate. It swings, with some encouragement.' },
  farm_shelter: { name: 'Shelter', text: 'A shelter of poles and branches, open to the breeze.' },
  straw_heap: {
    name: 'Straw',
    text: 'Threshed straw, and a fork for tossing it up to the wind.',
  },
  grain_heap: {
    name: 'Grain',
    text: 'Winnowed clean and heaped by the measure, ready to be carried in.',
  },
  threshing_sledge: {
    name: 'Threshing sledge',
    text: 'Heavy boards set with flints, dragged round over the crop.',
  },
  reed_bundle: { name: 'Cut reeds', text: 'Reeds cut and bound to dry, for mats and screens.' },
  vine: { name: 'Vines', text: 'In full leaf. The grapes are set, but small and green yet.' },
  sheaf: { name: 'Sheaves', text: 'Wheat bound in sheaves and stood together to dry.' },
  wheat: { name: 'Wheat', text: 'Heavy in the ear, and nearly ready for the sickle.' },
  oven: { name: 'Oven', text: 'A clay oven, a small fire glowing in its mouth.' },
  worktable: { name: 'Table', text: 'A well-used wooden table, scrubbed clean.' },
  bench: { name: 'Bench', text: 'A plain wooden bench, with room for one more.' },
  stool: { name: 'Stool', text: 'A three-legged stool. It never wobbles.' },
  shelf: { name: 'Shelves', text: 'Shelves for jars and bowls, each in its place.' },
  low_shelf: { name: 'Low shelf', text: 'A low shelf for things Hannah is keeping for someone.' },
  jug: { name: 'Jug', text: 'A clay jug, a dark band painted round its shoulder.' },
  bread_basket: { name: 'Bread basket', text: 'A basket of fresh loaves. It smells wonderful.' },
  flour_sack: { name: 'Flour sack', text: 'A sack of flour, ready for tomorrow’s baking.' },
  handcart: { name: 'Handcart', text: 'A small cart for loads along the road. One wheel squeaks.' },
  mat_flat: { name: 'Mat', text: 'A woven sleeping mat, flatter than it was when new.' },
  mat_rolled: { name: 'Mat', text: 'A woven mat, rolled up for the day.' },
  oar: { name: 'Oar', text: 'A spare oar, in case the other goes over the side.' },
  basket_fish: { name: 'Basket', text: 'A basket of fish, still wet from the lake.' },
  basket_empty: { name: 'Basket', text: 'A woven basket, empty for now.' },
  net_workbench: { name: 'Workbench', text: 'A bench for mending nets, worn smooth by hands.' },
  net_folded: { name: 'Net', text: 'A net, folded and ready for the boat.' },
  net_cast: { name: 'Net', text: 'Let down into the deep. Its floats ride on the water.' },
  net_full: { name: 'Net', text: 'Heavy with fish. The mesh is straining.' },
  bread_board: {
    name: 'Bread board',
    text: 'Two small loaves, and dough on a floured board waiting for the oven.',
  },
  bread_bundle: { name: 'Bread', text: 'Loaves wrapped in cloth for the road.' },
  crossing_plank: {
    name: 'Plank',
    text: 'A plank laid across the wet ground. It keeps most of the mud off.',
  },
  stone_threshold: { name: 'Threshold', text: 'A stone step, hollowed by many feet.' },
  wall_footing: { name: 'Wall', text: 'The stone footing of a wall.' },
  roof_edge: {
    name: 'Roof beams',
    text: 'Beams bedded in the wall, under branches and packed earth.',
  },
  room_wall: {
    name: 'Wall',
    text: 'Field stones below and mud plaster above, patched again this spring.',
  },
  doorway: { name: 'Doorway', text: 'A low doorway. Mind your head.' },
  exterior_steps: { name: 'Steps', text: 'Stone steps up to the roof.' },
  landing_mat: { name: 'Mat', text: 'A mat of split reed, for sitting on.' },
  water_basin: { name: 'Basin', text: 'A stone basin of clear water, cool to the touch.' },
  channel_straight: { name: 'Channel', text: 'A little stone channel carrying water.' },
  channel_bend: { name: 'Channel', text: 'The channel turns, and the water turns with it.' },
  // Props of the village's later stories, which stand about as scenery until their day comes.
  bench_loose: { name: 'Bench', text: 'A low bench with a loose leg. Sit down gently.' },
  bench_lashed: { name: 'Bench', text: 'A low bench, bound firm at the joint with cord.' },
  bench_braced: { name: 'Bench', text: 'A low bench, made steady with a wooden brace.' },
  bench_pieces: { name: 'Bench pieces', text: 'Bits of wood that ought to be part of a bench.' },
  mooring: {
    name: 'Coil of rope',
    text: 'Good rope, coiled about its post so that it will run out clean.',
  },
  sewing_pouch: { name: 'Pouch', text: 'A small pouch for needles and thread, neatly stitched.' },
  thread_clue: { name: 'Thread', text: 'A length of thread that has come away from something.' },
  mending_cloth: { name: 'Cloth', text: 'Mended cloth. The stitches are small and even.' },
  lashing_cord: { name: 'Cord', text: 'Strong cord, wound into a neat hank.' },
  wood_brace: { name: 'Brace', text: 'A short length of wood, cut to hold a joint square.' },
  cart_handle: { name: 'Cart handle', text: 'A handcart’s handle, its grip polished dark by use.' },
  channel_scoop: { name: 'Scoop', text: 'A wooden scoop for clearing a water channel.' },
  spring_marker: { name: 'Spring', text: 'Water rises here beside a dark standing stone.' },
  shrub: { name: 'Shrub', text: 'A tough little bush that asks for nothing but sun.' },
  flowers: { name: 'Wildflowers', text: 'They came up after the rains, all on their own.' },
  supply_rack: { name: 'Rack', text: 'A rack that keeps supplies up off the damp ground.' },
  resting_mat: { name: 'Mat', text: 'A mat for a tired traveler. It looks very inviting.' },
  reed_screen: {
    name: 'Screen',
    text: 'A woven reed screen. It turns the wind and lets the light through.',
  },
  passage_marker: { name: 'Signpost', text: 'It points the way to the next place on the road.' },
  boat_cushion: { name: 'Cushion', text: 'A cushion for the stern of a boat, stuffed with wool.' },
};

/** The examine line for a scenery asset, if it has one. */
export function sceneryExamine(id: string | undefined): SceneryExamine | undefined {
  return id ? sceneryExaminations[id as AssetId] : undefined;
}

/**
 * Scenery that is more than the model it is built from: a layout names one of these on a
 * piece of decor (`Decor.examine`) and it answers for the piece in place of its model's line.
 */
export const namedScenery = {
  sheepfold: {
    name: 'Sheepfold',
    text: 'Dry-stone walls to keep the flock together through the night.',
  },
  'vineyard-wall': {
    name: 'Vineyard wall',
    text: 'Dry stone, to keep the hens and the sheep off the vines.',
  },
  'boat-afloat': {
    name: 'Fishing boat',
    text: 'A wooden fishing boat, riding on the water close to shore.',
  },
  // Built in code at the working landing, and plain scenery until the landing's story begins.
  'cord-basket': { name: 'Basket', text: 'A small basket, kept here for spare cord.' },
  'loose-rope': {
    name: 'Rope',
    text: 'A length of rope lying where feet go. Mind your step.',
  },
} as const satisfies Record<string, SceneryExamine>;
export type NamedScenery = keyof typeof namedScenery;

/** A threshing floor is painted on the ground, not loaded, and answers Examine all the same. */
export const THRESHING_FLOOR_EXAMINE: SceneryExamine = {
  name: 'Threshing floor',
  text: 'Beaten earth in a ring of stones, where grain is trodden from the ear.',
};

/**
 * The villager model also stands in for the travelers met on the road and resting at the cove,
 * who are none of Capernaum's people; their placements are named for them.
 */
export const TRAVELER_EXAMINE: SceneryExamine = {
  // Not "Traveler": that is the player's own name, in the chatbox and in every conversation.
  name: 'Wayfarer',
  text: 'Another traveler far from home, dusty to the knees.',
  living: true,
};
export const isTravelerPlacement = (placement: string | undefined): boolean =>
  !!placement && /(^|-)traveler(-|$)|^cove-resting-company$/.test(placement);

/** Butterflies are drawn in code, not loaded, and answer Examine like any animal. */
export const BUTTERFLY_EXAMINE: SceneryExamine = {
  name: 'Butterfly',
  text: 'It cannot settle on one flower for long.',
  living: true,
};

/** Sparrows fly only as a flock drawn in code; the gulls beside them share the shore gull's line. */
export const SPARROW_EXAMINE: SceneryExamine = {
  name: 'Sparrow',
  text: 'A small brown bird with a great deal to say.',
  living: true,
};

/** The bubbling fishing spot in the lake is not an asset but answers Examine too. */
export const FISHING_SPOT_EXAMINE: SceneryExamine = {
  name: 'Fishing spot',
  text: 'Fish are rising here. Someone with a net would do well.',
};
