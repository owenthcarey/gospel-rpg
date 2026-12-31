import { sourceLink, transcriptBeats } from './transcript';
import { galileeAcknowledgement } from '../../content/galilee/conversations';
import type { GameState } from '../../game/types';
import {
  NAIN_SCENES,
  NAIN_REFLECTIONS,
  TRAIL_EVIDENCE,
  TRAIL_INTERPRETATIONS,
  TRAIL_ENDINGS,
  COMPANY_ROUTES,
  type TrailEvidence,
} from '../../game/road/types';
import { roadActions } from '../../content/road/actions';
import { localRoadPlaces } from '../../content/road/places';
import { COMPANY_PATHS, companyMeeting } from '../../content/road/routes';
import {
  tamarRecollection,
  trailEvidence,
  interpretationText,
  nainReflections,
} from '../../content/road/journal';
import { nainBeat, nainBeats, nainScripture } from '../../content/road/scenes';
import { NAIN_SOURCE } from '../../content/road/scripture';
import { chapters, roadChapters, storyStatus } from '../../content/campaign/chapters';
import { nainVisits, roadGoal, trailHint, trailTarget } from '../../game/road/objectives';
import { nainReadyReflection } from '../../game/road/progress';
import { regions } from '../../content/regions';
import type { JournalFilter } from './journal';
import { gospelControls } from './gospel';
import { storySteps } from './steps';
import { ownWords } from '../speech';
import { escapeHtml as esc, icon } from '../icons';
import { statusPill, trackButton, transcriptButton } from './story-parts';
const button = (label: string, action: string, value = '', primary = false) =>
  `<button class="${primary ? 'primary-button' : 'secondary-button'}" data-action="${action}" data-value="${esc(value)}">${esc(label)} ${icon('arrow')}</button>`;

/**
 * The marker itself, close to: a picture of the model that stands in the world, seen from the
 * south so its carved branch points left (`tools/blender/studies.py`).
 */
export function markerStudy(id: TrailEvidence): string {
  const picture = `${import.meta.env.BASE_URL}assets/studies/${id}-marker.webp`;
  return `<figure class="marker-study"><div class="marker-picture"><img src="${esc(picture)}" width="440" height="208" alt="${esc(trailEvidence[id].detail)}" decoding="async"><span class="marker-west" aria-hidden="true">← West</span></div><figcaption>${esc(trailEvidence[id].title)}</figcaption></figure>`;
}
/** Tamar's clues; inside her own conversation they leave out her reply, the way to her and
    the recollection she is saying aloud. */
