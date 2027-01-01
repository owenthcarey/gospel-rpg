import type { GameState } from '../../game/types';
/** All speakers and practical details here belong to the imagined traveler’s story. */
export function lifeText(id: string, s: GameState): string | undefined {
  const { thread, bench } = s.life;
  switch (id) {
    case 'ruth':
      if (thread.stage === 'complete')
        return thread.ending === 'route'
          ? '“You noticed the small things,” Ruth says. Her blue-edged pouch rests beside her. “When I take that walk again, I will remember the way you told it.” She makes room for your company.'
          : 'Ruth’s pouch rests beside her. She looks up and makes room without hurrying you into conversation. The quiet welcome you shared is still here.';
      if (thread.stage === 'returned')
        return 'Ruth opens the pouch and finds her folded cloth safe inside. “There it is. Thank you for bringing it back. Tell me where the clues led, if you like, or only sit with me a while.”';
      if (thread.stage === 'identified')
        return s.campaign.carrying === 'sewing-pouch'
          ? 'Ruth recognizes the blue edging in your hands. “You found it. Those two little stitches are mine.”'
          : 'Ruth listens as you describe the matching thread and paired stitches. “That does sound like mine. I will be here when you bring it.”';
      if (thread.stage === 'searching')
        return `“I paused at the water point, left some mending with Hannah and walked to the shore,” Ruth recalls. “My pouch has blue edging. I sew two small stitches together, with a little space after them.”${
          thread.clues.length === 2
            ? ' You have seen both: the blue thread by the water point and the paired stitches on her cloth. The shore is the place left to look.'
            : thread.clues.length
              ? ` You have already seen ${thread.clues.includes('water') ? 'the blue thread by the water point' : 'the paired stitches on her cloth'}. ${thread.clues.includes('water') ? 'Her mending in the bakehouse' : 'The water point'} may tell you the rest.`
              : // Where to look is said beneath: “both clues” named two that nobody had found.
                ''
        }`;
      return 'Ruth turns an empty fold of her shawl. “I have misplaced my sewing pouch. It was with me at the water point, or in Hannah’s bakehouse with my mending, or down at the shore. Would you keep an eye out for it?”';
    case 'thread-clue':
      if (thread.stage === 'not-started')
        return 'A short blue thread catches on the edge of the low stone. There are many colors of cloth in the lanes; on its own, it tells you little.';
      return thread.clues.includes('water')
        ? 'The deep blue thread remains caught on the low stone. You have remembered its color. The journal keeps it beside the other evidence.'
        : 'A short blue thread catches on the edge of the low stone. There are many colors of cloth in the lanes. Ruth’s description gives this small trace a meaning; it is a clue to compare, not a conclusion by itself.';
    case 'cloth-clue':
      return `Hannah has kept Ruth’s mending cloth on a low tray. Blue thread borders the folded fabric. Along the seam are two short stitches together, then a little space, repeated carefully. ${
        thread.clues.includes('cloth')
          ? 'You have remembered the pattern. The journal keeps it beside the other evidence.'
          : 'The pattern is easy to remember once you have looked.'
      }`;
    case 'sewing-rest':
      if (['returned', 'complete'].includes(thread.stage))
        return 'The little resting place is empty. Ruth’s pouch is safe beside her in the courtyard.';
      if (s.campaign.carrying === 'sewing-pouch')
        return 'This is the dry resting place where you found the pouch. You can set it back here to free your hands; your clues stay in your journal.';
      if (thread.stage === 'identified')
        return 'The pouch’s deep blue edging matches the water-point thread. The seam carries the same paired stitches as Ruth’s cloth. You have compared both details and can carry it back to her.';
      if (thread.stage === 'not-started')
        return 'A small cloth pouch rests above the damp sand. Its edging is blue, with an unusual seam. Someone in the village may be missing it.';
      return (
        'A small cloth pouch rests above the damp sand. Its edging is blue, with an unusual seam. It may be the pouch Ruth misplaced. ' +
        // Only what is still to be remembered is asked for.
        (thread.clues.length === 2
          ? 'You remember the thread by the water point and the stitching on her cloth. Compare both details here.'
          : thread.clues.includes('water')
            ? 'You remember the thread by the water point. Before taking the pouch, remember the cloth in the bakehouse too, then compare both details here.'
            : thread.clues.includes('cloth')
              ? 'You remember the stitching on her cloth in the bakehouse. Before taking the pouch, remember the thread by the water point too, then compare both details here.'
              : 'Before taking it, remember the thread by the water point and the cloth in the bakehouse, then compare both details here.')
      );
    case 'landing-bench':
      if (bench.stage === 'complete')
        return (
          'The repaired bench is steady. A neighbor has stopped to rest by the landing. ' +
          (bench.method === 'lashing'
            ? 'The crossed rope lashing holds the support firmly.'
            : 'The wooden brace fits beneath the seat.') +
          ' Miriam has noticed the place made useful again.'
        );
      if (bench.stage === 'fitted')
        return `The repair is fitted. The seat looks steady, but an empty bench cannot tell the whole story. ${s.campaign.carrying ? 'Set down what is in your hands and sit' : 'Sit'} for a moment to check it.`;
      if (bench.stage === 'working')
        return (
          (bench.cleared
            ? 'The loose pieces are stacked safely beside the seat. '
            : 'Loose pieces still lie beneath the seat. Clear them before fitting the repair. ') +
          (bench.method === 'lashing'
            ? s.campaign.carrying === 'lashing-cord'
              ? 'The spare cord is in your hands, ready for a crossing lashing.'
              : 'Spare cord waits in the basket near the landing.'
            : s.campaign.carrying === 'wood-brace'
              ? 'The spare wooden brace is in your hands, ready to fit beneath the seat.'
              : 'A spare wooden brace waits in the bakehouse.') +
          (s.campaign.carrying === (bench.method === 'lashing' ? 'lashing-cord' : 'wood-brace')
            ? bench.cleared
              ? ' You can fit the repair now.'
              : ' You can clear the loose pieces while holding the chosen material.'
            : bench.cleared
              ? ''
              : ' Clear the loose pieces or fetch the repair first, as you like.')
        );
      return 'The landing bench rocks against a loose support. Miriam has placed the fallen pieces underneath so nobody trips over them. A rope lashing around the support would steady it; a fitted wooden brace could do the same.';
    case 'cord-basket':
      if (bench.method === 'lashing') {
        if (['fitted', 'complete'].includes(bench.stage))
          return 'The basket is empty. Its spare cord now forms the crossed lashing around the landing bench support.';
        if (s.campaign.carrying === 'lashing-cord')
          return 'The basket is empty while you carry its spare cord. Bring it to the landing bench, or set it back here to free your hands.';
      }
      if (bench.method === 'brace')
        return ['fitted', 'complete'].includes(bench.stage)
          ? 'Spare cord lies unused in its basket. The landing bench is mended with Hannah’s wooden brace.'
          : 'Spare cord lies in its basket beside the landing. You chose a wooden brace for the bench, so the cord is not needed.';
      if (bench.method === 'lashing')
        return 'A small basket holds spare cord beside the landing, enough for a crossing lashing on the bench support. Borrow it for the repair; you can set it back here to free your hands.';
      return 'A small basket holds spare cord beside the landing, enough for a crossing lashing on the bench support.';
    case 'brace-shelf':
      if (bench.method === 'brace') {
        if (['fitted', 'complete'].includes(bench.stage))
          return 'The place on the shelf is empty. Hannah’s spare wooden brace now supports the landing bench beneath its seat.';
        if (s.campaign.carrying === 'wood-brace')
          return 'The place on the shelf is empty while you carry Hannah’s spare wooden brace. Bring it to the landing bench, or return it here safely if your work needs to wait.';
      }
      if (bench.method === 'lashing')
        return ['fitted', 'complete'].includes(bench.stage)
          ? 'Hannah’s spare wooden brace stays on its shelf, unused. The landing bench is mended with a rope lashing.'
          : 'Hannah’s spare wooden brace stays on its shelf. You chose a rope lashing for the landing bench, so the brace is not needed.';
      if (bench.method === 'brace')
        return 'Hannah has kept a sound offcut with a broad end that will fit beneath the bench. Borrow it for the repair; return it to this shelf if your work needs to wait.';
      return 'Hannah has kept a sound offcut with a broad end that will fit beneath the bench.';
  }
}
