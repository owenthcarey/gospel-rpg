import { sourceLink, transcriptBeats } from './transcript';
import { keyCap } from '../../game/keys';
import { lakePracticalActions } from '../../content/lake/actions';
import type { GameState } from '../../game/types';
import type { Berth } from '../../game/lake/types';
import { chapters, storyStatus } from '../../content/campaign/chapters';
import { lakeGateways, localLakePlaces } from '../../content/lake/places';
import { lakeGateAllowed } from '../../game/lake/progress';
import {
  LAKE_EVIDENCE,
  LAKE_INTERPRETATIONS,
  LAKE_ENDINGS,
  STORM_SCENES,
  STORM_REFLECTIONS,
} from '../../game/lake/types';
import { coveVisits, lakeGoal } from '../../game/lake/objectives';
import {
  joelRecollection,
  lakeEvidence,
  interpretations,
  crossingHints,
  stormReflections,
} from '../../content/lake/journal';
import { stormBeat, stormBeats } from '../../content/lake/scenes';
import { STORM_SOURCE, stormVerses } from '../../content/lake/scripture';
import { gospelControls } from './gospel';
import type { JournalFilter } from './journal';
import { storySteps } from './steps';
import { ownWords } from '../speech';
import { escapeHtml as esc, icon } from '../icons';
import { statusPill, trackButton, transcriptButton } from './story-parts';

/** The steering keys as this keyboard prints them: WASD on an English one. */
const steeringKeys = () => (['KeyW', 'KeyA', 'KeyS', 'KeyD'] as const).map(keyCap).join('');
const button = (label: string, action: string, value = '', primary = false) =>
  `<button class="${primary ? 'primary-button' : 'secondary-button'}" data-action="${action}" data-value="${esc(value)}">${esc(label)} ${icon('arrow')}</button>`;

/** Both landmarks are studied, and the landing they point to is still to be chosen. */
const choosingLanding = ({ stage, evidence }: GameState['lake']['trail']) =>
  stage === 'exploring' && evidence.length === 2;
const landingChoices = () =>
  `<div class="context-actions">${LAKE_INTERPRETATIONS.map((id) => button(interpretations[id].label, 'lake-interpret', id)).join('')}</div>`;
const crossingReply = ({ interpretation }: GameState['lake']['trail']) =>
  interpretation
    ? `<p class="crossing-feedback" role="status">${esc(interpretations[interpretation].text)}</p>`
    : '';
/**
 * What the traveler has to go by. While Joel is asking which landing it was, he says his memory
 * himself and the answers stand under it, so only the landmarks are left to read here.
 */
