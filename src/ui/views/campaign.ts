import { examineText } from '../../content/examine';
import { lakeContext } from './lake';
import { galileeContext } from './galilee';
import { galileeAcknowledgement } from '../../content/galilee/conversations';
import { gospelControls } from './gospel';
import { roadContext } from './road';
import { companyTravelsThrough } from '../../game/road/progress';
import { trackedChapter } from '../../content/campaign/chapters';
import { chapters, neighborhoodChapters, storyStatus } from '../../content/campaign/chapters';
import type { GameState, Point } from '../../game/types';
import { campaignGoal } from '../../game/campaign/objectives';
import { objectiveTarget } from '../../game/quest';
import { ROOF_SCENES, ROOF_REFLECTIONS } from '../../game/campaign/types';
import { roofReadyReflection } from '../../game/campaign/progress';
import {
  worldActions,
  noteTargets,
  actionBlocker,
  actionRequirement,
  type WorldAction,
} from '../../content/campaign/actions';
import { lifeText } from '../../content/life/conversations';
import { roofReturned } from '../../game/campaign/progress';
import { heldReturn, heldItems } from '../../game/life/objectives';
import type { JournalFilter } from './journal';
import {
  allNeighborhoodPlaces,
  gateways,
  localNeighborhoodPlaces,
} from '../../content/campaign/places';
import { neighborhoodText } from '../../content/campaign/conversations';
import { neighborNotes, roofReflections } from '../../content/campaign/journal';
import { roofBeat, roofBeats, roofScripture } from '../../content/campaign/scenes';
import { ROOF_SOURCE } from '../../content/campaign/scripture';
import { campaignLayout, decorFootprints } from '../../content/campaign/layouts';
import { fieldRows } from '../../content/fields';
import { regions } from '../../content/regions';
import { activeInteractables, inSentence } from '../../content/region';
import { escapeHtml as esc, icon } from '../icons';
import { finishedStory, statusPill, trackButton, transcriptButton } from './story-parts';
import { keepWhole } from '../references';
import { mapIconGlyph, regionMapIcons } from '../map-icons';
import { builtLayer, builtObstacles, coastLayer, reachRect, sceneryLayer } from '../layout-map';
import { wayLayer } from '../map-scenery';
import { regionWays } from '../../content/ways';
import { heldItemStatus } from './item-status';
import { storySteps } from './steps';
const button = (label: string, action: string, value = '', primary = false) =>
  `<button class="${primary ? 'primary-button' : 'secondary-button'}" data-action="${action}" data-value="${esc(value)}">${esc(label)} ${icon('arrow')}</button>`;
