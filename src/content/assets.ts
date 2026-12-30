export const ANIMATION_CLIPS = [
  'Idle',
  'Walk',
  'Carry',
  'Gesture',
  'Sit',
  'Row',
  'Haul',
  'Kneel',
  'Recline',
  'Rise',
  'MatCarry',
  'Use',
  'PickUp',
  'PutDown',
  'Repair',
  'SitDown',
  'Greet',
  'Listen',
  'Respond',
] as const;
/** Traveler-only gestures for the Emotes tab. */
export const EMOTE_CLIPS = [
  'Wave',
  'Bow',
  'Cheer',
  'Clap',
  'Think',
  'Shrug',
  'Beckon',
  'Yes',
  'No',
] as const;
export type ActorClip =
  | (typeof ANIMATION_CLIPS)[number]
  | (typeof EMOTE_CLIPS)[number]
  | 'BenchSit'
  | 'Wash'
  | 'SitUp'
  | 'FrameCarry'
  | 'TouchFrame'
  | 'Command'
  | 'Signal';
export const ACTOR_ASSETS = [
  'traveler',
  'simon',
  'miriam',
  'jesus',
  'villager',
  'james',
  'john',
  'hannah',
  'amos',
  'ruth',
  'bearer',
  'healed_man',
  'widow',
  'young_man',
  'leah',
] as const;
export type ActorAsset = (typeof ACTOR_ASSETS)[number];
/** Village animals: small rigid skins with their own short clips, never part of a story. */
export const CREATURE_ASSETS = [
  'goat',
  'sheep',
  'donkey',
  'hen',
  'duck',
  'dog',
  'gull',
  'cat',
] as const;
export type CreatureAsset = (typeof CREATURE_ASSETS)[number];
export const CREATURE_CLIPS = ['Idle', 'Walk', 'Graze'] as const;
export type CreatureClip = (typeof CREATURE_CLIPS)[number];
export const PROP_ASSETS = [
  'quay_stones',
  'crossing_plank',
  'net_workbench',
  'door_awning',
  'courtyard_planter',
  'bread_board',
  'stone_threshold',
  'harbor_bollard',
  'wall_footing',
  'passage_marker',
  'landing_pier',
  'reed_bank',
  'split_rock',
  'cove_headland',
  'boat_cushion',
  'house',
  'house_large',
  'market',
  'olive',
  'cypress',
  'palm',
  'boat',
  'nets',
  'crate',
  'amphora',
  'reeds',
  'rock',
  'well',
  'basket_empty',
  'basket_fish',
  'net_folded',
  'net_cast',
  'net_full',
  'oar',
  'bread_bundle',
  'mooring',
  'landing_mat',
  'room_wall',
  'low_wall',
  'doorway',
  'roof_opening',
  'roof_panel',
  'roof_edge',
  'gate',
  'exterior_steps',
  'oven',
  'worktable',
  'bench',
  'stool',
  'shelf',
  'low_shelf',
  'jug',
  'bread_basket',
  'handcart',
  'cart_handle',
  'mat_flat',
  'mat_rolled',
  'flour_sack',
  'sewing_pouch',
  'thread_clue',
  'mending_cloth',
  'lashing_cord',
  'wood_brace',
  'bench_loose',
  'bench_lashed',
  'bench_braced',
  'bench_pieces',
  'town_gate',
  'terrace_wall',
  'spring_marker',
  'terrace_marker',
  'farm_shelter',
  'split_olive',
  'procession_frame',
  'channel_straight',
  'channel_bend',
  'water_basin',
  'channel_scoop',
  'supply_rack',
  'resting_mat',
  'reed_screen',
  'grass_tuft',
  'shrub',
  'flowers',
  'pebbles',
  'campfire',
  'lampstand',
  'wheat',
  'sheaf',
  'vine',
  'straw_heap',
  'grain_heap',
  'threshing_sledge',
  'reed_bundle',
  'fig_tree',
  'beehive',
  'fish_rack',
  'olive_mill',
  'hand_mill',
  'loom',
  'stone_seat',
] as const;
/** RFC-011 ground cover, scattered with thin instances outside walkable space. */
export const GROUND_COVER = ['grass_tuft', 'shrub', 'flowers', 'pebbles'] as const;
export type AssetId = ActorAsset | CreatureAsset | (typeof PROP_ASSETS)[number];
export interface AssetDefinition {
  id: AssetId;
  kind: 'actor' | 'creature' | 'prop';
  maxTriangles: number;
  clips: readonly (ActorClip | CreatureClip)[];
  attachments: readonly string[];
}
/** Neri, who is Amos's model, on his bench and four in their boats: never seen to sit down. */
const FOUND_SEATED: readonly string[] = ['amos', 'jesus', 'simon', 'james', 'john'];
export const assets: readonly AssetDefinition[] = [
  ...ACTOR_ASSETS.map((id) => ({
    id,
    kind: 'actor' as const,
    maxTriangles: 5000,
    clips: [
      ...ANIMATION_CLIPS.filter((clip) => clip !== 'SitDown' || !FOUND_SEATED.includes(id)),
      ...(id === 'traveler' || id === 'villager' || id === 'amos' ? ['BenchSit' as const] : []),
      ...(['simon', 'james', 'john'].includes(id) ? ['Wash' as const] : []),
      ...(id === 'simon' ? ['Signal' as const] : []),
      ...(id === 'traveler' ? EMOTE_CLIPS : []),
      ...(id === 'young_man'
        ? ['SitUp' as const]
        : id === 'bearer'
          ? ['FrameCarry' as const]
          : id === 'jesus'
            ? (['TouchFrame', 'Command'] as const)
            : []),
    ],
    attachments: ['carry_socket'],
  })),
  ...CREATURE_ASSETS.map((id) => ({
    id,
    kind: 'creature' as const,
    maxTriangles: 900,
    clips: CREATURE_CLIPS,
    attachments: [],
  })),
  ...PROP_ASSETS.map((id) => ({
    id,
    kind: 'prop' as const,
    maxTriangles: 10000,
    clips: [],
    attachments:
      id === 'boat'
        ? ['seat_front', 'seat_middle', 'seat_back', 'net_socket', 'oar_left', 'oar_right']
        : [],
  })),
];
export const VILLAGE_ASSETS: readonly AssetId[] = [
  'traveler',
  'simon',
  'miriam',
  'jesus',
  'villager',
  'james',
  'john',
  'house',
  'house_large',
  'market',
  'olive',
  'cypress',
  'palm',
  'boat',
  'nets',
  'crate',
  'amphora',
  'reeds',
  'rock',
  'well',
  'basket_empty',
  'basket_fish',
  'net_folded',
  'oar',
  'bread_bundle',
  'mooring',
  'landing_mat',
];
export const ROOF_ASSETS: readonly AssetId[] = [
  'jesus',
  'bearer',
  'healed_man',
  'villager',
  'room_wall',
  'doorway',
  'low_wall',
  'roof_opening',
  'mat_flat',
  'mat_rolled',
  'bench',
  // The gathering house's own furnishings, and the lanes round it.
  'stone_threshold',
  'shelf',
  'jug',
  'basket_empty',
  'amphora',
  'lampstand',
  'house',
  'house_large',
  'olive',
  ...GROUND_COVER,
];
export const LAKE_ASSETS: readonly AssetId[] = [
  'boat',
  'oar',
  'net_folded',
  'net_cast',
  'net_full',
  'basket_fish',
  'simon',
  'jesus',
  'james',
  'john',
  'villager',
  'miriam',
  'reeds',
  'rock',
  'palm',
  'house',
  'house_large',
  'olive',
  'cypress',
  'nets',
  'amphora',
  'crate',
  ...GROUND_COVER,
];
export const NAIN_ASSETS: readonly AssetId[] = [
  'jesus',
  'widow',
  'young_man',
  'bearer',
  'villager',
  'hannah',
  'town_gate',
  'procession_frame',
  // The town the traveler walks up to, whose gate this is.
  'house',
  'house_large',
  'low_wall',
  'door_awning',
  'bench',
  'amphora',
  'well',
  'olive',
  'cypress',
  'threshing_sledge',
  'grain_heap',
  'straw_heap',
  'rock',
  ...GROUND_COVER,
];
export function isActorAsset(id: string): id is ActorAsset {
  return ACTOR_ASSETS.some((candidate) => candidate === id);
}
export function isCreatureAsset(id: string): id is CreatureAsset {
  return CREATURE_ASSETS.some((candidate) => candidate === id);
}
