import type { GameState } from '../../game/types';
import { REST_LAYOUTS, suppliesOnRack, supplyList } from '../../game/galilee/arrangement';
import { REST_SUPPLIES } from '../../game/galilee/types';
import { traceWater } from '../../game/galilee/channel';
export function galileeText(id: string, s: GameState): string {
  const g = s.galilee;
  if (id === 'leah') {
    if (g.shelter.stage === 'complete')
      return `Leah pauses beside the path. “Travelers have somewhere to stop now, at ${g.shelter.site === 'shade' ? 'the shaded place' : 'the open resting place'}. The approach you left clear makes it easy to come in.” ${g.spring.stage === 'complete' ? 'She has heard that water reaches the roadside basin again. “A useful stop on either side of the journey,” she says.' : 'She looks toward the road. “A small place can make a long walk easier.”'}`;
    if (g.shelter.stage === 'ready')
      return 'Leah looks over the resting place. “A mat, water, shelter and room to enter. You thought about the person who would arrive.” She invites you to remember the welcome or the care that went into it.';
    if (g.shelter.site) {
      const place =
        g.shelter.site === 'shade' ? 'the olive shade' : 'the open patch east of the path';
      const missing = REST_SUPPLIES.filter((id) => !g.shelter.placed.includes(id));
      const onRack = suppliesOnRack(s);
      const progress = onRack.length
        ? `The rack still holds ${supplyList(onRack)}. Carry ${onRack.length > 1 ? 'them over one at a time' : 'it over'} when you are ready.`
        : missing.length
          ? 'Set down what you carry, then check the place as a traveler would find it.'
          : 'Everything is there now. Check the place as a traveler would find it.';
      return `Leah glances toward ${place}, where you have begun. “${progress} Anything can still be moved if it does not suit.”`;
    }
    const { inspected } = g.shelter;
    const places =
      inspected.length === 2
        ? 'You have seen the shade and the open patch now. Go back to whichever you like better, and begin there.'
        : inspected.includes('shade')
          ? 'You have seen the shade west of the path. Look at the breezier patch to the east too before choosing.'
          : inspected.includes('breeze')
            ? 'You have seen the breezier patch east of the path. Look at the shade to the west too before choosing.'
            : 'Some travelers would welcome a place to stop. There is shade west of the path and a breezier patch to the east. Look at both before choosing.';
    return `Leah folds a length of linen beside the farm path. “${places} The rack has a mat, a jar of water and a folding screen. You may move them again if the first arrangement does not suit.”`;
  }
  if (id === 'spring-source') {
    if (g.spring.stage === 'complete')
      return 'A narrow ribbon of water follows the connected channel. The scoop rests on its rack, and the cleared stones lie beside the source. A traveler pauses at the receiving basin.';
    if (g.spring.stage === 'flowing')
      return `A small source enters the stone channel from the west. The inlet and the entry trough are clear, and water runs along the joined sections to the ${traceWater(g.spring.turns).outlet} basin.`;
    const clearance = g.spring.cleared.length
      ? [
          g.spring.cleared.includes('inlet')
            ? 'The inlet stones lie beside the source, leaving its opening clear.'
            : 'Loose stones still interrupt the inlet.',
          g.spring.cleared.includes('silt')
            ? 'The entry trough is clear of silt.'
            : 'Silt still fills the entry trough.',
        ].join(' ')
      : 'Loose stones interrupt the inlet and silt fills the entry trough.';
    return `A small source enters the stone channel from the west. ${clearance} Beyond it, loose sections can be turned by hand. The water will only reach a basin if their open ends meet.`;
  }
  if (id === 'spring-basins' && ['flowing', 'complete'].includes(g.spring.stage)) {
    const outlet = traceWater(g.spring.turns).outlet;
    if (outlet)
      return `Two shallow basins stand east of the work. Water now reaches the ${outlet} basin, where a traveler can drink. The ${outlet === 'north' ? 'south' : 'north'} basin stays dry, and nothing more is needed of it.`;
  }
  if (id === 'spring-basins')
    return 'Two shallow basins stand east of the work, one north and one south. Both are useful. Follow the openings from the source through the entry, central turn and one branch. The unused branch can remain dry.';
  if (id === 'spring-tools') {
    const carrying = s.campaign.carrying === 'channel-scoop';
    if (g.spring.stage === 'complete')
      return 'The wooden scoop rests on its low rack. The inlet stones lie beside the source and the entry trough is clear of silt. Water follows the channel to a roadside basin.';
    if (!carrying && !g.spring.cleared.length)
      return 'A wooden scoop lies on a low rack. Use it to lift the inlet stones and entry silt. Put it back before turning the channel with both hands.';
    const rack = carrying
      ? 'The rack is empty while you carry the wooden scoop.'
      : 'A wooden scoop lies on a low rack.';
    const task =
      g.spring.cleared.length === 2
        ? `The inlet and entry trough are clear. ${carrying ? 'Put the scoop back before turning the channel with both hands.' : 'Turn the channel sections with both hands free.'}`
        : `Use it to ${g.spring.cleared.length ? 'clear the remaining ' + (g.spring.cleared.includes('inlet') ? 'entry silt' : 'inlet stones') : 'lift the inlet stones and entry silt'}. Put it back before turning the channel with both hands.`;
    return `${rack} ${task}`;
  }
  if (id === 'rest-supplies') {
    if (g.shelter.stage === 'complete')
      return `Your work with Leah is complete. Travelers use ${g.shelter.site === 'shade' ? 'the shaded place' : 'the open resting place'} you prepared. Your chosen memory is kept in the journal.`;
    const waiting = suppliesOnRack(s);
    if (waiting.length === REST_SUPPLIES.length)
      return 'Leah has set aside one woven mat, one jar of water and one folding reed screen. Carry one at a time. What you leave waits here, and what you set down can be picked up again until you finish with Leah.';
    return `${
      waiting.length
        ? `The rack still holds ${supplyList(waiting)}.`
        : 'The rack is empty; every supply is in your hands or at the resting place.'
    } Carry one at a time. Placed supplies can be picked up again until you finish with Leah.`;
  }
  if (id === 'rest-shade' || id === 'rest-breeze')
    return REST_LAYOUTS[id === 'rest-shade' ? 'shade' : 'breeze'].description;
  if (id.startsWith('channel-') && g.spring.stage === 'complete')
    return 'This section remains in the arrangement you tested. Water reaches a roadside basin through the connected channel.';
  if (id.startsWith('channel-') && g.spring.stage === 'flowing') {
    const { path, outlet } = traceWater(g.spring.turns);
    return path.some((section) => id === 'channel-' + section)
      ? `Water runs through this section on its way to the ${outlet} basin.`
      : `This section stays dry. The water turns aside before it, to the ${outlet} basin.`;
  }
  return 'This section has two open ends. Turn it a quarter turn clockwise, then follow the openings on the plan. A straight section connects opposite sides; a bend connects neighboring sides. Test the route at the source.';
}
export function galileeAcknowledgement(id: string, s: GameState): string {
  if (!['tamar', 'neri', 'adina', 'ruth', 'miriam'].includes(id)) return '';
  const lines: string[] = [];
  if (s.galilee.spring.stage === 'complete')
    lines.push(
      id === 'tamar'
        ? 'Tamar remembers the water now reaching a basin beside her road.'
        : 'News of a useful spring beside the road has traveled between neighbors.',
    );
  if (s.galilee.shelter.stage === 'complete')
    lines.push(
      id === 'neri'
        ? 'Neri speaks well of the resting place at the farm.'
        : 'Leah’s resting place welcomes travelers back at the farm.',
    );
  if (lines.length && s.episode.reflection === 'community')
    lines.push('It brings to mind the neighbors who kept you company after the boats returned.');
  // Only the shaded place recalls the grove: a mended spring or the open patch has no shade.
  if (
    s.villageMemory === 'olive' &&
    s.galilee.shelter.stage === 'complete' &&
    s.galilee.shelter.site === 'shade'
  )
    lines.push('The shade brings back the grove you remembered with Ezra.');
  return lines.join(' ');
}