export function crossingEvidence(s: GameState, asked = false): string {
  const t = s.lake.trail;
  if (t.stage === 'not-started') return '';
  return `<section class="crossing-evidence" aria-label="What you know of the crossing">${asked ? '<h3>What you have seen</h3>' : `<h3>Joel’s recollection</h3><p>${esc(joelRecollection)}</p>`}<div class="crossing-observations">${LAKE_EVIDENCE.map((id) => `<article><h4>${esc(lakeEvidence[id].title)}</h4><p>${t.evidence.includes(id) ? esc(lakeEvidence[id].text) : 'Not yet studied. Approach this landmark by boat.'}</p>${button('Go to ' + (id === 'reeds' ? 'the reed bank' : 'the split rock'), 'travel', 'lake-' + id)}</article>`).join('')}</div>${asked ? '' : (choosingLanding(t) ? '<h3>Which landing fits what you saw?</h3>' + landingChoices() : '') + crossingReply(t)}${t.stage !== 'complete' ? `<details class="crossing-hints"><summary>Help with the crossing</summary><p>${esc(t.stage === 'arrived' ? 'The sheltered landing is found. Share a memory with Joel at Capernaum’s landing.' : (crossingHints[t.hint] ?? crossingHints[0]!))}</p>${t.stage === 'arrived' ? button('Return to Joel', 'travel', 'joel') : t.hint < 3 ? button('Show a more specific hint', 'lake-hint') : '<p>The map can guide the boat along a clear route.</p>'}</details>` : ''}</section>`;
}
export function lakeSummary(s: GameState, filter: JournalFilter = 'all'): string {
  if (filter !== 'all' && !['storm', 'crossing'].includes(filter)) return '';
  if (s.road.chapter.stage !== 'complete')
    return '<p class="content-note">Across the lake opens after your reflection at Nain.</p>';
  return `<section class="campaign-stories" aria-label="Across the lake stories">${(
    ['storm', 'crossing'] as const
  )
    .filter((id) => filter === 'all' || filter === id)
    .map(
      (id) =>
        `<article><span class="eyebrow">${esc(chapters[id].label)}</span><h3>${esc(chapters[id].title)}</h3>${statusPill(storyStatus(s, id))}<p>${esc(lakeGoal({ ...s, tracking: id })!.text)}</p>${storySteps(lakeGoal({ ...s, tracking: id })!)}${trackButton(s, id)}</article>`,
    )
    .join(
      '',
    )}</section>${filter === 'all' || filter === 'storm' ? `<div class="story-actions">${transcriptButton('Peace, be still', 'storm')}</div>` : ''}${filter === 'all' || filter === 'crossing' ? crossingEvidence(s) : ''}<p class="content-note">Ordinary boating and the navigation story are original fiction. The Gospel viewpoint follows Mark 4:35–41 separately. ${esc(boatWhereabouts(s))}</p>`;
}
export function lakeContext(id: string, s: GameState): { title: string; body: string } | undefined {
  if (s.road.chapter.stage !== 'complete') return;
  const gate = lakeGateways.find((g) => g.id === id && g.from === s.region);
  if (gate) {
    const boarding = gate.to === 'galilee-water';
    return {
      title: boarding ? 'An ordinary crossing' : gate.name,
      body: `<p class="caption-source">Original traveler journey · Compressed, imagined geography</p><p class="panel-lead">${boarding ? '<span class="pointer-key">Steer with ' + steeringKeys() + ' or arrow keys, or click clear water.</span><span class="touch-key">Tap clear water to steer.</span> Choose a named destination on the map to follow a safe route around rocks. At a landing, approach and choose Dock and step ashore.' : 'The boat rests beside the landing. Step ashore to explore; your boat will wait here for your return.'}</p><p>${boarding ? `The boat rests while a menu is open, or when you cancel its course. ${s.campaign.carrying ? 'Your carried supply stays with you, stowed aboard while you row.' : 'Take all the time you like.'}` : s.campaign.carrying ? 'Your carried supply comes ashore with you.' : 'Nothing is lost by stepping ashore; you can board again from this landing.'}</p>${lakeGateAllowed(s, gate) ? '' : '<p class="held-notice">Row up to this landing first.</p>'}<div class="gate-actions">${lakeGateAllowed(s, gate) ? button(boarding ? 'Board the boat' : 'Dock and step ashore', 'journey', gate.id, true) : ''}${button('See connected places', 'journey-map')}</div>`,
    };
  }
  const p = localLakePlaces(s).find((p) => p.id === id);
  if (!p) return;
  const t = s.lake.trail,
    c = s.lake.chapter;
  const text: Record<string, string> = {
    joel:
      t.stage === 'complete'
        ? t.ending === 'attention'
          ? '“You took time to look. The same water can seem a different place when its landmarks become familiar.”'
          : '“I am glad there was a welcome at the far landing. You are welcome here again, too.”'
        : t.stage === 'arrived'
          ? '“You found the sheltered landing beyond the headland. What will you remember of the crossing?”'
          : t.stage === 'interpreted'
            ? '“Behind the headland, then. Take the boat across and see whether the landing is as I remember it.”'
            : t.stage === 'exploring'
              ? t.evidence.length === 2
                ? `“${joelRecollection} You have seen them both now. Which landing was it?”`
                : t.evidence.length
                  ? `“You have seen ${t.evidence[0] === 'reeds' ? 'the reed bank' : 'the split rock'}. The other landmark is still out on the water, and the boat is yours to use.”`
                  : '“The boat is yours to use. Study the reed bank and the split rock from the water, and tell me what you notice.”'
              : s.lake.visited['sheltered-cove']
                ? '“So you have already been across to the cove behind the stone headland. I remember the way there by its landmarks. Would you hear them, and see whether they still hold?”'
                : '“There is a boat you may use at the landing. Two shores lie across this stretch of water. I remember a sheltered place beyond the stone headland. Would you look for it?”',
    'lake-reeds': lakeEvidence.reeds.text,
    'lake-split-rock': lakeEvidence['split-rock'].text,
    'reed-shore':
      'Reeds stand beside an open sweep of water. The low resting bench offers a view of the crossing. This landing faces outward, with no headland in front of it.',
    // Which landing it was is Joel's question, and not answered here before the traveler has.
    'cove-shore': `The wooden berth faces inward behind the long stone headland. The open lake is visible through its entrance.${['not-started', 'exploring'].includes(t.stage) ? '' : ' This is the sheltered landing Joel remembered.'}`,
    'storm-viewpoint':
      c.stage === 'complete'
        ? 'Your reflection is kept in the journal, and the whole account can be read again in its transcript.'
        : c.stage === 'witnessing'
          ? 'Your place in Mark’s account is kept. Resume where you left off.'
          : c.stage === 'aftermath'
            ? c.aftermath.length === 3
              ? 'The account is complete, and you have spent a while at the cove with it. Choose what stays with you; all three reflections are welcome.'
              : `The account is complete. ${coveVisits(c.aftermath, '')} Then choose here what stays with you; all three reflections are welcome.`
            : 'From this quiet cove, follow a narrated view of Mark 4:35–41. Your traveler does not steer the Gospel boat or change the account. Storm motion is restrained, without flashing imagery; pause, reduced motion and a summary are available.',
    'cove-lookout':
      'The rock headland lies below the lookout. Beyond its shelter, open water catches the light.',
    dalia:
      c.stage === 'aftermath' || c.stage === 'complete'
        ? '“Welcome back. There is room beside the shelter if you would like to rest. I am glad you found your way here.”'
        : '“The landing is tucked behind the stone. Boats find a quiet place here. The path to the lookout stays open.”',
  };
  let body = `<p class="caption-source">${p.kind === 'person' ? 'Original dialogue' : 'Original narration'} · An imagined shore</p><p class="panel-lead">${esc(ownWords(text[id] ?? 'A place along the crossing.'))}</p>`;
  // A landmark studied or a shore remembered says so, as the road's markers do, rather than only
  // losing its button.
  if (
    (id === 'lake-reeds' && t.evidence.includes('reeds')) ||
    (id === 'lake-split-rock' && t.evidence.includes('split-rock')) ||
    s.lake.notes.some((note) => note === id)
  )
    body += '<p class="remembered-detail">Noted in your journal.</p>';
  body += `<div class="context-actions">${lakePracticalActions(s)
    .filter((a) => a.target === id)
    .map(
      (a) =>
        `<button class="primary-button" data-action="lake-action" data-value="${esc(a.id.slice(5))}" ${a.blocker ? 'disabled' : ''}>${esc(a.label)} ${icon('arrow')}</button>${a.blocker ? `<p class="held-notice">${esc(a.blocker)}</p>` : ''}`,
    )
    .join('')}</div>`;
  if (id === 'joel' && t.stage === 'arrived')
    body += `<div class="context-actions">${LAKE_ENDINGS.map((ending) => button(ending === 'attention' ? 'Remember looking closely' : 'Remember the welcome', 'lake-ending', ending, true)).join('')}</div>`;
  const asked = id === 'joel' && choosingLanding(t);
  if (asked) body += landingChoices() + crossingReply(t);
  if (id === 'joel' && t.stage !== 'not-started') body += crossingEvidence(s, asked);
  if (id === 'storm-viewpoint') {
    if (c.stage === 'aftermath' && c.aftermath.length === 3)
      body += `<h3>What stays with you?</h3><div class="context-actions">${STORM_REFLECTIONS.map((id) => button(stormReflections[id].title, 'storm-reflect', id, true)).join('')}</div>`;
    body += button('Read the complete transcript', 'transcript', 'storm');
  }
  return { title: p.name, body };
}
export function stormControls(s: GameState, paused: boolean): string {
  const b = stormBeat(s.lake.chapter.checkpoint ?? 'evening');
  return gospelControls(
    {
      ...b,
      chapter: 'Peace, be still',
      index: STORM_SCENES.indexOf(b.id),
      total: STORM_SCENES.length,
      captions: [
        { label: 'Original narration · Visual interpretation', text: b.narration },
        { label: 'Scripture · WEB · Mark ' + b.verse, text: stormVerses[b.verse], scripture: true },
      ],
      nextAction: 'storm-next',
      returnLabel: 'Return to the cove',
    },
    paused,
    s.connection.replay?.account,
  );
}
export function stormTranscript(): string {
  return `<p class="panel-lead">The Scripture is in the public domain. The traveler’s boating is an original interlude. Reading the transcript leaves your place in the account as it is.</p>${sourceLink(STORM_SOURCE.url, 'Mark 4:35–41')}${transcriptBeats(stormBeats.map((b) => ({ ...b, reference: 'Mark ' + b.verse, scripture: stormVerses[b.verse] })))}`;
}
export function stormSummary(s: GameState): string {
  return `<p class="caption-source">Original summary of Mark 4:35–41</p><p class="panel-lead">At evening Jesus and the disciples cross the sea, with other small boats. A storm fills their boat with water while Jesus sleeps at the stern. The disciples wake him. He rebukes the wind and commands the sea to be still; a great calm follows. He questions their fear and faith, and they ask who he is, that even the wind and sea obey him.</p><p>All seven scenes and the complete transcript can be read in the journal. Return to your traveler at the sheltered cove, where the landing, the lookout and Dalia wait.</p><div class="gate-actions"><button class="primary-button" data-action="storm-summary" data-value="${esc(s.lake.chapter.checkpoint ?? '')}">Return to the aftermath ${icon('arrow')}</button></div>`;
}

const BERTH_NAMES: Record<Berth, string> = {
  capernaum: 'Capernaum’s landing',
  'reed-landing': 'the reed landing',
  'sheltered-cove': 'the sheltered cove',
};
/** Where the traveler's boat is now: under them on the water, or waiting at its berth. */
export function boatWhereabouts(s: GameState): string {
  const boat = s.lake.boat;
  if (boat.mode === 'afloat' || !boat.berth)
    return 'Your boat is out on the water, and what you carry rides aboard.';
  return `Your boat waits at ${BERTH_NAMES[boat.berth]} for your return.`;
}
