import type { ActorClip } from '../assets';
import type { SceneId } from '../../game/episode/types';

/** Complete, independent tableaux for all ten durable Into the deep scenes. */
export interface LakeComposition {
  boat: [number, number];
  partner: [number, number];
  target: [number, number, number];
  extent: number;
  alpha: number;
  beta: number;
  simon: ActorClip;
  jesus: ActorClip;
  partners: ActorClip;
  net: 'none' | 'folded' | 'cast' | 'full';
  cargo: boolean;
}
export const lakeCompositions: Record<SceneId, LakeComposition> = {
  gathering: {
    // Luke 5:2: two boats standing by the lake, the fishermen out of them washing their nets.
    // Both are drawn up along the waterline, as at the close, not riding five metres out.
    boat: [-10.4, 0],
    // The gap between them is where the nets are washed.
    partner: [-10.4, 7],
    // Midway from the crowd about the teacher to the far one of the two empty boats.
    target: [-11.5, 0.5, 0.9],
    extent: 6.4,
    alpha: -1.1,
    beta: 0.85,
    simon: 'Wash',
    jesus: 'Gesture',
    partners: 'Wash',
    net: 'folded',
    cargo: false,
  },
  teaching: {
    boat: [-6.6, 0],
    partner: [-7.4, 6],
    // Luke 5:3: he taught the multitudes from the boat, so both are in the picture.
    target: [-10.6, 0.8, 0.6],
    extent: 6.8,
    alpha: -1.05,
    beta: 0.9,
    simon: 'Sit',
    jesus: 'Sit',
    partners: 'Sit',
    net: 'folded',
    cargo: false,
  },
  invitation: {
    // Luke 5:4: "Put out into the deep." From here on the shore lies well off, out of the picture.
    boat: [5, 0],
    partner: [0, 6],
    target: [5, 0.6, 1],
    extent: 3.7,
    alpha: -0.9,
    beta: 0.9,
    simon: 'Row',
    jesus: 'Sit',
    partners: 'Sit',
    net: 'folded',
    cargo: false,
  },
  answer: {
    boat: [5, 0],
    partner: [0, 6],
    target: [5, 1, 0.2],
    extent: 2.7,
    alpha: -1.42,
    beta: 1.02,
    simon: 'Respond',
    jesus: 'Sit',
    partners: 'Sit',
    net: 'folded',
    cargo: false,
  },
  lowering: {
    boat: [6, 1],
    partner: [2, 5.5],
    target: [6, 0.4, 1],
    extent: 3.3,
    alpha: -0.8,
    beta: 0.82,
    simon: 'Haul',
    jesus: 'Sit',
    partners: 'Sit',
    net: 'cast',
    cargo: false,
  },
  abundance: {
    boat: [6, 1],
    partner: [2.3, 5.3],
    // Luke 5:7: they beckon to the partners, who are in sight with them.
    target: [4.6, 0.5, 2.7],
    extent: 4.1,
    alpha: -0.8,
    beta: 0.83,
    // One hand at the cords and the other raised to them.
    simon: 'Signal',
    jesus: 'Sit',
    partners: 'Gesture',
    net: 'full',
    cargo: false,
  },
  partners: {
    boat: [6, 1],
    // Alongside, with the laden net between the hulls rather than through the partners' floor.
    partner: [9.55, 2],
    target: [7.45, 0.6, 1.6],
    extent: 3.7,
    alpha: -0.8,
    beta: 0.85,
    simon: 'Haul',
    jesus: 'Sit',
    partners: 'Haul',
    net: 'full',
    cargo: true,
  },
  astonishment: {
    boat: [6, 1],
    partner: [8.5, 2],
    target: [6.7, 0.9, 1.3],
    extent: 2.9,
    alpha: -0.9,
    beta: 0.85,
    simon: 'Kneel',
    jesus: 'Sit',
    partners: 'Idle',
    net: 'folded',
    cargo: true,
  },
  calling: {
    boat: [6, 1],
    partner: [8.5, 2],
    target: [6.8, 0.9, 1.3],
    extent: 2.9,
    alpha: -0.95,
    beta: 0.9,
    simon: 'Kneel',
    jesus: 'Sit',
    partners: 'Idle',
    net: 'folded',
    cargo: true,
  },
  return: {
    // Luke 5:11: brought to land. Both hulls lie along the waterline, the near gunwale over the
    // sand, rather than riding at anchor five metres out.
    boat: [-10.4, 0],
    partner: [-10.4, 5.7],
    target: [-10, 0.7, 1.5],
    extent: 6.4,
    alpha: -1.05,
    beta: 0.88,
    simon: 'Row',
    jesus: 'Sit',
    partners: 'Row',
    net: 'folded',
    cargo: true,
  },
};
