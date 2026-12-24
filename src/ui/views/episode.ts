import { campaignQuest } from './campaign';
import { gospelControls } from './gospel';
import { sceneBeats, beatFor } from '../../content/episode/scenes';
import { SCRIPTURE_SOURCE } from '../../content/episode/scripture';
import { reflectionEntries } from '../../content/episode/journal';
import {
  episodeRows,
  mainObjective,
  mainTarget,
  mainTitle,
  preludeRows,
} from '../../game/episode/objectives';
import { SCENE_IDS } from '../../game/episode/types';
import { villageObjective, villageTarget, discoveryOrder } from '../../game/quest';
import type { GameState } from '../../game/types';
import { escapeHtml as esc, icon } from '../icons';
import { finishedStory, statusPill, trackButton, transcriptButton } from './story-parts';
import { trackedChapter } from '../../content/campaign/chapters';
import { keepReferences } from '../references';

export function questView(state: GameState): string {
  const campaign = campaignQuest(state);
  if (campaign) return campaign;
  const village = state.tracking === 'village';
  const title = village ? 'An ordinary morning' : mainTitle(state);
  const objective = village ? villageObjective(state) : mainObjective(state);
  const target = village ? villageTarget(state) : mainTarget(state);
  const done = village ? state.villageStory === 'complete' : state.episode.stage === 'complete';
  const finished = done ? finishedStory(state, village ? 'village' : 'main') : undefined;
  const rows = village
    ? [
        {
          id: 'invitation',
          label: 'Speak with Ezra',
          target: 'ezra',
          done: state.villageStory !== 'not-started',
        },
        ...discoveryOrder.map((id) => ({
          id,
          label: {
            well: 'Remember the well',
            olive: 'Rest beneath the olives',
            shore: 'Look across the lake',
          }[id],
          target: id,
          done: state.discoveries.includes(id),
        })),
        { id: 'return', label: 'Return to Ezra', target: 'ezra', done },
      ]
    : state.quest === 'complete'
      ? episodeRows(state)
      : preludeRows(state);
  const count = rows.filter((row) => row.done).length;
  const current = rows.find((row) => !row.done)?.id;
  return [
    '<div class="quest-eyebrow"><span class="quest-diamond">' +
      icon('star') +
      '</span><span>' +
      (village ? 'VILLAGE STORY' : 'CHAPTER I') +
      '</span><span class="quest-count">' +
      (done ? 'COMPLETE' : count + ' / ' + rows.length) +
      '</span></div>',
    '<h1>' + esc(title) + '</h1>',
    '<p class="current-objective">' + keepReferences(esc(objective)) + '</p>',
    '<div class="quest-details"><ol class="quest-steps">',
    ...rows.map(
      (row) =>
        '<li class="' +
        (row.done ? 'done' : row.id === current ? 'current' : '') +
        '"><span class="step-mark">' +
        (row.done ? icon('tick') : '') +
        '</span>' +
        (row.done
          ? '<span class="sr-only">Done: </span>'
          : row.id === current
            ? '<span class="sr-only">Next: </span>'
            : '') +
        esc(row.label) +
        '</li>',
    ),
    '</ol></div>',
    // The same brown button and story selector as every later chapter's card, so the card keeps
    // its look when Chapter I gives way to the next.
    finished?.main ??
      '<button class="secondary-button" data-action="navigate" data-value="' +
        esc(target) +
        '">Follow the path ' +
        icon('arrow') +
        '</button>',
    '<div class="quest-details"><div class="quest-reference">' +
      (village
        ? 'An optional story · Your own pace'
        : state.quest === 'complete'
          ? 'PRELUDE COMPLETE · Luke 5:1–11'
          : 'Inspired by Luke 5:1–11') +
      '</div>',
    (finished?.more ||
      '<button class="village-shortcut" data-action="track-story" data-value="' +
        (village ? 'main' : 'village') +
        '">' +
        icon('leaf') +
        '<span>' +
        (village ? 'Track the main story' : 'An ordinary morning') +
        '<small>' +
        (village
          ? esc(trackedChapter({ ...state, tracking: 'main' }).title)
          : 'Track Ezra’s optional village story') +
        '</small></span>' +
        icon('arrow') +
        '</button>') + '</div>',
    // The story choice closes the card, beside the steps toggle, open or closed.
    '<button class="compact-journal quest-story-selector text-button" data-action="journal" data-value="stories">Choose a story</button>',
  ].join('');
}
export function episodeSummary(state: GameState): string {
  const e = state.episode;
  return (
    '<section class="episode-summary" aria-label="Into the deep">' +
    '<div class="episode-summary-heading"><span class="chapter-icon">' +
    icon('compass') +
    '</span><div><span class="eyebrow">CHAPTER I · LUKE 5:1–11</span><h3>Into the deep</h3></div>' +
    statusPill(
      e.stage === 'complete'
        ? 'complete'
        : e.stage !== 'not-started'
          ? 'in-progress'
          : state.quest === 'complete'
            ? 'available'
            : 'unavailable',
      e.stage === 'complete'
        ? 'Complete'
        : e.stage === 'witnessing'
          ? 'In progress'
          : e.stage === 'aftermath'
            ? 'Back on shore'
            : e.stage === 'preparing'
              ? 'Preparing the shore'
              : state.quest === 'complete'
                ? 'Available'
                : 'After the first errand',
    ) +
    '</div>' +
    '<p>' +
    esc(mainObjective(state)) +
    '</p>' +
    '<ol class="episode-objectives">' +
    episodeRows(state)
      .map(
        (row) =>
          '<li class="' +
          (row.done ? 'done' : '') +
          '">' +
          icon(row.done ? 'check' : 'pin') +
          '<span>' +
          esc(row.label) +
          '</span></li>',
      )
      .join('') +
    '</ol>' +
    (e.reflection
      ? '<blockquote class="saved-reflection"><strong>' +
        esc(reflectionEntries[e.reflection].title) +
        '</strong><p>' +
        esc(reflectionEntries[e.reflection].text) +
        '</p></blockquote>'
      : '') +
    '<div class="story-actions">' +
    trackButton(state, 'main') +
    (state.region === 'capernaum' && e.stage !== 'complete'
      ? '<button class="secondary-button" data-action="travel" data-value="' +
        mainTarget(state) +
        '">Go to the next stop ' +
        icon('arrow') +
        '</button>'
      : '') +
    transcriptButton('Into the deep', 'lake') +
    '</div></section>'
  );
}
export function sceneControls(state: GameState, paused: boolean): string {
  if (state.region !== 'lake-gennesaret' || !state.episode.checkpoint) return '';
  const b = beatFor(state.episode.checkpoint);
  return gospelControls(
    {
      ...b,
      chapter: 'Into the deep',
      index: SCENE_IDS.indexOf(b.id),
      total: SCENE_IDS.length,
      captions: b.captions.map((c) => ({
        label: c.speaker + ' · ' + c.provenance + (c.reference ? ' · ' + c.reference : ''),
        text: c.text,
        scripture: c.provenance === 'Scripture · WEB',
      })),
      description: b.journal.text,
      noticeLabel: 'Pause and notice',
      nextAction: 'scene-next',
      returnLabel: 'Return to the shore',
    },
    paused,
    state.connection.replay?.account,
  );
}
export function transcriptView(state: GameState): string {
  return (
    '<p class="panel-lead">The account of the catch and calling, with the same Scripture and original narration as the scenes by the lake. Your traveler watches from the shore. Reading the transcript leaves your place in the account as it is.</p>' +
    '<a class="source-link" href="' +
    SCRIPTURE_SOURCE.url +
    '" target="_blank" rel="noopener noreferrer">Luke 5:1–11 · World English Bible ' +
    icon('arrow') +
    '</a>' +
    '<div class="transcript">' +
    sceneBeats
      .map(
        (beat, i) =>
          '<article id="transcript-' +
          beat.id +
          '" class="transcript-beat ' +
          (state.episode.checkpoint === beat.id ? 'current-beat' : '') +
          '"><span class="eyebrow">SCENE ' +
          (i + 1) +
          '</span><h3>' +
          esc(beat.title) +
          '</h3>' +
          beat.captions
            .map(
              (caption) =>
                '<p class="caption-source">' +
                esc(caption.speaker) +
                ' · ' +
                esc(caption.provenance) +
                (caption.reference ? ' · ' + esc(caption.reference) : '') +
                // Scripture is quoted apart from the narration, as in the other transcripts.
                (caption.provenance === 'Scripture · WEB'
                  ? '</p><blockquote>' + esc(caption.text) + '</blockquote>'
                  : '</p><p>' + esc(caption.text) + '</p>'),
            )
            .join('') +
          '<p>' +
          esc(beat.observation) +
          '</p></article>',
      )
      .join('') +
    '</div>'
  );
}
export function sceneSummaryView(state: GameState): string {
  return (
    '<p class="caption-source">Original summary of Luke 5:1–11</p>' +
    '<p class="panel-lead">Jesus teaches from Simon’s boat, then asks him to put out into the deep and let down the nets. After a night without a catch, Simon answers that he will do so at Jesus’ word. The catch is so great that the net begins to break; their partners come to help, and both boats fill. Simon responds in astonishment, and Jesus tells him not to be afraid and speaks of his calling. When they bring their boats to land, they leave everything and follow him.</p>' +
    '<p>All ten scenes and the complete transcript can be read in the journal. Return to the shore, where there is time to help, speak with neighbors and reflect.</p>' +
    '<div class="gate-actions"><button class="primary-button" data-action="scene-skip" data-value="' +
    esc(state.episode.checkpoint ?? '') +
    '">Return to the aftermath ' +
    icon('arrow') +
    '</button></div>'
  );
}