export function trailEvidenceView(s: GameState, withTamar = false): string {
  const t = s.road.trail;
  if (t.stage === 'not-started') return '';
  return `<section class="road-evidence" aria-label="Tamar’s recollection and evidence"><h3>A way remembered&nbsp;· Your observations</h3>${withTamar && roadProse('tamar', s).includes(tamarRecollection) ? '' : `<blockquote>${esc(tamarRecollection)}</blockquote>`}<div class="evidence-cards">${TRAIL_EVIDENCE.map((id) => `<article><h4>${esc(trailEvidence[id].title)}</h4><p>${t.evidence.includes(id) ? esc(trailEvidence[id].detail) : t.evidence.length ? 'Not yet found.' : 'Not yet found. Either marker can come first.'}</p><span class="status-pill">${t.evidence.includes(id) ? 'Noted' : 'To find'}</span></article>`).join('')}</div>${t.interpretation && !withTamar ? `<p class="interpretation-feedback" role="status">${esc(interpretationText[t.interpretation].response)}</p>` : ''}<div class="road-hint"><h4>${t.stage === 'complete' ? 'Story remembered' : `Guidance · ${t.hint === 0 ? 'A direction' : `Hint ${t.hint} of 3`}`}</h4><p>${esc(trailHint(s))}</p>${t.stage !== 'complete' && t.hint < 3 && !(t.stage === 'exploring' && t.evidence.length === 2) ? button('Show a more specific hint', 'road-hint') : ''}${!(withTamar && trailTarget(s) === 'tamar') && (t.hint === 3 || ['arrived', 'complete'].includes(t.stage) || (t.evidence.length === 2 && t.stage === 'exploring')) ? button(t.stage === 'complete' ? 'Visit Tamar again' : t.stage === 'exploring' && t.evidence.length === 2 ? 'Compare with Tamar' : 'Find the next detail', 'travel', trailTarget(s)) : ''}</div></section>`;
}
/** Neri's company; inside his own conversation it leaves out the way to him. */
export function companyOverview(s: GameState, withNeri = false): string {
  const c = s.road.company,
    meeting = companyMeeting(c);
  return `<section class="company-overview" aria-label="Company on the road"><h3>Neri&nbsp;· ${esc(regions[c.region].title)}</h3><p>${c.stage === 'complete' ? 'You reached Nain together. Neri rests on the courtyard bench.' : 'Neri waits when you stop, leave the region, or go too far ahead. A doorway brings him with you only after you have reached its meeting point together.'}</p>${withNeri ? '' : button('Find Neri', 'travel', 'neri')}${meeting ? button('Walk to the next meeting place', 'travel', 'neri-meeting') : ''}${c.route ? `<ol class="company-route">${COMPANY_PATHS[c.route].map((p, i) => `<li class="${i < c.step ? 'done' : i === c.step ? 'current' : ''}" ${i === c.step ? 'aria-current="step"' : ''}><strong>${esc(p.name)}</strong><span>${esc(regions[p.region].title)} · ${i < c.step ? 'Reached together' : esc(p.description)}</span></li>`).join('')}</ol>` : '<p>Choose the shaded way or the open terraces with Neri at the farm.</p>'}</section>`;
}
export function roadSummary(s: GameState, filter: JournalFilter): string {
  // A journal filtered to another story shows no empty, named section of the road's.
  if (!roadChapters.some((id) => filter === 'all' || filter === id)) return '';
  return `<section class="campaign-stories road-stories" aria-label="Beyond Capernaum">${roadChapters
    .filter((id) => filter === 'all' || filter === id)
    .map((id) => {
      const ch = chapters[id],
        available = ch.available(s);
      return `<article><span class="eyebrow">${esc(ch.label)}</span><h3>${esc(ch.title)}</h3>${statusPill(storyStatus(s, id))}<p>${available ? esc(roadGoal({ ...s, tracking: id })!.text) : 'Available after your reflection in Through the roof.'}</p>${available ? storySteps(roadGoal({ ...s, tracking: id })!) : ''}${available ? trackButton(s, id) : ''}</article>`;
    })
    .join(
      '',
    )}</section>${s.campaign.roof.stage === 'complete' && (filter === 'all' || filter === 'nain') ? `<div class="story-actions">${transcriptButton('At the gate', 'nain')}${button('Open the journey map', 'journey-map')}</div><p class="content-note">The road and farm compress an imagined journey at a later time. They do not establish a precise route or chronology between Gospel accounts. Tamar, Neri and Adina are fictional travelers and neighbors.</p>` : ''}${filter === 'all' || filter === 'trail' ? trailEvidenceView(s) : ''}${(filter === 'all' || filter === 'company') && s.road.company.stage !== 'not-started' ? companyOverview(s) : ''}`;
}
function roadProse(id: string, s: GameState): string {
  const t = s.road.trail,
    c = s.road.company;
  if (id === 'tamar')
    return t.stage === 'complete'
      ? 'Tamar smiles at the shared recollection. “Now the place has a way leading to it again. Thank you for taking time to look.”'
      : t.stage === 'arrived'
        ? '“The split olive, and the two pale stones! That is the place.” Tamar makes room beside her. “What shall we remember about finding it again?”'
        : t.stage === 'interpreted'
          ? // The way is agreed: she sends the traveler to look, rather than asking all over again.
            '“The farm to the west, then.” Tamar looks along the road. “Both things you found agree with it. Go and see whether the split olive is there, beside a dry place to rest.”'
          : t.stage === 'not-started' && s.road.visited['roadside-farm']
            ? // The traveler has walked to the farm already; she wonders whether they passed it.
              `“${tamarRecollection}” Tamar looks along the road. “You have been this way already. Perhaps you passed it.”`
            : t.stage === 'exploring' && t.evidence.length === 2
              ? `“${tamarRecollection} Which way fits both markers?”`
              : `“${tamarRecollection}”`;
  if (id === 'neri')
    return c.stage === 'complete'
      ? `“I am glad we shared the ${c.route === 'shade' ? 'shade beneath the olives' : 'view across the terraces'}.” Neri remains seated in the courtyard. “There is still room for company here.”`
      : c.stage === 'arrived'
        ? '“Here we are, together.” Neri looks toward the quiet bench. “The road feels different when someone remembers it with you.”'
        : c.stage === 'walking'
          ? '“If you need to go, I will wait here,” Neri says. “We can go on from this same place.” His next meeting point is marked on the road and in your journal.'
          : c.stage === 'invited'
            ? c.route
              ? `“${c.route === 'shade' ? 'Beneath the olives, then' : 'Across the terraces, then'},” Neri says. “I am ready when you are.”`
              : '“Shall we follow the olives or take the open terraces?” Neri asks. “Either road will bring us to the gate.”'
            : '“I am going to Nain. Would you care to walk together? We can follow the olives or take the open terraces. Either road will bring us to the gate.”';
  // What is seen here is told; that it is Tamar's place is the traveler's to work out.
  if (id === 'farm-landmark')
    return `The shelter stands on dry ground. An olive trunk divides into two branches beside it. Two pale stones mark the approach.${['not-started', 'exploring'].includes(t.stage) ? '' : ' These are the details Tamar remembers.'}`;
  if (id === 'lake-view')
    return 'The land falls away from the road here, down to the lake. The water lies blue as far as the hills beyond it, and Capernaum is somewhere back along its shore.';
  if (id === 'adina')
    return ['aftermath', 'complete'].includes(s.road.chapter.stage)
      ? 'Adina makes room for you beside the well. “You may stay a while. There is no need to have words ready.” She asks nothing of what you saw at the gate, and says nothing of it herself.'
      : '“There is room by the gate.” Adina points toward the open way. “You can come and go at your own pace.”';
  if (id === 'nain-courtyard')
    return 'A bench, a little shade and room beside the wall. You may rest here before or after the account at the gate.';
  if (id === 'nain-viewpoint')
    return s.road.chapter.stage === 'complete'
      ? 'Your reflection is kept in the journal, and the whole account can be read again in its transcript. The road is open when you are ready.'
      : s.road.chapter.stage === 'witnessing'
        ? 'Your place in Luke’s account is kept. Resume where you left off.'
        : s.road.chapter.stage === 'aftermath'
          ? nainReadyReflection(s)
            ? 'The account is complete, and you have spent a while with it here and in the courtyard. Choose what stays with you; all three reflections are welcome.'
            : `The account is complete. ${nainVisits(s.road.chapter.aftermath)} Then choose what stays with you here at the gate; all three reflections are welcome.`
          : 'At this gate, a narrated presentation follows Luke 7:11–17. You remain an observer. The scene includes a funeral procession and a mother’s grief, without graphic imagery. You may leave or read a summary at any time.';
  return '';
}
export function roadContext(id: string, s: GameState): { title: string; body: string } | undefined {
  const p = localRoadPlaces(s).find((p) => p.id === id);
  if (!p) return;
  const evidence = id === 'road-spring' ? 'spring' : id === 'road-terrace' ? 'terrace' : undefined;
  const t = s.road.trail,
    c = s.road.company;
  const offered = roadActions.filter((a) => a.target === id && a.available(s));
  // News of other places waits until there is nothing being asked: it followed “Would you care to
  // walk together?”, and left the traveler answering the wrong thing.
  const asking =
    !!offered.length ||
    (id === 'tamar' && t.stage !== 'complete') ||
    (id === 'neri' && c.stage !== 'complete');
  let body = `<p class="eyebrow">ORIGINAL ${p.kind === 'person' ? 'CONVERSATION' : 'NARRATION'} · ARTISTIC INTERPRETATION</p>`;
  if (evidence) {
    body += `${markerStudy(evidence)}<p class="panel-lead">${esc(trailEvidence[evidence].detail)}</p>${t.evidence.includes(evidence) ? '<p class="remembered-detail">Noted in your journal.</p>' : t.stage === 'exploring' ? button('Note this marker', 'road-evidence', evidence, true) : t.stage === 'complete' ? '<p>Tamar has found the place she remembered; this marker stands as it did.</p>' : '<p>These details may help someone remember a place along the road. Tamar is nearby.</p>'}`;
  } else
    body += `<p class="panel-lead">${esc(ownWords(roadProse(id, s) + (asking ? '' : ' ' + galileeAcknowledgement(id, s))))}</p>`;
  body += `<div class="context-actions">${offered
    .map((a) =>
      button(
        a.id === 'nain-enter' && s.road.chapter.stage === 'witnessing'
          ? 'Resume Luke’s account'
          : a.label,
        'road-action',
        a.id,
        true,
      ),
    )
    .join('')}</div>`;
  if (id === 'tamar' && t.stage === 'exploring' && t.evidence.length === 2)
    body += `<div class="context-actions">${TRAIL_INTERPRETATIONS.map((choice) => button(interpretationText[choice].label, 'road-interpret', choice)).join('')}</div><section class="route-interpretation">${t.interpretation ? `<p class="interpretation-feedback" role="status">${esc(interpretationText[t.interpretation].response)}</p>` : '<p>If a way doesn’t fit, what you found stays in your journal.</p>'}</section>`;
  if (id === 'tamar' && t.stage === 'arrived')
    body += `<div class="context-actions">${TRAIL_ENDINGS.map((ending) => button(ending === 'observation' ? 'Remember looking closely' : 'Remember the company', 'road-ending', ending, true)).join('')}</div>`;
  if (id === 'tamar' && t.stage !== 'not-started' && t.stage !== 'complete')
    body += trailEvidenceView(s, true);
  if (id === 'neri' && c.stage === 'invited' && !c.route)
    body += `<div class="context-actions">${COMPANY_ROUTES.map((route) => button(route === 'shade' ? 'Walk beneath the olives' : 'Walk across the open terraces', 'road-route', route, true)).join('')}</div>`;
  if (id === 'neri' && c.stage !== 'not-started') body += companyOverview(s, true);
  if (id === 'nain-viewpoint' && s.road.chapter.stage === 'aftermath' && nainReadyReflection(s))
    body += `<h3>What stays with you?</h3><div class="context-actions">${NAIN_REFLECTIONS.map((reflection) => button(nainReflections[reflection].title, 'nain-reflect', reflection, true)).join('')}</div>`;
  if (id === 'nain-viewpoint') body += button('Read the complete transcript', 'transcript', 'nain');
  return { title: p.name, body };
}
export function nainControls(s: GameState, paused: boolean): string {
  const b = nainBeat(s.road.chapter.checkpoint ?? 'approach');
  return gospelControls(
    {
      ...b,
      chapter: 'At the gate',
      index: NAIN_SCENES.indexOf(b.id),
      total: NAIN_SCENES.length,
      captions: [
        { label: 'Original narration · Visual interpretation', text: b.narration },
        { label: 'Scripture · WEB · ' + b.reference, text: nainScripture(b), scripture: true },
      ],
      nextAction: 'nain-next',
      returnLabel: 'Return to the gate',
    },
    paused,
    s.connection.replay?.account,
  );
}
export function nainTranscript(): string {
  return `<p class="panel-lead">The Scripture is in the public domain, and is quoted separately from the original narration and scene descriptions. Reading the transcript leaves your place in the account as it is.</p>${sourceLink(NAIN_SOURCE.url, 'Luke 7:11–17')}${transcriptBeats(nainBeats.map((b) => ({ ...b, scripture: nainScripture(b) })))}<p class="content-note">The publisher notes that “only born” in verse 12 is also translated “only begotten” or “one and only”. The gate, carrying frame, clothing and movements are artistic interpretations. Luke does not record the son’s speech; the presentation supplies none.</p>`;
}
export function nainSummary(s: GameState): string {
  return `<p class="caption-source">Original summary of Luke 7:11–17</p><p class="panel-lead">Jesus approaches Nain with his disciples and a multitude. At the gate, a dead young man is being carried out. He is his mother’s only son, and she is a widow. Jesus has compassion on her, touches the coffin and tells the young man to arise. He sits up and begins to speak; Jesus gives him to his mother. The people glorify God, and the report spreads.</p><p>All six scenes and the complete transcript can be read in the journal. Return to the gate and courtyard, listen to Adina, then choose a reflection. Optional traveler stories are still open.</p>${button('Return to the aftermath', 'nain-summary', s.road.chapter.checkpoint ?? '', true)}`;
}
