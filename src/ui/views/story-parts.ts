import { chapterAhead, chapters, storyStatus, trackLabel } from '../../content/campaign/chapters';
import { suggestStory } from '../../content/exploration/suggestions';
import type { StoryTrack } from '../../game/campaign/types';
import type { GameState } from '../../game/types';
import { escapeHtml as esc, icon } from '../icons';

/** Whose words a page's are, said the same way over every neighbor's and place's. */
export function sourceCaption(person: boolean, about = ''): string {
  return `<p class="caption-source">Original ${person ? 'dialogue' : 'narration'}${about ? ` · ${esc(about)}` : ''}</p>`;
}
/** What the quest card calls a story above its title: its chapter, or an optional story. */
export function questKind(id: StoryTrack): string {
  const chapter = chapters[id];
  return chapter.optional ? 'OPTIONAL STORY' : chapter.label.split(' · ')[0]!.toUpperCase();
}
/** Where a quest card's story comes from, closing its opened steps. */
export function questSource(id: StoryTrack): string {
  const { source } = chapters[id];
  return source
    ? `${esc(source.title)} · World English Bible`
    : 'Optional · Original traveler story';
}

/** A story's track button, raised as pressed on the story the card follows. */
export function trackButton(s: GameState, id: StoryTrack): string {
  const label = trackLabel(s, id);
  if (!label) return '';
  const tracked = label !== 'Track this story' && label !== 'Track main story';
  return `<button class="secondary-button${tracked ? ' is-tracked' : ''}" data-action="track-story" data-value="${id}">${esc(label)}</button>`;
}

/**
 * The way on from a story's own page, as the journal's overview offers it: the story is tracked
 * and the traveler sets off. Nothing for a finished story, or while its clues are still sought.
 */
export function followButton(s: GameState, id: StoryTrack): string {
  const next = suggestStory(s, id);
  return next?.available && next.destination
    ? `<button class="secondary-button" data-action="follow-story" data-value="${id}">Follow the path</button>`
    : '';
}

/** A chapter's transcript, offered the same way under each chapter's card. */
export function transcriptButton(title: string, id: 'lake' | 'roof' | 'nain' | 'storm'): string {
  return `<button class="secondary-button" data-action="transcript" data-value="${id}">${icon('journal')}Read ${esc(title)} transcript</button>`;
}

/**
 * A story's status, in the quest list's colors wherever it stands: red to begin, yellow underway,
 * green complete. A page may say more than the status does ("1 / 3").
 */
export function statusPill(
  status: ReturnType<typeof storyStatus>,
  words = status.replaceAll('-', ' '),
): string {
  return `<span class="status-pill" data-status="${status}">${esc(words)}</span>`;
}

/** The story each one waits for. The first chapter, Ezra's morning and the landing wait for none. */
export const OPENS_AFTER: Partial<Record<StoryTrack, StoryTrack>> = {
  roof: 'main',
  neighbors: 'main',
  table: 'main',
  belonging: 'main',
  rest: 'main',
  nain: 'roof',
  trail: 'roof',
  company: 'roof',
  spring: 'roof',
  shelter: 'roof',
  storm: 'nain',
  crossing: 'nain',
  home: 'storm',
};
/**
 * A story opened before its time: its name, its status and what it waits for, in one card for
 * all. An account's words can be read at any time, so its transcript is offered here too.
 */
export function lockedStory(id: StoryTrack): string {
  const chapter = chapters[id];
  const transcript = id === 'roof' || id === 'nain' || id === 'storm' ? id : undefined;
  return `<section class="campaign-stories" aria-label="${esc(chapter.title)}"><article><span class="eyebrow">${esc(chapter.label)}</span><h3>${esc(chapter.title)}</h3>${statusPill('unavailable')}<p>Available after your reflection in ${esc(chapters[OPENS_AFTER[id] ?? 'main'].title)}.</p></article></section>${transcript ? `<div class="story-actions">${transcriptButton(chapter.title, transcript)}</div>` : ''}`;
}

/**
 * What a finished story's card offers. The way on comes first, to the next chapter or, once the
 * last is read, to the way home it opens; the memories wait among the opened steps. With the
 * way home walked too, the memories are what is left.
 */
export function finishedStory(s: GameState, id: StoryTrack): { main: string; more: string } {
  const ahead = chapterAhead(s);
  const home = chapters.home.available(s) && !chapters.home.complete(s);
  const memories = `data-action="journal" data-value="memories:${id}"`;
  if (!ahead && !home)
    return {
      main: `<button class="secondary-button" ${memories}>Read your memories ${icon('arrow')}</button>`,
      more: '',
    };
  const [track, words] = ahead
    ? ['main', `Follow ${ahead.label.split(' · ')[0]!}`]
    : ['home', 'Take the way home'];
  return {
    main: `<button class="secondary-button" data-action="track-story" data-value="${track}">${esc(words)} ${icon('arrow')}</button>`,
    more: `<button class="village-shortcut" ${memories}>${icon('leaf')}<span>Read your memories<small>Kept in your journal</small></span>${icon('arrow')}</button>`,
  };
}