export function campaignQuest(s: GameState): string | undefined {
  const goal = campaignGoal(s);
  if (!goal) return;
  const chapter = trackedChapter(s);
  const discovering =
    s.tracking === 'trail' &&
    ['exploring', 'interpreted'].includes(s.road.trail.stage) &&
    s.road.trail.hint < 3;
  const comparing =
    s.tracking === 'crossing' &&
    s.lake.trail.stage === 'exploring' &&
    s.lake.trail.evidence.length === 2;
  const finished = goal.done ? finishedStory(s, chapter.id) : undefined;
  return `<div class="quest-eyebrow"><span class="quest-diamond">${icon('star')}</span> ${chapter.optional ? 'OPTIONAL STORY' : chapter.label.split(' · ')[0]!.toUpperCase()} <span class="quest-count">${goal.done ? 'COMPLETE' : `${goal.reached} / ${goal.steps.length}`}</span></div><h1>${esc(goal.title)}</h1><p class="current-objective">${keepWhole(esc(goal.text))}</p><div class="quest-details">${storySteps(goal)}</div>${finished?.main ?? button(discovering || comparing ? 'Review the clues' : 'Follow the path', comparing ? 'lake-guide' : discovering ? 'road-guide' : 'navigate', goal.destination ?? goal.target)}<div class="quest-details"><p class="quest-reference">${chapter.optional ? 'Optional · Original traveler story' : esc(chapter.source!.title) + ' · World English Bible'}</p>${finished?.more ?? ''}</div><button class="compact-journal quest-story-selector text-button" data-action="journal" data-value="stories">Choose a story</button>`;
}
export function campaignSummary(s: GameState, filter: JournalFilter = 'all'): string {
  if (filter !== 'all' && !neighborhoodChapters.some((id) => id === filter)) return '';
  if (s.episode.stage !== 'complete')
    return '<p class="content-note">Chapter II opens after your reflection in Into the deep.</p>';
  return `<section class="campaign-stories" aria-label="Neighborhood stories">${neighborhoodChapters
    .filter((id) => filter === 'all' || filter === id)
    .map((id) => {
      const chapter = chapters[id];
      const status = storyStatus(s, id);
      return `<article><span class="eyebrow">${chapter.label}</span><h3>${chapter.title}</h3>${statusPill(status)}<p>${chapter.complete(s) ? 'Your choices are remembered.' : esc(campaignGoal({ ...s, tracking: id })!.text)}</p>${storySteps(campaignGoal({ ...s, tracking: id })!)}${trackButton(s, id)}</article>`;
    })
    .join(
      '',
    )}</section>${filter === 'all' || filter === 'roof' ? `<div class="story-actions">${filter === 'all' ? transcriptButton('Into the deep', 'lake') : ''}${transcriptButton('Through the roof', 'roof')}</div>` : ''}<p class="content-note">Some days later, the journey continues in Capernaum. Amos, Hannah and Ruth are fictional neighbors. Their stories can be completed before or after witnessing the account.</p>`;
}
/** An item named on its own, as the satchel names it: Filled jug, not filled jug. */
const itemLabel = (name: string) => name[0]!.toUpperCase() + name.slice(1);
/**
 * Ruth's errand and her thoughts after the gathering house, in an order that reads as one visit:
 * after the account her quiet company comes first and the pouch follows after a while; once the
 * pouch is home, she does not make room for you twice.
 */
