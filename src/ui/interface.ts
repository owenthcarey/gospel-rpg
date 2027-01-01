import { spokenEffect } from './speech';
import { homeRole } from '../content/connection/home';
import { harborContext, harborSummary } from './views/harbor';
import { audioSettings, musicPanel, volumePercent } from './views/audio';
import { journeyOverview, workSurface } from './views/exploration';
import { workTarget, type ScreenPreview } from '../content/exploration/work';
import { requiresWorldView, requiresWorldEvent } from '../game/commands';
import { trapFocus, restoreFocus, focusLost, focusableElements } from './focus';
import { layoutDialogueReading } from './dialogue-reading';
import {
  atFootOf,
  fitReadingFold,
  fitRowFold,
  hideCutLine,
  hidePastFold,
  moreBelow,
} from './reading-fold';
import { shadeEdges } from './scroll-shade';
import type { WorkRect } from '../scene/work';
import { leadsMenu, leftMenu, menuPosition, stepLine } from '../game/gestures';
import { BackCloses } from './back';
import { gameKey, keyCap, learnKeyCaps, type KeyboardLayout, type PlacedKey } from '../game/keys';
import type { ReadingRect } from '../game/presence';
import type { gained } from '../game/gains';
import { accounts, isPresenting, presentationState } from '../game/connection/accounts';
import { routePlan, type RoutePlan } from '../game/connection/routes';
import {
  statusToolbar,
  statusStories,
  homeSummary,
  homeContext,
  recap,
  replayLibrary,
  type StoryStatusFilter,
} from './views/connection';
import { stormControls, stormTranscript, stormSummary, lakeSummary } from './views/lake';
import { galileeSummary } from './views/galilee';
import { storyStatus, titleChapter, trackedChapter } from '../content/campaign/chapters';
import { nainControls, nainTranscript, nainSummary, roadSummary } from './views/road';
import { journeyMap } from './views/journey';
import { accountFor } from '../game/presentation';
import { begunCalls } from '../game/wildlife';
import { preludeObjective } from '../game/episode/objectives';
import { heldReturn } from '../game/life/objectives';
import {
  campaignSummary,
  contextView,
  roofControls,
  roofTranscript,
  roofSummary,
  neighborhoodMap,
  carriedView,
  satchelReturn,
} from './views/campaign';
import { campaignLayout } from '../content/campaign/layouts';
import {
  questView,
  episodeSummary,
  sceneControls,
  transcriptView,
  sceneSummaryView,
} from './views/episode';
import { regions } from '../content/regions';
import { atmosphereIcon } from '../content/environment';
import type { Diagnostics } from '../scene/runtime';
import {
  allInteractables,
  activeInteractables,
  menuName,
  namesAction,
  approachName,
  interactionVerb,
  shoreline,
  type Interactable,
} from '../content/region';
import { MAP_REACH, MAP_WATER, reachRect } from './layout-map';
import { items, type Dialogue } from '../content/story';
import { nearbyActions } from './views/actions';
import { lockedStory, statusPill, trackButton } from './views/story-parts';
import {
  arrangeLabels,
  measureLabels,
  NameSteps,
  remarksCross,
  remarkPlace,
  standAt,
  travelerClearance,
  type LabelBox,
  callPlace,
  nameBoxes,
} from './labels';
import {
  journalToolbar,
  memoryEntries,
  journalPeople,
  journalPlaces,
  threadEvidence,
  type JournalCategory,
  type JournalFilter,
} from './views/journal';
import {
  discoveryOrder,
  objective,
  markedTarget,
  villageObjective,
  villageTarget,
} from '../game/quest';
import type { GameState, Point, Settings } from '../game/types';
import type { SlotSummary } from '../persistence/saves';
import type { Kept } from '../persistence/offline';
import { savedWhen } from './when';
import type { ScreenLabel } from '../scene/world';
import { escapeHtml as esc, icon } from './icons';
import { wholeParts } from './parts';
import { keepPixelLinesCrisp } from './crisp';
import { keepReferences, keepReferencesIn, keepWhole } from './references';
import { openingGuidance, personIdentity, personTitle, portraitUrl } from '../content/presence';
import { logoLockup } from './logo';
import { itemArtwork, placeArt } from './item-art';
import {
  HintFade,
  PointedName,
  LABEL_NEAR,
  labelExpanded,
  labelPlacementPriority,
  noticeTime,
  sharesSpot,
  toastKind,
  TOAST_ICONS,
  type LabelState,
  type ToastKind,
} from './hud';
import './fonts.css';
import './theme.css';
import { MinimapControls, mapPoint } from './minimap';
import { capernaumMapScenery } from './map-scenery';
import {
  capernaumMapIcons,
  MAP_ICON_LABELS,
  mapIconGlyph,
  mapIconNames,
  mapIconSwatch,
  regionMapIcons,
} from './map-icons';
import './satchel-map.css';
import './classic-reading.css';
import {
  CHAT_FILTER_KEY,
  CHAT_FILTERS,
  MessageHistory,
  storedChatFilter,
  type ChatFilter,
} from './messages';

import { ChatterSchedule } from './chatter';
import { suggestStory } from '../content/exploration/suggestions';
import { STORY_TRACKS } from '../game/campaign/types';
import { pixelIcon, type PixelIconName } from './pixel-icons';
import { EMOTES } from '../content/emotes';
import { liesOver, sideGive, sideTabStop } from './under-side';
import { interfaceHover } from './interface-hover';
import { touchHold } from './touch-hold';
import { keepNoticeRoom, restAtFoot, spareBar, takeNoticeRoom } from './notice-rest';
import { CHATTER_RANGE, chatterLines } from '../content/chatter';
import './messages.css';

/** Browser storage, when the page may use it at all. */
function browserStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export type Panel =
  | 'work'
  | 'journal'
  | 'inventory'
  | 'map'
  | 'settings'
  | 'help'
  | 'messages'
  | 'welcome'
  | 'dialogue'
  | 'transcript'
  | 'context'
  | 'scene-summary'
  | 'diagnostics'
  | 'recap'
  | 'replay-library'
  | 'elsewhere'
  | null;
export interface UIActions {
  action: (name: string, value?: string) => void;
  setting: (key: keyof Settings, value: string | boolean, preview?: boolean) => void;
  importFile: (file: File) => void;
  walk?: (point: Point) => void;
  /** A word has just gone up over an animal: how near it is, and how far across the view. */
  voice?: (text: string, level: number, across: number) => void;
  workLayout?: (rect?: WorkRect) => void;
  presentationLayout?: (id?: string, rect?: WorkRect, paused?: boolean) => void;
  /** Where a close look at a place stands over the world, or none when it has closed. */
  lookLayout?: (rect?: WorkRect) => void;
  readingLayout?: (rect?: ReadingRect) => void;
  /** An open window has come to stand over the world, or beside it, as the frame changed. */
  worldLayout?: () => void;
}

/** One animal's word and where to draw it; `level` is how near it is, from 0 to 1. */
interface AnimalCall {
  id: string;
  text: string;
  /** Which saying of the word this is, so it is given voice once. */
  key: string;
  x: number;
  y: number;
  level?: number;
}

/**
 * Whether the last thing the player did was with a pointer rather than a key. A conversation
 * opened by a click still focuses its first answer for the keyboard, but marks it only once a
 * key is pressed: until then an answer lights only under the pointer, as in the classic games.
 */
let pointerLast = false;
/** Whether the answers were lit by the mouse, not the keyboard, as the last key went down. */
let mouseLed = false;
globalThis.addEventListener?.('pointerdown', () => (pointerLast = true), true);
globalThis.addEventListener?.(
  'keydown',
  () => {
    pointerLast = false;
    const led = document.querySelectorAll(
      '.dialogue-choices.pointer-opened,.context-actions.pointer-opened',
    );
    mouseLed = led.length > 0;
    for (const choices of led) choices.classList.remove('pointer-opened');
  },
  true,
);
// A mouse that moves over the answers after a key takes the light back from it.
globalThis.addEventListener?.(
  'pointermove',
  (event) => {
    if (leadsMenu(event) && event.target instanceof Element)
      event.target.closest('.dialogue-choices,.context-actions')?.classList.add('pointer-opened');
  },
  true,
);

/** A destination wears its own map marker, so the list reads as the local map's key. */
export function destinationMarker(
  p: { id: string; kind: string },
  state: GameState,
  starts: ReadonlySet<string>,
): string {
  const target = p.id === markedTarget(state) && !trackedChapter(state).complete(state);
  const mark = target ? ' target' : starts.has(p.id) ? ' quest' : '';
  return `<i class="destination-marker ${p.kind === 'person' ? 'person' : 'place'}${mark}" aria-hidden="true"></i>`;
}
/**
 * Stories waiting to begin in this region, by the person or place where each starts. While the
 * hands are full, a waiting story first sends the traveler to put the carried thing back; that
 * resting place is a detour, not where any story begins, so it is never marked as one.
 */
export function storyStarts(state: GameState): Set<string> {
  const detour = heldReturn(state)?.target;
  return new Set(
    STORY_TRACKS.flatMap((track) => {
      const story = suggestStory(state, track);
      return story?.status === 'available' && story.local && story.target !== detour
        ? [story.target]
        : [];
    }),
  );
}

/** The opened story card's share of the height that it and a full list within reach both want. */
const OPENED_SHARE = 0.55;
/** Milliseconds a line said aloud may have a name across it before it is taken down. */
const REMARK_CROSSING = 400;
/** The windows that reaching someone or something opens. */
const OPENED_BY_WALK: ReadonlySet<Panel | null> = new Set<Panel>(['work', 'context', 'dialogue']);
/** Milliseconds a chosen route stands with nobody walking it before the status offers it. */
const ROUTE_LEFT = 200;

/**
 * A save slot names the furthest chapter it completed, or the Gospel scene it was paused in.
 * Chapter I is named as the later chapters are, so a save made just after the calling no
 * longer reads as one from the first morning.
 */
/** What Settings says of the game itself being kept on the device; see `persistence/offline.ts`. */
const KEPT_NOTE: Record<Kept, string> = {
  none: '',
  opening: ' The game opens without a connection, as far as the places you have visited.',
  whole: ' The game itself is kept on this device, and opens without a connection.',
};
export function slotProgress(state: GameState): string {
  const chapters = [
    ['Chapter IV', state.lake.chapter.stage === 'complete', state.lake.chapter.checkpoint, 'storm'],
    ['Chapter III', state.road.chapter.stage === 'complete', state.road.chapter.checkpoint, 'nain'],
    [
      'Chapter II',
      state.campaign.roof.stage === 'complete',
      state.campaign.roof.checkpoint,
      'roof',
    ],
    ['Chapter I', state.episode.stage === 'complete', state.episode.checkpoint, 'lake'],
  ] as const;
  for (const [chapter, complete, checkpoint, account] of chapters) {
    if (complete) return `${chapter} complete`;
    const scene = checkpoint && accounts[account].scenes.find((beat) => beat.id === checkpoint);
    if (scene) return scene.title;
  }
  return '';
}

/** Things set so close together that each has a short name to stand over itself alone. */
const CLOSE_WORKS = new Set(allInteractables.filter((p) => p.label).map((p) => p.id));
/** A world label's visible name and the words the E prompt and Choose Option menu use for it. */
function nameLabel(button: HTMLElement, p: Interactable): void {
  button.dataset.name = p.name;
  button.setAttribute(
    'aria-label',
    namesAction(p.name)
      ? p.name
      : // The words the E prompt and the Choose Option menu use, Inspect Fishing net, except
        // that a person is named as one is spoken with: Speak with Simon.
        `${p.kind === 'person' && !p.verb ? 'Speak with' : interactionVerb(p.kind, p.name, p.verb).replace('-', ' ')} ${menuName(p.name)}`,
  );
  // Named bare over the world as in the menus and the prompt, Terrace marker rather than The
  // terrace marker; a name that is its own action is written whole.
  button.querySelector('.label-name')!.textContent = namesAction(p.name)
    ? p.name
    : (p.label ?? menuName(p.name));
}
export class Interface {
  panel: Panel = null;
  private overlay: HTMLElement;
  private hud: HTMLElement;
  private readonly hudReservations: { node: HTMLElement; lower: boolean }[];
  private readonly toastNode: HTMLElement;
  private readonly noticeActions: HTMLElement;
  /** Releases for the long presses on the orbs, and on the satchel items now shown. */
  private readonly holds: (() => void)[] = [];
  private readonly itemHolds: (() => void)[] = [];
  /** The nearby action last seen whole in the short sideways list, and the list's height then. */
  private wholeAction?: HTMLElement;
  private readonly routeGuidance: HTMLElement;
  private readonly routeScrollCue: HTMLElement;
  private routeCueFrame?: number;
  private readonly actionScrollCue: HTMLElement;
  private readonly actionScrollObserver: ResizeObserver;
  private sideCovered: HTMLElement[] = [];
  private readonly sideObserver = new ResizeObserver(() => this.syncUnderSide());
  private readonly onTrayScroll = () => this.updateTrayMore();
  private readonly onQuestScroll = () => this.updateQuestMore();
  private readonly onActionScroll = () => {
    this.updateActionScrollCue();
    this.updateRouteScrollCue();
    this.onPausedNoticeLayout();
  };
  private readonly onRouteScroll = () => this.updateRouteScrollCue();
  private readonly onRouteKey = (event: KeyboardEvent) => {
    if (
      event.target instanceof HTMLElement &&
      event.target.closest('.travel-guidance') &&
      [
        'w',
        'a',
        's',
        'd',
        'arrowup',
        'arrowdown',
        'arrowleft',
        'arrowright',
        'q',
        'e',
        'r',
        'pageup',
        'pagedown',
        'home',
        'end',
        ' ',
      ].includes(gameKey(event))
    )
      // Let the native reading area scroll without passing movement to the world.
      event.stopPropagation();
  };
  private readonly shortLandscape: MediaQueryList;
  /** A finger rather than a mouse: hints say tap, and keyboard shortcuts are not shown. */
  private readonly touch: MediaQueryList;
  /** The desktop frame, whose chatbox is always in view. */
  private readonly classicFrame: MediaQueryList;
  /** The classic frame where what is within reach rises above an open side panel. */
  private readonly narrowFrame: MediaQueryList;
  private readonly shortPortrait: MediaQueryList;
  private cameraControls: HTMLElement;
  private cameraCommands: HTMLElement;
  private cameraToggle: HTMLButtonElement;
  private cameraExpanded = false;
  private readonly onNoticeLayout = () => this.placeNotice(true);
  private readonly onPausedNoticeLayout = () => {
    if (this.graphicsPaused) this.placeNotice(true);
  };
  private readonly onMenuResize = () => {
    this.renderCameraDisclosure();
    this.syncUnderSide();
    // The room a notice left is kept so that nothing moves; in a new window everything has.
    takeNoticeRoom(this.overlay.querySelector<HTMLElement>('.notice-room'));
    // Publish the new panel bounds before the next render, including paused conversations.
    this.measureWork();
    const active = document.activeElement;
    if (
      this.panel === 'dialogue' &&
      active instanceof HTMLButtonElement &&
      this.overlay.contains(active) &&
      active.closest('.dialogue-box[data-conversation-person] .dialogue-main')
    )
      active.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    this.onPausedNoticeLayout();
    if (this.panel === 'welcome') {
      const active = document.activeElement;
      if (active instanceof HTMLElement && this.overlay.contains(active))
        active.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      return;
    }
    this.revealReadingFocus();
  };
  /**
   * Safari and Firefox bring a held query up to date only after the window's resize has been
   * told: laid out then alone, a phone turned upright kept the frame it had on its side.
   */
  private get layoutQueries(): MediaQueryList[] {
    return [this.shortLandscape, this.shortPortrait, this.classicFrame, this.narrowFrame];
  }
  private labels: HTMLElement;
  private quest: HTMLElement;
  /**
   * The reader's place in an open quest card, held while a notice leaving or arriving, or the
   * card's own new words, briefly leave it less room to scroll than the place needs.
   */
  private questPlace?: number;
  /** Whether the reader has scrolled the opened card, whose place is then theirs alone. */
  private questRead = false;
  private pendingQuestReveal?: HTMLElement;
  private toastTimer?: ReturnType<typeof setTimeout>;
  private heldNotice?: { message: string; kind: ToastKind };
  private hints = new HintFade();
  private lastPosition?: Point;
  private activePoints = new Map<string, Point>();
  private atmosphere?: string;
  private lastSceneKey = '';
  private focusBefore?: HTMLElement;
  /** Set from a window's opening until its first frame, when it takes the keyboard. */
  private focusOwed = false;
  /** What the open satchel says, so that it is drawn again only when that changes. */
  private satchelShown = '';
  /** The tab that stood open beside the world when a talk or a piece of work took its place. */
  private tabWaits?: 'satchel' | keyof typeof Interface.SIDE_PANELS;
  private satchelReturns = false;
  private labelNodes = new Map<string, HTMLElement>();
  private pointed = new PointedName();
  private steps = new NameSteps();
  private active = false;
  private currentState?: GameState;
  private travelPlan?: RoutePlan;
  private activeWalkTarget?: Point;
  private scenePaused = false;
  private sceneControls: HTMLElement;
  private lastNearest: string | null = null;
  /** What is within reach came so on a walk that was chosen; when that walk ended. */
  private passing?: { ended?: number };
  private handover = false;
  /** Whether a walk that was chosen was still on last frame. */
  private walked = false;
  /** What was within reach last frame, whatever the journey's state has done since. */
  private within: string | null = null;
  /** The region it was within reach in. */
  private withinRegion?: string;
  private lastTray = '';
  private trayTargets = new Set<string>();
  private journalCategory: JournalCategory = 'overview';
  private journalFilter: JournalFilter = 'all';
  private journalStatus: StoryStatusFilter = 'all';
  private objectiveExpanded = false;
  /** Where the opened card was set to lead with its steps, until the reader moves it. */
  private questLead = 0;
  private conversationPaused = false;
  /** Whom the traveler is talking with, kept in view while the traveler answers. */
  private conversationPartner?: string;
  private workObserver?: ResizeObserver;
  private workFrame?: number;
  private noticeObserver?: MutationObserver;
  /** The neighbour's speech the work observer watches, refitted as a notice comes and goes. */
  private watchedSpeech?: HTMLElement;
  private watchedStory?: HTMLElement;
  private onClick: (e: MouseEvent) => void;
  private onChange: (e: Event) => void;
  private onInput: (e: Event) => void;
  private onKey: (e: KeyboardEvent) => void;
  private onPointer: () => void;
  private onWorldPress: (e: PointerEvent) => void;
  private onWorldFocus: (e: FocusEvent) => void;
  private heldThroughPress?: HTMLElement;
  private minimap: MinimapControls;
  private messageHistory = new MessageHistory();
  private unreadMessages = 0;
  private storyScrollTimer?: ReturnType<typeof setTimeout>;
  private chatter = new ChatterSchedule((id) => chatterLines(id, this.currentState));
  private heardTracks = new Set<string>();
  private interfaceHintKey = '';
  /** Where the pointer was last seen over the interface, and the next look at what is there. */
  private hoverAt = { x: 0, y: 0 };
  private hoverWatch?: ReturnType<typeof setTimeout>;
  /** The control whose browser tooltip waits while the corner names it. */
  private quietTitle?: HTMLElement;
  private speechUntil = 0;
  /** Lives on the body, like the world-action hint, so it reads above open panels. */
  private interfaceHint = Object.assign(document.createElement('div'), {
    className: 'interface-hint',
    hidden: true,
  });
  private overheadNodes = new Map<string, HTMLElement>();
  private overheadSizes = new WeakMap<
    HTMLElement,
    { width: number; height: number; folded: boolean }[]
  >();
  /** Where each neighbor's remark stood last frame, which other names give way to. */
  private remarkBoxes = new Map<string, LabelBox & { owner: string }>();
  /** Since when a line being read has had a name across its place. */
  private remarkCrossed = new WeakMap<HTMLElement, number>();
  /** How tall each name stands this frame, measured even while its node is still hidden. */
  private nameHeights = new Map<string, number>();
  private remarkLines: readonly { id: string; text: string }[] = [];
  private animalCalls: readonly AnimalCall[] = [];
  private voiced = new Map<string, string[]>();
  private callNodes = new Map<string, HTMLElement>();
  private overhead!: HTMLElement;

