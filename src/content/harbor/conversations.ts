import type { GameState } from '../../game/types';
export function harborText(id: string, s: GameState): string {
  const h = s.harbor;
  if (id === 'eliab')
    return h.stage === 'complete'
      ? `“The ${h.plank} crossing is still clear. ${h.ending === 'patience' ? 'You took time to look and try again. I have put that patience to work here.' : 'You left room for the next person. The cargo is safe, and the landing can be used again.'} Stay awhile; there is no more work you owe me.”`
      : h.stage === 'ready'
        ? '“There is a dry way through. The cargo is safe, and I can reach the water again. What will you remember about the work?”'
        : h.stage === 'not-started'
          ? '“This little landing has become awkward to use. Would you look at the water marks and the passage with me? We can move a plank and store the cargo. There is no hurry, and either side will do.”'
          : h.notes.length < 2
            ? h.notes.includes('water')
              ? '“You have seen the marks on the stone. Look along the passage from the west too, before moving anything. The plank and cargo can always be moved back.”'
              : h.notes.includes('passage')
                ? '“You have looked along the passage. Look at the marks on the stone too, before moving anything. The plank and cargo can always be moved back.”'
                : '“Look at the marks on the stone before moving anything. Then try a crossing and check both ends. The plank and cargo can always be moved back.”'
            : h.tested
              ? '“That last try showed where the way still catches. Move what needs moving and walk it again from the west. Nothing is lost by trying.”'
              : h.plank !== 'rack'
                ? '“The plank is down. See that both its ends rest on dry stone and that an approach is clear, then walk it from the west. The plank and cargo can always be moved back.”'
                : '“You have read the marks and the passage. Lay the plank where both ends rest on dry stone, clear an approach, then walk it from the west. The plank and cargo can always be moved back.”';
  if (id === 'harbor-water')
    return 'Water marks darken the middle strip. The north and south edges both have dry stone on either side. The plank must span the gap east–west, with its ends supported.';
  if (id === 'harbor-entrance')
    return `The working passage runs from this western entrance to the landing on the east. ${h.cleared ? 'The rope is coiled beside the work, leaving the western entrance clear.' : 'A loose rope crosses the western entrance.'} Either northern or southern crossing can make a useful route.`;
  if (id === 'harbor-plank' && h.plank !== 'rack')
    return `The stout plank lies at the ${h.plank} crossing, ${h.turn === 0 ? 'turned east–west so both ends rest on dry stone' : 'running north–south along the water, with its ends unsupported'}. It can be turned again or returned to its rack.`;
  if (id === 'harbor-plank')
    return 'A stout plank rests on a low rack when not in use. It can span the north or south gap. Turn it so both ends rest on dry stone; placing it along the water leaves the crossing unsupported.';
  if (id === 'harbor-nets')
    return h.cargo.nets
      ? 'The bundled nets rest in their marked storage bay. The northern approach is open, and the cargo stays within reach.'
      : 'The bundled nets occupy the northern approach. A marked storage bay just beyond them keeps the cargo within reach while opening the corner.';
  return h.cargo.jars
    ? 'The jars rest in their storage bay. The southern approach is open, with the cargo still beside the landing.'
    : 'The jars stand at the southern approach. Their storage bay leaves room beside the plank without taking the cargo away from the landing.';
}