function ruthProse(errand: string, s: GameState): string {
  const company = neighborhoodText('ruth', s);
  // As she takes the pouch back she asks you to stay a while; the gathering house can wait.
  // While her pouch is looked for, and before she has asked, she speaks of one thing at a time.
  if (!roofReturned(s) && s.life.thread.stage === 'not-started')
    return company + ' ' + errand.replace(/^Ruth turns/, 'She turns');
  if (!roofReturned(s) && s.life.thread.stage !== 'complete') return errand;
  if (!roofReturned(s) || s.campaign.table.stage === 'complete') return errand + ' ' + company;
  if (['returned', 'complete'].includes(s.life.thread.stage))
    return (
      errand +
      ' She does not try to explain what happened at the house; she keeps you company while you think it over.'
    );
  // The pouch comes in place of the quiet: told whole, the two ran to nine lines.
  const [welcome] = company.split(' She does not try');
  return welcome + ' ' + errand.replace(/^Ruth turns/, 'After a while, Ruth turns');
}
export function contextView(id: string, s: GameState): { title: string; body: string } | undefined {
  const lake = lakeContext(id, s);
  if (lake) return lake;
  const galilee = galileeContext(id, s);
  if (galilee) return galilee;
  const road = roadContext(id, s);
  if (road) return road;
  // As the place stands now, so a renamed one is headed by its present name.
  const place =
    localNeighborhoodPlaces(s).find((p) => p.id === id) ??
    allNeighborhoodPlaces.find((p) => p.id === id);
  if (!place) return;
  const gateway = gateways.find((g) => g.id === id && g.from === s.region);
  if (gateway)
    return {
      title: place.name,
      body: `<p class="panel-lead">${gateway.id === 'to-lanes' && s.campaign.roof.stage === 'not-started' ? 'Some days later, the way up into the neighborhood is open.' : esc(examineText(place, s))}</p>${s.road.company.stage === 'walking' ? `<p class="held-notice">${companyTravelsThrough(s, gateway) ? 'Neri is here and ready. You will continue through this doorway together.' : 'Neri will stay ' + esc(regions[s.road.company.region].where) + '. Find him again in the journal or journey map.'}</p>` : ''}${button('Continue to ' + inSentence(regions[gateway.to].title), 'journey', id, true)}`,
    };
  const actions = worldActions.filter((a) => a.target === id);
  // While the chapter is followed, the visit it asks for is offered before a neighbor's errand,
  // as her own words have it: the errand would lead the quest card away from the chapter.
  const asked = (a: WorldAction) =>
    Number(['main', 'roof'].includes(s.tracking) && a.id.startsWith('after-'));
  const available = actions.filter((a) => a.available(s)).sort((a, b) => asked(b) - asked(a));
  const blocked = actions.filter((a) => a.visible?.(s) && !a.available(s));
  const narration = lifeText(id, s);
  const prose = narration
    ? id === 'ruth'
      ? ruthProse(narration, s)
      : narration
    : neighborhoodText(id, s);
  // News of other places waits until there is nothing being asked.
  const asking =
    !!available.length ||
    (id === 'ruth' && ['searching', 'identified', 'returned'].includes(s.life.thread.stage));
  const note = noteTargets[id];
  const reflection =
    id === 'house-viewpoint' && s.campaign.roof.stage === 'aftermath' && roofReadyReflection(s);
  const noteText = note ? neighborNotes[note] : undefined;
  const settledMaterialSource =
    ((id === 'cord-basket' && s.life.bench.method === 'lashing') ||
      (id === 'brace-shelf' && s.life.bench.method === 'brace')) &&
    ['fitted', 'complete'].includes(s.life.bench.stage);
  // The material of the method not chosen is not needed, and the table not chosen stays as it
  // is: each window says so and asks nothing.
  // Nor is Ruth's own reminder of the clue still to find repeated under it.
  const setAside =
    (id === 'ruth' && s.life.thread.stage === 'searching' && !!s.life.thread.clues.length) ||
    (id === 'cord-basket' && s.life.bench.method === 'brace') ||
    (id === 'brace-shelf' && s.life.bench.method === 'lashing') ||
    ((id === 'courtyard-table' || id === 'bakehouse-table') &&
      !!s.campaign.table.location &&
      id !== s.campaign.table.location + '-table');
  const preparedTable =
    id === s.campaign.table.location + '-table' &&
    ['preparing', 'complete'].includes(s.campaign.table.stage) &&
    s.campaign.table.delivered.length === 2;
  const actionNote = preparedTable
    ? s.campaign.table.stage === 'complete'
      ? 'The table is ready. Bread and water remain here for the neighbors.'
      : 'The bread and water are in place. Tell Hannah the table is ready.'
    : settledMaterialSource
      ? s.life.bench.stage === 'fitted'
        ? 'The repair is in place. Return to the landing bench to sit and check the seat.'
        : 'The repair is complete. A neighbor has a steady place to rest beside the landing.'
      : setAside
        ? undefined
        : // An action already listed under its own reason is not explained a second time.
          ((next) => (next && !blocked.includes(next) ? actionRequirement(next, s) : undefined))(
            actions.find((a) => !a.done?.(s)),
          );
  return {
    title: place.name,
    body: `<p class="eyebrow">ORIGINAL ${place.kind === 'person' ? 'CONVERSATION' : 'NARRATION'}</p><p class="panel-lead">${esc(prose)}${asking ? '' : ' ' + esc(galileeAcknowledgement(id, s))}</p>${s.campaign.carrying ? `<p class="held-notice">In your hands: ${esc(itemLabel(heldItems[s.campaign.carrying].name))}</p>` : ''}<div class="context-actions">${available.map((a) => button(a.label, 'campaign-action', a.id, true)).join('')}${reflection ? ROOF_REFLECTIONS.map((id) => button(roofReflections[id].title, 'roof-reflect', id, true)).join('') : ''}</div>${blocked.map((a) => `<p class="action-blocker"><strong>${esc(a.label)}</strong><br>${esc(actionBlocker(a, s) ?? a.requirement)}</p>`).join('')}${noteText ? `<article class="context-note"><h3>${esc(noteText.title)}</h3><p>${esc(noteText.text)}</p>${noteText.reference ? `<p class="reference-tag">${esc(noteText.reference)}</p>` : ''}${s.campaign.notes.includes(note!) ? '<p>Remembered in your journal.</p>' : button('Remember this place', 'neighbor-note', note)}</article>` : ''}${!available.length && !reflection && actionNote ? `<p class="content-note">${esc(actionNote)}</p>` : ''}`,
  };
}
export function roofControls(s: GameState, paused: boolean): string {
  const b = roofBeat(s.campaign.roof.checkpoint ?? 'house');
  return gospelControls(
    {
      ...b,
      chapter: 'Through the roof',
      index: ROOF_SCENES.indexOf(b.id),
      total: ROOF_SCENES.length,
      captions: [
        { label: 'Original narration · Visual interpretation', text: b.narration },
        { label: 'Scripture · WEB · ' + b.reference, text: roofScripture(b), scripture: true },
      ],
      nextAction: 'roof-next',
      returnLabel: 'Return to the house',
    },
    paused,
    s.connection.replay?.account,
  );
}
export function roofTranscript(): string {
  return `<p class="panel-lead">Mark 2:1–12 · World English Bible. Scripture is public domain. Scene descriptions and traveler observations are original. Reading the transcript leaves your place in the account as it is.</p>${roofBeats.map((b) => `<article class="transcript-beat"><span class="eyebrow">${b.reference}</span><h3>${esc(b.title)}</h3><p>${esc(b.narration)}</p><blockquote>${esc(roofScripture(b))}</blockquote><p><strong>Scene description:</strong> ${esc(b.description)}</p><p>${esc(b.observation)}</p></article>`).join('')}<p><a href="${ROOF_SOURCE.url}" target="_blank" rel="noopener noreferrer">Read Mark 2:1–12 · WEB</a></p><p>Parallel account, separately attributed: <a href="${ROOF_SOURCE.parallel}" target="_blank" rel="noopener noreferrer">Luke 5:17–26 · WEB</a>. Mark describes opening the roof; Luke mentions tiles. The game does not combine their wording into a new quotation.</p>`;
}
export function roofSummary(s: GameState): string {
  return `<p class="caption-source">Original summary of Mark 2:1–12</p><p class="panel-lead">Four people bring a man to Jesus. Unable to reach him through the crowd, they open the roof and lower the man on his mat. Jesus speaks forgiveness, answers the scribes’ question about authority, and tells the man to rise and go home. The man rises, takes his mat and goes out. The people are amazed and glorify God.</p><p>All eight scenes and the complete transcript can be read in the journal. Return to the gathering house, spend time with Ruth and Hannah, then choose a reflection.</p>${button('Return to the aftermath', 'roof-summary', s.campaign.roof.checkpoint ?? '', true)}`;
}
export function neighborhoodMap(
  s: GameState,
  large: boolean,
  position?: Point,
): string | undefined {
  const layout = campaignLayout(s.region);
  if (!layout) return;
  const min = layout.bounds.min,
    max = layout.bounds.max,
    scale = 192 / (max - min),
    frame = { min, max, scale };
  const x = (v: number) => (v - min) * scale,
    z = (v: number) => (max - v) * scale;
  const p = position ?? s.position;
  const target = objectiveTarget(s);
  const finished = trackedChapter(s).complete(s);
  return `<svg class="map-svg" viewBox="0 0 192 192" aria-label="Map of ${esc(inSentence(regions[s.region].title))}">${layout.room ? `${reachRect('#000000')}<rect class="map-room" x="${x(layout.room.x - layout.room.width / 2)}" y="${z(layout.room.z + layout.room.depth / 2)}" width="${layout.room.width * scale}" height="${layout.room.depth * scale}" fill="#8a7d68"/>` : reachRect(layout.inside ? '#8a7d68' : '#6c8a41')}${coastLayer(s.region, frame)}${(layout.floors ?? []).map((f) => `<circle class="map-floor" cx="${x(f.x)}" cy="${z(f.z)}" r="${f.radius * scale}" fill="#d2ba74" stroke="#8d7a5c" stroke-width="0.8"/>`).join('')}${(
    layout.fields ?? []
  )
    .map((f) =>
      f.crop === 'vine'
        ? fieldRows(f)
            .map(
              (row) =>
                `<rect class="map-row" x="${x(row.from)}" y="${z(row.z + 0.4)}" width="${(row.to - row.from) * scale}" height="${0.8 * scale}" fill="#4a6630"/>`,
            )
            .join('')
        : `<rect class="map-field" x="${x(f.x - f.width / 2)}" y="${z(f.z + f.depth / 2)}" width="${f.width * scale}" height="${f.depth * scale}" fill="#b9a04c"/>`,
    )
    .join('')}${wayLayer(regionWays(s.region), frame)}${builtLayer(
    builtObstacles([...layout.obstacles, ...decorFootprints(layout.decor)], layout.decor),
    frame,
  )}${sceneryLayer(layout.decor, frame)}${regionMapIcons(s.region)
    .map(
      (i) =>
        `<g class="map-icon" data-map-icon="${i.name}" transform="translate(${x(i.at.x)},${z(i.at.z)})"><g class="map-icon-glyph"${large ? ' transform="scale(0.65)"' : ''}>${mapIconGlyph(i.name)}</g></g>`,
    )
    .join('')}${activeInteractables(s)
    .map(
      (p) =>
        `<circle data-map-place="${p.id}" data-map-kind="${p.kind}" class="${s.discoveries.some((id) => id === p.id) ? 'map-remembered' : ''} ${p.id === target && !finished ? 'map-target' : ''}" cx="${x(p.x)}" cy="${z(p.z)}" r="${large ? 3 : 2}" fill="#f1d58e" stroke="#4b584a"/>`,
    )
    .join(
      '',
    )}<g id="${large ? 'large' : 'mini'}map-player" transform="translate(${x(p.x)},${z(p.z)})"><circle r="5" fill="#29443e" stroke="#fff1c4"/><path d="m0-3 2 5-2-1-2 1z" fill="#fff1c4"/></g></svg>`;
}
/**
 * Where the carried thing is going in its own story, when that is somewhere other than back to
 * its resting place: the step it is carried for, read before the way to set it down.
 */
