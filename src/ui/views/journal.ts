import type { GameState } from '../../game/types';
import type { ExplorationRegion, StoryTrack } from '../../game/campaign/types';
import { REGISTER_ORDER } from './connection';
import { chapters } from '../../content/campaign/chapters';
import { journalEntries } from '../../content/story';
import { lifeJournal } from '../../content/life/journal';
import { hasReturned } from '../../game/episode/progress';
import { allInteractables, inSentence } from '../../content/region';
import { placeRegion } from '../../content/campaign/places';
import { regions } from '../../content/regions';
import { knownRegions, journeyPlaces, travelerRegion } from '../../content/journey';
import { escapeHtml as esc } from '../icons';
import { isActorAsset } from '../../content/assets';
import { personTitle, portraitUrl } from '../../content/presence';

export const JOURNAL_CATEGORIES = ['overview', 'stories', 'people', 'places', 'memories'] as const;
export type JournalCategory = (typeof JOURNAL_CATEGORIES)[number];
export type JournalFilter = 'all' | StoryTrack;
/**
 * The tabs, then the journal's own two buttons and, on the tabs that list stories, their filter.
 * The buttons come first, so they keep one place from tab to tab.
 */
export function journalToolbar(category: JournalCategory, filter: JournalFilter): string {
  return `<nav class="journal-categories" aria-label="Journal categories">${JOURNAL_CATEGORIES.map((id) => `<button class="secondary-button" aria-pressed="${category === id}" data-action="journal-category" data-value="${id}">${id === 'overview' ? 'Your journey' : id[0]!.toUpperCase() + id.slice(1)}</button>`).join('')}</nav><div class="journal-controls"><div class="journey-tools"><button class="secondary-button" data-action="recap">Journey recap</button><button class="secondary-button" data-action="replay-library">Replay Gospel scenes</button></div>${category === 'stories' || category === 'memories' ? `<label class="journal-filter">Story <select data-journal-filter aria-label="Filter journal by story"><option value="all" ${filter === 'all' ? 'selected' : ''}>All stories</option>${REGISTER_ORDER.map((id) => `<option value="${id}" ${filter === id ? 'selected' : ''}>${esc(chapters[id].title)}</option>`).join('')}</select></label>` : ''}</div>`;
}
export function journalTrack(id: string): StoryTrack {
  if (id.startsWith('harbor-')) return 'harbor';
  if (id.startsWith('home-')) return 'home';
  if (id.startsWith('storm-')) return 'storm';
  if (id.startsWith('crossing-') || id.startsWith('lake-note-')) return 'crossing';
  if (id.startsWith('galilee-spring-')) return 'spring';
  if (id.startsWith('galilee-shelter-')) return 'shelter';
  if (id.startsWith('trail-')) return 'trail';
  if (id.startsWith('company-')) return 'company';
  if (id.startsWith('nain-')) return 'nain';
  if (id.startsWith('thread-')) return 'belonging';
  if (id.startsWith('bench-')) return 'rest';
  if (id.startsWith('walk-')) return 'neighbors';
  if (id.startsWith('table-')) return 'table';
  if (id.startsWith('roof-') || id.startsWith('neighbor-note-')) return 'roof';
  if (id.startsWith('ezra-') || ['well', 'olive', 'shore'].includes(id)) return 'village';
  return 'main';
}
export function memoryEntries(s: GameState, filter: JournalFilter = 'all', limit?: number): string {
  const ids = [...s.journal]
    .reverse()
    .filter((id) => filter === 'all' || journalTrack(id) === filter)
    .slice(0, limit);
  return `<div class="journal-entries">${
    ids
      .map((id) => {
        const entry = journalEntries[id]!;
        return `<article class="journal-entry" data-memory="${id}"><span class="entry-number">${String(s.journal.indexOf(id) + 1).padStart(2, '0')}</span><div><p class="eyebrow">${esc(chapters[journalTrack(id)].title)}</p><h3>${esc(entry.title)}</h3><p>${esc(entry.text)}</p><span class="reference-tag">${esc(entry.reference ?? 'Original traveler memory')}</span></div></article>`;
      })
      .join('') || '<p class="journal-empty">No memories recorded for this story yet.</p>'
  }</div>`;
}
export function threadEvidence(s: GameState): string {
  if (s.life.thread.stage === 'not-started') return '';
  const returned = s.life.thread.stage === 'returned';
  const identified = s.life.thread.stage === 'identified',
    held = identified && s.campaign.carrying === 'sewing-pouch';
  return `<section class="thread-evidence" aria-label="Investigation evidence"><h3>Ruth’s pouch&nbsp;· Evidence</h3><p>Ruth remembers blue edging and two short stitches together. ${s.life.thread.stage === 'complete' ? 'Ruth’s pouch is beside her. Your chosen memory is kept in the journal.' : returned ? 'Ruth has her pouch again. Return to her to choose what to remember.' : held ? 'Both match the pouch in your hands. Return it to her in the courtyard.' : identified ? 'Both match the pouch on the shore. Bring it back to her.' : 'Compare both details before claiming the pouch.'}</p>${(['water', 'cloth'] as const).map((id) => `<article><h4>${id === 'water' ? 'Color · Water point' : 'Stitch · Bakehouse cloth'}</h4><p>${s.life.thread.clues.includes(id) ? esc(lifeJournal['thread-clue-' + id]!.text) : 'Not yet examined.'}</p><button class="text-button" data-action="travel" data-value="${id === 'water' ? 'thread-clue' : 'cloth-clue'}">${s.life.thread.clues.includes(id) ? 'Return to' : 'Find'} this clue</button></article>`).join('')}<button class="secondary-button" data-action="travel" data-value="${returned || held ? 'ruth' : 'sewing-rest'}">${s.life.thread.stage === 'complete' ? 'Visit the shore resting place again' : returned || held ? 'Return to Ruth' : 'Find the shore resting place'}</button></section>`;
}
/** A neighbour's directory line once the story shared with them is finished. */
function rememberedWith(id: string, s: GameState): string | undefined {
  const lines: Record<string, [boolean, string]> = {
    ruth: [
      s.life.thread.stage === 'complete',
      'Her sewing pouch is back at her side, every needle in it.',
    ],
    miriam: [
      s.life.bench.stage === 'complete',
      'Miriam remembers the useful seat beside the landing.',
    ],
    amos: [
      s.campaign.walk.stage === 'complete',
      'He keeps the shaded place by the courtyard wall you reached together.',
    ],
    hannah: [
      s.campaign.table.stage === 'complete',
      `Bread and water remain on the ${s.campaign.table.location} table you prepared with her.`,
    ],
    ezra: [
      s.villageStory === 'complete',
      'He keeps a seat in the shade, with room beside him after your ordinary morning.',
    ],
    eliab: [
      s.harbor.stage === 'complete',
      `The ${s.harbor.plank} crossing stays clear at his landing.`,
    ],
    tamar: [
      s.road.trail.stage === 'complete',
      'The resting place she remembered stands found again beside the road.',
    ],
    neri: [
      s.road.company.stage === 'complete',
      'He rests on the courtyard bench at Nain, where you arrived together.',
    ],
    leah: [
      s.galilee.shelter.stage === 'complete',
      'Travelers use the resting place you prepared with her.',
    ],
    joel: [
      s.lake.trail.stage === 'complete',
      'The sheltered landing he spoke of is found again across the lake.',
    ],
  };
  const line = lines[id];
  return line?.[0] ? line[1] : undefined;
}
export function journalPeople(s: GameState): string {
  const seen = new Set<string>();
  return `<p class="panel-lead directory-lead">People along your journey, and where to find them.</p><div class="journal-directory">${allInteractables
    .filter((p) => {
      if (p.id === 'joel' && s.road.chapter.stage !== 'complete') return false;
      if (p.kind !== 'person' || seen.has(p.id)) return false;
      seen.add(p.id);
      const region = placeRegion(p.id, s) ?? 'capernaum';
      return region === 'capernaum' || knownRegions(s).some((id) => id === region);
    })
    .map((p) => {
      const departed = hasReturned(s.episode) && ['simon', 'jesus', 'james', 'john'].includes(p.id);
      // Until he has gone on, Jesus is found by the water; everyone else by who they are,
      // and, once a story with them is finished, by what it left behind.
      const detail = p.id === 'jesus' && !departed ? p.role : (personTitle(p.id) ?? p.role);
      const remembered = rememberedWith(p.id, s);
      const head =
        p.asset && isActorAsset(p.asset)
          ? `<img class="directory-chathead" src="${esc(portraitUrl(p.asset, p.id))}" width="48" height="56" alt="" loading="lazy" decoding="async"/>`
          : '';
      return `<article><div class="directory-entry-copy">${head}<h3>${esc(p.name)}</h3><p>${esc(detail)}</p><p class="content-note">${p.id === 'simon' ? 'Gospel figure · Traveler conversations are dramatized.' : ['jesus', 'james', 'john'].includes(p.id) ? 'Gospel figure · Met through narration and Scripture, never invented words.' : ['tamar', 'neri'].includes(p.id) ? 'Original fictional traveler.' : 'Original fictional neighbor.'}</p>${remembered ? `<p>${esc(remembered)}</p>` : ''}${departed ? `<p>${p.id === 'jesus' ? 'Jesus has gone on, and the fishermen with him.' : esc(p.name) + ' has left the boats to follow Jesus.'} The account can be read again in Stories.</p>` : ''}</div>${departed ? '' : `<button class="secondary-button" data-action="travel" data-value="${p.id}">Find ${esc(p.name)}</button>`}</article>`;
    })
    .join('')}</div>`;
}
/** A landmark named mid-sentence: "the split rock" and "the Sea of Galilee", but plain "Hannah". */
export function landmark(id: string): string {
  const place = allInteractables.find((p) => p.id === id);
  if (!place) return 'its landmark';
  if (/^(The|A|An) /.test(place.name))
    return place.name.replace(/^\w+/, (article) => article.toLowerCase());
  return place.kind === 'person' ? place.name : 'the ' + place.name;
}
/** The way to a place's own landmark, from within it: on foot, or by oar on the lake. */
export function toLandmark(id: ExplorationRegion): string {
  return `${id === 'galilee-water' ? 'Row' : 'Walk'} to ${landmark(journeyPlaces[id].destination)}`;
}
export function journalPlaces(s: GameState): string {
  const here = travelerRegion(s);
  return `<p class="panel-lead directory-lead">Places you have reached, joined by paths and lake crossings.</p><button class="secondary-button" data-action="journey-map">See the connected journey map</button><div class="journal-directory">${knownRegions(
    s,
  )
    .map(
      (id) =>
        // The place underfoot is marked, as a map's "you are here", and its button walks within it.
        `<article${id === here ? ' class="directory-here" aria-current="location"' : ''}><div class="directory-entry-copy"><h3>${esc(regions[id].title)}${id === here ? ' <span class="here-mark">You are here</span>' : ''}</h3><p>${esc(journeyPlaces[id].description)}</p></div><button class="secondary-button" data-action="travel" data-value="${journeyPlaces[id].destination}">${id === here ? esc(toLandmark(id)) : `Travel to ${esc(inSentence(regions[id].title))}`}</button></article>`,
    )
    .join('')}</div>`;
}