  constructor(
    private root: HTMLElement,
    private actions: UIActions,
  ) {
    root.innerHTML = `
      <div class="world-vignette"></div>
      <div id="hud" hidden>
        <header class="topbar"><div class="brand">${logoLockup('hud')}</div>
        <div class="region-title"><span class="location-diamond">${icon('pin')}</span><span>CAPERNAUM<small>Northern shore · Galilee</small></span></div>
        <nav class="toolbar" aria-label="Game menus"><button data-action="journal" title="Travel journal (J)" aria-keyshortcuts="J">${icon('journal')}${pixelIcon('journal')}<span>Journal</span><kbd aria-hidden="true">J</kbd></button><button data-action="inventory" title="Satchel (I)" aria-keyshortcuts="I">${icon('bag')}${pixelIcon('satchel')}<span>Satchel</span><kbd aria-hidden="true">I</kbd></button><button data-action="map" title="Local and journey maps (M)" aria-keyshortcuts="M">${icon('map')}${pixelIcon('map')}<span>Map</span><kbd aria-hidden="true">M</kbd></button><button data-action="emotes" title="Emotes" aria-expanded="false" aria-controls="emote-panel">${icon('person')}${pixelIcon('emotes')}<span>Emotes</span></button><button class="music-tab" data-action="music" title="Music" aria-expanded="false" aria-controls="music-panel">${pixelIcon('music')}<span>Music</span></button><button class="logout-tab" data-action="logout-panel" title="Rest" aria-expanded="false" aria-controls="logout-panel">${pixelIcon('door')}<span>Rest</span></button><span class="toolbar-divider"></span><button class="icon-button" data-action="settings" aria-label="Settings and saves" title="Settings and saves">${icon('settings')}${pixelIcon('settings')}</button></nav></header>
        <aside id="quest-card" class="quest-card" aria-label="Current story"></aside><div class="tray-more quest-more" aria-hidden="true" hidden></div>
        <div class="time-of-day">${icon('sun')}<span>A quiet morning</span></div>
        <div id="world-labels" class="world-labels" aria-label="People and places"></div><div class="gain-drops" aria-hidden="true"></div><div class="overhead-chat" aria-hidden="true"><span class="overhead-line traveler-speech" hidden></span></div><section id="logout-panel" class="emote-panel logout-panel" aria-label="Rest" hidden><h2 class="emote-title">Rest</h2><p class="logout-note">When you have finished for now, rest here. Your journey is saved and you return to the title, ready to continue.</p><button class="logout-button" data-action="logout">Rest for now</button><p class="logout-place"></p></section><section id="music-panel" class="emote-panel music-panel" aria-label="Music" hidden><h2 class="emote-title">Music</h2><div class="music-panel-body"></div></section><section id="emote-panel" class="emote-panel" aria-label="Emotes" hidden><h2 class="emote-title">Emotes</h2><div class="emote-grid">${EMOTES.map((e) => `<button data-action="emote" data-value="${e.id}">${pixelIcon(e.id as PixelIconName)}<span>${esc(e.label)}</span></button>`).join('')}</div></section>
        <div class="traveler-card"><ol class="chat-log" aria-hidden="true" tabindex="-1"></ol><p class="chat-announcer sr-only" role="status" aria-live="polite"></p><div class="traveler-seal">${icon('person')}</div><div class="traveler-details"><span class="eyebrow">THE TRAVELER</span><p class="traveler-line">A willing pair of hands</p><small id="save-indicator">Your journey is saved locally</small><label class="chat-say"><span class="chat-say-name" aria-hidden="true">Traveler:</span><input class="chat-input" type="text" maxlength="80" autocomplete="off" spellcheck="false" enterkeyhint="send" aria-label="Say something aloud" placeholder="Press Enter to chat"></label></div></div>
        <div class="bottom-center"><div class="hud-actions"><section id="action-tray" class="action-tray" aria-label="Nearby practical actions" hidden></section><button id="nearby-action" class="nearby-action" data-action="nearest" hidden></button></div><div class="action-scroll-cue" aria-hidden="true" hidden></div><div class="tray-more" aria-hidden="true" hidden></div><div id="travel-status" class="travel-status" role="status" hidden><span class="travel-guidance" role="region" aria-label="Route guidance" tabindex="-1"></span><small class="route-scroll-cue" aria-hidden="true" hidden></small><button data-action="route-resume" hidden>Resume route</button><button data-action="cancel-navigation">Cancel walk</button></div><div class="control-hints"><span>${icon('mouse')} Click to walk</span><span>${(['KeyW', 'KeyA', 'KeyS', 'KeyD'] as const).map((code) => `<kbd data-key="${code}">${esc(keyCap(code))}</kbd>`).join('')} Move</span><span><span class="pointer-key">Right-drag to look</span><span class="touch-key">Two fingers to look</span></span><span class="chat-filters" role="group" aria-label="Chat lines">${CHAT_FILTERS.map((f) => `<button type="button" class="chat-filter" data-chat-filter="${f.id}" aria-pressed="${f.id === this.chatFilter}">${f.label}</button>`).join('')}</span><button class="messages-button" data-action="messages" aria-label="Recent game messages" aria-describedby="unread-message-description" title="Recent game messages">${icon('scroll')}<span class="message-button-text">Messages</span><span class="message-count" aria-hidden="true" hidden></span><span id="unread-message-description" class="sr-only">No unread game messages</span></button><button data-action="help" aria-label="Show all controls" title="Controls">${icon('help')}</button></div></div>
        <div class="minimap-wrap"><button class="minimap" aria-label="Walk using minimap; press Enter to open local map" title="Click to walk. Enter opens the local map.">${this.mapSvg(false)}</button><button class="minimap-compass" data-action="face-north" aria-label="Face north" title="Face north"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 12L20.5 21L16 18.5L11.5 21Z" fill="#c75337" stroke="#efc578" stroke-width="1"/><path d="M16 28L11.5 21L16 18.5L20.5 21Z" fill="#d3bd83"/><text class="compass-north" x="16" y="10.5" text-anchor="middle" fill="#fff3cd" stroke="#1d1209" stroke-width="1.6" paint-order="stroke" font-size="9" font-weight="700" font-family="Arial, Helvetica, sans-serif">N</text></svg></button><button class="minimap-open" data-action="map" aria-label="Open local map" title="Local map (M)">LOCAL MAP</button><button class="run-orb" data-action="run-toggle" aria-pressed="false" aria-label="Run, energy 100%" title="Run"><span class="run-orb-icon" aria-hidden="true"></span><span class="run-orb-energy" aria-hidden="true">100</span></button><div class="camera-controls" role="group" aria-label="Camera"><button class="camera-disclosure" data-action="camera-toggle" data-world-action aria-label="Show camera controls" aria-expanded="false" aria-controls="camera-command-buttons" hidden>Camera</button><div id="camera-command-buttons" class="camera-command-buttons"><button data-action="rotate-left" aria-label="Rotate camera left" title="Rotate left (Q)">${icon('rotate-left')}</button><button data-action="reset-camera" aria-label="Reset camera" title="Reset camera (R)">${icon('compass')}</button><button data-action="rotate-right" aria-label="Rotate camera right" title="Rotate right">${icon('rotate-right')}</button><span></span><button data-action="zoom-in" aria-label="Zoom in" title="Zoom in">${icon('plus')}</button><button data-action="zoom-out" aria-label="Zoom out" title="Zoom out">${icon('minus')}</button></div></div></div>
      </div>
      <section id="scene-controls" class="scene-controls" aria-labelledby="scene-title" hidden></section><div id="overlay"></div><div id="toast" class="toast" role="status" aria-live="polite" hidden></div>
      <div id="announcer" class="sr-only" aria-live="polite"></div>`;
    this.overlay = root.querySelector('#overlay')!;
    this.sceneControls = root.querySelector('#scene-controls')!;
    this.hud = root.querySelector('#hud')!;
    this.toastNode = root.querySelector('#toast')!;
    this.noticeActions = this.hud.querySelector('.hud-actions')!;
    this.routeGuidance = this.hud.querySelector('.travel-guidance')!;
    this.routeScrollCue = this.hud.querySelector('.route-scroll-cue')!;
    // The hints name the walking keys as this keyboard prints them, once the browser says.
    void learnKeyCaps((navigator as Navigator & { keyboard?: KeyboardLayout }).keyboard).then(
      (changed) => {
        if (!changed || !root.isConnected) return;
        for (const cap of root.querySelectorAll<HTMLElement>('kbd[data-key]')) {
          cap.textContent = keyCap(cap.dataset.key as PlacedKey);
          cap.closest('[aria-keyshortcuts]')?.setAttribute('aria-keyshortcuts', cap.textContent);
        }
      },
    );
    this.shortLandscape = window.matchMedia('(min-width: 480px) and (max-height: 420px)');
    this.touch = window.matchMedia('(pointer: coarse)');
    this.classicFrame = window.matchMedia(
      '(min-width: 1001px) and (min-height: 560px) and (pointer: fine)',
    );
    this.narrowFrame = window.matchMedia(
      '(min-width: 1001px) and (max-width: 1320px) and (min-height: 560px) and (pointer: fine)',
    );
    this.shortPortrait = window.matchMedia(
      '(max-width: 479px) and (max-height: 640px) and (orientation: portrait)',
    );
    this.cameraControls = this.hud.querySelector('.camera-controls')!;
    this.cameraCommands = this.hud.querySelector('.camera-command-buttons')!;
    this.cameraToggle = this.hud.querySelector('.camera-disclosure')!;
    this.shortLandscape.addEventListener('change', this.onNoticeLayout);
    this.classicFrame.addEventListener('change', this.onFrameChange);
    window.addEventListener('resize', this.onMenuResize);
    for (const query of this.layoutQueries) query.addEventListener('change', this.onMenuResize);
    this.sideCovered = [
      ...this.hud.querySelectorAll<HTMLElement>(
        '.quest-card, .minimap-wrap, #nearby-action, #action-tray, #travel-status',
      ),
    ];
    for (const node of [
      ...this.sideCovered,
      this.sceneControls,
      ...this.hud.querySelectorAll('.emote-panel'),
    ])
      this.sideObserver.observe(node);
    this.actionScrollCue = this.hud.querySelector('.action-scroll-cue')!;
    this.actionScrollObserver = new ResizeObserver(this.onActionScroll);
    for (const node of [
      this.noticeActions,
      this.toastNode,
      this.routeGuidance,
      this.hud.querySelector<HTMLElement>('#travel-status')!,
      ...this.noticeActions.children,
    ])
      this.actionScrollObserver.observe(node);
    this.routeGuidance.addEventListener('scroll', this.onRouteScroll, { passive: true });
    root.addEventListener('keydown', this.onRouteKey);
    this.noticeActions.addEventListener('scroll', this.onActionScroll, { passive: true });
    this.hud
      .querySelector('#action-tray')!
      .addEventListener('scroll', this.onTrayScroll, { passive: true });
    this.toastNode.addEventListener('animationend', this.onPausedNoticeLayout);
    this.toastNode.addEventListener('click', this.onNoticeClick);
    this.toastNode.addEventListener('mousedown', this.onNoticePress);
    // The tabs count on their own: the classic frame draws them in the corner below the world
    // while the bar that holds them has no box, and names there stood under their stones. So
    // does the list of what is within reach, which on a phone held sideways grows up out of the
    // column at the foot.
    this.hudReservations = [
      ...this.hud.querySelectorAll<HTMLElement>(
        '.topbar,.toolbar,.quest-card,.minimap-wrap,.minimap-compass,.minimap-open,.run-orb,.emote-panel,.bottom-center,.hud-actions,.traveler-card',
      ),
    ].map((node) => ({
      node,
      lower: node.matches('.bottom-center,.minimap-wrap,.minimap-compass,.run-orb,.emote-panel'),
    }));
    keepPixelLinesCrisp([
      this.overlay,
      this.sceneControls,
      this.toastNode,
      ...this.hud.querySelectorAll(
        '.emote-panel, #nearby-action, .quest-card, .camera-controls, .control-hints',
      ),
    ]);
    this.labels = root.querySelector('#world-labels')!;
    this.overhead = root.querySelector('.overhead-chat')!;
    this.interfaceHint.setAttribute('aria-hidden', 'true');
    const chat = root.querySelector<HTMLInputElement>('.chat-input')!;
    chat.addEventListener('keydown', (event) => {
      // While a word is being composed, as Japanese and Chinese are typed, Enter chooses it and
      // Escape lets it go. Safari reports the Enter that ends one only by the code 229.
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        this.say(chat.value);
        chat.value = '';
      } else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        chat.blur();
        document.querySelector<HTMLElement>('#game-canvas')?.focus({ preventScroll: true });
      }
    });
    // The log mirrors the messages and is hidden from assistive technology, so it never holds
    // the keyboard: out of the tab order, and a press on it hands the keys back to the world, as
    // a press on the world does. Its wheel still scrolls it.
    root
      .querySelector<HTMLElement>('.chat-log')
      ?.addEventListener('focus', () =>
        document.querySelector<HTMLElement>('#game-canvas')?.focus({ preventScroll: true }),
      );
    for (const button of root.querySelectorAll<HTMLButtonElement>('.chat-filter'))
      button.addEventListener('click', () => {
        this.chatFilter = button.dataset.chatFilter as ChatFilter;
        try {
          browserStorage()?.setItem(CHAT_FILTER_KEY, this.chatFilter);
        } catch {
          // A remembered filter is a convenience; the chatbox works without it.
        }
        for (const other of root.querySelectorAll('.chat-filter'))
          other.setAttribute('aria-pressed', String(other === button));
        const log = root.querySelector<HTMLElement>('.chat-log');
        if (log) log.scrollTop = log.scrollHeight;
        this.renderChat();
      });
    // The minimap orbs and compass answer a right-click, or the keyboard's menu key, with their
    // Choose Option menu, as the classic orbs do.
    const look = (['North', 'East', 'South', 'West'] as const).map((direction) => ({
      verb: 'Look ' + direction,
      action: () => this.actions.action('look', direction.toLowerCase()),
    }));
    for (const [selector, options] of [
      ['.run-orb', [{ verb: 'Toggle Run', action: () => this.actions.action('run-toggle') }]],
      [
        '.minimap-open',
        [
          // A click opens the map of this place; the map of the whole journey is its other way in.
          { verb: 'Local Map', action: () => this.actions.action('map') },
          { verb: 'World Map', action: () => this.actions.action('journey-map') },
        ],
      ],
      ['.minimap-compass', look],
    ] as const) {
      const control = root.querySelector<HTMLElement>(selector);
      if (!control) continue;
      control.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        this.optionMenu(control, event.clientX, event.clientY, options, root);
      });
      control.addEventListener('keydown', (event) => {
        if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
        event.preventDefault();
        this.optionMenu(control, 0, 0, options, root);
      });
      // A finger has no right button: held on the orb, it opens the same menu.
      this.holds.push(touchHold(control, (x, y) => this.optionMenu(control, x, y, options, root)));
    }
    document.body.append(this.interfaceHint);
    // The frame's stone and parchment take the pointer, and a right-click anywhere on the
    // game's own face (the story card, a nearby action, an open window) opens no browser menu
    // over it; a typed line, a link out or chosen text keeps the browser's own.
    root.addEventListener('contextmenu', (event) => {
      const target = event.target as Element;
      if (
        this.classicFrame.matches &&
        !target.closest('input, textarea, select, a[href]') &&
        !String(getSelection() ?? '').trim()
      )
        event.preventDefault();
    });
    this.quest = root.querySelector('#quest-card')!;
    this.quest.addEventListener('scroll', this.onQuestScroll, { passive: true });
    this.actionScrollObserver.observe(this.quest);
    // Once the reader scrolls the card, their new place is the one to keep. Enter on a story
    // choice is not a scroll: it is what moves the notices the place is held through.
    for (const type of ['wheel', 'touchstart', 'pointerdown'])
      this.quest.addEventListener(type, () => this.questScrolled(), { passive: true });
    this.quest.addEventListener('keydown', (event) => {
      if (/^(Arrow(Up|Down)|Page(Up|Down)|Home|End|Tab)$/.test(event.key)) this.questScrolled();
    });
    this.renderChat();
    for (const button of this.hud.querySelectorAll<HTMLElement>(
      '[data-action="journal"],[data-action="inventory"],[data-action="map"],[data-action="settings"],[data-action="help"],[data-action="messages"]',
    )) {
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-expanded', 'false');
    }
    this.minimap = new MinimapControls(
      root.querySelector('.minimap-wrap')!,
      (point) => this.actions.walk?.(point),
      () => this.actions.action('map'),
    );
    for (const p of allInteractables) {
      const button = document.createElement('button');
      button.className = `world-label ${p.kind}`;
      button.dataset.action = 'navigate';
      button.dataset.value = p.id;
      button.innerHTML = `<span class="label-symbol">${icon(p.kind === 'person' ? 'marker' : 'pin')}</span><span class="label-name"></span>`;
      nameLabel(button, p);
      this.labels.append(button);
      this.labelNodes.set(p.id, button);
    }
    this.onClick = (e) => {
      if ((e.target as HTMLElement).classList?.contains('panel-backdrop') && this.panel) {
        this.backdropClick(e);
        return;
      }
      const button = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
      if (button?.dataset.action === 'camera-toggle') {
        if (!button.hasAttribute('disabled')) this.toggleCameraDisclosure();
        return;
      }
      if (button?.dataset.action === 'conversation-pause') {
        this.conversationPaused = !this.conversationPaused;
        button.setAttribute('aria-pressed', String(this.conversationPaused));
        button.textContent = this.conversationPaused ? 'Resume motion' : 'Pause motion';
        this.measureWork();
        return;
      }
      if (button && !button.hasAttribute('disabled')) {
        if (button.dataset.confirm && !this.confirmed(button)) return;
        if (button.dataset.action !== 'help') this.noteInteraction();
        this.actions.action(button.dataset.action!, button.dataset.value);
      }
    };
    this.onChange = (e) => {
      const input = e.target as HTMLInputElement;
      if (input.hasAttribute('data-journal-filter')) {
        this.actions.action('journal-filter', input.value);
        return;
      }
      if (input.id === 'import-save' && input.files?.[0]) {
        this.actions.importFile(input.files[0]);
        input.value = '';
      } else if (input.dataset.setting) {
        if (input.type === 'range') this.updateVolumeLevel(input);
        this.actions.setting(
          input.dataset.setting as keyof Settings,
          input.type === 'checkbox' ? input.checked : input.value,
        );
      }
    };
    this.onInput = (e) => {
      const input = e.target;
      if (input instanceof HTMLInputElement && input.type === 'range' && input.dataset.setting) {
        this.updateVolumeLevel(input);
        this.actions.setting(input.dataset.setting as keyof Settings, input.value, true);
      }
    };
    this.onKey = (e) => {
      this.completeReveal();
      if (
        e.key === 'Escape' &&
        !this.panel &&
        this.cameraControls.classList.contains('camera-compact') &&
        this.cameraExpanded &&
        e.target instanceof Node &&
        this.cameraControls.contains(e.target) &&
        !this.cameraControls.inert &&
        !this.root.inert
      ) {
        e.preventDefault();
        this.toggleCameraDisclosure();
        return;
      }
      // The Enter that opened a place or its work, still held down, is one press: it does not
      // go on to answer there, nor press again what is within reach while the window is on its
      // way. In a talk it runs on through the speech, as it always has.
      if (
        e.repeat &&
        e.key === 'Enter' &&
        e.target instanceof HTMLButtonElement &&
        (e.target.closest('#action-tray, #nearby-action, .quest-card') ||
          ((this.panel === 'work' || this.panel === 'context') &&
            this.overlay.contains(e.target) &&
            !this.overlay.querySelector('.conversation-context')))
      ) {
        e.preventDefault();
        return;
      }
      // A side panel opened over a task's panel is the one in front, and closes first.
      const side = this.openSide;
      if (
        e.key === 'Escape' &&
        side &&
        (!this.panel || this.panel === 'work') &&
        !this.root.inert
      ) {
        e.preventDefault();
        this.toggleSide(side, false, true);
        return;
      }
      if (this.reading) {
        this.stepAnswers(e);
        trapFocus(e, this.overlay);
        if (e.key === 'Tab') this.revealReadingFocus();
      } else if (
        (side || this.satchelBeside) &&
        e.key === 'Tab' &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey &&
        !this.root.inert
      )
        this.tabThroughSide(e, side ?? 'satchel');
    };
    this.onPointer = () => this.completeReveal();
    // A neighbor's speech leaves the world in sight and the camera in reach, so a press beside
    // it lands on the world, and the scene takes the keyboard to the world on every press, as
    // it must while walking about. The speech is still the window in use: what held the
    // keyboard there is given it straight back, or Tab would start again from the world and a
    // screen reader be left standing outside the one thing it has been told it may read.
    this.onWorldPress = (e) => {
      const held = document.activeElement;
      this.heldThroughPress =
        this.reading &&
        e.target instanceof Element &&
        e.target.id === 'game-canvas' &&
        held instanceof HTMLElement &&
        this.overlay.contains(held)
          ? held
          : undefined;
    };
    this.onWorldFocus = (e) => {
      const held = this.heldThroughPress;
      this.heldThroughPress = undefined;
      if (
        held?.isConnected &&
        this.reading &&
        e.target instanceof Element &&
        e.target.id === 'game-canvas'
      )
        held.focus({ preventScroll: true });
    };
    // Measuring fits a reading's fold, which resizes the window the reading stands in, and a
    // browser reports a watcher that resizes what it watches as an error on the page
    // ("ResizeObserver loop completed with undelivered notifications"). A resized game window
    // is measured at once: everything the measuring may resize lies inside it, and is told of
    // in the same frame. A reading or a window resized on its own, by larger text or a notice,
    // is measured at the start of the next frame instead.
    this.workObserver = new ResizeObserver((entries) => {
      if (entries.some(({ target }) => target === root)) return this.measureWork();
      this.workFrame ??= requestAnimationFrame(() => {
        this.workFrame = undefined;
        this.measureWork();
      });
    });
    this.workObserver.observe(root);
    this.workObserver.observe(this.overlay);
    this.workObserver.observe(this.sceneControls);
    // A notice shown inside a conversation's window takes room from the speech; when it hides,
    // the speech's own box keeps its fitted height, so the notice itself says it has gone. Its
    // shown state is watched rather than its size: measuring can move the notice, and a size
    // observer would see that as a change of its own.
    this.noticeObserver = new MutationObserver(() =>
      requestAnimationFrame(() => this.measureWork()),
    );
    this.noticeObserver.observe(this.toastNode, { attributes: true, attributeFilter: ['hidden'] });
    // Scrolling the reading, or opening its description, changes what is left below.
    this.sceneControls.addEventListener('scroll', () => this.updateSceneMore(), true);
    for (const type of ['scroll', 'toggle', 'load'])
      this.overlay.addEventListener(type, () => this.updatePanelMore(), true);
    this.sceneControls.addEventListener('toggle', () => this.fitScene(), true);
    // Registered after the page has been fitted to the opened note.
    root.addEventListener('click', this.onNotePressed, true);
    root.addEventListener('toggle', this.onNoteOpened, true);
    // A scene's lines settle into place once it has risen in.
    this.sceneControls.addEventListener('animationend', () => this.fitScene());
    root.addEventListener('click', this.onClick);
    root.addEventListener('change', this.onChange);
    root.addEventListener('input', this.onInput);
    root.addEventListener('pointerdown', this.onPointer);
    document.addEventListener('pointerdown', this.onWorldPress, true);
    document.addEventListener('focusin', this.onWorldFocus);
    root.addEventListener('pointermove', this.onPointed);
    root.addEventListener('pointerover', this.onInterfaceHover);
    root.addEventListener('pointerleave', this.onInterfaceHover);
    window.addEventListener('keydown', this.onKey);
  }
  start(): void {
    this.active = true;
    this.hud.hidden = false;
    this.close();
  }
  /**
   * A journey begun, loaded or imported over one already under way starts its chatbox and its
   * Messages afresh, as a new login does. The lines of the journey it replaced stayed above
   * its own, and a second new journey read "Welcome to Capernaum. (×2)". A tab lit for the old
   * journey's finds goes dark with them.
   */
  clearMessages(): void {
    this.flashTab('journal', false);
    this.flashTab('inventory', false);
    this.messageHistory.clear();
    this.unreadMessages = 0;
    this.updateMessageCount();
    this.renderChat();
  }
  update(state: GameState, trackingRefresh = false): void {
    this.currentState = structuredClone(state);
    // A place may be renamed by what just happened; name the nearby prompt afresh.
    this.lastNearest = null;
    this.travelPlan = routePlan(state);
    if (this.graphicsPaused) this.renderTravelStatus();
    const inScene = isPresenting(state);
    const view = presentationState(state);
    // A scene opens with the frame's side panels put away. One the reader opens during it
    // (the door, a tune) is theirs to close, and no later change of state takes it from them.
    const sceneBegins = inScene && !this.root.classList.contains('scene-mode');
    this.root.classList.toggle('scene-mode', inScene);
    if (sceneBegins) this.closeSidePanels();
    else if (this.musicOpen) this.renderMusic();
    else if (this.logoutOpen) this.renderRest();
    else if (this.satchelBeside) this.inventory(state, true);
    this.renderCameraDisclosure();
    this.placeNotice();
    this.sceneControls.hidden = !inScene || !this.active;
    const sceneKey = inScene ? view.region + ':' + this.sceneCheckpoint(view) : '';
    // Reveal scripture once per scene; later re-renders of the same scene appear at once.
    this.sceneControls.classList.toggle('reveal-done', sceneKey === this.lastSceneKey);
    const newScene = sceneKey !== this.lastSceneKey;
    if (newScene && inScene) this.startReveal();
    this.lastSceneKey = sceneKey;
    this.sceneControls.innerHTML = inScene
      ? view.region === 'storm-account'
        ? stormControls(view, this.scenePaused)
        : view.region === 'nain-account'
          ? nainControls(view, this.scenePaused)
          : view.region === 'roof-account'
            ? roofControls(view, this.scenePaused)
            : sceneControls(view, this.scenePaused)
      : '';
    // A leaf that scrolls whole opens each scene at its first words.
    if (newScene) this.sceneControls.scrollTop = 0;
    this.fitScene();
    const press = this.touch.matches ? 'Tap' : 'Click';
    this.root.querySelector('.control-hints span')!.innerHTML =
      icon(this.touch.matches ? 'hand' : 'mouse') +
      ' ' +
      esc(
        openingGuidance(
          state,
          this.touch.matches,
          document.documentElement.dataset.guidance !== 'explore',
        ) ?? (state.region === 'galilee-water' ? `${press} to steer` : `${press} to walk`),
      );
    this.root.querySelector('.control-hints > span:nth-child(2)')!.lastChild!.textContent =
      state.region === 'galilee-water' ? ' Steer' : ' Move';

    const quest = questView(state);
    if (this.quest.dataset.content !== quest) {
      const active = document.activeElement;
      const restore = active instanceof HTMLElement && this.quest.contains(active);
      const action = restore ? active.dataset.action : undefined;
      const value = restore ? active.dataset.value : undefined;
      const shortcut = restore && active.matches('.village-shortcut');
      const scroll = this.questPlace ?? this.quest.scrollTop;
      this.quest.dataset.content = quest;
      this.quest.innerHTML =
        quest +
        '<button class="objective-toggle text-button" data-action="objective-toggle" aria-expanded="false">Show steps</button>';
      this.renderObjective();
      if (restore) {
        this.holdQuestPlace(scroll);
        const surface = this.quest.firstElementChild;
        requestAnimationFrame(() => {
          if (
            this.quest.firstElementChild !== surface ||
            !this.quest.isConnected ||
            this.hud.hidden ||
            this.hud.inert ||
            this.root.inert ||
            !focusLost()
          )
            return;
          // Story toggles change their value while retaining the same place in the card.
          const inverse = shortcut
            ? this.quest.querySelector<HTMLButtonElement>(
                '[data-action="track-story"]:not(:disabled)',
              )
            : null;
          restoreFocus(this.quest, action, inverse?.dataset.value ?? value);
          const focused = document.activeElement;
          if (
            focused instanceof HTMLElement &&
            this.quest.contains(focused) &&
            !this.pinnedInQuest(focused)
          )
            focused.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
        });
      } else this.questPlace = undefined;
    }
    this.pendingQuestReveal =
      trackingRefresh && this.objectiveExpanded && this.atLarge
        ? (this.quest.querySelector<HTMLElement>('.village-shortcut') ?? undefined)
        : undefined;
    this.root.querySelector('.time-of-day span')!.textContent =
      this.atmosphere ??
      (state.region === 'capernaum'
        ? 'A quiet morning'
        : ['galilean-road', 'roadside-farm', 'nain-gate', 'nain-account'].includes(state.region)
          ? 'Later in the journey'
          : 'Some days later');
    const minimap = this.root.querySelector<HTMLElement>('.minimap')!;
    minimap.innerHTML = this.mapSvg(false, state.position, state);
    const sailing = state.region === 'galilee-water';
    minimap.setAttribute(
      'aria-label',
      sailing
        ? 'Steer using minimap; press Enter to open local map'
        : 'Walk using minimap; press Enter to open local map',
    );
    const minimapTitle = sailing
      ? 'Click to steer. Enter opens the local map.'
      : 'Click to walk. Enter opens the local map.';
    // Under the mouse its tooltip waits for the pointer to leave; the new words wait with it.
    if (minimap.dataset.quietTitle !== undefined) minimap.dataset.quietTitle = minimapTitle;
    else minimap.setAttribute('title', minimapTitle);
    const region = regions[view.region];
    const regionTitle = this.root.querySelector('.region-title')!;
    regionTitle.innerHTML =
      '<span class="location-diamond">' +
      icon('pin') +
      '</span><span>' +
      esc(region.title.toUpperCase()) +
      '<small>' +
      esc(region.subtitle) +
      '</small></span>';
    const finished = trackedChapter(state).complete(state);
    const available = activeInteractables(state);
    this.activePoints = new Map(available.map((p) => [p.id, { x: p.x, z: p.z }]));
    this.labelNodes.forEach((node, id) => {
      const place = available.find((p) => p.id === id);
      if (!place) node.hidden = true;
      // A place renamed by what has happened there, such as the pouch's empty resting place.
      else if (node.dataset.name !== place.name) nameLabel(node, place);
      node.classList.toggle('quest-target', id === markedTarget(state) && !finished);
      node.classList.toggle(
        'remembered',
        state.discoveries.some((place) => place === id),
      );
    });
    this.markMaps(state, finished);
    const announcer = this.root.querySelector('#announcer')!;
    const nextObjective = objective(state);
    if (announcer.textContent !== nextObjective) announcer.textContent = nextObjective;
  }
  /** Map markers share discovery, target and quest-start classes on the radar and local map. */
  private markMaps(state: GameState, finished = trackedChapter(state).complete(state)): void {
    const starts = storyStarts(state);
    for (const marker of this.root.querySelectorAll<SVGElement>('[data-map-place]')) {
      const id = marker.dataset.mapPlace;
      marker.classList.toggle(
        'map-remembered',
        state.discoveries.some((place) => place === id),
      );
      const target = id === markedTarget(state) && !finished;
      marker.classList.toggle('map-target', target);
      marker.classList.toggle('map-quest-start', !target && !!id && starts.has(id));
    }
  }
  private renderCameraDisclosure(): void {
    const compact =
      this.shortPortrait.matches &&
      this.active &&
      !this.panel &&
      !this.root.classList.contains('scene-mode') &&
      !this.worldPaused &&
      !this.graphicsPaused;
    const active = document.activeElement;
    // Keep an existing camera selection available when the viewport becomes compact.
    if (compact && active instanceof Node && this.cameraCommands.contains(active))
      this.cameraExpanded = true;
    // The ordinary layout has no disclosure; retain a live camera focus destination.
    if (
      !compact &&
      active === this.cameraToggle &&
      this.atLarge &&
      !this.worldPaused &&
      !this.graphicsPaused &&
      !this.root.inert
    )
      this.cameraCommands
        .querySelector<HTMLButtonElement>('[data-action="reset-camera"]')
        ?.focus({ preventScroll: true });
    this.cameraControls.classList.toggle('camera-compact', compact);
    this.cameraControls.classList.toggle('camera-expanded', compact && this.cameraExpanded);
    this.cameraToggle.hidden = !compact;
    this.cameraToggle.textContent = this.cameraExpanded ? 'Hide' : 'Camera';
    this.cameraToggle.setAttribute(
      'aria-label',
      this.cameraExpanded ? 'Hide camera controls' : 'Show camera controls',
    );
    this.cameraToggle.setAttribute('aria-expanded', String(compact && this.cameraExpanded));
  }
  private toggleCameraDisclosure(): void {
    if (this.cameraToggle.hidden || this.cameraToggle.disabled || this.cameraControls.inert) return;
    this.cameraExpanded = !this.cameraExpanded;
    if (
      !this.cameraExpanded &&
      document.activeElement instanceof Node &&
      this.cameraCommands.contains(document.activeElement)
    )
      this.cameraToggle.focus({ preventScroll: true });
    this.renderCameraDisclosure();
    this.noteInteraction();
    this.placeNotice(true);
  }
  /** When a chosen route was first seen standing with nobody walking it. */
  private routeLeft?: number;
  private renderTravelStatus(destination?: string): void {
    const travel = this.root.querySelector<HTMLElement>('#travel-status')!;
    const selected =
      (this.currentState &&
        activeInteractables(this.currentState).find((p) => p.id === destination)) ||
      allInteractables.find((p) => p.id === destination);
    const plan = this.travelPlan;
    const walking = !!this.activeWalkTarget && !this.worldPaused && !this.graphicsPaused;
    // A route is chosen a few frames before its walk begins and outlasts it by a few more. Said
    // at once, "Resume route" flashed up at the start of every walk chosen on the map.
    if (this.handover && plan && !(selected && destination === plan.leg)) {
      // A door on the way holds the world while the next place loads. The walk goes on beyond
      // it by itself, so the bar keeps its words rather than saying "Cross when you are ready."
      // And chosen in the middle of another walk, a route is not yet the one being walked: the
      // two were named together, "Continue to the road · Approaching Neri", for a few frames.
      this.routeLeft = undefined;
      return;
    }
    if (!plan || selected || walking || this.worldPaused || this.graphicsPaused)
      this.routeLeft = undefined;
    else {
      this.routeLeft ??= performance.now();
      if (performance.now() - this.routeLeft < ROUTE_LEFT) return;
    }
    const cancel = travel.querySelector<HTMLButtonElement>('[data-action="cancel-navigation"]')!;
    // The control also clears a saved route; on land, with only that route left to cancel, say so.
    const cancelText =
      this.currentState?.region === 'galilee-water'
        ? 'Cancel course'
        : plan && !walking && !selected
          ? 'Cancel route'
          : 'Cancel walk';
    if (cancel.textContent !== cancelText) cancel.textContent = cancelText;
    travel.hidden = !selected && !plan && !walking;
    const currentTravel = selected
      ? 'Approaching ' + approachName(selected.name)
      : walking
        ? this.currentState?.region === 'galilee-water'
          ? 'Steering to chosen point'
          : 'Walking to chosen point'
        : undefined;
    const travelText = plan
      ? plan.target === destination && currentTravel
        ? currentTravel
        : plan.title + ' · ' + (currentTravel ?? plan.message)
      : (currentTravel ?? '');
    const resume = travel.querySelector<HTMLButtonElement>('[data-action="route-resume"]')!;
    resume.hidden = !plan || !!destination;
    // The two answers stand side by side, and afloat both speak of a course.
    const resumeText =
      this.currentState?.region === 'galilee-water' ? 'Resume course' : 'Resume route';
    if (resume.textContent !== resumeText) resume.textContent = resumeText;
    if (resume.dataset.pauseDisabled !== undefined) {
      resume.dataset.pauseDisabled = String(!plan?.available);
      resume.disabled = true;
    } else resume.disabled = !plan?.available;
    // Where it wraps, the dot ends the place's line rather than beginning the next (keepWhole).
    const travelLine = travelText.replaceAll(' · ', '\u00a0· ');
    if (this.routeGuidance.textContent !== travelLine) {
      this.routeGuidance.textContent = travelLine;
      this.routeGuidance.title = travelText;
      this.routeGuidance.scrollTop = 0;
      if (this.routeCueFrame === undefined)
        this.routeCueFrame = requestAnimationFrame(() => {
          this.routeCueFrame = undefined;
          this.updateRouteScrollCue();
        });
    }
  }
  /** The region's animals, drawn on the next frame's minimap. */
  setCreatures(points: readonly Point[]): void {
    this.minimap.setCreatures(points);
  }
  /**
   * A route has been chosen and its walk is about to begin, or it has led somewhere and what is
   * there is about to open. The journey is saved first, which can take a slow device many frames.
   */
  setHandover(handover: boolean): void {
    this.handover = handover;
  }
  /** The people with no marker of their own, drawn on the next frame's minimap. */
  setPeople(points: readonly Point[]): void {
    this.minimap.setPeople(points);
  }
  /** What nearby animals are saying, shown over them on the next frame. */
  setCalls(lines: readonly AnimalCall[]): void {
    this.animalCalls = lines;
  }
  frame(
    position: Point,
    labels: ScreenLabel[],
    heading: number,
    nearest: string | null,
    destination?: string,
    walkTarget?: Point,
    head?: { x: number; y: number; feet?: number },
  ): void {
    this.placeSpeech(head);
    this.activeWalkTarget = this.worldPaused || this.graphicsPaused ? undefined : walkTarget;
    this.renderTravelStatus(destination);
    if (this.lastPosition)
      this.setHintsFaded(
        this.hints.move(
          Math.hypot(position.x - this.lastPosition.x, position.z - this.lastPosition.z),
        ),
      );
    this.lastPosition = { x: position.x, z: position.z };
    const focused = document.activeElement;
    const states = new Map<string, LabelState>();
    for (const [id, node] of this.labelNodes) {
      node.classList.toggle('selected-destination', id === destination);
      const point = this.activePoints.get(id);
      const s: LabelState = {
        kind: node.classList.contains('person') ? 'person' : 'place',
        distance: point ? Math.hypot(point.x - position.x, point.z - position.z) : Infinity,
        nearest: id === nearest,
        target: node.classList.contains('quest-target'),
        selected: id === destination,
        hovered: this.pointed.is(node),
        // A label whose Choose Option menu is open keeps its focus allowance until focus returns.
        focused: node === focused || node.hasAttribute('data-menu-open'),
      };
      states.set(id, s);
      node.classList.toggle('expanded', labelExpanded(s));
    }
    if (this.currentState) this.updateTray({ ...this.currentState, position });
    // The nearby action is settled before the HUD is measured: shown after, it stood over the
    // story card and the names for a frame, measured as it was the frame before.
    const button = this.root.querySelector<HTMLButtonElement>('#nearby-action')!;
    const person = allInteractables.find((p) => p.id === nearest);
    const ownedFocus = document.activeElement === button;
    // On a walk already chosen, what is passed comes and goes too fast to read, and lifts the foot
    // of the page each time; what the walk leads to opens by itself. Neither raises its prompt.
    const walking = !!destination || !!this.activeWalkTarget;
    if (nearest !== this.within) {
      this.within = nearest;
      // Where frames are few, one of them comes within reach and ends the walk together.
      // Through a doorway the walk goes on a moment after the place beyond it is drawn: until
      // then the door just come through is passed as well, not somewhere the traveler stopped.
      const onward =
        this.currentState?.region !== this.withinRegion && !!this.currentState?.connection.route;
      this.passing = nearest && (walking || this.walked || onward) && !ownedFocus ? {} : undefined;
    }
    this.withinRegion = this.currentState?.region;
    this.walked = walking;
    if (this.passing) {
      // Beside the window it opened, the prompt would offer the same thing again.
      if (walking || this.handover || OPENED_BY_WALK.has(this.panel))
        this.passing.ended = undefined;
      else if (performance.now() - (this.passing.ended ??= performance.now()) >= ROUTE_LEFT)
        this.passing = undefined;
    }
    // An explicit available action already serves this object; keep the extra prompt for people.
    button.hidden =
      !person || !!this.passing || (person.kind !== 'person' && this.trayTargets.has(person.id));
    if (
      ownedFocus &&
      button.hidden &&
      this.atLarge &&
      !this.worldPaused &&
      !this.graphicsPaused &&
      !this.hud.inert &&
      !this.root.inert &&
      !document.hidden
    )
      document.querySelector<HTMLElement>('#game-canvas')?.focus({ preventScroll: true });
    if (nearest !== this.lastNearest) {
      this.lastNearest = nearest;
      // Named as the world labels it now: a wall whose handle has gone is the handle's place.
      const name =
        (this.currentState &&
          activeInteractables(this.currentState).find((p) => p.id === nearest)?.name) ??
        person?.name;
      if (person && name) {
        // The key is named as a shortcut, not read as the first word of the action's name.
        // The verb and the name are one run of text, so a narrow button wraps them as a phrase
        // rather than stacking the name in a column of its own beside the verb.
        button.setAttribute('aria-keyshortcuts', keyCap('KeyE'));
        button.innerHTML = `<kbd data-key="KeyE" aria-hidden="true">${esc(keyCap('KeyE'))}</kbd> <span class="nearby-text">${interactionVerb(person.kind, name, person.verb).replace('-', ' ')} <span class="nearby-name ${person.kind === 'person' ? 'is-person' : 'is-object'}">${esc(menuName(name))}</span></span> ${icon('arrow')}`;
      }
    }
    this.fitTray();
    const height = this.root.clientHeight;
    // Notice clearance and world names share the same current HUD measurements.
    const hudBounds = this.hudReservations
      .filter(({ node }) => node.offsetHeight > 0)
      .map(({ node, lower }) => ({ node, lower, rect: node.getBoundingClientRect() }));
    this.setNoticeClearance(height, hudBounds);
    // A notice lifted clear of the foot as it grows, by a route's guidance coming up say, can
    // rise into a side panel hung from the tabs; it is taken in at the panel's foot, as one
    // placed over the panel is, rather than lying across its edge.
    const side = this.reading ? undefined : this.openSidePanel;
    if (
      side &&
      this.toastNode.parentElement === this.root &&
      !this.toastNode.hidden &&
      liesOver(side.getBoundingClientRect(), this.toastNode.getBoundingClientRect())
    )
      this.placeNotice();
    const noticeBounds =
      !this.toastNode.hidden && this.toastNode.offsetHeight > 0
        ? this.toastNode.getBoundingClientRect()
        : undefined;
    this.reserveQuestNoticeSpace(
      hudBounds.find(({ node }) => node === this.quest)?.rect,
      noticeBounds,
      hudBounds.find(({ node }) => node.matches('.bottom-center'))?.rect,
    );
    const arrival = this.root.querySelector<HTMLElement>('.chapter-card');
    const arrivalBounds =
      arrival && getComputedStyle(arrival).visibility !== 'hidden'
        ? arrival.querySelector('.chapter-card-inner')?.getBoundingClientRect()
        : undefined;
    // A satchel open beside the world is a window, not one of the HUD's own pieces, and names
    // keep out from under it as they do from under the other side tabs.
    const satchelBounds = this.satchelBeside
      ? this.overlay.querySelector('.panel')?.getBoundingClientRect()
      : undefined;
    const reserved = [
      ...hudBounds.map(({ rect }) => rect),
      ...(satchelBounds ? [satchelBounds] : []),
      ...(noticeBounds ? [noticeBounds] : []),
      ...(arrivalBounds ? [arrivalBounds] : []),
    ];
    const nearbyPeople = labels.flatMap(({ id, visible }) => {
      const s = states.get(id),
        point = this.activePoints.get(id);
      // Walking companions move between state updates; their saved points can be stale.
      const walkingCompanion =
        (id === 'amos' && this.currentState?.campaign.walk.stage === 'walking') ||
        (id === 'neri' && this.currentState?.road.company.stage === 'walking');
      return this.currentState &&
        !walkingCompanion &&
        visible &&
        s?.kind === 'person' &&
        s.distance <= LABEL_NEAR.person &&
        point
        ? [point]
        : [];
    });
    const fine = !!globalThis.matchMedia?.('(pointer: fine)').matches;
    const now = performance.now();
    const sized = measureLabels(
      labels.map((label) => {
        const s = states.get(label.id),
          point = this.activePoints.get(label.id);
        const personSharesPoint =
          this.labelNodes.get(label.id)?.classList.contains('place') &&
          !!point &&
          nearbyPeople.some((person) => sharesSpot(person, point));
        return {
          ...label,
          priority: s ? labelPlacementPriority(s, !!personSharesPoint) : 0,
          focused: s?.focused ?? false,
          close: CLOSE_WORKS.has(label.id),
          marked: s?.target ?? false,
          held: this.steps.held(label.id, now),
        };
      }),
      this.labelNodes,
    );
    this.nameHeights = new Map(sized.map(({ id, height: tall }) => [id, tall]));
    // A place where a neighbor stands is named beside them rather than across their body.
    const figures = labels.flatMap((label) =>
      label.visible
        ? travelerClearance(label).map((figure) => ({ ...figure, owner: label.id }))
        : [],
    );
    const arrange = () =>
      this.steps.returning(
        sized,
        arrangeLabels(
          sized,
          reserved,
          this.root.clientWidth,
          height,
          // Phones keep their names where they stand: touch markers there must not shuffle.
          fine ? travelerClearance(head) : [],
          fine ? [...this.spokenBounds(), ...this.remarkBoxes.values()] : [],
          fine ? figures : [],
        ),
        now,
      );
    let placed = arrange();
    // Names step clear of a remark under a mouse. A phone's stay put, so there the remark does.
    const still = (id: string) =>
      fine
        ? []
        : nameBoxes(
            placed.filter((label) => label.id !== id),
            sized,
          );
    this.speakOverhead(placed, states, reserved, still);
    // A remark is placed above its own name once the names have settled. One said for the
    // first time this frame has had no say in where the others stand, so they settle again
    // now rather than standing under it for a frame, which a slow device holds long enough to read.
    if (fine && remarksCross(placed, sized, this.remarkBoxes.values())) {
      placed = arrange();
      this.placeRemarks(placed, reserved);
    }
    this.steps.settle(sized, placed, now);
    for (const label of placed) {
      const node = this.labelNodes.get(label.id);
      if (!node) continue;
      node.style.transform = standAt(label);
      node.classList.toggle('label-below', !!label.below);
      node.style.setProperty('--lean', `${label.lean ?? 0}px`);
      node.hidden = !label.visible;
    }
    this.voiceAnimals(nameBoxes(placed, sized), () => [
      ...hudBounds
        .filter(({ node }) => !node.matches('.bottom-center,.hud-actions'))
        .map(({ rect }) => rect),
      ...(satchelBounds ? [satchelBounds] : []),
      ...this.footPieces(),
      ...(noticeBounds ? [noticeBounds] : []),
      ...(arrivalBounds ? [arrivalBounds] : []),
    ]);
    const minimapPlayer = this.root.querySelector<SVGElement>('#minimap-player');
    const bounds = campaignLayout(this.currentState?.region ?? '')?.bounds ?? {
      min: -24,
      max: 24,
    };
    const mapped = mapPoint(position, bounds);
    minimapPlayer?.setAttribute('transform', `translate(${mapped.x},${mapped.y})`);
    this.minimap.update(heading, bounds, position, walkTarget);
  }
  private updateTray(s: GameState): void {
    const body = nearbyActions(s);
    if (body === this.lastTray) return;
    const tray = this.root.querySelector<HTMLElement>('#action-tray')!;
    const focus = tray.contains(document.activeElement);
    const value = (document.activeElement as HTMLElement | null)?.dataset.value;
    this.lastTray = body;
    tray.innerHTML = body;
    tray.hidden = !body;
    this.trayTargets = new Set(
      [...tray.querySelectorAll<HTMLButtonElement>('button[data-target]:not(:disabled)')].map(
        (button) => button.dataset.target!,
      ),
    );
    if (focus) {
      const replacement =
        [...tray.querySelectorAll<HTMLButtonElement>('button:not([disabled])')].find(
          (b) => b.dataset.value === value,
        ) ?? tray.querySelector<HTMLButtonElement>('button:not([disabled])');
      const nearby = this.root.querySelector<HTMLButtonElement>('#nearby-action')!;
      (
        replacement ??
        (nearby.hidden ? document.querySelector<HTMLElement>('#game-canvas') : nearby)
      )?.focus();
    }
    // A longer list in a frame already at its height changes no box the observer watches.
    this.updateTrayMore();
  }
  saveStatus(text: string): void {
    this.root.querySelector('#save-indicator')!.textContent = text;
  }
  private updateVolumeLevel(input: HTMLInputElement): void {
    const output = input.closest('.audio-control')?.querySelector('output');
    if (!output) return;
    const level = volumePercent(input.valueAsNumber);
    output.value = level;
    input.setAttribute('aria-valuetext', level);
    input.style.setProperty('--level', input.value);
  }
  /**
   * Show a journal ribbon. `kind` picks its icon and accent; when omitted it is inferred from
   * the text (warnings, saves, memories, items, places, otherwise story).
   */
  private readonly outcomes: string[] = [];
  /**
   * What an answer has led to. In a neighbor's window it waits for the reply it belongs with:
   * the journey is saved between the two, and the notice stood for that time under the words
   * already answered, moving them, before the window was drawn again around the next.
   */
  outcome(message: string): void {
    if (this.actionPending && this.panel === 'context') this.outcomes.push(message);
    else this.toast(message);
  }
  toast(message: string, kind: ToastKind = toastKind(message)): void {
    this.messageHistory.add(message, kind);
    this.renderChat();
    // New memories flash their tab until it is opened, as tutorial tabs do; `gains` does the same
    // for the satchel, as a notice marked with a bag may be of something set down.
    if (kind === 'memory' && this.panel !== 'journal') this.flashTab('journal', true);
    this.unreadMessages = Math.min(40, this.unreadMessages + 1);
    this.updateMessageCount();
    clearTimeout(this.toastTimer);
    this.renderNotice(message, kind);
    if (this.toastNode.dataset.held === 'true') return;
    this.toastTimer = setTimeout(this.noticeRead, noticeTime(message));
  }
  /** A notice has had its time: it leaves, or gives way to the one held up behind it. */
  private readonly noticeRead = () => {
    if (this.heldNotice) this.renderNotice(this.heldNotice.message, this.heldNotice.kind);
    else {
      this.hideNotice();
      this.clearQuestNoticeSpace();
    }
  };
  /**
   * On the way to another place, what was said about the last one stays behind: “Follow the path
   * to go on together” stood on the far side of the doorway it spoke of. A warning, or word of a
   * save, is about the journey and goes along.
   */
  leaveNotice(): void {
    const toast = this.toastNode;
    if (toast.hidden || toast.dataset.held === 'true') return;
    if (toast.dataset.kind === 'warning' || toast.dataset.kind === 'save') return;
    clearTimeout(this.toastTimer);
    this.noticeRead();
  }
  /**
   * In a window a notice takes a row of the reading for as long as it stays, a third of the
   * page on a phone held sideways. A tap or click there puts it away at once; its words are
   * still in the chat's messages. One held up for a condition still unresolved stays, and the
   * line written on the classic frame's chatbox lets every press through to the page.
   */
  private readonly onNoticeClick = () => {
    if (!this.noticeLeavesAtATap()) return;
    clearTimeout(this.toastTimer);
    this.noticeRead();
  };
  /** The press that puts a notice away leaves the keyboard's place in the window alone. */
  private readonly onNoticePress = (e: MouseEvent) => {
    if (this.noticeLeavesAtATap()) e.preventDefault();
  };
  private noticeLeavesAtATap(): boolean {
    const toast = this.toastNode;
    return (
      !toast.hidden &&
      toast.dataset.held !== 'true' &&
      !!toast.parentElement?.matches('.panel, .emote-panel')
    );
  }
  /**
   * Examine reads in the chatbox alone where the classic frame shows one, as it does in the
   * classic game; elsewhere the chat is folded away, so it pops up as a notice.
   */
  examine(message: string): void {
    if (!this.classicFrame.matches) return this.toast(message, 'story');
    this.messageHistory.add(message, 'story');
    this.renderChat();
    // The drawn chat is hidden from assistive technology, so its line is read out here.
    const announcer = this.root.querySelector<HTMLElement>('.chat-announcer')!;
    announcer.textContent = '';
    requestAnimationFrame(() => (announcer.textContent = message));
  }
  /** Keep an unresolved system condition explained; ordinary feedback can still appear. */
  holdNotice(message?: string, kind: ToastKind = 'warning'): void {
    this.heldNotice = message ? { message, kind } : undefined;
    if (message) this.toast(message, kind);
    else if (this.toastNode.dataset.held === 'true') {
      this.hideNotice();
      this.clearQuestNoticeSpace();
    }
  }
  /**
   * What a notice must not cover in the page it stands under: the button that was just pressed,
   * or the focused one while it is in sight. Safari leaves a pressed button unfocused, so the
   * press itself is remembered. A reader who has scrolled on from either is left where they are.
   */
  private keptUnderNotice(): Element | null {
    const press = this.lastPress;
    if (press?.control.isConnected && performance.now() - press.at < 1000) return press.control;
    const active = document.activeElement;
    const page = active?.closest('.panel > .panel-body');
    if (!active || !page) return null;
    const own = active.getBoundingClientRect();
    const seen = page.getBoundingClientRect();
    return own.bottom > seen.top && own.top < seen.bottom ? active : null;
  }
  private renderNotice(message: string, kind: ToastKind): void {
    const toast = this.toastNode;
    const kept = this.keptUnderNotice();
    const held = this.heldNotice?.message === message && this.heldNotice.kind === kind;
    toast.dataset.held = String(held);
    toast.dataset.kind = kind;
    toast.innerHTML = `<span class="toast-icon">${icon(TOAST_ICONS[kind])}</span><span class="toast-text">${keepWhole(esc(message))}</span>`;
    // Restart the ribbon animation when one notice replaces another, weighed afresh for where
    // it stands.
    this.root.classList.remove('notice-in-bar');
    toast.hidden = true;
    void toast.offsetWidth;
    // Reading menus retain their full space; returning to the world reveals the condition.
    toast.hidden = held && this.reading;
    if (!toast.hidden) takeNoticeRoom(this.overlay.querySelector<HTMLElement>('.notice-room'));
    this.placeNotice(true);
    if (!toast.hidden) this.refitSpeech();
    if (!toast.hidden) this.revealReadingFocus(kept);
    if (toast.parentElement === this.noticeActions) this.noticeActions.scrollTop = 0;
  }
  /**
   * Puts the notice away. One standing in a window took its room from the page above the
   * footer; a page scrolled to its foot keeps that room as blank rather than sliding down
   * under the pointer. A neighbour's speech is refitted to its window instead. A window that
   * had grown for the notice keeps its height.
   *
   * On a sideways phone the short list of nearby actions is taller while a notice stands in it
   * and gives that room back from its top when the notice leaves. The action the reader had
   * scrolled to stays whole through that change, rather than being left cut off at an edge.
   * It is found and kept here, in the one step: a finger that moves the list in the same
   * frame is moving it afterwards, and is not pulled back to where it was.
   */
  private hideNotice(): void {
    const toast = this.toastNode;
    const panel = toast.hidden ? null : toast.parentElement;
    const body = panel?.matches('.panel:not(.conversation-context)')
      ? panel.querySelector<HTMLElement>(':scope > .panel-body')
      : null;
    const top = body?.scrollTop ?? 0;
    const window = panel?.matches('.panel') ? panel : null;
    const height = window?.offsetHeight ?? 0;
    const actions =
      panel === this.noticeActions && this.shortLandscape.matches ? this.noticeActions : null;
    const kept = actions ? this.wholeActionIn(actions) : undefined;
    toast.hidden = true;
    if (window) keepNoticeRoom(window, height);
    this.refitSpeech();
    if (body) restAtFoot(body, top, () => this.updatePanelMore());
    if (!actions) return;
    if (kept) {
      const frame = actions.getBoundingClientRect(),
        rect = kept.getBoundingClientRect();
      if (rect.height > 0 && rect.height <= frame.height) {
        if (rect.top < frame.top - 0.5) actions.scrollTop += rect.top - frame.top;
        else if (rect.bottom > frame.bottom + 0.5) actions.scrollTop += rect.bottom - frame.bottom;
      }
    }
    this.updateActionScrollCue();
  }
  /**
   * A neighbor's speech stops on a whole line above a notice, or takes back its room, in the same
   * frame as the notice comes or goes; left to the next, the window changed height twice.
   */
  private refitSpeech(): void {
    if (this.toastNode.parentElement?.matches('.conversation-context')) this.measureWork();
  }
  private revealReadingFocus(active = document.activeElement): void {
    if (
      active instanceof HTMLElement &&
      this.overlay.contains(active) &&
      active.closest('.panel > .panel-body')
    ) {
      const control = active.closest<HTMLElement>('.audio-control,.import-button') ?? active;
      control.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    }
  }
  private placeNotice(refresh = false): void {
    const side = this.reading ? undefined : this.openSidePanel;
    // A notice a side panel has taken in stays at its foot while both stand.
    if (side && this.toastNode.parentElement === side && !this.toastNode.hidden) return;
    this.placeNoticeAtHome(refresh);
    // A side panel keeps a notice it lies over at its own foot, as a window does: on a phone
    // held wide the panel covers the column a notice stands in, and the answer to a gesture
    // ("Your hands are full.") came up underneath the gestures.
    // In a scene too: its notices stand under the top bar, where an upright phone hangs the
    // panel, and the answer to a gesture lay across the gestures' heading.
    if (
      side &&
      !this.toastNode.hidden &&
      liesOver(side.getBoundingClientRect(), this.toastNode.getBoundingClientRect())
    ) {
      side.append(this.toastNode);
      this.updateActionScrollCue();
      this.clearQuestNoticeSpace();
    }
  }
  private placeNoticeAtHome(refresh: boolean): void {
    // A window keeps its notices above its footer. The satchel docked as a desktop side tab is
    // no window over the world, and in its fixed frame a notice hid the item's Examine pane.
    const docked = this.panel === 'inventory' && this.classicFrame.matches;
    const footer =
      this.panel && !docked
        ? this.overlay.querySelector<HTMLElement>('.panel > .panel-footer')
        : null;
    // Short landscapes have a dedicated action column; let its tray make room for feedback.
    const parent =
      footer?.parentElement ??
      (this.shortLandscape.matches &&
      this.active &&
      !this.panel &&
      !this.root.classList.contains('scene-mode')
        ? this.noticeActions
        : this.root);
    const moved = this.toastNode.parentElement !== parent;
    if (moved) {
      parent.insertBefore(this.toastNode, footer);
      if (parent === this.noticeActions && !this.toastNode.hidden) parent.scrollTop = 0;
    }
    if (footer && (moved || refresh)) spareBar(parent, this.toastNode);
    if (moved || refresh) this.updateActionScrollCue();
    if (
      (moved || refresh) &&
      parent === this.root &&
      this.active &&
      this.atLarge &&
      !this.root.classList.contains('scene-mode')
    ) {
      this.setNoticeClearance(
        this.root.clientHeight,
        this.hudReservations
          .filter(({ node, lower }) => lower && node.offsetHeight > 0)
          .map(({ node, lower }) => ({ node, lower, rect: node.getBoundingClientRect() })),
      );
    }
    if (
      parent !== this.root ||
      !this.active ||
      (!this.atLarge && !this.storyDialogue()) ||
      this.shortLandscape.matches ||
      this.root.classList.contains('scene-mode')
    )
      this.clearQuestNoticeSpace();
    else if (this.graphicsPaused) {
      // Context loss stops world frames; DOM events still keep held feedback clear.
      const foot = this.hud.querySelector<HTMLElement>('.bottom-center');
      this.reserveQuestNoticeSpace(
        this.quest.offsetHeight > 0 ? this.quest.getBoundingClientRect() : undefined,
        !this.toastNode.hidden && this.toastNode.offsetHeight > 0
          ? this.toastNode.getBoundingClientRect()
          : undefined,
        foot && foot.offsetHeight > 0 ? foot.getBoundingClientRect() : undefined,
      );
    }
  }
  private clearQuestNoticeSpace(): void {
    const place = this.questPlace ?? this.quest.scrollTop;
    this.root.style.removeProperty('--quest-notice-max-height');
    this.holdQuestPlace(place);
    this.pendingQuestReveal = undefined;
  }
  private questScrolled(): void {
    this.questPlace = undefined;
    this.questRead = true;
  }
  /**
   * A walk's line shortens the opened card, and the step being followed could fall just past its
   * new edge. Unless the reader has chosen a place, the card moves as far as shows that step,
   * and goes back when it has its room again.
   */
  private keepStepInSight(place: number): void {
    const card = this.quest;
    const step = card.querySelector<HTMLElement>('.quest-steps .current');
    if (!this.objectiveExpanded || this.questRead || !step?.offsetHeight) return;
    const links = card.querySelector<HTMLElement>('.objective-toggle');
    const top = card.getBoundingClientRect().top + card.clientTop + 6;
    const fold = links?.offsetHeight
      ? links.getBoundingClientRect().top
      : top + card.clientHeight - 12;
    const box = step.getBoundingClientRect();
    if (box.bottom <= fold) return;
    card.scrollTop += Math.min(box.bottom - fold, box.top - top);
    this.questPlace = place;
  }
  /** Scrolls the card to the reader's place, holding it while the card has too little room. */
  private holdQuestPlace(place: number): void {
    this.quest.scrollTop = place;
    this.questPlace = Math.abs(this.quest.scrollTop - place) > 1 ? place : undefined;
  }
  /**
   * What is within reach keeps below the story card. A closed card is short by design and
   * keeps its lines; on a phone a long objective left it tall, and a full tray rose over its
   * last row. The tray takes the room left beneath the card and scrolls, as it already does
   * past its own cap. A card that a notice has squeezed is measured at the height it goes back
   * to, or the tray would take the room it gave up, hold the notice high and leave the card a
   * sliver. An opened card and the tray share the room they both want: with the tray at its
   * whole height, Show steps on a window of middling size left the title and nothing under it.
   */
  private fitTray(): void {
    const tray = this.root.querySelector<HTMLElement>('#action-tray');
    if (!tray) return;
    let room = '';
    if (!tray.hidden && tray.offsetHeight > 0 && this.quest.offsetHeight > 0) {
      const card = this.quest.getBoundingClientRect(),
        rect = tray.getBoundingClientRect();
      const squeezed = this.root.style.getPropertyValue('--quest-notice-max-height') !== '';
      const whole = this.quest.scrollHeight + this.quest.offsetHeight - this.quest.clientHeight;
      // The card stops 12px above the column, and the tray's own room ends 8px below its card.
      const opened = this.quest.classList.contains('objective-expanded');
      const bottom = opened
        ? card.top + Math.min(whole, (rect.bottom - card.top) * OPENED_SHARE) + 4
        : squeezed
          ? Math.max(card.bottom, card.top + Math.min(whole, this.root.clientHeight / 2))
          : card.bottom;
      if (card.left < rect.right && card.right > rect.left && bottom < rect.bottom)
        room = Math.max(64, Math.floor(rect.bottom - bottom - 8)) + 'px';
    }
    if (tray.style.getPropertyValue('--tray-room') !== room) {
      if (room) tray.style.setProperty('--tray-room', room);
      else tray.style.removeProperty('--tray-room');
    }
  }
  private reserveQuestNoticeSpace(quest?: DOMRect, notice?: DOMRect, foot?: DOMRect): void {
    const chosen = this.pendingQuestReveal;
    this.pendingQuestReveal = undefined;
    const shown =
      this.active &&
      !this.hud.hidden &&
      !this.shortLandscape.matches &&
      !this.root.classList.contains('scene-mode');
    const open = shown && this.atLarge && !this.hud.inert && !this.root.inert;
    // A story's own dialogue box leaves the card in sight above it, with the notice standing
    // between them: on a phone the notice lay over the card's foot, "Choose a story" and "Show
    // steps" under it. The card gives way to both, as it does to the foot column.
    const dialogue = shown && !open ? this.storyDialogue() : null;
    const story =
      dialogue && dialogue.offsetHeight > 0 ? dialogue.getBoundingClientRect() : undefined;
    const floating =
      (open || !!story) && this.toastNode.parentElement === this.root && !this.toastNode.hidden;
    // Only what stands below the card's top can crowd it; the classic frame's notices sit
    // above. Beside a floating notice, the column at the foot counts: on a phone, a story's
    // opened steps above what is within reach, a nearby action and a walk's status met it, and
    // its corner was covered. The card gives way and scrolls, as it does for a notice.
    // The foot column is counted only where an opened card's whole height would run into it:
    // measured from its content, so a card it has capped does not let go and grow back. A
    // closed card is short by design, and clips its own lines where it must.
    const whole = this.quest.scrollHeight + this.quest.offsetHeight - this.quest.clientHeight;
    const reaches =
      !!quest &&
      !!foot &&
      this.quest.classList.contains('objective-expanded') &&
      quest.top + whole > foot.top;
    const below = [floating ? notice : undefined, open && reaches ? foot : undefined, story].filter(
      (rect): rect is DOMRect =>
        !!rect &&
        !!quest &&
        rect.height > 0 &&
        rect.top > quest.top &&
        quest.left < rect.right &&
        quest.right > rect.left,
    );
    const space =
      quest && below.length
        ? Math.max(0, Math.floor(Math.min(...below.map((rect) => rect.top)) - quest.top - 12)) +
          'px'
        : '';
    const changed = this.root.style.getPropertyValue('--quest-notice-max-height') !== space;
    if (changed) {
      const place = this.questPlace ?? this.quest.scrollTop;
      if (space) this.root.style.setProperty('--quest-notice-max-height', space);
      else this.root.style.removeProperty('--quest-notice-max-height');
      this.holdQuestPlace(place);
      const walk = this.root.querySelector<HTMLElement>('#travel-status');
      if (space && reaches && walk && !walk.hidden) this.keepStepInSight(place);
    }
    if (!open) return;
    const active = document.activeElement;
    const reveal =
      chosen?.isConnected && this.quest.contains(chosen) && (focusLost() || active === chosen)
        ? chosen
        : changed && active instanceof HTMLElement && this.quest.contains(active)
          ? active
          : undefined;
    if (reveal && !this.pinnedInQuest(reveal))
      reveal.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  }
  /** A story's own dialogue box, held low over the world wherever the classic frame is not. */
  private storyDialogue(): HTMLElement | null {
    return !this.classicFrame.matches &&
      this.overlay.matches('.dialogue-overlay:not(.conversation-overlay)')
      ? this.overlay.querySelector<HTMLElement>('.dialogue-box')
      : null;
  }
  private setNoticeClearance(
    height: number,
    bounds: { lower: boolean; rect: DOMRect; node?: HTMLElement }[],
  ): void {
    // A notice stands above an open story's dialogue box, as it does above the lower HUD,
    // rather than over the story's title and words.
    const story = this.storyDialogue()?.getBoundingClientRect();
    // Only what stands under the notice can crowd it: on a short window the minimap's cluster
    // reaches below the middle at the side, and lifted a centred notice into the top bar.
    const notice =
      !this.toastNode.hidden && this.toastNode.offsetWidth > 0
        ? this.toastNode.getBoundingClientRect()
        : undefined;
    // A side panel hung from the tabs at the head of the screen can reach past the middle, and
    // in a low window all but to the foot; it is no part of the foot, and lifted a notice onto
    // the tabs themselves.
    const hung = (node: HTMLElement | undefined, rect: DOMRect) =>
      !!node?.matches('.emote-panel') && rect.top < height / 3;
    const lower = [
      ...bounds,
      ...(story ? [{ lower: true, rect: story, node: undefined }] : []),
    ].filter(
      ({ lower, rect, node }) =>
        lower &&
        rect.height > 0 &&
        rect.bottom > height / 2 &&
        !hung(node, rect) &&
        (!notice || (rect.left < notice.right && rect.right > notice.left)),
    );
    if (lower.length)
      this.root.style.setProperty(
        '--notice-bottom',
        height - Math.min(...lower.map(({ rect }) => rect.top)) + 12 + 'px',
      ); // On a window held wide a story's dialogue can stand so near the top bar that the notice
    // above it lay across the menus. It stands in the bar instead, over the game's name and
    // beside the menus, and stays there while it lasts rather than hopping as pages change.
    const bar = story && notice ? this.root.querySelector<HTMLElement>('.topbar') : null;
    const menus = bar?.querySelector<HTMLElement>('.toolbar');
    let inBar = false;
    if (story && notice && bar && menus && bar.offsetHeight > 0 && menus.offsetWidth > 0) {
      const room = Math.floor(menus.getBoundingClientRect().left - 16);
      inBar =
        room >= 200 &&
        (this.root.classList.contains('notice-in-bar') ||
          story.top - 12 - notice.height < bar.getBoundingClientRect().bottom + 4);
      if (inBar) this.root.style.setProperty('--bar-notice-width', room + 'px');
    }
    this.root.classList.toggle('notice-in-bar', inBar);
    this.layScroll();
  }
  /**
   * On a phone held upright the list of what is within reach scrolls inside its own frame, with
   * no scrollbar in sight, so a row cut at its foot looked like a fault. The frame says there is
   * more; held sideways the whole column scrolls, and its own cue below says so.
   */
  private updateTrayMore(): void {
    const tray = this.hud.querySelector<HTMLElement>('#action-tray')!;
    const cue = this.hud.querySelector<HTMLElement>('.bottom-center > .tray-more')!;
    const scrolls = !this.shortLandscape.matches && tray.offsetHeight > 0;
    const above = scrolls && tray.scrollTop > 1;
    const below = scrolls && moreBelow(tray);
    this.wearCue(cue, tray, above, below);
  }
  /**
   * The opened story card where it is taller than its room. Its foot stays pinned, so the title
   * and the steps read from the top with Hide steps in sight, and the frame says there is more.
   */
  private updateQuestMore(): void {
    const cue = this.hud.querySelector<HTMLElement>('.quest-more')!;
    const card = this.quest;
    shadeEdges(card);
    const open = this.objectiveExpanded && card.offsetHeight > 0;
    const above = open && card.scrollTop > 1;
    const below = open && card.scrollTop + card.clientHeight < card.scrollHeight - 2;
    this.wearCue(cue, card, above, below);
    // The stone behind its pinned links, which begins a little below their own boxes, cut the
    // last step in sight through its letters. Scrolled, the steps pass behind it as they will.
    const links = card.querySelector<HTMLElement>('.objective-toggle');
    const resting = Math.abs(card.scrollTop - this.questLead) <= 1 || !above;
    // A closed card gives way to a notice or a story's dialogue box with nothing pinned: its own
    // foot cut through its objective, or left a strip of the button.
    const squeezed =
      !this.objectiveExpanded &&
      card.offsetHeight > 0 &&
      card.scrollTop <= 1 &&
      card.scrollHeight > card.clientHeight + 2;
    const fold =
      links && below && resting
        ? links.getBoundingClientRect().top + 6
        : squeezed
          ? card.getBoundingClientRect().top + card.clientTop + card.clientHeight
          : Infinity;
    hideCutLine(
      [...card.querySelectorAll<HTMLElement>('.current-objective, .quest-steps li')],
      fold,
    );
    // "Follow the path" was cut through its letters too, or showed a thread of its edge below.
    hidePastFold([...card.querySelectorAll<HTMLElement>('.secondary-button')], fold);
    // Its links are taller than their words, which alone are seen.
    hideCutLine(
      [...card.querySelectorAll<HTMLElement>('.objective-toggle, .quest-story-selector')],
      squeezed ? fold : Infinity,
    );
  }
  /** Sets a cue on the foot of the frame it speaks for, by the right corner, or puts it away. */
  private wearCue(cue: HTMLElement, frame: HTMLElement, above: boolean, below: boolean): void {
    cue.hidden = !above && !below;
    if (cue.hidden) return;
    const text = above && below ? 'More ↑ ↓' : above ? 'More above ↑' : 'More below ↓';
    if (cue.textContent !== text) cue.textContent = text;
    // A frame's offsets leave out the transform that centers it: beside a dialogue in a window
    // 960px wide, "More below" stood off the screen.
    const moved = new DOMMatrixReadOnly(getComputedStyle(frame).transform);
    cue.style.left = frame.offsetLeft + frame.offsetWidth + moved.m41 + 'px';
    cue.style.top = frame.offsetTop + frame.offsetHeight + moved.m42 + 'px';
  }
  /**
   * The arrow keys go from answer to answer in a conversation, as they do down a menu. Where the
   * speech runs past its window they are left to scroll it.
   */
  private stepAnswers(e: KeyboardEvent): void {
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || !(e.target instanceof Element)) return;
    const list = e.target.closest('.dialogue-choices,.context-actions');
    const answers = [...(list?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])];
    if (answers.length < 2) return;
    const next = stepLine(answers, e.key, mouseLed);
    if (!next) return;
    for (let box = list; box && box !== this.overlay; box = box.parentElement)
      if (
        box.scrollHeight > box.clientHeight + 1 &&
        /auto|scroll/.test(getComputedStyle(box).overflowY)
      )
        return;
    e.preventDefault();
    next.focus({ preventScroll: true });
  }
  private updateActionScrollCue(): void {
    this.updateTrayMore();
    this.updateQuestMore();
    const actions = this.noticeActions;
    const enabled =
      this.shortLandscape.matches &&
      this.active &&
      !this.panel &&
      !this.root.classList.contains('scene-mode');
    // A notice can scroll its own text, but its frame must fit the action scrollport.
    const style = enabled && actions.clientHeight > 0 ? getComputedStyle(actions) : null;
    const noticeHeight = style
      ? Math.floor(
          actions.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom),
        )
      : 0;
    const noticeSpace = noticeHeight > 0 ? `${noticeHeight}px` : '';
    if (actions.style.getPropertyValue('--hud-action-notice-height') !== noticeSpace) {
      if (noticeSpace) actions.style.setProperty('--hud-action-notice-height', noticeSpace);
      else actions.style.removeProperty('--hud-action-notice-height');
    }
    this.wholeAction = enabled ? this.wholeActionIn(actions) : undefined;
    const over = enabled && !this.fitsUncued(actions);
    const above = over && actions.scrollTop > 1;
    const below = over && actions.scrollTop + actions.clientHeight < actions.scrollHeight - 1;
    this.actionScrollCue.hidden = !above && !below;
    const more = [above && 'above', below && 'below'].filter(Boolean).join(' ');
    if ((actions.dataset.more ?? '') !== more) actions.dataset.more = more;
    const text = above && below ? 'More ↑ ↓' : above ? 'More above ↑' : 'More below ↓';
    if (this.actionScrollCue.textContent !== text) this.actionScrollCue.textContent = text;
  }
  /**
   * Whether the short list would hold everything were its cue put away. The cue takes a few
   * pixels of its own from the list: raised by a passing notice, it kept the action beneath cut
   * by those same pixels, and so kept itself up, with nothing below but the tray's edge.
   */
  private fitsUncued(actions: HTMLElement): boolean {
    const cue = this.actionScrollCue;
    const over = () => actions.scrollHeight - actions.clientHeight;
    if (cue.hidden || over() <= 1 || over() > cue.offsetHeight) return false;
    const top = actions.scrollTop;
    cue.hidden = true;
    const fits = over() <= 1;
    cue.hidden = false;
    if (!fits && actions.scrollTop !== top) actions.scrollTop = top;
    return fits;
  }
  /**
   * The nearby action the reader has scrolled to on a sideways phone: the one last seen whole
   * in the short list while it still is, or else the first that is whole now.
   */
  private wholeActionIn(actions: HTMLElement): HTMLElement | undefined {
    const frame = actions.getBoundingClientRect();
    const whole = (button: HTMLElement) => {
      const rect = button.getBoundingClientRect();
      return rect.height > 0 && rect.top >= frame.top - 0.5 && rect.bottom <= frame.bottom + 0.5;
    };
    const kept = this.wholeAction?.isConnected ? this.wholeAction : undefined;
    return kept && whole(kept)
      ? kept
      : [...actions.querySelectorAll<HTMLElement>('#action-tray button')].find(whole);
  }
  private readonly onListScroll = () => this.updateListMore();
  /**
   * The map's destinations stop on a whole entry, and with no scrollbar in sight (a touch screen,
   * or a Mac that hides one until it is used) the cut read as the list's end: of eighteen places
   * by the cove, four showed, and nothing said the rest were there. The list says so at its foot.
   */
  private updateListMore(): void {
    const list = this.overlay.querySelector<HTMLElement>('.map-destinations');
    const cue = list?.parentElement?.querySelector<HTMLElement>(':scope > .list-more');
    if (!list || !cue) return;
    const above = list.scrollTop > 1;
    const below = moreBelow(list);
    cue.hidden = !above && !below;
    const text = above && below ? 'More ↑ ↓' : above ? 'More above ↑' : 'More below ↓';
    if (cue.textContent !== text) cue.textContent = text;
  }
  private updateRouteScrollCue(): void {
    const guidance = this.routeGuidance;
    const overflow = guidance.clientHeight > 0 && guidance.scrollHeight > guidance.clientHeight + 1;
    guidance.tabIndex = overflow ? 0 : -1;
    this.routeScrollCue.hidden = !overflow;
    const above = guidance.scrollTop > 1;
    const below = guidance.scrollTop + guidance.clientHeight < guidance.scrollHeight - 1;
    const text = above && below ? 'More ↑ ↓' : above ? 'More above ↑' : 'More below ↓';
    if (this.routeScrollCue.textContent !== text) this.routeScrollCue.textContent = text;
  }
  /** A small Choose Option menu for a satchel item; it closes on choice, Escape or elsewhere. */
  private itemMenu(button: HTMLElement, x: number, y: number, onExamine: () => void): void {
    this.optionMenu(button, x, y, [
      {
        verb: 'Examine',
        // Under the mouse the item's name waits in its dataset while its tooltip is held.
        item: button.getAttribute('title') ?? button.dataset.quietTitle ?? '',
        action: onExamine,
      },
    ]);
  }
  /** The classic Choose Option menu for interface controls, ending with Cancel. */
  private optionMenu(
    button: HTMLElement,
    x: number,
    y: number,
    options: readonly { verb: string; item?: string; action: () => void }[],
    host: HTMLElement = this.overlay,
  ): void {
    // A menu opened from the keyboard has no pointer position; open it at the control instead.
    const pointer = x !== 0 || y !== 0;
    if (!pointer) {
      const rect = button.getBoundingClientRect();
      x = rect.left + rect.width / 2;
      y = rect.top + rect.height / 2;
    }
    document.querySelector('.item-option-menu')?.remove();
    const menu = document.createElement('div');
    menu.className = 'world-option-menu item-option-menu' + (pointer ? ' pointer-opened' : '');
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', 'Choose Option');
    const title = document.createElement('div');
    title.className = 'world-option-title';
    title.textContent = 'Choose Option';
    menu.append(title);
    const close = (restore: boolean) => {
      menu.remove();
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('pointermove', wander, true);
      if (restore && button.isConnected) button.focus({ preventScroll: true });
    };
    const outside = (event: PointerEvent) => {
      if (!menu.contains(event.target as Node)) close(false);
    };
    // As the classic menu does, one opened by the mouse goes once the mouse wanders off it.
    const wander = (event: PointerEvent) => {
      if (menu.contains(event.target as Node) && leadsMenu(event))
        menu.classList.add('pointer-opened');
      if (
        event.pointerType === 'mouse' &&
        menu.classList.contains('pointer-opened') &&
        leftMenu(menu.getBoundingClientRect(), event.clientX, event.clientY)
      )
        close(false);
    };
    const option = (verb: string, item: string, action: () => void) => {
      const entry = document.createElement('button');
      entry.type = 'button';
      entry.setAttribute('role', 'menuitem');
      entry.append(document.createTextNode(verb));
      if (item) {
        const label = document.createElement('span');
        label.className = 'world-option-name is-item';
        label.textContent = ' ' + item;
        entry.append(label);
      }
      entry.addEventListener('click', () => {
        close(true);
        action();
      });
      menu.append(entry);
    };
    for (const entry of options) option(entry.verb, entry.item ?? '', entry.action);
    option('Cancel', '', () => {});
    menu.addEventListener('keydown', (event) => {
      const next = stepLine(
        [...menu.querySelectorAll('button')],
        event.key,
        menu.classList.contains('pointer-opened'),
      );
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close(true);
      } else if (event.key === 'Tab') {
        // As the world's menu does: Tab puts the menu away and goes on from the control that
        // raised it, rather than walking the frame with the menu left standing open.
        close(true);
      } else if (next) {
        event.preventDefault();
        event.stopPropagation();
        menu.classList.remove('pointer-opened');
        next.focus();
      } else if (['j', 'i', 'm', '?', 'f3'].includes(gameKey(event))) {
        // A window's key opens the window: the menu goes first, as the world's does, and the
        // control that raised it holds the keyboard for the window to hand back.
        close(true);
      }
    });
    // The keyboard's menu key can raise the browser's own menu on keyup over ours.
    menu.addEventListener('contextmenu', (event) => event.preventDefault());
    // Clicking the title or padding keeps focus on an entry, so Escape and arrows still work.
    menu.addEventListener('mousedown', (event) => {
      if (!(event.target as Element).closest('button')) event.preventDefault();
    });
    host.append(menu);
    const size = menu.getBoundingClientRect();
    const { x: left, y: top } = menuPosition(
      x,
      y,
      size.width,
      size.height,
      innerWidth,
      innerHeight,
    );
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('pointermove', wander, true);
    menu.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
  }
  /** Classic interface controls describe themselves in the corner, as world actions do. */
  private onPointed = (e: PointerEvent): void => {
    this.pointed.move(e);
    this.hoverAt = { x: e.clientX, y: e.clientY };
    // A control that came back under a still mouse may never be announced as entered; the
    // corner names it as soon as the mouse stirs there.
    if (e.pointerType === 'mouse' && !this.interfaceHintKey && e.target instanceof Element)
      if (!e.target.matches('canvas')) this.describeHover(e.target, true);
  };
  private onInterfaceHover = (e: PointerEvent): void => {
    this.hoverAt = { x: e.clientX, y: e.clientY };
    const target = e.type === 'pointerover' && e.target instanceof Element ? e.target : null;
    this.describeHover(target, e.pointerType === 'mouse');
  };
  private describeHover(target: Element | null, mouse: boolean): void {
    const hint = this.interfaceHint;
    if (!hint) return;
    const described = target ? interfaceHover(target) : undefined;
    this.quietTooltip(described && mouse ? target : null);
    // A window closed or redrawn under a still mouse tells it nothing, so while the corner
    // speaks it looks now and then for what is really there.
    clearTimeout(this.hoverWatch);
    if (described && mouse)
      this.hoverWatch = setTimeout(
        () => this.describeHover(document.elementFromPoint(this.hoverAt.x, this.hoverAt.y), true),
        100,
      );
    // Touch the DOM only when the description changes; most crossings are over the world.
    const key = described
      ? described.verb + '\n' + (described.item ?? '') + '\n' + (described.more ?? '')
      : '';
    if (key === this.interfaceHintKey) return;
    this.interfaceHintKey = key;
    hint.hidden = !described;
    if (!described) return;
    if (described.more) hint.dataset.more = String(described.more);
    else delete hint.dataset.more;
    hint.replaceChildren(document.createTextNode(described.verb));
    if (described.item) {
      const name = document.createElement('span');
      name.className = 'interface-hint-item';
      name.textContent = ' ' + described.item;
      hint.append(name);
    }
  }
  /**
   * The corner already names a control under the mouse, as the classic client's does; its
   * browser tooltip would say it again in a box of the system's own, so it waits until the
   * pointer leaves. Focus, touch and assistive technology still read the title.
   */
  private quietTooltip(target: Element | null): void {
    const titled =
      target && this.classicFrame.matches
        ? (target.closest<HTMLElement>('[title],[data-quiet-title]') ?? undefined)
        : undefined;
    if (titled === this.quietTitle) return;
    const previous = this.quietTitle;
    if (previous?.dataset.quietTitle !== undefined) {
      previous.title = previous.dataset.quietTitle;
      delete previous.dataset.quietTitle;
    }
    this.quietTitle = titled;
    if (titled?.title) {
      titled.dataset.quietTitle = titled.title;
      titled.removeAttribute('title');
    }
  }
  /** Enter from the world moves typing into the chatbox where it is shown. */
  focusChat(): boolean {
    const chat = this.root.querySelector<HTMLInputElement>('.chat-input');
    if (!chat || !chat.offsetParent || this.hud.hidden) return false;
    chat.focus({ preventScroll: true });
    return true;
  }
  /**
   * The traveler says a line aloud: it joins the chatbox and floats overhead for a while. A
   * leading colour and motion (`red:wave:`) change only how it looks overhead.
   */
  say(text: string): void {
    const { line, colour, motion } = spokenEffect(text);
    if (!line) return;
    this.messageHistory.add('Traveler: ' + line, 'story', true);
    this.renderChat();
    const speech = this.root.querySelector<HTMLElement>('.traveler-speech');
    if (!speech) return;
    speech.dataset.colour = colour;
    if (motion) speech.dataset.motion = motion;
    else delete speech.dataset.motion;
    if (motion === 'wave' || motion === 'wave2' || motion === 'shake') {
      // Each letter moves on its own, a little behind the one before it.
      speech.replaceChildren(
        ...[...line].map((letter, index) => {
          const span = document.createElement('span');
          span.className = 'speech-letter';
          span.style.setProperty('--letter', String(index));
          span.textContent = letter;
          return span;
        }),
      );
    } else {
      const words = document.createElement('span');
      words.className = 'speech-words';
      words.textContent = line;
      speech.replaceChildren(words);
    }
    // Restart the line's motion and colour from their beginning, as a new line does.
    speech.style.animation = 'none';
    void speech.offsetWidth;
    speech.style.animation = '';
    this.speechUntil = performance.now() + 4500;
  }
  private placeSpeech(head?: { x: number; y: number }): void {
    const speech = this.root.querySelector<HTMLElement>('.traveler-speech');
    if (!speech) return;
    const show = !!head && performance.now() < this.speechUntil && this.atLarge;
    speech.hidden = !show;
    if (show) speech.style.transform = standAt(head!);
  }
  /** What the traveler is saying overhead, which names step clear of as they do the traveler. */
  private spokenBounds(): LabelBox[] {
    const speech = this.root.querySelector<HTMLElement>('.traveler-speech');
    return speech && !speech.hidden && speech.offsetWidth > 0
      ? [speech.getBoundingClientRect()]
      : [];
  }
  /** Neighbors nearby remark now and then above their names while the traveler explores. */
  private speakOverhead(
    placed: readonly { id: string; x: number; y: number; visible: boolean; below?: boolean }[],
    states: ReadonlyMap<string, LabelState>,
    reserved: readonly LabelBox[] = [],
    still: (id: string) => readonly LabelBox[] = () => [],
  ): void {
    // Test doubles may build an interface without its constructor or overhead layer.
    if (!this.chatter || !this.overhead) return;
    const exploring = this.exploring;
    if (!exploring) this.chatter.quiet();
    const eligible = exploring
      ? placed
          .filter(({ id, visible }) => {
            const s = states.get(id);
            return visible && s?.kind === 'person' && s.distance <= CHATTER_RANGE;
          })
          .map(({ id }) => id)
      : [];
    this.remarkLines = this.chatter.tick(performance.now(), eligible);
    const speaking = new Set(this.remarkLines.map((line) => line.id));
    for (const [id, node] of this.overheadNodes)
      if (!speaking.has(id)) {
        node.remove();
        this.overheadNodes.delete(id);
        this.remarkBoxes.delete(id);
      }
    this.placeRemarks(placed, reserved, still);
  }
  /** Each remark stands just above its speaker's name, or beneath where a panel is in the way. */
  private placeRemarks(
    placed: readonly { id: string; x: number; y: number; visible: boolean; below?: boolean }[],
    reserved: readonly LabelBox[],
    /** The names a speaker's remark must itself keep off, where they do not move for it. */
    still: (id: string) => readonly LabelBox[] = () => [],
  ): void {
    // Two who speak at once are both read: the later line goes over the earlier, or beside it.
    const said: LabelBox[] = [];
    for (const line of this.remarkLines) {
      const label = placed.find(({ id }) => id === line.id);
      const anchor = this.labelNodes.get(line.id);
      this.remarkBoxes.delete(line.id);
      if (!label || !anchor) continue;
      let node = this.overheadNodes.get(line.id);
      const reading = !!node && !node.hidden && node.textContent === line.text;
      if (!node) {
        node = document.createElement('span');
        node.className = 'overhead-line';
        this.overhead.append(node);
        this.overheadNodes.set(line.id, node);
      }
      let sizes = this.overheadSizes.get(node);
      if (node.textContent !== line.text || !sizes) {
        node.textContent = line.text;
        // Measured once as the words change, not on every frame: on one line, and on two for
        // where one has no room.
        sizes = [false, true].map((folded) => {
          node.classList.toggle('overhead-folded', folded);
          return { width: node.offsetWidth, height: node.offsetHeight, folded };
        });
        this.overheadSizes.set(node, sizes);
      }
      // A name coming back into view is not shown until the end of the frame. Read from its
      // hidden node its height was nothing, and a remark due then was written across the name.
      const tall = this.nameHeights.get(line.id) || anchor.offsetHeight;
      // A name standing under the feet carries the remark beneath it, clear of the figure.
      const fit = (names: readonly LabelBox[]) =>
        remarkPlace(
          {
            x: label.x,
            ...(label.below ? {} : { over: label.y - tall - 2 }),
            under: label.y + 2,
          },
          sizes,
          names,
          reserved,
          this.root.clientWidth,
        );
      let place = fit([...still(line.id), ...said]);
      // A name in passing leaves it no room for a frame or two. A line already being read stays
      // up through that, where it would otherwise blink; a panel still hides it at once.
      if (place) this.remarkCrossed.delete(node);
      else if (reading) {
        const now = performance.now(),
          since = this.remarkCrossed.get(node) ?? now;
        this.remarkCrossed.set(node, since);
        if (now - since < REMARK_CROSSING) place = fit(said);
      }
      node.hidden = !place;
      if (!place) continue;
      const { x, y, size } = place;
      node.classList.toggle('overhead-folded', size.folded);
      node.style.transform = standAt(place);
      const box = {
        left: x - size.width / 2,
        right: x + size.width / 2,
        top: y - size.height,
        bottom: y,
      };
      said.push(box);
      if (label.visible) this.remarkBoxes.set(line.id, { ...box, owner: line.id });
    }
  }
  /** Walking about with nothing open: the only time overhead words are shown. */
  private get exploring(): boolean {
    return (
      this.active &&
      this.atLarge &&
      !this.worldPaused &&
      !this.graphicsPaused &&
      !this.root.classList.contains('scene-mode') &&
      !this.root.classList.contains('conversing')
    );
  }
  /**
   * A sheep's "Baa!" over its head in yellow, as the classic games show it, and a greeted
   * neighbor's answer the same. Decorative. A word that would be written across a name or a
   * remark is lifted clear of it, and one that would run under a panel steps aside, or is left
   * unwritten when whoever makes it is behind the panel too.
   */
  private voiceAnimals(
    names: readonly LabelBox[] = [],
    panels: () => readonly LabelBox[] = () => [],
  ): void {
    if (!this.overhead || !this.callNodes) return;
    const lines = this.exploring ? this.animalCalls : [];
    const begun = begunCalls(this.voiced, lines);
    if (begun.length) {
      // Measured only as a word goes up, never on every frame.
      const width = this.root.clientWidth || 1;
      for (const line of begun) this.actions.voice?.(line.text, line.level ?? 1, line.x / width);
    }
    const calling = new Set(lines.map((line) => line.id));
    for (const [id, node] of this.callNodes)
      if (!calling.has(id)) {
        node.remove();
        this.callNodes.delete(id);
      }
    const reserved = lines.length ? panels() : [];
    for (const line of lines) {
      let node = this.callNodes.get(line.id);
      if (!node) {
        node = document.createElement('span');
        node.className = 'overhead-line animal-call';
        this.overhead.append(node);
        this.callNodes.set(line.id, node);
      }
      if (node.textContent !== line.text) node.textContent = line.text;
      const place = callPlace(
        line,
        [...names, ...this.remarkBoxes.values()],
        reserved,
        this.root.clientWidth,
      );
      node.hidden = !place;
      if (place) node.style.transform = standAt(place);
    }
  }
  /**
   * What is drawn in the column at the foot. The column itself reaches from the chatbox to the
   * tabs with little in it, and an animal in plain sight there is still heard.
   */
  private footPieces(): LabelBox[] {
    return [
      ...this.root.querySelectorAll<HTMLElement>(
        '#action-tray, #nearby-action, #travel-status, .control-hints',
      ),
    ]
      .filter((node) => node.offsetHeight > 0)
      .map((node) => node.getBoundingClientRect());
  }
  /** New memories and items, counted from the journey itself, rise as drops. */
  gains({ memories, items, emptied }: ReturnType<typeof gained>): void {
    if (items > 0 && this.panel !== 'inventory') this.flashTab('inventory', true);
    // What was new has been set down or handed over unlooked at: nothing waits in the satchel.
    else if (emptied) this.flashTab('inventory', false);
    if (memories > 0) this.drop('journal', `+${memories} Memor${memories === 1 ? 'y' : 'ies'}`);
    if (items > 0) this.drop('satchel', `+${items} Item${items === 1 ? '' : 's'}`);
  }
  /**
   * Gains float up beside the orbs, as classic experience drops do. Decorative: the notice and
   * chatbox already say the same, so the drop stays out of the accessibility tree.
   */
  private drop(icon: PixelIconName, text: string): void {
    // Test doubles may build an interface without its markup.
    const layer = this.root?.querySelector<HTMLElement>('.gain-drops');
    if (!layer) return;
    // Most gains are made at a piece of work, whose panel covers the orbs: they rise beside it.
    const work = this.overlay.querySelector('.work-panel')?.getBoundingClientRect();
    layer.style.right = work?.width
      ? `${Math.round(this.root.getBoundingClientRect().right - work.left + 12)}px`
      : '';
    const node = document.createElement('span');
    node.className = 'gain-drop';
    node.innerHTML = `${pixelIcon(icon)}<span>${esc(text)}</span>`;
    layer.append(node);
    const remove = () => node.remove();
    node.addEventListener('animationend', remove, { once: true });
    // Without animation (reduced motion or none supported) the drop still leaves.
    setTimeout(remove, 2400);
  }
  /** A tab lights while something new waits in it, as a classic tab flashes. */
  private flashTab(action: 'journal' | 'inventory', on: boolean): void {
    this.root
      .querySelector<HTMLElement>(`.toolbar [data-action="${action}"]`)
      ?.classList.toggle('tab-flash', on);
  }
  setSoundOn(on: boolean): void {
    this.soundOn = on;
    this.root.querySelector('.welcome-sound')?.setAttribute('aria-pressed', String(on));
  }
  /**
   * The nonmodal side panels of the stone tabs: Emotes, and on desktop Music and Rest. The
   * world keeps running behind them, and opening one closes the others.
   */
  private static readonly SIDE_PANELS = {
    emotes: { panel: '#emote-panel', tab: 'emotes' },
    music: { panel: '#music-panel', tab: 'music' },
    rest: { panel: '#logout-panel', tab: 'logout-panel' },
  } as const;
  /** Tab reads an open side panel as standing straight after its tab (see sideTabStop). */
  private tabThroughSide(
    e: KeyboardEvent,
    name: keyof typeof Interface.SIDE_PANELS | 'satchel',
  ): void {
    const { panel: selector, tab: action } =
      name === 'satchel'
        ? { panel: '#overlay > .panel', tab: 'inventory' }
        : Interface.SIDE_PANELS[name];
    const panel = this.root.querySelector<HTMLElement>(selector);
    const tab = this.root.querySelector<HTMLElement>(`.toolbar [data-action="${action}"]`);
    const active = document.activeElement;
    if (!panel || !tab || !(active instanceof HTMLElement)) return;
    // Opened by its key, the satchel leaves the keyboard with the world, and Tab goes to it.
    if (name === 'satchel' && !e.shiftKey && active.id === 'game-canvas') {
      e.preventDefault();
      focusableElements(panel)[0]?.focus();
      return;
    }
    const next = sideTabStop(
      focusableElements(document.body).filter((stop) => stop.tabIndex >= 0),
      tab,
      (stop) => panel.contains(stop),
      active,
      e.shiftKey,
    );
    if (!next) return;
    e.preventDefault();
    next.focus();
  }
  private sideOpen(name: keyof typeof Interface.SIDE_PANELS): boolean {
    return !this.root.querySelector<HTMLElement>(Interface.SIDE_PANELS[name].panel)?.hidden;
  }
  private toggleSide(
    name: keyof typeof Interface.SIDE_PANELS,
    open = !this.sideOpen(name),
    restoreFocus = false,
  ): void {
    const { panel: selector, tab: action } = Interface.SIDE_PANELS[name];
    const panel = this.root.querySelector<HTMLElement>(selector);
    const tab = this.root.querySelector<HTMLElement>(`.toolbar [data-action="${action}"]`);
    if (!panel || !tab) return;
    if (open) {
      // The satchel stands in the same place.
      if (this.satchelBeside) this.close();
      for (const other of Object.keys(
        Interface.SIDE_PANELS,
      ) as (keyof typeof Interface.SIDE_PANELS)[])
        if (other !== name) this.toggleSide(other, false);
      if (name === 'music') this.renderMusic();
      if (name === 'rest') this.renderRest();
    }
    const changed = panel.hidden === open;
    panel.hidden = !open;
    tab.setAttribute('aria-expanded', String(open));
    this.syncBack();
    this.syncUnderSide();
    // A notice standing at the closed panel's foot goes back to its own place, and one the
    // opened panel now covers comes to its foot.
    if (changed) this.placeNotice(true);
    if (!open && restoreFocus) {
      // Escape over a scene's reading gives the keyboard back to the reading, where Space and
      // Enter go on with the scene rather than opening the panel again.
      const reading = this.root.classList.contains('scene-mode')
        ? this.sceneControls.querySelector<HTMLElement>('.scene-continue')
        : null;
      (reading ?? tab).focus({ preventScroll: true });
    }
  }
  /**
   * Where the side panels hang from the tabs (a phone, a small window) one can lie over part
   * of the quest card, of the minimap and the camera's frame, or of the nearby action and the
   * route bar on a phone held wide, leaving half a card or a button cut through beside it.
   * Whatever an open panel touches steps away whole, and returns when it closes, the window
   * gives it room, or the traveler walks on and the prompt changes.
   */
  private syncUnderSide(): void {
    const open = [...this.hud.querySelectorAll<HTMLElement>('.emote-panel')].find(
      (panel) => !panel.hidden,
    );
    // Under 1320px what is within reach rises above the open panel, or the docked satchel, and
    // the panel gives up the height that keeps it clear of the minimap's cluster.
    const raises =
      this.narrowFrame.matches && (!!open || !!this.overlay.querySelector('.satchel-surface'));
    const cluster = raises
      ? ['.minimap-wrap', '.camera-controls'].flatMap((selector) => {
          const node = this.hud.querySelector<HTMLElement>(selector);
          return node && node.offsetHeight > 0 ? [node.getBoundingClientRect()] : [];
        })
      : [];
    const column = this.hud.querySelector<HTMLElement>('.bottom-center');
    const raised = column?.offsetHeight ?? 0;
    // What is left above the panel when the list steps away: all that stands under it.
    const list = column?.querySelector<HTMLElement>('.action-tray');
    const rest =
      column && list?.offsetHeight
        ? Math.max(
            0,
            Math.round(
              column.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom,
            ) - 8,
          )
        : raised;
    const give =
      cluster.length && raised > 0
        ? sideGive(
            innerHeight,
            Math.max(...cluster.map((rect) => rect.bottom)),
            raised,
            parseFloat(getComputedStyle(this.root).getPropertyValue('--side-frame')) || undefined,
            undefined,
            rest,
          )
        : 0;
    const active = document.activeElement,
      row = open && active instanceof HTMLElement && open.contains(active) ? active : undefined,
      inSight = !!row && this.wholeWithin(row, open!);
    const gave = this.root.style.getPropertyValue('--side-give');
    if (give) this.root.style.setProperty('--side-give', `${give}px`);
    else this.root.style.removeProperty('--side-give');
    // A satchel grown or shrunk by it has another foot, and more or less left below that.
    if (this.satchelBeside && this.root.style.getPropertyValue('--side-give') !== gave)
      this.updatePanelMore();
    // The height given up comes off the panel's list: the row in use stays in sight, though one
    // the reader has scrolled away from is left where it is.
    if (inSight && !this.wholeWithin(row!, open!))
      row!.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    // A scene waits while the satchel is open, but it stands in the same corner there, and half of
    // the scene's page showed beside it, out of use.
    const cornered = this.panel === 'inventory' && this.classicFrame.matches;
    const box = (
      open ?? (cornered ? this.overlay.querySelector('.panel') : undefined)
    )?.getBoundingClientRect();
    // A task's panel and a scene's reading leave the frame in use, so a side panel can open
    // with them, and from the tabs of a desktop frame it opens in the very place they stand.
    const work = this.overlay.querySelector<HTMLElement>('.work-panel');
    for (const node of [...this.sideCovered, this.sceneControls, ...(work ? [work] : [])]) {
      const rect = node.getBoundingClientRect();
      // What has risen and still has no room under the cluster steps away as well, rather than
      // standing across the camera's buttons.
      const crowded =
        !!node.closest('.bottom-center') && cluster.some((part) => liesOver(part, rect));
      node.toggleAttribute('data-under-side', liesOver(box, rect) || crowded);
    }
  }
  /** Whether none of a control's height is scrolled out of the lists between it and `panel`. */
  private wholeWithin(control: HTMLElement, panel: HTMLElement): boolean {
    const { top, bottom } = control.getBoundingClientRect();
    for (let at = control.parentElement; at; at = at === panel ? null : at.parentElement) {
      const rect = at.getBoundingClientRect();
      if (top < rect.top - 1 || bottom > rect.bottom + 1) return false;
    }
    return true;
  }
  /**
   * On the desktop frame the satchel is a side tab, as Emotes and Music are, and the world goes
   * on beside it: the traveler walks about with it open. A scene's reading still stops for it.
   */
  get satchelBeside(): boolean {
    return this.panel === 'inventory' && this.satchelDocks;
  }
  /** Whether a window is open that takes the whole reading; a task's panel leaves the world by. */
  get reading(): boolean {
    return this.panel !== null && this.panel !== 'work' && !this.satchelBeside;
  }
  /** Whether a satchel opened now would stand beside the world. */
  get satchelDocks(): boolean {
    return this.classicFrame.matches && !this.root.classList.contains('scene-mode');
  }
  /** Whether no window is open but a satchel standing beside the world. */
  get atLarge(): boolean {
    return !this.panel || this.satchelBeside;
  }
  /** The satchel's window leaves the world by where the frame has room for it, or stands over it. */
  private readonly standSatchel = (): void => {
    if (this.panel !== 'inventory') return;
    const beside = this.satchelBeside;
    this.hud.inert = !beside;
    this.overlay.classList.toggle('beside-world', beside);
    this.overlay.querySelector('.panel')?.setAttribute('aria-modal', String(!beside));
  };
  private readonly onFrameChange = (): void => {
    if (this.panel !== 'inventory') return;
    this.standSatchel();
    this.syncUnderSide();
    this.placeNotice(true);
    this.actions.worldLayout?.();
  };
  private get openSidePanel(): HTMLElement | undefined {
    const name = this.openSide;
    return name
      ? (this.root.querySelector<HTMLElement>(Interface.SIDE_PANELS[name].panel) ?? undefined)
      : undefined;
  }
  /** The side panel now open, if any. */
  private get openSide(): keyof typeof Interface.SIDE_PANELS | undefined {
    return (Object.keys(Interface.SIDE_PANELS) as (keyof typeof Interface.SIDE_PANELS)[]).find(
      (name) => this.sideOpen(name),
    );
  }
  /** Back has something to close: a window, or a side panel. The title is where the game
   *  begins, not a window to step back out of. */
  private syncBack(): void {
    const side = (
      Object.keys(Interface.SIDE_PANELS) as (keyof typeof Interface.SIDE_PANELS)[]
    ).some((name) => this.sideOpen(name));
    this.back.set((!!this.panel && this.panel !== 'welcome') || side);
  }
  /** Menus, scenes and readings close every side panel. */
  private closeSidePanels(): void {
    for (const name of Object.keys(Interface.SIDE_PANELS) as (keyof typeof Interface.SIDE_PANELS)[])
      this.toggleSide(name, false);
  }
  get emotesOpen(): boolean {
    return this.sideOpen('emotes');
  }
  toggleEmotes(open = !this.emotesOpen, restoreFocus = false): void {
    this.toggleSide('emotes', open, restoreFocus);
  }
  get musicOpen(): boolean {
    return this.sideOpen('music');
  }
  toggleMusic(open = !this.musicOpen, restoreFocus = false): void {
    this.toggleSide('music', open, restoreFocus);
  }
  get logoutOpen(): boolean {
    return this.sideOpen('rest');
  }
  toggleLogout(open = !this.logoutOpen, restoreFocus = false): void {
    this.toggleSide('rest', open, restoreFocus);
  }
  /** The Rest panel names the place the traveler will continue from. */
  private renderRest(): void {
    const place = this.root?.querySelector<HTMLElement>('.logout-place');
    if (!place || !this.currentState) return;
    const region = regions[presentationState(this.currentState).region];
    const markup =
      'You will continue from<strong>' +
      esc(region.title) +
      '</strong><small>' +
      esc(region.subtitle) +
      '</small>';
    if (place.innerHTML !== markup) place.innerHTML = markup;
  }
  private musicMarkup = '';
  /** Redraw the Music panel, keeping focus on the track that was chosen. */
  renderMusic(): void {
    const body = this.root?.querySelector<HTMLElement>('.music-panel-body');
    if (!body) return;
    const markup = musicPanel(this.currentState, this.heardTracks, this.chosenTrack);
    // Most game events change nothing here; keep the same elements and focus.
    if (markup === this.musicMarkup && body.childElementCount) return;
    this.musicMarkup = markup;
    const focused = body.contains(document.activeElement)
      ? (document.activeElement as HTMLElement).dataset.value
      : undefined;
    const place = body.querySelector('.music-list')?.scrollTop ?? 0;
    body.innerHTML = markup;
    const list = body.querySelector<HTMLElement>('.music-list');
    // The list is a new one, and would start again from its top.
    if (list) list.scrollTop = place;
    if (focused === undefined) return;
    const again =
      body.querySelector<HTMLElement>(`[data-value="${focused}"]`) ??
      body.querySelector<HTMLElement>('[aria-pressed="true"]');
    again?.focus({ preventScroll: true });
    // "Return to area music" takes its row from the list, over the last track in sight.
    if (again && list?.contains(again))
      again.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  }
  /** The run orb shows whether the traveler runs and how much energy remains. */
  setRun(on: boolean, energy: number): void {
    const orb = this.root.querySelector<HTMLElement>('.run-orb');
    if (!orb) return;
    const percent = Math.floor(energy);
    orb.setAttribute('aria-pressed', String(on));
    orb.setAttribute('aria-label', `Run, energy ${percent}%`);
    orb.style.setProperty('--run-energy', String(energy / 100));
    orb.querySelector('.run-orb-energy')!.textContent = String(percent);
  }
  chosenTrack?: string;
  /** Which lines the chatbox shows; the Messages history always keeps every notice. */
  private chatFilter: ChatFilter = storedChatFilter(browserStorage());
  /** Whether game audio is on, for the title's sound toggle. */
  soundOn = true;
  setHeardTracks(ids: Iterable<string>): void {
    this.heardTracks = new Set(ids);
    if (this.musicOpen) this.renderMusic();
  }
  /**
   * A score heard for the first time on this device is celebrated in the chatbox, kept in
   * Messages and read out, since no other notice names it.
   */
  musicUnlocked(title: string): void {
    const line = `You have unlocked a new music track: ${title}.`;
    this.messageHistory.add(line, 'memory', true, false);
    this.drop('music', '+1 Track');
    this.renderChat();
    this.unreadMessages = Math.min(40, this.unreadMessages + 1);
    this.updateMessageCount();
    const announcer = this.root.querySelector<HTMLElement>('.chat-announcer');
    if (announcer) {
      announcer.textContent = '';
      requestAnimationFrame(() => (announcer.textContent = line));
    }
  }
  private putScrollAway(): void {
    clearTimeout(this.storyScrollTimer);
    // Test doubles may build an interface without its markup.
    this.root?.querySelector('.story-scroll')?.remove();
    this.toastNode?.classList.remove('behind-scroll');
  }
  /**
   * The completion scroll has the space to itself. On a phone it hangs from the head of the story
   * card, where it cut the card's heading through; and a notice it would lie half across waits
   * out of sight, since the scroll says the same and the words are kept in Messages. Beside a
   * piece of work it hangs in the middle of the world still in sight, not over the work's words.
   */
  private layScroll(): void {
    const scroll = this.root.querySelector<HTMLElement>('.story-scroll');
    if (!scroll) return;
    const host = this.root.getBoundingClientRect();
    const work = this.overlay.querySelector('.work-panel')?.getBoundingClientRect();
    const beside = !!work && work.left - host.left >= scroll.offsetWidth + 16;
    const middle = beside ? `${Math.round((work.left - host.left) / 2)}px` : '';
    if (scroll.style.left !== middle) scroll.style.left = middle;
    const left = scroll.offsetLeft - scroll.offsetWidth / 2,
      right = left + scroll.offsetWidth;
    const across = (rect: DOMRect) =>
      rect.left - host.left < right && rect.right - host.left > left;
    const card = this.quest.getBoundingClientRect();
    const usual = this.root.clientHeight * 0.16;
    const spans = card.height > 0 && card.width > scroll.offsetWidth * 0.9 && across(card);
    // Over work that fills the foot of a phone it hangs as high as it must to clear the work's
    // title, or as high as the menus let it.
    const bar = this.root.querySelector('.topbar')?.getBoundingClientRect();
    const room = work && !beside ? work.top - host.top - scroll.offsetHeight - 8 : Infinity;
    const top =
      spans && card.top - host.top < usual && card.bottom - host.top > usual
        ? `${Math.round(card.top - host.top)}px`
        : room < usual
          ? `${Math.round(Math.max(room, (bar ? bar.bottom - host.top : 0) + 8))}px`
          : '';
    if (scroll.style.top !== top) scroll.style.top = top;
    const notice = this.toastNode.getBoundingClientRect();
    const from = scroll.offsetTop,
      to = from + scroll.offsetHeight;
    const covered =
      notice.height > 0 &&
      across(notice) &&
      notice.top - host.top < to &&
      notice.bottom - host.top > from;
    // A warning is never kept waiting: the scroll gives way to it.
    if (covered && this.toastNode.dataset.kind === 'warning') this.putScrollAway();
    else this.toastNode.classList.toggle('behind-scroll', covered);
  }
  /** The classic completion scroll: a passing celebration that never takes focus or input. */
  storyComplete(title: string, points: number): void {
    this.messageHistory.add(`Congratulations, you’ve completed a story: ${title}!`, 'memory', true);
    this.drop('scroll', '+1 Story point');
    this.renderChat();
    this.putScrollAway();
    const scroll = document.createElement('section');
    scroll.className = 'story-scroll';
    scroll.setAttribute('aria-hidden', 'true');
    scroll.innerHTML = `<div class="story-scroll-roll"></div><div class="story-scroll-sheet"><h2>Congratulations!</h2><p class="story-scroll-lead">You have completed <b>${esc(title)}</b>!</p><div class="story-scroll-body"><span class="story-scroll-art">${pixelIcon('scroll')}</span><div><p>You are awarded:</p><ul><li>A memory kept in your journal</li><li>1 Story point</li></ul></div></div><p class="story-scroll-points">Story points: ${points}</p></div><div class="story-scroll-roll"></div>`;
    this.root.append(scroll);
    this.layScroll();
    this.storyScrollTimer = setTimeout(() => {
      scroll.classList.add('leaving');
      this.storyScrollTimer = setTimeout(() => this.putScrollAway(), 400);
    }, 6400);
  }
  /** The chatbox mirrors recent feedback; Messages keeps the readable, announced history. */
  private renderChat(): void {
    const log = this.root.querySelector<HTMLElement>('.chat-log');
    if (!log) return;
    // Follow new lines only while the reader is at the bottom, as a game chat does.
    const following = log.scrollTop + log.clientHeight >= log.scrollHeight - 4;
    const offset = log.scrollTop;
    const filter = this.chatFilter ?? 'all';
    log.innerHTML =
      (filter === 'public' ? '' : '<li class="chat-welcome">Welcome to <b>The Way</b>.</li>') +
      this.messageHistory.chat(40, filter);
    log.scrollTop = following ? log.scrollHeight : offset;
  }
  private updateMessageCount(): void {
    const count = this.root.querySelector<HTMLElement>('.message-count')!;
    count.hidden = this.unreadMessages === 0;
    count.textContent = this.unreadMessages > 9 ? '9+' : String(this.unreadMessages);
    this.root.querySelector('#unread-message-description')!.textContent = this.unreadMessages
      ? `${this.unreadMessages} unread game message${this.unreadMessages === 1 ? '' : 's'}`
      : 'No unread game messages';
  }
  messages(): void {
    clearTimeout(this.toastTimer);
    this.toastNode.hidden = true;
    this.clearQuestNoticeSpace();
    this.unreadMessages = 0;
    this.updateMessageCount();
    this.show(
      'messages',
      this.panelShell('Game messages', 'RECENT FEEDBACK', this.messageHistory.view()),
    );
  }
  /** The HUD's time-of-day line, for example from the region's environment profile. */
  setAtmosphere(label: string): void {
    this.atmosphere = label;
    const line = this.root.querySelector('.time-of-day')!;
    line.querySelector('span')!.textContent = label;
    const glyph = atmosphereIcon(label);
    if (line.getAttribute('data-icon') !== glyph) {
      line.setAttribute('data-icon', glyph);
      line.querySelector('svg')?.remove();
      line.insertAdjacentHTML('afterbegin', icon(glyph));
    }
  }
  /** The traveler card's line, for example the current chapter's journey line. */
  setTraveler(line: string): void {
    this.root.querySelector('.traveler-line')!.textContent = line;
  }
  private noteInteraction(): void {
    this.setHintsFaded(this.hints.interact());
  }
  private setHintsFaded(faded: boolean): void {
    this.root.querySelector('.control-hints')?.classList.toggle('hints-faded', faded);
  }
  private sceneCheckpoint(s: GameState): string {
    return [
      s.episode.checkpoint,
      s.campaign.roof.checkpoint,
      s.road.chapter.checkpoint,
      s.lake.chapter.checkpoint,
    ].join('|');
  }
  private revealTimer?: ReturnType<typeof setTimeout>;
  private revealing = false;
  /** Mark that a gentle reveal is running, so the next key or tap can complete it. */
  private startReveal(): void {
    this.revealing = true;
    clearTimeout(this.revealTimer);
    this.revealTimer = setTimeout(() => (this.revealing = false), 2400);
  }
  private completeReveal(): void {
    if (!this.revealing) return;
    this.revealing = false;
    this.overlay.classList.add('reveal-done');
    this.sceneControls.classList.add('reveal-done');
  }
  /** Whether the open window dims the world: a talk, a work panel and the docked satchel do not. */
  private get dims(): boolean {
    const backdrop = this.overlay.querySelector('.panel-backdrop');
    return !!backdrop && getComputedStyle(backdrop).backgroundColor !== 'rgba(0, 0, 0, 0)';
  }
  private show(panel: Panel, content: string, initialFocus = true): void {
    // A window already open redraws in place; only opening it plays its entrance.
    const redraw = this.panel === panel && !!this.overlay.firstElementChild;
    // Drawn again before its first frame, a window has yet to take the keyboard, and still must.
    const owed = redraw && this.focusOwed;
    initialFocus ||= owed;
    this.focusOwed = initialFocus;
    // What a walk leads to gives the open tab back when it is done with; a window the player
    // opened in its place does not.
    const tab = this.satchelBeside ? 'satchel' : panel === 'work' ? undefined : this.openSide;
    this.tabWaits =
      OPENED_BY_WALK.has(panel) && this.active && this.satchelDocks
        ? (tab ?? this.tabWaits)
        : undefined;
    if (panel !== 'work') this.closeSidePanels();
    // A window opened over the completion scroll puts it away. The talk or the work that
    // completed the story may still go on beneath it.
    if (
      !redraw &&
      !this.satchelReturns &&
      (!this.panel || !/^(work|context|dialogue)$/.test(panel ?? ''))
    )
      this.putScrollAway();
    if (!this.panel)
      this.focusBefore =
        document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    this.panel = panel;
    this.syncBack();
    if (this.reading && this.toastNode.dataset.held === 'true') this.toastNode.hidden = true;
    this.menuSelection(panel);
    this.root.classList.remove('conversing');
    if (panel !== 'dialogue') this.actions.lookLayout?.();
    if (panel !== 'dialogue' && panel !== 'context') {
      this.actions.presentationLayout?.();
      this.conversationPaused = false;
    }
    this.root.classList.toggle('working', panel === 'work');
    this.hud.inert = this.reading;
    this.sceneControls.inert = true;
    const previousWork = this.overlay.querySelector<HTMLElement>(
      '.work-panel,[data-conversation-person]',
    );
    if (previousWork) this.workObserver?.unobserve(previousWork);
    const dimmed = this.dims;
    this.overlay.innerHTML = content;
    keepReferencesIn(this.overlay);
    this.placeNotice();
    const workPanel = this.overlay.querySelector<HTMLElement>(
      '.work-panel,[data-conversation-person]',
    );
    if (workPanel) this.workObserver?.observe(workPanel);
    requestAnimationFrame(() => this.measureWork());
    this.overlay.className =
      panel === 'work'
        ? 'work-overlay'
        : panel === 'dialogue'
          ? 'dialogue-overlay'
          : panel === 'welcome'
            ? 'welcome-overlay'
            : 'panel-overlay';
    // One window put in another's place changes there too: the world behind them stays dim.
    this.overlay.classList.toggle(
      'overlay-redrawn',
      redraw || (dimmed && panel !== 'context' && this.dims),
    );
    this.standSatchel();
    // A scene's page that stepped away for the satchel is back behind the window that takes its place.
    if (
      panel === 'work' ||
      panel === 'inventory' ||
      this.sceneControls.hasAttribute('data-under-side') ||
      this.root.style.getPropertyValue('--side-give')
    )
      this.syncUnderSide();
    this.pauseWorldControls();
    const surface = this.overlay.firstElementChild;
    if (initialFocus)
      requestAnimationFrame(() => {
        if (this.overlay.firstElementChild !== surface) return;
        this.focusOwed = false;
        if (!this.overlay.contains(document.activeElement)) {
          const answer =
            panel === 'dialogue'
              ? this.overlay.querySelector<HTMLElement>('[data-action="choice"]:not([disabled])')
              : panel === 'context'
                ? (this.overlay.querySelector<HTMLElement>(
                    '.conversation-context .context-actions button:not([disabled])',
                  ) ?? (redraw && !owed ? undefined : this.placeAnswer()))
                : panel === 'work'
                  ? this.placeAnswer()
                  : undefined;
          if (answer && pointerLast)
            answer.closest('.dialogue-choices,.context-actions')?.classList.add('pointer-opened');
          // A neighbour's speech stays in view above a focused answer it may run past.
          (
            answer ??
            this.overlay.querySelector<HTMLElement>('button:not([disabled]),[tabindex="0"]')
          )?.focus({ preventScroll: panel === 'context' });
        }
      });
  }
  /** What a place's window says, its buttons aside; nothing for a talk or another window. */
  placeWords(): string | undefined {
    if (this.panel !== 'context' || this.overlay.querySelector('.conversation-context')) return;
    const body = this.overlay.querySelector('.panel-body')?.cloneNode(true) as Element | undefined;
    for (const button of body?.querySelectorAll('button') ?? []) button.remove();
    return body?.textContent?.trim();
  }
  /** Whether a place's window still offers anything beyond closing it. */
  placeOffers(): boolean {
    return !!this.overlay.querySelector('.panel-body :is(button:not([disabled]), a, summary)');
  }
  /**
   * What a place or its work offers first, for the keyboard to start on as in a talk: Enter then
   * does what the traveler came for rather than closing the window. An answer still below the
   * fold is left to be read first, and so is what a finished answer gives way to.
   */
  private placeAnswer(): HTMLElement | undefined {
    const body = this.overlay.querySelector('.panel-body, .work-body')?.getBoundingClientRect();
    const answer = this.overlay.querySelector<HTMLElement>(
      ':is(.panel-body .primary-button, .work-action button):not([disabled])',
    );
    const at = answer?.getBoundingClientRect();
    return answer && at && body && at.bottom <= body.bottom + 1 ? answer : undefined;
  }
  close(): void {
    const waited = this.tabWaits;
    this.tabWaits = undefined;
    this.closeWindow();
    if (!waited || !this.active || !this.currentState || !this.satchelDocks || this.openSide)
      return;
    if (waited !== 'satchel') return this.toggleSide(waited, true);
    this.satchelReturns = true;
    this.inventory(this.currentState);
    this.satchelReturns = false;
  }
  private closeWindow(): void {
    const active = document.activeElement;
    // The player may have gone on in the world beside the satchel, and stays there.
    const away = this.satchelBeside && active !== document.body && !this.overlay.contains(active);
    this.actions.presentationLayout?.();
    this.actions.lookLayout?.();
    this.root.classList.remove('conversing');
    this.conversationPaused = false;
    this.root.classList.remove('working');
    this.panel = null;
    this.disarm();
    this.syncBack();
    this.menuSelection(null);
    const workPanel = this.overlay.querySelector<HTMLElement>(
      '.work-panel,[data-conversation-person]',
    );
    if (workPanel) this.workObserver?.unobserve(workPanel);
    this.overlay.innerHTML = '';
    this.overlay.className = '';
    this.hud.inert = false;
    this.sceneControls.inert = false;
    // The docked satchel has gone, and with it any height it gave up.
    this.syncUnderSide();
    if (this.heldNotice && this.toastNode.hidden)
      this.renderNotice(this.heldNotice.message, this.heldNotice.kind);
    this.placeNotice(true);
    if (this.active && this.currentState && isPresenting(this.currentState)) {
      this.focusScene();
      return;
    }
    if (!this.active || away) return;
    this.focusBefore?.focus();
    // What opened the window may have gone with the work done in it: the world takes the keys.
    if (!this.focusBefore || focusLost())
      document.querySelector<HTMLElement>('#game-canvas')?.focus();
  }
  /**
   * The tabs stay in reach while a window is open, as the classic side tabs do: a click on one
   * opens it in the window's place, or closes the window it opened. The open window makes the
   * tabs inert, so the click lands on its backdrop and is matched to the tab beneath it here.
   */
  private backdropClick(e: MouseEvent): void {
    const tab = [...this.hud.querySelectorAll<HTMLElement>('.toolbar [data-action]')].find(
      (button) => {
        const r = button.getBoundingClientRect();
        return (
          r.width > 0 &&
          e.clientX >= r.left &&
          e.clientX <= r.right &&
          e.clientY >= r.top &&
          e.clientY <= r.bottom
        );
      },
    );
    if (tab) {
      const name = tab.dataset.action!;
      // Emotes, Music and Rest open beside the world, so the window closes first.
      if (name === this.panel || !tab.hasAttribute('aria-haspopup')) this.actions.action('close');
      if (name !== this.panel) this.actions.action(name, tab.dataset.value);
    }
  }
  private menuSelection(panel: Panel): void {
    for (const button of this.hud.querySelectorAll<HTMLElement>('[aria-haspopup="dialog"]'))
      button.setAttribute('aria-expanded', String(button.dataset.action === panel));
  }
  welcome(hasSave: boolean, storage: boolean, saved?: GameState): void {
    this.show(
      'welcome',
      `<div class="welcome-shade"></div><div class="welcome-crest" aria-hidden="true"><span class="crest-torch"></span>${logoLockup('title')}<span class="crest-torch"></span></div><section class="welcome-card" role="dialog" aria-modal="true" aria-labelledby="welcome-title"><div class="welcome-brand">${logoLockup('title')}</div><p class="eyebrow">${esc(titleChapter(saved))} · Galilee</p><h1 id="welcome-title">Every journey begins with a small kindness.</h1><p class="welcome-copy">Morning comes to Capernaum. Help on the shore and witness the catch and calling, then follow the lanes, the road to Nain and the lake to a sheltered cove.</p>${saved ? recap(saved, true) : ''}<p class="welcome-copy secondary">Walk the shore. Meet its people. Find your place along the way.</p><button class="primary-button" data-action="${hasSave ? 'continue' : 'begin'}">${hasSave ? 'Continue your journey' : 'Begin your journey'} ${icon('arrow')}</button>${hasSave ? '<button class="text-button" data-action="new-journey">Start a new journey</button>' : ''}<div class="welcome-meta">${icon('leaf')} <span class="phrase">A quiet adventure</span> <span class="phrase-dot">·</span> <span class="phrase">Explore at your own pace</span></div>${!storage ? '<p class="storage-warning">Browser storage is unavailable. You can export your journey from Settings during this session.</p>' : ''}<p class="welcome-note">${keepReferences('Four Gospel chapters: Luke 5:1–11, Mark 2:1–12, Luke 7:11–17 and Mark 4:35–41. Original conversations and Scripture are clearly identified.')}</p><button class="welcome-saves text-button" data-action="settings">${icon('save')} Saves &amp; settings</button></section><div class="welcome-location">${icon('pin')}<span>CAPERNAUM<small>The shores of Galilee</small></span></div><button class="welcome-sound" data-action="toggle-sound" aria-pressed="${this.soundOn}" aria-label="Game audio" title="Game audio">${pixelIcon('music')}</button>`,
    );
  }
  /** Where closing a menu leads: the title before the journey starts, the account over a scene. */
  private footerLabel(): string {
    if (!this.active) return 'Back to the title';
    return this.root.classList.contains('scene-mode')
      ? 'Back to the account'
      : 'Return to your journey';
  }
  private panelShell(
    title: string,
    eyebrow: string,
    body: string,
    wide = false,
    bodyClass = '',
  ): string {
    return `<div class="panel-backdrop"></div><section class="panel ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="panel-title"><header class="panel-header"><div><p class="eyebrow">${eyebrow}</p><h2 id="panel-title">${title}</h2></div><button class="icon-button" data-action="close" aria-label="Close menu">${icon('close')}</button></header><div class="panel-body${bodyClass ? ` ${bodyClass}` : ''}">${body}</div><footer class="panel-footer"><button class="text-button" data-action="close" aria-keyshortcuts="Escape">${this.footerLabel()} <kbd aria-hidden="true">Esc</kbd></button></footer></section>`;
  }
  private villageSummary(state: GameState): string {
    const complete = state.villageStory === 'complete';
    const target = villageTarget(state);
    return `<section class="village-summary" aria-label="Optional village story"><div class="village-summary-heading"><span class="chapter-icon">${icon('leaf')}</span><div><span class="eyebrow">VILLAGE STORY · OPTIONAL</span><h3>An ordinary morning</h3></div>${statusPill(storyStatus(state, 'village'), complete ? 'Complete' : `${state.discoveries.length} / 3`)}</div><p>${esc(villageObjective(state))}</p><div class="discovery-cards">${discoveryOrder.map((id) => `<button class="discovery-card ${state.discoveries.includes(id) ? 'remembered' : ''}" data-action="travel" data-value="${id}">${icon(state.discoveries.includes(id) ? 'check' : id === 'olive' ? 'leaf' : 'pin')}<span>${esc(allInteractables.find((p) => p.id === id)!.name)}<small>${state.discoveries.includes(id) ? 'Remembered' : 'A memory to find'}</small></span></button>`).join('')}</div>${complete ? '<p class="village-complete">You have a place among neighbors.</p>' : ''}<div class="story-actions">${trackButton(state, 'village')}${complete ? '' : `<button class="secondary-button" data-action="travel" data-value="${target}">${icon('compass')} ${state.villageStory === 'not-started' ? 'Meet Ezra' : target === 'ezra' ? 'Return to Ezra' : 'Find the next memory'} ${icon('arrow')}</button>`}</div></section>`;
  }
  journal(
    state: GameState,
    category = this.journalCategory,
    filter = this.journalFilter,
    status = this.journalStatus,
    trackingRefresh = false,
    /** The reader chose one of the page's own filters: the page keeps its place. */
    refilter = false,
  ): void {
    this.flashTab('journal', false);
    const active =
      this.panel === 'journal' && this.overlay.contains(document.activeElement)
        ? document.activeElement
        : null;
    const action = active instanceof HTMLElement ? active.dataset.action : undefined;
    const value = active instanceof HTMLElement ? active.dataset.value : undefined;
    const focusFilter =
      active instanceof HTMLSelectElement && active.hasAttribute('data-journal-filter');
    // Native pointer activation may leave BODY focused, so refresh intent owns the scroll bookmark.
    const sameReading =
      trackingRefresh &&
      this.panel === 'journal' &&
      category === this.journalCategory &&
      filter === this.journalFilter &&
      status === this.journalStatus;
    // A filter chosen on the page in hand changes the list under the filters, not the page: the
    // filters stay under the pointer that pressed them, and the new list begins beneath them.
    // (The page once went back to its top, and the pressed filter with it, as far as 232 px.)
    // Only the filters themselves say so: Open story, further down, chooses a story too, and
    // starts that story's reading at its head. (Said by the caller, not read from what holds
    // the keyboard: a finger's tap in Safari leaves a button unfocused.)
    const refiltered = refilter && this.panel === 'journal' && category === this.journalCategory;
    const scroll =
      sameReading || refiltered ? (this.overlay.querySelector('.panel-body')?.scrollTop ?? 0) : 0;
    const matchingActions = () =>
      [...this.overlay.querySelectorAll<HTMLElement>('[data-action]')].filter(
        (node) => node.dataset.action === action && node.dataset.value === value,
      );
    const actionIndex =
      sameReading && active instanceof HTMLElement ? matchingActions().indexOf(active) : -1;
    const restore =
      focusFilter ||
      action === 'journal-category' ||
      action === 'journal-status' ||
      (sameReading && action !== undefined);
    this.journalStatus = status;
    this.journalCategory = category;
    this.journalFilter = filter;
    const matches = (id: string) => filter === 'all' || filter === id;
    const summary =
      filter !== 'all' && storyStatus(state, filter) === 'unavailable'
        ? lockedStory(filter)
        : `${matches('home') ? homeSummary(state) : ''}${matches('main') ? `<div class="journal-summary"><span class="chapter-icon">${icon('leaf')}</span><div><h3>A place by the water</h3><p>${esc(preludeObjective(state))}</p></div>${state.quest === 'complete' ? statusPill('complete') : statusPill('in-progress', 'Chapter I')}</div>${state.quest === 'complete' ? `<div class="story-actions"><button class="secondary-button" data-action="prelude-reading">${icon('journal')}Optional reading · Luke 5:4</button></div>` : ''}${episodeSummary(state)}` : ''}${matches('village') ? this.villageSummary(state) : ''}${campaignSummary(state, filter)}${roadSummary(state, filter)}${harborSummary(state, filter)}${galileeSummary(state, filter)}${lakeSummary(state, filter)}${matches('belonging') ? threadEvidence(state) : ''}`;
    const content =
      category === 'overview'
        ? journeyOverview(state)
        : category === 'people'
          ? journalPeople(state)
          : category === 'places'
            ? journalPlaces(state)
            : category === 'memories'
              ? memoryEntries(state, filter)
              : status !== 'all' || filter === 'all'
                ? statusStories(state, status, filter)
                : `${summary}<h2 class="recent-memories">Recent memories</h2>${memoryEntries(state, filter, 3)}<div class="story-actions"><button class="secondary-button" data-action="journal-category" data-value="memories">Read all memories</button></div>`;
    this.show(
      'journal',
      this.panelShell(
        'A traveler’s journal',
        'PEOPLE, PLACES & SMALL DISCOVERIES',
        `${journalToolbar(category, filter)}${category === 'stories' ? statusToolbar(status) : ''}${content}<aside class="content-note"><strong>About these stories</strong><p><cite>Into the deep</cite> follows Luke 5:1–11; <cite>Through the roof</cite> follows Mark 2:1–12; <cite>At the gate</cite> follows Luke 7:11–17; <cite>Peace, be still</cite> follows Mark 4:35–41. Scripture is quoted from the public-domain World English Bible. The traveler, neighbors, investigations, repairs and connective conversations are original. Each memory keeps its own reference, and all four transcripts can be read in Stories.</p></aside>`,
        true,
        'journal-reading',
      ),
      !restore && !sameReading,
    );
    if (sameReading || refiltered) {
      const body = this.overlay.querySelector('.panel-body');
      if (body) body.scrollTop = scroll;
    }
    if (restore || sameReading) {
      const surface = this.overlay.firstElementChild;
      requestAnimationFrame(() => {
        // Restore the control the refresh removed, without taking later focus or a newer panel.
        if (this.panel !== 'journal' || this.overlay.firstElementChild !== surface || !focusLost())
          return;
        if (!restore) {
          // Native touch can leave BODY focused; expose its tracked row without taking focus.
          const tracked = this.overlay.querySelector<HTMLElement>(
            `[data-action="track-story"][data-value="${trackedChapter(state).id}"]`,
          );
          this.revealReadingFocus(tracked);
        } else if (focusFilter) {
          const filter = this.overlay.querySelector<HTMLSelectElement>('[data-journal-filter]');
          if (filter) filter.focus({ preventScroll: true });
          else restoreFocus(this.overlay);
        } else {
          const control = sameReading ? matchingActions()[actionIndex] : undefined;
          if (control) control.focus({ preventScroll: true });
          else restoreFocus(this.overlay, action, value);
        }
        if (sameReading && restore) this.revealReadingFocus();
      });
    }
  }
  /**
   * A story opened by name is there to read. On a phone the page's tabs and filters filled the
   * window, all of it held sideways, and the story lay out of sight below them: where they take
   * half of it and the story does not fit in the rest, the page opens at the story's head.
   */
  showStory(): void {
    if (this.panel !== 'journal') return;
    const body = this.overlay.querySelector<HTMLElement>('.panel-body');
    const head = body?.querySelector('.story-status-tabs')?.nextElementSibling;
    const end = body?.querySelector('.recent-memories')?.previousElementSibling;
    if (!body || !head || !end) return;
    const { top } = body.getBoundingClientRect();
    const above = head.getBoundingClientRect().top - top;
    if (
      above > body.clientHeight / 2 &&
      end.getBoundingClientRect().bottom - top > body.clientHeight
    )
      body.scrollTop += Math.round(above) - 12;
  }
  focusTrailHint(): void {
    if (this.panel !== 'journal' && this.panel !== 'context') return;
    const heading = this.overlay.querySelector<HTMLElement>('.road-hint h4');
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    heading.closest<HTMLElement>('.road-hint')?.scrollIntoView({
      block: 'start',
      inline: 'nearest',
      behavior: 'instant',
    });
  }
  /** Brings Tamar's clues, or her reply to a chosen route, into view as the lake's are. */
  focusTrail(mode: 'review' | 'feedback'): void {
    if (this.panel !== 'journal' && this.panel !== 'context') return;
    const target = this.overlay.querySelector<HTMLElement>(
      mode === 'review' ? '.road-evidence h3' : '.route-interpretation .interpretation-feedback',
    );
    if (!target) return;
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
    target.scrollIntoView({
      block: mode === 'review' ? 'start' : 'nearest',
      inline: 'nearest',
      behavior: 'instant',
    });
  }
  focusCrossing(mode: 'review' | 'feedback' | 'hint'): void {
    // Own the newly mounted reading target now; show() respects focus in this surface.
    if (this.panel !== 'journal' && this.panel !== 'context') return;
    const target = this.overlay.querySelector<HTMLElement>(
      mode === 'review'
        ? '.crossing-evidence h3'
        : mode === 'feedback'
          ? '.crossing-feedback'
          : '.crossing-hints summary',
    );
    if (!target) return;
    if (mode !== 'hint') target.tabIndex = -1;
    target.focus({ preventScroll: true });
    const reading = mode === 'hint' ? target.closest('.crossing-hints')! : target;
    reading.scrollIntoView({ block: mode === 'review' ? 'start' : 'nearest' });
  }
  /** `refresh` draws an open satchel again only if what it says has changed. */
  inventory(state: GameState, refresh = false): void {
    const inspected = state.inventory[0];
    const carrying = state.campaign.carrying || state.episode.carrying;
    const carriedOnly = !inspected && !!carrying;
    const inspection = (id: (typeof state.inventory)[number]): string =>
      `<div class="satchel-inspection-art">${itemArtwork(id, items[id].icon)}</div><div><span class="eyebrow">EXAMINE · QUEST ITEM</span><strong>${esc(items[id].name)}</strong><p>${esc(items[id].description)}</p></div>`;
    const slots = Array.from({ length: 4 }, (_, index) => {
      const id = state.inventory[index];
      return id
        ? `<article class="satchel-slot" role="listitem"><button class="satchel-slot-button" data-inventory-item="${id}" aria-label="Examine ${esc(items[id].name)}" aria-pressed="${id === inspected}" aria-controls="satchel-inspection" title="${esc(items[id].name)}">${itemArtwork(id, items[id].icon)}<span class="satchel-quantity" aria-hidden="true">1</span></button><h3>${esc(items[id].name)}</h3></article>`
        : `<div class="satchel-slot satchel-slot-empty" role="listitem" aria-label="Empty satchel space"><span class="satchel-empty-mark" aria-hidden="true">${icon('bag')}</span><span>Empty</span></div>`;
    }).join('');
    const content = this.panelShell(
      'Your satchel',
      'A FEW THINGS FOR THE ROAD',
      `<section class="satchel-surface${carriedOnly ? ' satchel-carried-only' : ''}" aria-label="Satchel contents"><div class="satchel-capacity">${icon('bag')}<span>${state.inventory.length} / 4 spaces used</span><span class="satchel-help">${inspected ? 'Select an item to examine it' : carrying ? 'Carried supplies appear below' : 'Four spaces for small things you carry'}</span></div><div class="satchel-slots" role="list" aria-label="Satchel spaces">${slots}</div>${carriedOnly ? '' : `<section id="satchel-inspection" class="satchel-inspection${inspected ? '' : ' satchel-inspection-empty'}" aria-label="Item inspection" aria-live="polite">${inspected ? inspection(inspected) : `<div class="satchel-inspection-art">${icon('bag')}</div><div><strong>Your satchel is light.</strong><p>${state.quest === 'not-started' || state.quest === 'gathering' ? 'The people of Capernaum may have something for you to carry.' : state.region === 'capernaum' && state.episode.stage === 'not-started' ? 'The supplies reached Simon’s boats. Nothing else needs carrying for now.' : 'Nothing needs carrying for now.'}</p></div>`}</section>`}${satchelReturn(state)}<div class="satchel-carried">${carriedView(state)}</div>${state.episode.carrying ? `<article class="satchel-carried carried-object"><span class="item-art">${itemArtwork('empty-basket')}</span><div><span class="eyebrow">IN YOUR HANDS</span><h3>Empty basket</h3><p>Carry it to the landing beside Simon’s boats. It does not use a satchel space.</p><button class="secondary-button" data-action="travel" data-value="landing">Walk to the landing</button></div></article>` : ''}</section>`,
    );
    if (refresh && content === this.satchelShown) return;
    this.satchelShown = content;
    this.flashTab('inventory', false);
    const active = document.activeElement;
    const held =
      refresh && active instanceof HTMLElement && this.overlay.contains(active)
        ? (active.closest<HTMLElement>('[data-action]') ?? active)
        : undefined;
    // Beside the world the satchel leaves the keyboard where the player has it, so that they
    // walk on; from its tab, or over the world, the keyboard goes to what has opened.
    const walking = active === document.body || active?.id === 'game-canvas';
    this.show(
      'inventory',
      content,
      !refresh && !this.satchelReturns && !(walking && this.satchelDocks),
    );
    if (held) restoreFocus(this.overlay, held.dataset.action, held.dataset.value);
    // Inspecting supplies changes this reading surface only; it never dispatches a game event.
    const buttons = [...this.overlay.querySelectorAll<HTMLButtonElement>('[data-inventory-item]')];
    const examine = (button: HTMLButtonElement): void => {
      const id = state.inventory.find((item) => item === button.dataset.inventoryItem);
      const surface = this.overlay.querySelector<HTMLElement>('#satchel-inspection');
      if (!id || !surface) return;
      for (const slot of buttons) slot.setAttribute('aria-pressed', String(slot === button));
      surface.innerHTML = inspection(id);
    };
    for (const release of this.itemHolds.splice(0)) release();
    for (const [index, button] of buttons.entries()) {
      button.addEventListener('click', () => examine(button));
      // Right-click offers the item's options, as the classic inventory does.
      button.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        this.itemMenu(button, event.clientX, event.clientY, () => examine(button));
      });
      // And so does a finger held on it.
      this.itemHolds.push(
        touchHold(button, (x, y) => this.itemMenu(button, x, y, () => examine(button))),
      );
      button.addEventListener('keydown', (event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        event.stopPropagation();
        const next =
          buttons[
            (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length
          ]!;
        next.focus();
        examine(next);
      });
    }
    if (state.campaign.carrying) {
      const art = this.overlay.querySelector<HTMLElement>('.satchel-carried .item-art');
      if (art) art.innerHTML = itemArtwork(state.campaign.carrying);
    }
  }
  map(state: GameState, regional = false): void {
    const active = document.activeElement;
    const action =
      this.panel === 'map' &&
      active instanceof HTMLElement &&
      this.overlay.contains(active) &&
      active.closest('.map-tabs')
        ? active.dataset.action
        : undefined;
    const restore = action === 'local-map' || action === 'journey-map';
    const showMap = (content: string): void => {
      this.show('map', content, !restore);
      if (!restore) return;
      const surface = this.overlay.firstElementChild;
      requestAnimationFrame(() => {
        if (this.panel !== 'map' || this.overlay.firstElementChild !== surface || !focusLost())
          return;
        restoreFocus(this.overlay, action);
        this.revealReadingFocus();
      });
    };
    if (regional) {
      showMap(
        this.panelShell(
          'Journey map',
          'CONNECTED PLACES',
          `<nav class="map-tabs" aria-label="Map views"><button class="secondary-button" data-action="local-map" aria-pressed="false">Local destinations</button><button class="secondary-button" data-action="journey-map" aria-pressed="true">Journey map</button></nav>${journeyMap(state)}`,
          true,
          'map-reading',
        ),
      );
      return;
    }
    if (regions[state.region].mode === 'presentation') {
      showMap(
        this.panelShell(
          regions[state.region].title,
          'A NARRATED GOSPEL ACCOUNT',
          '<p class="panel-lead guide-lead">Your traveler waits while the narrated scenes tell the Gospel account. If you return to exploring, your place in the account is kept.</p><button class="primary-button" data-action="scene-leave">Return to your traveler</button>',
        ),
      );
      return;
    }
    const starts = storyStarts(state);
    const nextStop = (id: string) =>
      id === markedTarget(state) && !trackedChapter(state).complete(state);
    // The key names only the marks this map has: out on the lake there is nobody to speak with, and
    // the pale ring stands only while this place holds the tracked story's next stop.
    const marked = activeInteractables(state);
    const peopled = marked.some((p) => p.kind === 'person');
    // A story's blue dot stands in place of its person's or its place's own.
    const begins = (id: string) => starts.has(id) && !nextStop(id);
    const own = marked.filter((p) => !begins(p.id));
    const key = (
      [
        ['player', 'You are here', true],
        ['person', 'People', own.some((p) => p.kind === 'person')],
        ['place', 'Places', own.some((p) => p.kind !== 'person')],
        ['quest', 'Story to begin', marked.some((p) => begins(p.id))],
        ['target', 'Next stop', marked.some((p) => nextStop(p.id))],
      ] as const
    ).flatMap(([mark, label, here]) =>
      here ? [`<span><i class="legend-${mark}" aria-hidden="true"></i> ${label}</span>`] : [],
    );
    const remembered =
      state.region === 'capernaum' && state.villageStory === 'exploring'
        ? `<span class="legend-count">${state.discoveries.length} / 3 places remembered</span>`
        : '';
    showMap(
      this.panelShell(
        regions[state.region].title,
        peopled ? 'LOCAL PEOPLE AND PLACES' : 'LOCAL PLACES',
        `<nav class="map-tabs" aria-label="Map views"><button class="secondary-button" data-action="local-map" aria-pressed="true">Local destinations</button><button class="secondary-button" data-action="journey-map" aria-pressed="false">Journey map</button></nav><p class="panel-lead directory-lead">Choose a ${peopled ? 'person or place' : 'place'} to approach it. ${state.region === 'galilee-water' ? 'Your boat' : 'Your traveler'} will follow a clear route.</p><div class="map-layout"><div class="large-map">${this.mapSvg(true, state.position, state)}<span class="large-map-north" aria-hidden="true">N ${icon('arrow')}</span>${state.region === 'capernaum' ? '<span class="lake-label"><span>Sea of</span> <span>Galilee</span></span>' : ''}</div><div class="map-destination-column"><div class="map-destinations">${activeInteractables(
          state,
        )
          .map(
            (p) =>
              `<button data-action="travel" data-value="${p.id}"${nextStop(p.id) ? ' class="next-stop"' : ''}>${destinationMarker(p, state, starts)}<span>${esc(namesAction(p.name) ? p.name : menuName(p.name))}<small>${state.discoveries.some((id) => id === p.id) ? 'Remembered in your journal' : nextStop(p.id) ? 'Next stop' : starts.has(p.id) ? 'A story to begin' : wholeParts(homeRole(p.id, state) ?? p.role)}</small></span>${icon('arrow')}</button>`,
          )
          .join(
            '',
          )}</div><div class="list-more" aria-hidden="true" hidden></div></div></div><div class="map-legend">${key.join('')}${mapIconNames
          .filter((name) => regionMapIcons(state.region).some((i) => i.name === name))
          .map((name) => `<span>${mapIconSwatch(name)} ${MAP_ICON_LABELS[name]}</span>`)
          .join('')}${remembered}</div>`,
        true,
        'map-reading',
      ),
    );
    this.markMaps(state);
    this.overlay
      .querySelector('.map-destinations')
      ?.addEventListener('scroll', this.onListScroll, { passive: true });
    // The tracked story's next stop is brought into the list's own view, wherever it falls in
    // it; the window itself stays where it opened. The list then starts on a whole row rather
    // than half of one.
    const list = this.overlay.querySelector<HTMLElement>('.map-destinations');
    const next = list?.querySelector<HTMLElement>('.next-stop');
    if (list && next && list.scrollHeight > list.clientHeight) {
      const top = next.offsetTop - list.offsetTop;
      const least = top + next.offsetHeight - list.clientHeight;
      if (least > list.scrollTop) {
        const rows = [...list.children].map(
          (row) => (row as HTMLElement).offsetTop - list.offsetTop,
        );
        list.scrollTop = Math.min(top, ...rows.filter((row) => row >= least - 1));
      }
    }
  }
  settings(
    settings: Settings,
    slots: SlotSummary[],
    persistent: boolean,
    started: boolean,
    kept: Kept = 'none',
  ): void {
    const wasSettings = this.panel === 'settings';
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const restore = wasSettings && !!active && this.overlay.contains(active);
    const action = active?.dataset.action;
    const value = active?.dataset.value;
    const setting = active?.dataset.setting;
    const id = active?.id;
    const scroll = this.overlay.querySelector('.panel-body')?.scrollTop ?? 0;
    // A slot other than the autosave replaces the autosave's journey once it is loaded.
    const autosaved = slots.some((slot) => slot.id === 'auto' && slot.save);
    this.disarm();
    this.show(
      'settings',
      this.panelShell(
        'A moment of rest',
        'SETTINGS & SAVED JOURNEYS',
        `<div class="settings-grid"><div>${audioSettings(settings, this.currentState, this.heardTracks, this.chosenTrack)}</div><div><h3>Saved journeys</h3><p class="settings-note">${persistent ? 'Progress autosaves as you explore. Manual slots keep a moment you can return to.' : 'Browser storage is unavailable. These slots last only this session. Export a file to keep your journey.'}${KEPT_NOTE[kept]}</p><div class="save-slots">${slots.map((slot) => `<div class="save-slot"><span class="slot-icon">${icon('save')}</span><div><strong>${slot.id === 'auto' ? 'Autosave' : `Journey ${slot.id.at(-1)}`}</strong><small>${slot.error ? 'Unreadable save' : slot.save ? `${wholeParts([regions[slot.save.state.region].title, esc(slotProgress(slot.save.state)), `<span class="slot-time">${esc(savedWhen(slot.save.savedAt))}</span>`].filter(Boolean).join(' · '))}` : 'Empty slot'}</small><small class="slot-confirm" role="status"></small></div>${slot.id !== 'auto' ? `<button class="small-button" data-action="save-slot" data-value="${slot.id}" ${started ? '' : 'disabled'}${slot.save ? ` data-confirm="Replace?" data-confirm-note="Saving here replaces this journey. Press again to replace it."` : ''}>Save</button>` : ''}<button class="small-button" data-action="load-slot" data-value="${slot.id}" ${slot.save ? '' : 'disabled'}${slot.id !== 'auto' && slot.save && (started || autosaved) ? ` data-confirm="Load?" data-confirm-note="${started ? 'Loading leaves the journey you are on, and the autosave follows this one.' : 'Loading replaces your autosave with this journey.'} Press again to load it."` : ''}>Load</button></div>`).join('')}</div><div class="save-actions"><button class="secondary-button" data-action="export" ${started ? '' : 'disabled'}>${icon('download')} Export</button><label class="secondary-button import-button">${icon('upload')} Import<input type="file" id="import-save" accept=".json,application/json" aria-label="Import a journey save" aria-describedby="import-note"></label></div><p class="settings-note import-note" id="import-note">${started ? 'An imported journey replaces the one you are on. Save it to a slot first to keep it.' : 'An imported journey becomes your autosave.'}</p><h3>Your experience</h3><label class="setting-row"><span>Visual quality<small>Lower quality saves battery</small></span><select data-setting="quality"><option value="high" ${settings.quality === 'high' ? 'selected' : ''}>High</option><option value="low" ${settings.quality === 'low' ? 'selected' : ''}>Low</option></select></label><label class="setting-row"><span>Reduce motion<small>Still water and immediate camera follow</small></span><input type="checkbox" data-setting="reducedMotion" ${settings.reducedMotion ? 'checked' : ''}></label><label class="setting-row"><span>Exploration guidance<small>Full labels and routes, or nearby labels with quieter paths. The maps work either way.</small></span><select data-setting="guidance"><option value="full" ${settings.guidance !== 'explore' ? 'selected' : ''}>Full guidance</option><option value="explore" ${settings.guidance === 'explore' ? 'selected' : ''}>Explore with fewer markers</option></select></label><label class="setting-row"><span>Reading size<small>Scripture, dialogue, the journal and notices</small></span><select data-setting="textSize"><option value="standard" ${settings.textSize === 'standard' ? 'selected' : ''}>Standard</option><option value="large" ${settings.textSize === 'large' ? 'selected' : ''}>Large</option></select></label><button class="secondary-button full-width" data-action="help">${icon('help')} Controls &amp; how to play</button><button class="secondary-button full-width" data-action="replay-opening">${icon('dawn')} Watch the opening again</button></div></div>${started ? '<button class="secondary-button settings-rest" data-action="logout">Rest for now</button><button class="text-button new-journey" data-action="new-journey">Start a new journey…</button>' : ''}`,
        true,
      ),
      !wasSettings,
    );
    if (!wasSettings) return;
    const body = this.overlay.querySelector('.panel-body');
    if (body) body.scrollTop = scroll;
    const surface = this.overlay.firstElementChild;
    requestAnimationFrame(() => {
      // A save refresh must keep the selected slot, while respecting any newer focus or menu.
      if (this.panel !== 'settings' || this.overlay.firstElementChild !== surface || !focusLost())
        return;
      if (restore) {
        const control = [...this.overlay.querySelectorAll<HTMLElement>('[data-setting],[id]')].find(
          (node) => (setting && node.dataset.setting === setting) || (id && node.id === id),
        );
        if (control) control.focus({ preventScroll: true });
        else restoreFocus(this.overlay, action, value);
        this.revealReadingFocus();
      }
    });
  }
  help(): void {
    this.hints.reset();
    this.setHintsFaded(false);
    const sailing = this.currentState?.region === 'galilee-water';
    // Rows marked desktop name keys, tabs or a right click that a touch screen does not have. A
    // control named as a pair reads one way under a mouse and the other under a finger.
    // 'desktop' rows need keys or a mouse; 'frame' rows name the classic frame's own tabs, and
    // 'compact' rows say where the other layouts keep what those tabs hold.
    const rows: [string | [string, string], string, ('desktop' | 'frame' | 'compact')?][] = [
      [
        sailing ? ['Click open water', 'Tap open water'] : ['Click the ground', 'Tap the ground'],
        sailing ? 'Steer to a point' : 'Walk to a place',
      ],
      [
        ['Click the minimap', 'Tap the minimap'],
        sailing
          ? 'Steer to that point; the flag clears when you arrive'
          : 'Walk to that point; the flag clears when you arrive',
      ],
      ['Compass / world map orb', 'Look north / open local destinations'],
      [['Right-click the compass', 'Hold the compass'], 'Look north, east, south or west'],
      ['Run orb beside the map', 'Run or walk; energy refills as you walk'],
      ['Emotes tab', 'Wave, bow, cheer, clap and other gestures'],
      ['Music tab', 'Replay any score you have heard; a red one says where it plays', 'frame'],
      ['Rest tab', 'Save and return to the title', 'frame'],
      ['Settings', 'Music, sound, saved journeys and rest', 'compact'],
      [
        '1–9 / Space in conversation',
        'Choose an answer / continue a single answer; ↑ / ↓ step through them',
        'desktop',
      ],
      ['Enter', 'Say something aloud; start with red: or wave: to color or move it', 'desktop'],
      [
        ['Click a person or object', 'Tap a person or object'],
        sailing
          ? 'Steer over and interact; names and map destinations work too'
          : 'Walk over and interact; names and map destinations work too',
      ],
      [['Right-click a world target', 'Hold a world target'], 'Choose an action or Examine it'],
      [
        'World name: Shift+F10 / Menu key',
        'Open Choose Option; ↑ / ↓ selects, Enter confirms, Escape cancels',
        'desktop',
      ],
      [
        `${(['KeyW', 'KeyA', 'KeyS', 'KeyD'] as const).map(keyCap).join(' ')} / arrow keys`,
        sailing ? 'Steer relative to the camera' : 'Move relative to the camera',
        'desktop',
      ],
      [keyCap('KeyE'), 'Interact with a nearby person or place', 'desktop'],
      [['Middle or right mouse drag', 'Drag with two fingers'], 'Rotate the camera'],
      [['Mouse wheel / zoom buttons', 'Pinch / zoom buttons'], 'Zoom in or out'],
      [[`${keyCap('KeyQ')} / rotate buttons`, 'Rotate buttons'], 'Rotate the view'],
      [keyCap('KeyR'), 'Reset the camera', 'desktop'],
      ['J / I / M', 'Journal / satchel / map', 'desktop'],
      ['Escape', 'Pause or close a menu', 'desktop'],
    ];
    this.show(
      'help',
      this.panelShell(
        'Find your own pace',
        'A LITTLE GUIDANCE',
        `<p class="panel-lead guide-lead">Follow the story card to continue your current story, or wander and explore at your own pace. There is no combat or timer. If a route doesn’t match the clues, your observations stay in the journal and you can try again.</p><dl class="controls-list">${rows.map(([key, value, only]) => `<div${only ? ` class="${only}-only"` : ''}><dt>${typeof key === 'string' ? key : `<span class="pointer-key">${key[0]}</span><span class="touch-key">${key[1]}</span>`}</dt><dd>${value}</dd></div>`).join('')}</dl><p class="content-note">Progress is stored in this browser. Export a save from Settings before clearing browser data or changing devices.</p>`,
      ),
    );
  }
  /** The folded note a reader has just pressed open, rather than one a redrawn page restores. */
  private lastPress?: { control: HTMLElement; at: number };
  private pressedNote?: Element;
  private readonly onNotePressed = (e: Event) => {
    const pressed = e.target instanceof Element ? e.target.closest<HTMLElement>('button,a') : null;
    this.lastPress = pressed ? { control: pressed, at: performance.now() } : undefined;
    const summary = e.target instanceof Element ? e.target.closest('summary') : null;
    const note = summary?.parentElement;
    this.pressedNote = note && !note.hasAttribute('open') ? note : undefined;
  };
  /**
   * A note opened near the foot of its page showed its first line and left the rest below the
   * fold. The page moves up by what is hidden, keeping the line that was pressed in sight.
   */
  private readonly onNoteOpened = (e: Event) => {
    const note = this.pressedNote;
    if (!note || e.target !== note || !note.hasAttribute('open')) return;
    this.pressedNote = undefined;
    let page = note.parentElement;
    while (page && page.scrollHeight <= page.clientHeight + 1) page = page.parentElement;
    if (!page || !this.root.contains(page) || !/auto|scroll/.test(getComputedStyle(page).overflowY))
      return;
    const head = page.getBoundingClientRect().top + page.clientTop;
    const { top, bottom } = note.getBoundingClientRect();
    const hidden = bottom + 8 - (head + page.clientHeight);
    if (hidden > 0) page.scrollTop += Math.max(0, Math.min(hidden, top - head - 8));
  };
  /** A scene's reading stops between two lines, and says what is left below it. */
  private fitScene(): void {
    const reading = this.sceneControls.querySelector<HTMLElement>('.scene-reading');
    if (reading) fitReadingFold(reading);
    this.updateSceneMore();
  }
  /**
   * A short screen can hold a scene's narration and leave its Scripture below the fold of the
   * reading: say so, as the classic interface marks a list with more below, until it is read.
   */
  private updateSceneMore(): void {
    const reading = this.sceneControls.querySelector<HTMLElement>('.scene-reading');
    const cue = this.sceneControls.querySelector<HTMLElement>('.scene-more');
    if (reading) shadeEdges(reading, moreBelow(reading));
    if (!reading || !cue) return;
    // In the smallest windows the whole leaf scrolls, its ways on after its words.
    const page =
      getComputedStyle(this.sceneControls).overflowY === 'auto' ? this.sceneControls : reading;
    const below = moreBelow(page);
    const scripture = reading.querySelector('.scene-scripture');
    const unseen =
      !!scripture &&
      scripture.getBoundingClientRect().top > page.getBoundingClientRect().bottom - 24;
    cue.hidden = !below;
    const text = unseen ? 'Scripture below ↓' : 'More below ↓';
    if (cue.textContent !== text) cue.textContent = text;
  }
  /**
   * A window's reading says when more of it waits below the fold, as a scene's does. A light box
   * at the foot of a conversation, or answers pinned there, hid the scroll shadow that marked
   * it, and a journal cut at a quest's buttons said nothing either. The cue keeps to the
   * window's footer, clear of the reading and of the fold, which measures only the reading.
   */
  private updatePanelMore(): void {
    this.overlay
      .querySelectorAll<HTMLElement>(
        '.panel > .panel-body, .work-body, .dialogue-compact-reading .dialogue-text',
      )
      .forEach((page) => shadeEdges(page, moreBelow(page)));
    this.updateAnswersMore();
    this.updateWelcomeMore();
    // The work panel's cue hangs at the head of its footer, whose buttons fill the row.
    const work = this.overlay.querySelector<HTMLElement>('.work-panel > .work-body');
    const more = work?.parentElement?.querySelector<HTMLElement>('.work-footer > .reading-more');
    if (work && more) more.hidden = !moreBelow(work);
    const body = this.overlay.querySelector<HTMLElement>(':scope > .panel > .panel-body');
    const panel = body?.parentElement;
    const footer = panel?.querySelector<HTMLElement>(':scope > .panel-footer');
    if (!body || !panel || !footer) return;
    const below = moreBelow(body);
    // A window shown without its footer, as a conversation is on a phone, hangs the cue at the
    // foot of the answers pinned below its reading, where a footer would have shown it: above
    // them it lay over the last line in sight, and within their top over "Select an Option".
    const footless = getComputedStyle(footer).display === 'none';
    const home = footless ? panel : footer;
    let cue = panel.querySelector<HTMLElement>(
      ':scope > .reading-more, :scope > .panel-footer > .reading-more',
    );
    if (!cue) {
      if (!below) return;
      cue = document.createElement('div');
      cue.className = 'reading-more';
      cue.setAttribute('aria-hidden', 'true');
      cue.textContent = 'More below ↓';
    }
    if (cue.parentElement !== home) {
      if (footless) panel.append(cue);
      else footer.prepend(cue);
    }
    cue.hidden = !below;
    if (!footless) {
      cue.style.removeProperty('top');
      return;
    }
    if (!below) return;
    // The docked satchel stands on the tabs, and its cue inside its foot rather than across them.
    if (this.satchelBeside) {
      cue.style.top = `${panel.clientHeight - cue.offsetHeight - 1}px`;
      return;
    }
    const answers = [
      ...body.querySelectorAll<HTMLElement>(
        ':scope > .context-actions, :scope > * > .context-actions',
      ),
    ].find((node) => node.offsetHeight > 0);
    // With something to read beneath the answers, it is the window's own foot that says so.
    const last = answers && atFootOf(answers, body) ? answers : body;
    // A notice stands between the reading and that foot: hung from the reading, the cue lay across
    // the notice's upper frame, against its first line, and moved again as the notice left.
    if (panel.querySelector(':scope > #toast:not([hidden])')) {
      cue.style.top = `${panel.clientHeight - 2}px`;
      return;
    }
    const foot = last.getBoundingClientRect().bottom;
    const top = foot - panel.getBoundingClientRect().top - panel.clientTop;
    // Straddling their foot, over the parchment that covers the reading's padding beneath them.
    cue.style.top = `${Math.round(top - (last === body ? 1 : 4))}px`;
  }
  /**
   * The answers of a chatbox taller than its room run on past its foot, where the third of Simon's
   * three was out of sight on a phone held wide with nothing to say so. The line that tells where
   * the words come from may wait below without a word: it is no answer.
   */
  private updateAnswersMore(): void {
    const box = this.overlay.querySelector<HTMLElement>(':scope > .dialogue-box');
    // The way into the work, or back to it, stands below the answers and is pressed as they are.
    const last = [
      ...(box?.querySelectorAll<HTMLElement>(
        '.dialogue-choices button:last-child, [data-action="work-open"]',
      ) ?? []),
    ].at(-1);
    const foot = box ? box.getBoundingClientRect().bottom - box.clientTop : 0;
    this.frameCue(
      'answers-more',
      box,
      false,
      !!last && last.getBoundingClientRect().bottom > foot + 2,
    );
  }
  /**
   * The title's card runs on past its foot in a low window. Opening "Where you left off" there put
   * the button that continues the journey out of sight, with nothing to say that it had only moved.
   */
  private updateWelcomeMore(): void {
    const card = this.overlay.querySelector<HTMLElement>(':scope > .welcome-card');
    const runsOn = !!card && card.scrollHeight - card.clientHeight > 2;
    this.frameCue('welcome-more', card, runsOn && card.scrollTop > 2, runsOn && moreBelow(card));
  }
  /** A cue on the foot of a frame that stands alone in the overlay, made when first needed. */
  private frameCue(kind: string, frame: HTMLElement | null, above: boolean, below: boolean): void {
    let cue = this.overlay.querySelector<HTMLElement>(`:scope > .${kind}`);
    if (!frame || (!cue && !above && !below)) {
      cue?.remove();
      return;
    }
    if (!cue) {
      cue = document.createElement('div');
      cue.className = `tray-more ${kind}`;
      cue.setAttribute('aria-hidden', 'true');
      this.overlay.append(cue);
    }
    this.wearCue(cue, frame, above, below);
  }
  private measureWork(): void {
    this.fitScene();
    // The map's destinations stop between two entries rather than through one.
    const destinations = this.overlay.querySelector<HTMLElement>('.map-destinations');
    if (destinations) fitRowFold(destinations);
    this.updateListMore();
    // A neighbour's long speech stops between two lines above the answers pinned below it. A
    // homecoming or a piece of work holds them one step in; a piece of work can also hold an
    // empty set of its own ahead of the answers shown, so the answers are the ones in sight.
    const speech = this.overlay.querySelector<HTMLElement>('.conversation-context > .panel-body');
    if (speech)
      fitReadingFold(
        speech,
        60,
        [
          ...speech.querySelectorAll<HTMLElement>(
            ':scope > .context-actions, :scope > * > .context-actions',
          ),
        ].find((answers) => answers.offsetHeight > 0),
      );
    // A notice shown in the window above its footer takes room from the speech, and gives it
    // back as it fades, with the window itself no larger or smaller.
    if (speech !== this.watchedSpeech) {
      if (this.watchedSpeech) this.workObserver?.unobserve(this.watchedSpeech);
      if (speech) this.workObserver?.observe(speech);
      this.watchedSpeech = speech ?? undefined;
    }
    this.updatePanelMore();
    // Each line of a story's dialogue sizes its box afresh; a notice above it keeps clear.
    const story = this.storyDialogue();
    if (story !== this.watchedStory) {
      if (this.watchedStory) this.workObserver?.unobserve(this.watchedStory);
      if (story) this.workObserver?.observe(story);
      this.watchedStory = story ?? undefined;
    }
    if (story)
      this.setNoticeClearance(
        this.root.clientHeight,
        this.hudReservations
          .filter(({ node, lower }) => lower && node.offsetHeight > 0)
          .map(({ node, lower }) => ({ lower, rect: node.getBoundingClientRect() })),
      );
    layoutDialogueReading(this.overlay);
    const reading = this.sceneControls.hidden
      ? undefined
      : this.sceneControls.getBoundingClientRect();
    const chat = this.root.querySelector<HTMLElement>('.traveler-card')?.getBoundingClientRect();
    this.actions.readingLayout?.(
      reading
        ? {
            left: reading.left,
            top: reading.top,
            right: reading.right,
            bottom: reading.bottom,
            chatbox:
              chat && chat.width && chat.height
                ? { left: chat.left, top: chat.top, right: chat.right, bottom: chat.bottom }
                : undefined,
          }
        : undefined,
    );
    const panel = this.overlay.querySelector<HTMLElement>('.work-panel');
    const bounds = panel?.getBoundingClientRect();
    this.actions.workLayout?.(
      bounds
        ? { left: bounds.left, top: bounds.top, right: bounds.right, bottom: bounds.bottom }
        : undefined,
    );
    const conversation = this.overlay.querySelector<HTMLElement>('[data-conversation-person]');
    if (conversation) {
      const r = conversation.getBoundingClientRect();
      this.actions.presentationLayout?.(
        conversation.dataset.conversationPerson,
        { left: r.left, top: r.top, right: r.right, bottom: r.bottom },
        this.conversationPaused,
      );
    } else this.actions.presentationLayout?.();
    const look = this.overlay
      .querySelector<HTMLElement>(':scope > .dialogue-box:not([data-conversation-person])')
      ?.getBoundingClientRect();
    this.actions.lookLayout?.(
      look && { left: look.left, top: look.top, right: look.right, bottom: look.bottom },
    );
  }
  /**
   * A neighbor's words say where they come from on the line under them, as Simon's do in the
   * story's own dialogue, rather than in a heading of each region's own style above the speech.
   */
  private footProvenance(): void {
    const surface = this.overlay.querySelector<HTMLElement>('.conversation-context');
    const source = [
      ...(surface?.querySelectorAll<HTMLElement>(
        '.panel-body .eyebrow, .panel-body .caption-source',
      ) ?? []),
    ].find((el) => /^original\b/i.test(el.textContent?.trim() ?? ''));
    if (!surface || !source) return;
    const text = source
      .textContent!.split('·')
      .map((part) => part.trim())
      // Shouted headings read in sentence case; a line already written so keeps its names.
      .map((part) => (part === part.toUpperCase() ? part[0] + part.slice(1).toLowerCase() : part))
      .join(' · ')
      .replace(/^Original conversation\b/, 'Original dialogue');
    const foot = document.createElement('div');
    foot.className =
      'dialogue-source conversation-source' +
      (source.classList.contains('caption-source') ? ' caption-source' : '');
    foot.innerHTML = `${icon('quote')}<span>${esc(text)}</span>`;
    const home = source.closest('.home-encounter');
    source.remove();
    (home ?? surface.querySelector('.panel-body'))?.append(foot);
    // The page has lost a line at its head and gained one at its foot since it was fitted.
    this.measureWork();
  }
  /** Gives a conversation its chathead; while the traveler answers, the traveler's own. */
  private decorateConversation(idOrName: string, answering = false): void {
    const person = personIdentity(idOrName);
    const surface = this.overlay.querySelector<HTMLElement>('[role="dialog"]');
    if (!person || !surface) return;
    this.conversationPartner = person.id;
    surface.dataset.conversationPerson = person.id;
    this.workObserver?.observe(surface);
    this.root.classList.add('conversing');
    this.overlay.classList.add('conversation-overlay');
    if (this.panel === 'context') surface.classList.add('conversation-context');
    const portrait = this.overlay.querySelector('.dialogue-portrait');
    const art = `<img src="${esc(answering ? portraitUrl('traveler') : portraitUrl(person.asset, person.id))}" width="192" height="224" alt="" decoding="async" class="speaker-portrait"/>`;
    if (portrait) portrait.innerHTML = art;
    else
      surface
        .querySelector('.panel-header')
        ?.insertAdjacentHTML('afterbegin', `<div class="context-portrait">${art}</div>`);
    const header = surface.querySelector('header');
    header?.insertAdjacentHTML(
      'beforeend',
      `<button class="conversation-motion text-button" data-action="conversation-pause" aria-pressed="${this.conversationPaused}">${this.conversationPaused ? 'Resume motion' : 'Pause motion'}</button>`,
    );
    this.measureWork();
  }
  toggleObjective(): void {
    this.objectiveExpanded = !this.objectiveExpanded;
    this.questPlace = undefined;
    this.questRead = false;
    this.renderObjective();
    // Its foot is pinned, so an opened card reads from its title.
    if (this.objectiveExpanded) this.quest.scrollTop = 0;
    this.questLead = 0;
    const toggle = this.quest.querySelector<HTMLElement>('.objective-toggle') ?? undefined;
    this.pendingQuestReveal = toggle;
    this.placeNotice(true);
    this.revealInQuest(toggle);
    if (this.objectiveExpanded) this.leadWithSteps();
  }
  /**
   * An opened card reads from its title, but under a notice on a small phone the title and the
   * objective were all it had room for, and Show steps showed no step. There it opens on them,
   * on the current one if the first ones fill it. What crowds the card is measured with the
   * world's names, on a clock of its own, and three frames of a quick screen passed before it;
   * a card the reader has moved since is left alone.
   */
  private leadWithSteps(frames = 3, until = performance.now() + 300): void {
    const card = this.quest;
    const steps = card.querySelector<HTMLElement>('.quest-steps');
    const links = card.querySelector<HTMLElement>('.objective-toggle');
    if (!this.objectiveExpanded || card.scrollTop > 0 || !steps?.firstElementChild || !links)
      return;
    if (this.questRead) return;
    const fold = links.getBoundingClientRect().top + 6;
    const squeezed = this.root.style.getPropertyValue('--quest-notice-max-height') !== '';
    if (squeezed && steps.firstElementChild.getBoundingClientRect().bottom > fold) {
      const top = card.getBoundingClientRect().top + card.clientTop + 6;
      const list = steps.getBoundingClientRect().top - top;
      const current = steps.querySelector('.current')?.getBoundingClientRect();
      card.scrollTop = current && current.bottom - list > fold ? current.top - top : list;
      this.questLead = card.scrollTop;
      this.updateQuestMore();
    } else if (frames > 0 || performance.now() < until)
      requestAnimationFrame(() => this.leadWithSteps(frames - 1, until));
  }
  /** The opened card's two links, which stand at its foot however it is scrolled. */
  private pinnedInQuest(control: Element): boolean {
    return this.objectiveExpanded && control.matches('.objective-toggle, .quest-story-selector');
  }
  /**
   * Keeps a control just used in sight where the card has to scroll. The steps open above the
   * toggle that opened them, and on a phone held wide they pushed it under the card's foot:
   * Hide steps was out of sight, in a card with nothing to say that it scrolls. Only the
   * card's own page moves.
   */
  private revealInQuest(control?: HTMLElement): void {
    if (control && this.pinnedInQuest(control)) return;
    const card = this.quest;
    if (!control?.isConnected || !card.contains(control) || card.scrollHeight <= card.clientHeight)
      return;
    const top = card.getBoundingClientRect().top + card.clientTop;
    const bottom = top + card.clientHeight;
    const box = control.getBoundingClientRect();
    const foot = parseFloat(getComputedStyle(card).paddingBottom) || 0;
    if (box.bottom > bottom) card.scrollTop += box.bottom - bottom + foot;
    else if (box.top < top) card.scrollTop -= top - box.top;
    else return;
    this.questPlace = undefined;
  }
  private renderObjective(): void {
    this.quest.classList.toggle('objective-expanded', this.objectiveExpanded);
    this.quest
      .querySelectorAll<HTMLElement>('.quest-details')
      .forEach((el) => (el.hidden = !this.objectiveExpanded));
    const toggle = this.quest.querySelector<HTMLButtonElement>('.objective-toggle');
    if (toggle) {
      toggle.textContent = this.objectiveExpanded ? 'Hide steps' : 'Show steps';
      toggle.setAttribute('aria-expanded', String(this.objectiveExpanded));
    }
    this.updateQuestMore();
  }
  work(state: GameState, target: string, feedback = '', preview?: ScreenPreview): boolean {
    if (!workTarget(state, target)) return false;
    const wasWork = this.panel === 'work';
    const active =
      document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    const restore = wasWork && !!active && this.overlay.contains(active);
    const action = active?.dataset.action,
      value = active?.dataset.value;
    const hintAction =
      action === 'galilee-hint' || (action === 'harbor-action' && value === 'hint');
    const open = [...this.overlay.querySelectorAll<HTMLDetailsElement>('details[open]')].map(
      (node) => node.className,
    );
    const previous = this.overlay.querySelector<HTMLElement>('.work-panel');
    const newFeedback =
      !!feedback.trim() &&
      (previous?.dataset.workTarget !== target ||
        previous?.querySelector('.work-result')?.textContent?.trim() !== feedback.trim());
    const scroll = this.overlay.querySelector('.work-body')?.scrollTop ?? 0;
    // Mount an empty live region before updating its text, so feedback is announced
    // even when an action also replaces the list of available controls.
    this.show('work', workSurface(state, target, '', preview), !wasWork);
    // Known before the work is first drawn, or its frame would shift as soon as it was.
    if (!wasWork) this.measureWork();
    const surface = this.overlay.firstElementChild;
    if (wasWork) {
      this.overlay.querySelectorAll<HTMLDetailsElement>('details').forEach((node) => {
        if (open.includes(node.className)) node.open = true;
      });
      const body = this.overlay.querySelector('.work-body');
      if (body) body.scrollTop = scroll;
    }
    const body = this.overlay.querySelector<HTMLElement>('.work-body');
    const readingTop = body?.scrollTop;
    const focusOwner = document.activeElement;
    requestAnimationFrame(() => {
      if (this.overlay.firstElementChild !== surface) return;
      this.measureWork();
      const focusTaken = wasWork && document.activeElement !== focusOwner && !focusLost();
      // Restore only focus the re-render dropped; a control focused since then keeps it.
      if (restore && focusLost()) {
        const summary =
          hintAction && !this.overlay.querySelector('.work-hints button')
            ? this.overlay.querySelector<HTMLElement>('.work-hints summary')
            : undefined;
        if (summary) summary.focus();
        else restoreFocus(this.overlay, action, value, active?.dataset.workId);
      }
      const result = this.overlay.querySelector('.work-result');
      if (!result) return;
      const readingUnchanged = body?.scrollTop === readingTop;
      result.textContent = feedback;
      // The landing plan's own result line gives way while the same words are the feedback.
      const planned = this.overlay.querySelector<HTMLElement>('.harbor-test-result');
      if (planned)
        planned.hidden = !!feedback.trim() && planned.textContent?.trim() === feedback.trim();
      // Words the status line under the title already shows, a spring's tested water, are
      // said once on the page: the status line changes in place over the controls, and the
      // result is only announced.
      const status = this.overlay.querySelector('.work-state')?.textContent?.trim();
      result.classList.toggle('sr-only', !!feedback.trim() && status === feedback.trim());
      if (!body || focusTaken || !readingUnchanged) return;
      // The temporary empty live region can clamp scrolling or move a browser anchor.
      // Restore the owned position after its text has regained its actual height.
      if (wasWork && body.scrollTop !== scroll) body.scrollTop = scroll;
      if (!newFeedback) return;
      // Reveal only a new result, without moving focus or any outer reading surface.
      const viewport = body.getBoundingClientRect();
      const top = viewport.top + body.clientTop;
      const bottom = top + body.clientHeight;
      const message = result.getBoundingClientRect();
      if (message.height > body.clientHeight || message.top < top)
        body.scrollTop += message.top - top;
      else if (message.bottom > bottom) body.scrollTop += message.bottom - bottom;
    });
    return true;
  }
  addWorkReturn(target: string): void {
    const entry = this.overlay.querySelector<HTMLElement>('[data-action="work-open"]');
    if (entry) entry.textContent = 'Return to the work';
    else
      this.overlay
        .querySelector('.panel-body,.dialogue-main')
        ?.insertAdjacentHTML(
          'beforeend',
          '<button class="secondary-button return-to-work" data-action="work-open" data-value="' +
            esc(target) +
            '">Return to the work</button>',
        );
  }
  addWorkEntry(target: string): void {
    this.overlay
      .querySelector('.dialogue-choices')
      ?.insertAdjacentHTML(
        'afterend',
        '<button class="secondary-button" data-action="work-open" data-value="' +
          esc(target) +
          '">Work in the world</button>',
      );
  }
  /** A press that asked "are you sure?" and waits for its second; see `confirmed`. */
  private armed?: {
    button: HTMLElement;
    label: string;
    note?: HTMLElement | null;
    at: number;
    timer: ReturnType<typeof setTimeout>;
    release: () => void;
    held: (e: KeyboardEvent) => void;
  };
  private static readonly CONFIRM_PAUSE = 400;
  private static readonly CONFIRM_STAYS = 4000;
  /** A phone's or browser's Back closes the open window, as Escape does, before it leaves. */
  private readonly back = new BackCloses(() => {
    if (this.panel && !(this.panel === 'work' && this.openSide)) this.actions.action('close');
    else this.closeSidePanels();
  });
  private regionBusy = false;
  private actionPending = false;
  private worldPaused = true;
  private graphicsPaused = false;
  private pausedWorldFocus?: HTMLButtonElement;
  setGraphicsPaused(paused: boolean): void {
    this.graphicsPaused = paused;
    this.root.dataset.graphicsPaused = String(paused);
    if (paused) {
      this.activeWalkTarget = undefined;
      this.renderTravelStatus();
    }
    this.pauseWorldControls();
  }
  setWorldPaused(paused: boolean): void {
    this.worldPaused = paused;
    this.minimap.setPaused(paused);
    // World.setPaused stops its path; reflect that handoff even without a render frame.
    if (paused) {
      this.activeWalkTarget = undefined;
      this.minimap.clearDestination();
      this.renderTravelStatus();
    }
    this.labels.inert = paused;
    for (const control of this.hud.querySelectorAll<HTMLElement>(
      '#action-tray, #nearby-action, .camera-controls',
    ))
      control.inert = paused;
    this.pauseWorldControls();
  }
  private pauseWorldControls(): void {
    let pausedInspection = false;
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('button[data-action]')) {
      if (
        !button.hasAttribute('data-world-action') &&
        !requiresWorldView(button.dataset.action!, button.dataset.value)
      )
        continue;
      const paused = this.graphicsPaused || (this.panel === 'work' && this.worldPaused);
      if (this.graphicsPaused && this.panel !== 'work' && this.overlay.contains(button))
        pausedInspection = true;
      if (paused) {
        if (button.dataset.pauseDisabled === undefined) {
          button.dataset.pauseDisabled = String(button.disabled);
          if (document.activeElement === button) this.pausedWorldFocus = button;
        }
        button.disabled = true;
      } else if (button.dataset.pauseDisabled !== undefined) {
        button.disabled = button.dataset.pauseDisabled === 'true';
        delete button.dataset.pauseDisabled;
      }
    }
    const note = this.overlay.querySelector('[data-graphics-pause]');
    if (!pausedInspection) note?.remove();
    else if (!note) {
      const message = document.createElement('p');
      message.className = 'held-notice';
      message.dataset.graphicsPause = '';
      message.setAttribute('role', 'status');
      message.textContent = 'Graphics paused. Physical actions will resume when the view returns.';
      const body = this.overlay.querySelector('.panel-body,.dialogue-main');
      const header = body?.querySelector(':scope > header');
      if (header) header.after(message);
      else body?.prepend(message);
    }
    this.renderCameraDisclosure();
    if (
      this.pausedWorldFocus &&
      !this.graphicsPaused &&
      (this.panel !== 'work' || !this.worldPaused) &&
      // Context restoration precedes syncPause; wait until the disclosure is live.
      (this.pausedWorldFocus !== this.cameraToggle || !this.worldPaused)
    ) {
      const button =
        this.pausedWorldFocus === this.cameraToggle && this.cameraToggle.hidden
          ? this.cameraCommands.querySelector<HTMLButtonElement>('[data-action="reset-camera"]')!
          : this.pausedWorldFocus;
      this.pausedWorldFocus = undefined;
      if (button.isConnected && !button.disabled && focusLost())
        button.focus({ preventScroll: true });
    }
  }
  setActionPending(pending: boolean): void {
    this.actionPending = pending;
    if (!pending) for (const notice of this.outcomes.splice(0)) this.toast(notice);
    this.root.dataset.actionPending = String(pending);
    this.root.setAttribute('aria-busy', String(pending || this.regionBusy));
  }
  setBusy(busy: boolean): void {
    this.regionBusy = busy;
    this.root.inert = busy;
    this.root.setAttribute('aria-busy', String(busy || this.actionPending));
  }
  setScenePaused(paused: boolean): void {
    this.scenePaused = paused;
    if (this.currentState && isPresenting(this.currentState)) {
      const button = this.sceneControls.querySelector<HTMLButtonElement>(
        '[data-action="scene-pause"]',
      );
      if (button) {
        button.textContent = paused ? 'Resume motion' : 'Pause motion';
        button.setAttribute('aria-pressed', String(paused));
      }
    }
  }
  focusScene(): void {
    // Without scrolling: where the leaf scrolls whole, that would pass over the scene's words.
    this.sceneControls
      .querySelector<HTMLElement>('.scene-continue')
      ?.focus({ preventScroll: true });
    // Safari brings the focused button into view a moment later all the same, for whatever was
    // focused with scrolling just before it.
    const leaf = this.sceneControls;
    const place = leaf.scrollTop;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (leaf.scrollTop !== place) leaf.scrollTop = place;
      }),
    );
  }
  transcript(state: GameState, chapter?: string): void {
    const account =
      chapter === 'lake' || chapter === 'roof' || chapter === 'nain' || chapter === 'storm'
        ? chapter
        : accountFor(state);
    this.show(
      'transcript',
      this.panelShell(
        account === 'storm'
          ? 'Peace, be still'
          : account === 'nain'
            ? 'At the gate'
            : account === 'roof'
              ? 'Through the roof'
              : 'Into the deep',
        'THE COMPLETE SCENE TRANSCRIPT',
        account === 'storm'
          ? stormTranscript()
          : account === 'nain'
            ? nainTranscript()
            : account === 'roof'
              ? roofTranscript()
              : transcriptView(state),
        true,
      ),
    );
  }
  sceneSummary(state: GameState): void {
    this.show(
      'scene-summary',
      this.panelShell(
        'Finish with a summary',
        'CONTINUE AT YOUR OWN PACE',
        state.region === 'storm-account'
          ? stormSummary(state)
          : state.region === 'nain-account'
            ? nainSummary(state)
            : state.region === 'roof-account'
              ? roofSummary(state)
              : sceneSummaryView(state),
      ),
    );
  }
  recap(state: GameState): void {
    this.show(
      'recap',
      this.panelShell('Your journey so far', 'RETURN AT YOUR OWN PACE', recap(state), true),
    );
  }
  replayLibrary(state: GameState): void {
    this.show(
      'replay-library',
      this.panelShell(
        'Gospel scene library',
        'REVISIT A COMPLETED ACCOUNT',
        replayLibrary(state),
        true,
      ),
    );
    // Chosen from within a replay, the library opens at the scene being read, held down, as the
    // classic quest list keeps its place.
    const reading = this.overlay.querySelector<HTMLElement>(
      '.replay-library [aria-current="step"]',
    );
    if (reading)
      requestAnimationFrame(() => {
        if (!reading.isConnected) return;
        reading.focus({ preventScroll: true });
        reading.scrollIntoView({ block: 'center' });
      });
  }
  diagnostics(data: Diagnostics): void {
    const rows = Object.entries(data)
      .filter(([key]) => key !== 'assets' && key !== 'inventory')
      .map(
        ([key, value]) =>
          '<tr><th scope="row">' + esc(key) + '</th><td>' + esc(String(value)) + '</td></tr>',
      )
      .join('');
    this.show(
      'diagnostics',
      this.panelShell(
        'Local rendering snapshot',
        'DIAGNOSTICS · NO TELEMETRY',
        '<p>This snapshot describes this browser and graphics setting. FPS is sampled immediately before opening this panel; it is not a hardware compatibility certification.</p><table class="diagnostics-table">' +
          rows +
          '</table><h3>Authored assets</h3><p>Placed geometry, enabled geometry and geometry submitted in the most recent frame. Offscreen objects may be enabled without being drawn.</p><table class="asset-diagnostics"><thead><tr><th>Asset</th><th>Placed</th><th>Enabled</th><th>Drawn</th></tr></thead><tbody>' +
          Object.entries(data.assets)
            .map(
              ([id, a]) =>
                `<tr data-asset="${esc(id)}"><th scope="row">${esc(id)}</th><td>${a.placed}</td><td>${a.enabled}</td><td>${a.drawn}</td></tr>`,
            )
            .join('') +
          '</tbody></table><details><summary>Region download inventory · ' +
          data.inventory.length +
          ' assets</summary><p>' +
          esc(data.inventory.join(', ')) +
          '</p></details>',
      ),
    );
  }
  dialogue(dialogue: Dialogue): void {
    this.show(
      'dialogue',
      `<section class="dialogue-box" role="dialog" aria-modal="true" aria-labelledby="dialogue-speaker">${dialogue.art ? `<div class="dialogue-portrait item-portrait">${itemArtwork(dialogue.art, 'leaf')}</div>` : `<div class="dialogue-portrait">${icon(dialogue.provenance === 'Original narration' ? 'leaf' : 'person')}<span>${icon('marker')}</span></div>`}<div class="dialogue-main"><header><div><h2 id="dialogue-speaker">${dialogue.speaker}</h2><p>${dialogue.subtitle}</p></div><button class="icon-button" data-action="close" aria-label="Leave conversation">${icon('close')}</button></header><p class="dialogue-text reveal ${dialogue.provenance === 'Scripture · WEB' ? 'scripture' : ''}">${dialogue.text}</p><div class="dialogue-choices">${dialogue.choices.map((choice, index) => `<button data-action="choice" data-value="${index}" ${requiresWorldEvent(choice.event) ? 'data-world-action' : ''}><span class="choice-index"><span>${index + 1}</span></span>${this.touch.matches && choice.label === 'Click here to continue' ? 'Tap here to continue' : choice.label}${icon('arrow')}</button>`).join('')}</div><div class="dialogue-source">${icon(dialogue.provenance === 'Scripture · WEB' ? 'scroll' : dialogue.provenance === 'Original narration' ? 'memory' : 'quote')}<span>${dialogue.provenance}${dialogue.reference ? ` <span>·</span> ${dialogue.reference}` : ''}</span></div></div></section>`,
    );
    this.startReveal();
    this.noteInteraction();
    const answering = dialogue.speaker === 'Traveler';
    this.overlay.querySelector('.dialogue-box')?.classList.toggle('traveler-speaks', answering);
    if (dialogue.provenance !== 'Original narration')
      this.decorateConversation(
        answering ? (this.conversationPartner ?? '') : dialogue.speaker,
        answering,
      );
  }
  /** Asked from the title, the footer leads back to it; asked from the saves, a button returns there. */
  /**
   * The journey was begun or continued in another tab, and is no longer saved from this one.
   * The window has no close and no Escape: the one way on from here is to load it again.
   */
  elsewhere(): void {
    this.show(
      'elsewhere',
      '<div class="panel-backdrop"></div><section class="panel elsewhere-panel" role="alertdialog" aria-modal="true" aria-labelledby="panel-title" aria-describedby="elsewhere-lead"><header class="panel-header"><div><p class="eyebrow">One journey at a time</p><h2 id="panel-title">Continued in another tab</h2></div></header><div class="panel-body"><p id="elsewhere-lead" class="panel-lead guide-lead">This journey was begun or continued in another tab or window, so nothing more is saved from this one. Carry on there, or load the journey here to go on from where it now stands.</p><div class="confirm-actions"><button class="primary-button" data-action="reload">Load it here</button></div></div></section>',
    );
  }
  /**
   * A press that would lose a saved journey asks first, where it is: the button names what a
   * second press will do and the row says what is lost. Looking away, or four seconds, takes
   * the question back. Says whether this press is the second one.
   */
  private confirmed(button: HTMLElement): boolean {
    const armed = this.armed;
    if (armed?.button === button) {
      // Two presses run together are one slip of the hand, not an answer.
      if (performance.now() - armed.at < Interface.CONFIRM_PAUSE) return false;
      this.disarm();
      return true;
    }
    this.disarm();
    const note = button.closest('.save-slot')?.querySelector<HTMLElement>('.slot-confirm');
    const label = button.textContent ?? '';
    button.textContent = button.dataset.confirm!;
    button.classList.add('is-armed');
    if (note) note.textContent = button.dataset.confirmNote ?? '';
    const release = () => {
      if (this.armed?.button === button) this.disarm();
    };
    // A key held down presses a button over and over: that is one press, not an answer.
    const held = (e: KeyboardEvent) => {
      if (e.repeat) e.preventDefault();
    };
    button.addEventListener('blur', release, { once: true });
    button.addEventListener('keydown', held);
    this.armed = {
      button,
      label,
      note,
      at: performance.now(),
      timer: setTimeout(release, Interface.CONFIRM_STAYS),
      release,
      held,
    };
    return false;
  }
  private disarm(): void {
    const armed = this.armed;
    if (!armed) return;
    this.armed = undefined;
    clearTimeout(armed.timer);
    armed.button.removeEventListener('blur', armed.release);
    armed.button.removeEventListener('keydown', armed.held);
    armed.button.textContent = armed.label;
    armed.button.classList.remove('is-armed');
    if (armed.note) armed.note.textContent = '';
  }
  confirmNew(fromTitle = false): void {
    this.show(
      'settings',
      this.panelShell(
        'Begin again?',
        'A NEW JOURNEY',
        `<p class="panel-lead guide-lead">Starting again replaces your autosave. Your three manual save slots stay as they are. ${fromTitle ? 'To keep this journey, continue it and save it to a slot first.' : 'Save or export your current journey first if you want to keep it.'}</p><div class="confirm-actions"><button class="primary-button" data-action="confirm-new">Begin a new journey ${icon('arrow')}</button>${fromTitle ? '' : '<button class="secondary-button" data-action="settings">Back to saves</button>'}</div>`,
      ),
    );
  }
  /**
   * Keys 1 to 9, or Space for a lone answer, answer a person met outside the story as they
   * answer its own dialogue. Says whether an answer was given.
   */
  answerConversation(index: number, lone: boolean): boolean {
    const surface = this.overlay.querySelector('.conversation-context');
    if (this.panel !== 'context' || !surface) return false;
    const answers = [...surface.querySelectorAll<HTMLButtonElement>('.context-actions button')];
    const answer = answers[index];
    if ((lone && answers.length !== 1) || !answer || answer.disabled) return false;
    answer.click();
    return true;
  }
  context(id: string, state: GameState): boolean {
    const view = harborContext(id, state) ?? homeContext(id, state) ?? contextView(id, state);
    if (!view) return false;
    this.noteInteraction();
    // A person is introduced by who they are, as the story's own dialogue introduces Simon;
    // a thing or a place by where it stands.
    const person = personIdentity(id);
    const work = workTarget(state, id);
    this.show(
      'context',
      this.panelShell(
        esc(view.title),
        esc((person && personTitle(person.id)) ?? regions[state.region].title.toUpperCase()),
        // The way out to the place itself follows what is said of it, never comes before.
        view.body +
          (work
            ? '<button class="secondary-button return-to-work" data-action="work-open" data-value="' +
              esc(id) +
              `">${work.actions.some((a) => a.event.type === 'journey') ? 'See the landing ' + icon('arrow') : 'Work in the world'}</button>`
            : ''),
      ),
    );
    // At a landing it is one of that place's row of choices, not a row of its own beneath them.
    const row = this.overlay.querySelector('.gate-actions');
    const wayOut = row?.nextElementSibling;
    if (wayOut?.matches('.return-to-work')) row!.append(wayOut);
    this.decorateConversation(id);
    // A person's words with nothing to answer end on the blue line that closes them, as every
    // reply in the classic chatbox does.
    const words = this.overlay.querySelector('.conversation-context .panel-body');
    if (words && !words.querySelector('button'))
      words.insertAdjacentHTML(
        'beforeend',
        `<div class="context-actions"><button data-action="close">${this.touch.matches ? 'Tap' : 'Click'} here to continue</button></div>`,
      );
    this.footProvenance();
    const art = placeArt[id];
    if (art && !this.overlay.querySelector('.context-portrait'))
      this.overlay
        .querySelector('.panel-header')
        ?.insertAdjacentHTML(
          'afterbegin',
          `<div class="context-item-art">${itemArtwork(art)}</div>`,
        );
    return true;
  }
  private mapSvg(large: boolean, position?: Point, state?: GameState): string {
    if (state) {
      const local = neighborhoodMap(state, large, position);
      if (local) return local;
    }
    const id = large ? 'large-map-player' : 'minimap-player';
    // The shore runs on past the map's square as far as the radar reaches.
    const reach = 192 * MAP_REACH,
      shorePoints = Array.from({ length: 25 + 24 * MAP_REACH * 2 }, (_, i) => {
        const y = i * 8 - reach;
        return `${(shoreline(24 - y / 4) + 24) * 4},${y}`;
      });
    return `<svg class="map-svg" viewBox="0 0 192 192" aria-label="Map of Capernaum">${reachRect(MAP_WATER)}<path d="M${-reach} ${-reach}${shorePoints.map((p) => `L${p}`).join('')}H${-reach}Z" fill="#6c8a41"/><path d="M${shorePoints.join('L')}" fill="none" stroke="#ddd0a0" stroke-width="8"/>${capernaumMapScenery()}${capernaumMapIcons()
      .map(
        (i) =>
          `<g class="map-icon" data-map-icon="${i.name}" transform="translate(${(i.at.x + 24) * 4},${(24 - i.at.z) * 4})"><g class="map-icon-glyph"${large ? ' transform="scale(0.65)"' : ''}>${mapIconGlyph(i.name)}</g></g>`,
      )
      .join(
        '',
      )}${(state ? activeInteractables(state) : allInteractables).map((p) => `<circle data-map-place="${p.id}" data-map-kind="${p.kind}" class="${state?.discoveries.some((id) => id === p.id) ? 'map-remembered' : ''} ${state && p.id === markedTarget(state) && !trackedChapter(state).complete(state) ? 'map-target' : ''}" cx="${(p.x + 24) * 4}" cy="${(24 - p.z) * 4}" r="${large ? 2.6 : 2}" fill="#f2dfaa" stroke="#665d43" stroke-width="1"/>`).join('')}<g id="${id}" transform="translate(${((position?.x ?? -1) + 24) * 4},${(24 - (position?.z ?? -3)) * 4})"><circle r="5" fill="#233b36" stroke="#e8d390" stroke-width="1.5"/><path d="m0-3 2 5-2-1-2 1z" fill="#fff1c4"/></g></svg>`;
  }
  dispose(): void {
    this.back.dispose();
    this.disarm();
    for (const release of [...this.holds.splice(0), ...this.itemHolds.splice(0)]) release();
    this.clearQuestNoticeSpace();
    this.shortLandscape.removeEventListener('change', this.onNoticeLayout);
    this.classicFrame.removeEventListener('change', this.onFrameChange);
    window.removeEventListener('resize', this.onMenuResize);
    for (const query of this.layoutQueries) query.removeEventListener('change', this.onMenuResize);
    this.noticeActions.removeEventListener('scroll', this.onActionScroll);
    this.hud.querySelector('#action-tray')?.removeEventListener('scroll', this.onTrayScroll);
    this.routeGuidance.removeEventListener('scroll', this.onRouteScroll);
    this.root.removeEventListener('keydown', this.onRouteKey);
    if (this.routeCueFrame !== undefined) cancelAnimationFrame(this.routeCueFrame);
    this.toastNode.removeEventListener('animationend', this.onPausedNoticeLayout);
    this.toastNode.removeEventListener('click', this.onNoticeClick);
    this.toastNode.removeEventListener('mousedown', this.onNoticePress);
    this.actionScrollObserver.disconnect();
    this.sideObserver.disconnect();
    this.minimap.dispose();
    this.workObserver?.disconnect();
    if (this.workFrame !== undefined) cancelAnimationFrame(this.workFrame);
    this.noticeObserver?.disconnect();
    clearTimeout(this.toastTimer);
    clearTimeout(this.revealTimer);
    this.root.removeEventListener('click', this.onClick);
    this.root.removeEventListener('click', this.onNotePressed, true);
    this.root.removeEventListener('toggle', this.onNoteOpened, true);
    this.root.removeEventListener('change', this.onChange);
    this.root.removeEventListener('input', this.onInput);
    this.root.removeEventListener('pointerdown', this.onPointer);
    document.removeEventListener('pointerdown', this.onWorldPress, true);
    document.removeEventListener('focusin', this.onWorldFocus);
    clearTimeout(this.hoverWatch);
    this.interfaceHint.remove();
    this.root.removeEventListener('pointermove', this.onPointed);
    this.root.removeEventListener('pointerover', this.onInterfaceHover);
    this.root.removeEventListener('pointerleave', this.onInterfaceHover);
    window.removeEventListener('keydown', this.onKey);
  }
}