export function heldOnward(
  s: GameState,
): { title: string; text: string; target: string } | undefined {
  if (!s.campaign.carrying) return undefined;
  const item = heldItems[s.campaign.carrying];
  const next = campaignGoal({ ...s, tracking: item.story });
  const target = next?.destination ?? next?.target;
  return next && !next.done && target && target !== item.target
    ? { title: next.title, text: next.text, target }
    : undefined;
}
export function carriedView(s: GameState): string {
  if (!s.campaign.carrying) return '';
  const item = heldItems[s.campaign.carrying];
  const next = campaignGoal({ ...s, tracking: item.story });
  const ahead = next && !next.done ? next : undefined;
  // What the thing is carried for comes first; putting it back is the way out, read after.
  const onward = heldOnward(s);
  const step = (lead: boolean) =>
    ahead
      ? `<div class="carried-next-step${lead ? ' carried-lead' : ''}"><span class="eyebrow">${esc(ahead.title)}</span><p>${esc(ahead.text)}</p>${onward ? button('Find the next stop', 'travel', onward.target) : ''}</div>`
      : '';
  return `<article class="carried-object"><span class="item-art">${icon('bag')}</span><div><span class="eyebrow">${esc(heldItemStatus(s).toUpperCase())}</span><h3>${esc(item.name[0]!.toUpperCase() + item.name.slice(1))}</h3>${onward ? step(true) : ''}<div class="carried-return${onward ? ' carried-after' : ''}"><p>${esc(heldReturn(s)!.text)}</p>${button('Find the return point', 'travel', item.target)}</div>${onward ? '' : step(false)}</div></article>`;
}

/** What the satchel asks next: the supply still to collect, or Simon once both are carried. */
export function satchelReturn(state: GameState): string {
  if (!state.inventory.length) return '';
  const [text, id, label] = !state.inventory.includes('bread')
    ? ['Miriam’s bread is still to collect at the market stall.', 'miriam', 'Find Miriam']
    : !state.inventory.includes('net')
      ? ['The mended net still waits on the drying rack by the shore.', 'nets', 'Find the net']
      : ['Bring these supplies to Simon by the boats.', 'simon', 'Find Simon'];
  return `<div class="satchel-return"><p>${text}</p><button class="secondary-button" data-action="travel" data-value="${id}">${label} ${icon('arrow')}</button></div>`;
}
