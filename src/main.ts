import './ui/harbor.css';
import { harborActions, harborNotice } from './content/harbor/actions';
import {
  workTarget,
  validPreview,
  screenCanMove,
  type ScreenPreview,
} from './content/exploration/work';
import { workCommand } from './ui/views/exploration';
import './ui/connection.css';
import { displayRegion, isPresenting } from './game/connection/accounts';
import { gatewayAsks, routePlan } from './game/connection/routes';
import { gameKey } from './game/keys';
import {
  ACCOUNTS,
  HOME_VISITS,
  HOME_REFLECTIONS,
  type AccountId,
  type HomeVisit,
} from './game/connection/types';
import { STORY_STATUSES, type StoryStatusFilter } from './ui/views/connection';
import './ui/lake.css';
import { normalizeHeading } from './game/lake/navigation';
import { galileeActions } from './content/galilee/actions';
import { practicalActions } from './content/practical';
import { suggestStory } from './content/exploration/suggestions';
import { companyDoorway } from './game/road/progress';
import type { Direction } from './game/galilee/types';
import { traceWater } from './game/galilee/channel';
import { checkArrangement } from './game/galilee/arrangement';
import './ui/galilee.css';
import { STORY_TRACKS } from './game/campaign/types';
import { worldAction, actionMotion, conversationContinues } from './content/campaign/actions';
import './ui/styles.css';
import './ui/episode.css';
import './ui/campaign.css';
import './ui/life.css';
import './ui/road.css';
import './ui/exploration.css';
import './ui/presence.css';
import './ui/osrs.css';
import './ui/high-contrast.css';
import './ui/print.css';
import { MusicUnlocks } from './audio/unlocks';
import { emote } from './content/emotes';
import { heldReturn } from './game/life/objectives';
import { FRESH_RUN, type RunState } from './game/run';
import { cueForState, journeyTracks, trackPlaces } from './content/audio/cues';
import { musicTracks, type TrackId } from './content/audio/music';
import { leavePresentationEvent } from './game/presentation';
import { parseStoryCommand, requiresWorldView, requiresWorldEvent } from './game/commands';
import { motionFor, noticeFor } from './content/notices';
import { dialogueFor, travelerSays, type Dialogue, type Choice } from './content/story';
import { transition } from './game/quest';
import { gateways } from './content/campaign/places';
import { newGame, type GameEvent, type GameState, type Settings } from './game/types';
import { exportName } from './persistence/export-name';
import { importSave, makeSave, MAX_SAVE_BYTES } from './persistence/schema';
import { SaveRepository, SLOT_IDS, type SlotId } from './persistence/saves';
import { JourneyClaim } from './persistence/claim';
import { StayAwake } from './ui/awake';
import { savesKeeper } from './persistence/keep';
import { ToldError, told } from './game/told';
import { KeptOffline } from './persistence/offline';
import { ActionQueue } from './game/action-queue';
import { GameAudio } from './scene/audio';
import { feedbackForEvent } from './content/audio/feedback';
import type { ActionMotion } from './content/campaign/actions';
import { GameRuntime } from './scene/runtime';
import { bindThroughNames } from './scene/through-names';
import { SCENE_IDS } from './game/episode/types';
import { Interface } from './ui/interface';
import { focusLost } from './ui/focus';
import { focusPressed } from './ui/press-focus';
import { JOURNAL_CATEGORIES, type JournalCategory, type JournalFilter } from './ui/views/journal';
import { escapeHtml } from './ui/icons';
import { ColdOpen, ChapterCard, Veil } from './ui/cinematic';
import { accountCards, openingCards, OPENING_PROVENANCE, placeLines } from './content/opening';
import { logoMark } from './ui/logo';
import { regions } from './content/regions';
import { chapters, storyStatus, trackedChapter } from './content/campaign/chapters';

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas')!;
const loading = document.querySelector<HTMLElement>('#loading')!;
const loadingMessage = document.querySelector<HTMLElement>('#loading-message')!;
const saves = new SaveRepository();
const audio = new GameAudio();
let state: GameState = newGame();
let settings: Settings;
const volumeSettings: readonly (keyof Settings)[] = [
  'volume',
  'musicVolume',
  'ambienceVolume',
  'effectsVolume',
];
let world: GameRuntime | undefined;
let lastRun: RunState = FRESH_RUN;
let regionLoading = false;
let scenePaused = false;
let graphicsLost = false;
let started = false;
let conversation: Dialogue | null = null;
let contextId: string | null = null;
/** The place last opened in a close look, which the view keeps in sight. */
let lookingAt: string | undefined;
let working: { target: string; feedback: string; preview?: ScreenPreview } | undefined;
let inspectionWork: string | undefined;
let saveQueue: Promise<unknown> = Promise.resolve();
let menuRequest = 0;
let disposed = false;
let storageWarned = false;
let timer: ReturnType<typeof setInterval> | undefined;
let cinematic = false;
const coldOpen = new ColdOpen();
const veil = new Veil();
// Title cards announce each place and account once per session.
const regionsSeen = new Set<string>();

const ui = new Interface(document.querySelector('#ui')!, {
  action: (name, value) => {
    // A journey that has gone on in another tab has one way forward here: loading it again.
    if (journey.lost) {
      if (name === 'reload') location.reload();
      return;
    }
    if (started || ['begin', 'continue', 'confirm-new', 'load-slot'].includes(name)) audio.unlock();
    if (started && ['journal', 'inventory', 'map', 'settings', 'messages'].includes(name))
      audio.play('page');
    const choice = name === 'choice' ? conversation?.choices[Number(value)] : undefined;
    runAction(() => handleAction(name, value, choice));
  },
  setting: (key, value, preview = false) => {
    if (journey.lost) return;
    if (preview) {
      if (adjustVolume(key, value)) {
        audio.set(settings);
        audio.unlock();
      }
      return;
    }
    if (key === 'sound') audio.set({ ...settings, sound: Boolean(value) });
    audio.unlock();
    runAction(() => updateSetting(key, value));
  },
  workLayout: (rect) => world?.setWorkBounds(rect),
  readingLayout: (rect) => world?.setReadingBounds(rect),
  worldLayout: () => syncPause(),
  walk: (point) => {
    if (world && started && !regionLoading && !graphicsLost && !cinematic && !ui.reading) {
      audio.unlock();
      world.walkTo(point);
      canvas.focus({ preventScroll: true });
    }
  },
  presentationLayout: (id, rect, paused) => world?.setConversation(id, rect, paused),
  lookLayout: (rect) => world?.setCloseLook(lookingAt, rect),
  voice: (text, level, across) => audio.voice(text, level, across),
  importFile: (file) => {
    if (journey.lost) return;
    audio.unlock();
    runAction(() => loadFile(file));
  },
});
// One autosave is kept on a device. The tab a journey was last begun or continued in keeps
// it; a tab that held it before stops saving, so its closing cannot write an older journey
// over the newer one, and says where the journey went.
/** A save to a slot asks the browser not to clear this site's storage; see `persistence/keep.ts`. */
const keepSaves = savesKeeper();
/** A phone's screen is kept from dimming over a reading; see `ui/awake.ts`. */
const awake = new StayAwake();
/** The game itself is kept on the device and opens without a connection; see `persistence/offline.ts`. */
const offline = new KeptOffline();
/** A while into a journey, the places not yet visited are fetched quietly. */
const FILL_AFTER = 20_000;
let fillTimer: ReturnType<typeof setTimeout> | undefined;
const journey = new JourneyClaim(() => {
  awake.play(false);
  menuRequest++;
  conversation = null;
  contextId = null;
  clearWorking();
  inspectionWork = undefined;
  audio.pause();
  ui.setWorldPaused(true);
  world?.setPaused(true);
  ui.saveStatus('Not saved here · open in another tab');
  ui.elsewhere();
});
// Interface constructs the root before the connected title announcer is mounted.
const chapterCard = new ChapterCard(document.querySelector<HTMLElement>('#ui')!);

const actions = new ActionQueue((pending) => ui.setActionPending(pending));
function runAction(action: () => Promise<void>): void {
  if (disposed) return;
  void actions
    .run(async () => {
      if (!disposed) await action();
    })
    .catch(reportError);
}
async function changeRegion(next: GameState, opening = false): Promise<void> {
  if (!world) return;
  const workBefore = working;
  clearWorking();
  inspectionWork = undefined;
  regionLoading = true;
  syncPause();
  const destination = displayRegion(next);
  ui.setBusy(true);
  await veil.cover({
    reduced: settings.reducedMotion,
    eyebrow: next.connection.replay
      ? 'An account revisited'
      : opening
        ? 'The journey begins'
        : 'The journey continues',
    title: regions[destination].title,
    line: placeLines[destination],
  });
  ui.leaveNotice();
  try {
    await world.load(next, (message) => {
      loadingMessage.textContent = message;
    });
    pauseScene(false);
  } catch (error) {
    // A failed transactional replacement keeps the old region usable, including
    // the focused controls that requested boarding. Temporary proposals are discarded.
    if (workBefore && ui.panel === 'work') {
      working = {
        target: workBefore.target,
        feedback: 'The journey could not open. Your work is kept; you can try again.',
      };
      refreshWork();
    }
    throw error;
  } finally {
    regionLoading = false;
    loading.hidden = true;
    ui.setBusy(false);
    syncPause();
    void veil.reveal({ reduced: settings.reducedMotion });
  }
}
/** HUD lines and the once-per-session title card for the displayed place. */
function presentArrival(): void {
  ui.setAtmosphere(world?.atmosphere() ?? '');
  ui.setTraveler(trackedChapter(state).title);
  const region = displayRegion(state);
  if (regionsSeen.has(region)) return;
  regionsSeen.add(region);
  const account = accountCards[region];
  const place = regions[region];
  void chapterCard.show(
    account ?? { eyebrow: place.subtitle.split(' · ')[0] ?? 'Galilee', title: place.title },
    { reduced: settings.reducedMotion },
  );
}
/**
 * The opening before a first journey, or watched again from Settings (`replay`); `veiled` plays
 * it over darkness, where the world behind is not the lake it describes.
 */
async function playOpening(replay = false, veiled = false): Promise<void> {
  cinematic = true;
  syncPause();
  try {
    await coldOpen.play(openingCards, OPENING_PROVENANCE, {
      reduced: settings.reducedMotion,
      veiled,
      replay,
    });
  } finally {
    cinematic = false;
    syncPause();
  }
  if (!settings.openingSeen) {
    settings = { ...settings, openingSeen: true };
    await saves.saveSettings(settings).catch(() => {});
  }
}
function reportError(error: unknown): void {
  console.error(error);
  ui.toast(told(error));
}
function clearWorking(): void {
  working = undefined;
  world?.setWorkFocus();
}
function openWork(id: string): boolean {
  const target = workTarget(snapshot(), id);
  if (!target?.near) return false;
  world?.cancelNavigation();
  conversation = null;
  contextId = id;
  inspectionWork = undefined;
  working = { target: id, feedback: '' };
  ui.work(snapshot(), id);
  world?.setWorkFocus(target);
  syncPause();
  return true;
}
function refreshWork(): void {
  if (!working || ui.panel !== 'work') return;
  const current = snapshot(),
    target = workTarget(current, working.target);
  if (!target?.near) {
    clearWorking();
    ui.close();
    syncPause();
    // The opener's place in the tray passes to another action, which a second Enter would take.
    if (!isPresenting(state)) canvas.focus();
    return;
  }
  if (working.preview && !validPreview(current, working.target, working.preview))
    working.preview = undefined;
  ui.work(current, working.target, working.feedback, working.preview);
  world?.setWorkFocus(target, working.preview);
}
function pause(): void {
  audio.duck(true);
  clearWorking();
  inspectionWork = undefined;
  ui.setWorldPaused(true);
  world?.setPaused(true);
  // The HUD otherwise waits for the slow paused cadence to show where the traveler stopped.
  world?.flushFrame();
  if (started && !regionLoading) void enqueueSave();
}
/** An account's motion, stopped or let go on; it stays as the reader set it from page to page. */
function pauseScene(paused: boolean): void {
  scenePaused = paused;
  ui.setScenePaused(paused);
  world?.setStill(paused);
}
function syncPause(): void {
  audio.duck(ui.reading);
  const paused =
    !started ||
    ui.reading ||
    document.hidden ||
    regionLoading ||
    graphicsLost ||
    cinematic ||
    (isPresenting(state) && scenePaused);
  ui.setWorldPaused(paused);
  world?.setPaused(paused);
  if (paused) world?.flushFrame();
}
function snapshot(): GameState {
  const current = structuredClone({
    ...state,
    position: state.connection.replay ? state.position : (world?.getPosition() ?? state.position),
  });
  if (state.connection.replay) return current;
  if (current.region === 'galilee-water') {
    current.lake.boat.position = { ...current.position };
    current.lake.boat.heading = normalizeHeading(
      world?.getBoatHeading() ?? current.lake.boat.heading,
    );
    current.lake.visited['galilee-water'] = { ...current.position };
  }
  const companion = world?.getCompanionPosition();
  if (companion) current.campaign.walk.position = companion;
  const neri = world?.getRoadCompanionPosition();
  if (neri) current.road.company.position = neri;
  return current;
}
function enqueueSave(slot: SlotId = 'auto', notify = false): Promise<void> {
  if (!started || journey.lost) return Promise.resolve();
  const current = snapshot();
  const task = saveQueue
    .catch(() => {})
    .then(async () => {
      await saves.save(slot, current);
      storageWarned = false;
      ui.saveStatus(
        saves.persistent
          ? 'Journey saved · on this device'
          : 'Session only · export to keep your journey',
      );
      if (notify)
        ui.toast(
          saves.persistent
            ? `Your journey has been saved${slot === 'auto' ? '' : ` to Journey ${slot.at(-1)}`}.`
            : 'Saved for this session. Export a file to keep it.',
        );
    });
  saveQueue = task;
  return task.catch((error) => {
    ui.saveStatus('Could not save · export your journey');
    if (!storageWarned) {
      ui.toast('Progress could not be saved. Export your journey from Settings to keep it.');
      storageWarned = true;
    }
    console.error('Save failed', error);
    if (notify) throw new ToldError('The save could not be written. Try exporting a file instead.');
  });
}
function performInteraction(motion: ActionMotion, target?: string, event?: GameEvent): void {
  if (!world?.performInteraction(motion, target)) audio.motion(motion, event);
}
const musicUnlocks = new MusicUnlocks(
  (() => {
    try {
      return window.localStorage;
    } catch {
      return undefined;
    }
  })(),
);
ui.setHeardTracks(musicUnlocks.list());
/** The first time this browser hears a score, the chatbox announces it. */
function noteMusic(): void {
  const track = cueForState(state).track;
  if (musicUnlocks.unlock(track)) ui.musicUnlocked(musicTracks[track].title);
  ui.setHeardTracks(musicUnlocks.list());
}
async function apply(event: GameEvent): Promise<void> {
  if (graphicsLost && requiresWorldEvent(event)) return;
  const previous = state;
  const current = snapshot();
  const next = transition(current, event);
  if (next === current) return;
  if (displayRegion(next) !== displayRegion(state)) await changeRegion(next);
  state = next;
  world?.update(state);
  ui.update(state, event.type === 'track-story');
  audio.update(state);
  noteMusic();
  presentArrival();
  // Replays never change progress, so only a real journey can complete a story.
  const completed = state.connection.replay
    ? undefined
    : STORY_TRACKS.find(
        (id) => storyStatus(state, id) === 'complete' && storyStatus(previous, id) !== 'complete',
      );
  const feedback = completed ? 'fanfare' : feedbackForEvent(event);
  if (feedback) audio.play(feedback);
  const motion = motionFor(event, previous, state);
  if (motion) performInteraction(motion.motion, motion.target, event);
  const notice = noticeFor(event, previous, state);
  if (notice) ui.outcome(notice);
  // Drops celebrate what was actually gained, never what a notice happens to mention.
  if (!state.connection.replay) {
    const memories = state.journal.filter((id) => !previous.journal.includes(id)).length;
    const items =
      state.inventory.filter((id) => !previous.inventory.includes(id)).length +
      Number(!!state.campaign.carrying && state.campaign.carrying !== previous.campaign.carrying) +
      Number(state.episode.carrying && !previous.episode.carrying);
    ui.gains(memories, items);
  }
  if (completed) {
    // The plaque naming a place just reached would lie over the scroll's own heading.
    chapterCard.hide();
    ui.storyComplete(
      chapters[completed].title,
      STORY_TRACKS.filter((id) => storyStatus(state, id) === 'complete').length,
    );
    world?.fireworks();
  }
  await enqueueSave();
}
/** An ordinary door or road is walked through; see gatewayAsks for the ones that still ask. */
function walksThrough(id: string): boolean {
  const current = snapshot();
  if (!gateways.some((g) => g.id === id && g.from === current.region)) return false;
  if (gatewayAsks(current, id)) return false;
  return transition(current, { type: 'journey', gateway: id }) !== current;
}
function openDialogue(id: string): void {
  // Physical Galilee tasks open beside the world; conversations retain their reading surface.
  const target = workTarget(snapshot(), id);
  if (target && target.family !== 'ordinary' && openWork(id)) return;
  if (id === 'neri-meeting') {
    ui.toast(
      companyDoorway(snapshot())
        ? 'You and Neri have both come to the way out. Follow the path to go on together.'
        : 'Stay near Neri at this stop. At a doorway, wait until you are together before continuing.',
    );
    return;
  }
  if (id === 'amos-waypoint') {
    ui.toast('Stay near Amos at this turn. The next meeting point appears when you both arrive.');
    return;
  }
  pause();
  const current = snapshot();
  if (ui.context(id, current)) {
    contextId = id;
    conversation = null;
    return;
  }
  contextId = null;
  conversation = dialogueFor(id, current);
  lookingAt = id;
  ui.dialogue(conversation);
  if (target) ui.addWorkEntry(id);
}
async function showSettings(): Promise<void> {
  pause();
  const request = ++menuRequest;
  const slots = await saves.list();
  if (request === menuRequest && !disposed)
    ui.settings(settings, slots, saves.persistent, started, offline.kept);
}
async function close(restoreOpener = false): Promise<void> {
  const returnTo = inspectionWork;
  inspectionWork = undefined;
  if (returnTo && openWork(returnTo)) return;
  clearWorking();
  menuRequest++;
  conversation = null;
  contextId = null;
  if (!started) {
    const saved = await saves.load('auto').catch(() => null);
    ui.soundOn = settings.sound;
    ui.welcome(Boolean(saved), saves.persistent, saved?.state);
    return;
  }
  ui.close();
  syncPause();
  if (isPresenting(state)) ui.focusScene();
  else if (!restoreOpener || focusLost()) canvas.focus();
}
/** Closes what is being read, for the traveler to go on; a satchel beside the world stays open. */
async function leaveReading(): Promise<void> {
  if (!ui.satchelBeside) await close();
  else if (focusLost()) canvas.focus({ preventScroll: true });
}
/**
 * After an answer: the window is drawn again with what is left to say or do there. A place with
 * nothing new to say and nothing more to offer gives the traveler back the world instead.
 */
async function answered(id: string): Promise<void> {
  const words = ui.placeWords();
  ui.context(id, snapshot());
  if (words !== undefined && ui.placeWords() === words && !ui.placeOffers()) await close();
}
async function begin(saved?: GameState): Promise<void> {
  journey.claim();
  await saveQueue.catch(() => {});
  // The journey this one replaces takes its chat lines with it.
  if (started) ui.clearMessages();
  // The first new journey opens with the cold open; automation and returning players skip it.
  const firstJourney = !saved && !settings.openingSeen && !navigator.webdriver;
  if (firstJourney) await playOpening();
  const next = saved ? structuredClone(saved) : newGame();
  await changeRegion(next, !saved);
  state = next;
  state.position = state.connection.replay
    ? state.position
    : (world?.getPosition() ?? state.position);
  pauseScene(false);
  started = true;
  awake.play(true);
  fillTimer ??= setTimeout(() => void offline.fill(), FILL_AFTER);
  conversation = null;
  menuRequest++;
  ui.start();
  world?.update(state);
  ui.update(state);
  syncPause();
  audio.update(state);
  // A saved journey has played its own music already; only a new one hears its first track.
  if (saved) musicUnlocks.know(journeyTracks(state));
  noteMusic();
  audio.set(settings);
  if (isPresenting(state)) ui.focusScene();
  else canvas.focus();
  presentArrival();
  if (firstJourney) world?.playArrival();
  await enqueueSave();
  if (!saved) ui.toast('Welcome to Capernaum. Speak with Simon by the boats to begin.');
}
/** Preview the mix during a native drag; its change event commits the final preference. */
function adjustVolume(key: keyof Settings, value: string | boolean): boolean {
  if (!volumeSettings.includes(key)) return false;
  const level = Number(value);
  if (!Number.isFinite(level)) return false;
  settings = { ...settings, [key]: Math.max(0, Math.min(1, level)) };
  return true;
}
async function updateSetting(key: keyof Settings, value: string | boolean): Promise<void> {
  if (key === 'sound' || key === 'reducedMotion') settings = { ...settings, [key]: Boolean(value) };
  adjustVolume(key, value);
  if (key === 'textSize')
    settings = { ...settings, textSize: value === 'large' ? 'large' : 'standard' };
  if (key === 'guidance')
    settings = { ...settings, guidance: value === 'explore' ? 'explore' : 'full' };
  if (key === 'quality') settings = { ...settings, quality: value === 'low' ? 'low' : 'high' };
  if (key !== 'sound' && !volumeSettings.includes(key)) world?.applySettings(settings);
  audio.set(settings);
  document.documentElement.classList.toggle('reduce-motion', settings.reducedMotion);
  document.documentElement.dataset.textSize = settings.textSize;
  document.documentElement.dataset.quality = settings.quality;
  document.documentElement.dataset.guidance = settings.guidance ?? 'full';
  // The status line's opening hint names what can be clicked, so it follows the labels.
  if (key === 'guidance') ui.update(snapshot());
  await saves.saveSettings(settings);
}
async function loadFile(file: File): Promise<void> {
  if (file.size > MAX_SAVE_BYTES)
    throw new ToldError('This file is too large. Choose a journey save smaller than 128 KB.');
  const save = importSave(await file.text());
  await begin(save.state);
  ui.toast(
    'Your imported journey is ready. Open Journey recap in the journal to see where you left off.',
  );
}
function resumeRoute(): void {
  const plan = routePlan(snapshot());
  if (!plan) return;
  if (plan.available && plan.leg) world?.navigate(plan.leg);
  else ui.toast(plan.message);
}
async function navigateTo(target: string): Promise<void> {
  // With Neri beside the traveler at a doorway, the stop is met: the way on is through it.
  if (target === 'neri-meeting') target = companyDoorway(snapshot())?.id ?? target;
  // Chosen again while its own work is open, it is reached already: closing that to open it
  // afresh would flash the whole of the world's lettering up between the two.
  if (ui.panel === 'work' && working?.target === target) {
    world?.attend(target);
    return;
  }
  if (ui.panel === 'work') {
    clearWorking();
    ui.close();
    syncPause();
  }
  ui.setHandover(true);
  try {
    await apply({ type: 'route-select', target });
    const plan = routePlan(snapshot(), target);
    if (plan?.available && plan.leg) world?.navigate(plan.leg);
    else if (plan) ui.toast(plan.message);
  } finally {
    ui.setHandover(false);
  }
}
async function handleAction(name: string, value?: string, chosen?: Choice): Promise<void> {
  if (!world) return;
  if (graphicsLost && (requiresWorldView(name, value) || requiresWorldEvent(chosen?.event))) return;
  if (ui.panel === 'work' && working) {
    const target = workTarget(snapshot(), working.target);
    const action = target?.actions.find((a) => {
      const command = workCommand(a);
      return command.name === name && command.value === (value ?? '');
    });
    if (action) {
      if (action.blocker) {
        ui.toast(action.blocker);
        return;
      }
      const oldState = state;
      working.preview = undefined;
      await apply(action.event);
      if (working && state !== oldState) {
        const event = action.event;
        working.feedback =
          event.type === 'harbor-action'
            ? harborNotice(state, event)
            : event.type === 'galilee-action' && event.id === 'spring-test'
              ? traceWater(state.galilee.spring.turns).message
              : event.type === 'galilee-action' && event.id.startsWith('shelter-check-')
                ? checkArrangement(state.galilee.shelter).message
                : event.type === 'galilee-turn'
                  ? (workTarget(snapshot(), working.target)?.status ?? 'Section turned.')
                  : event.type === 'galilee-screen'
                    ? 'Screen moved. Check the approach when you are ready.'
                    : (action.notice ?? 'Your work is saved.');
      }
      // Taking a supply in hand ends the work here: the next step is wherever it is carried.
      const done = action.event;
      const pickedUp =
        state !== oldState &&
        done.type === 'galilee-action' &&
        galileeActions.find((a) => a.id === done.id)?.motion === 'PickUp';
      if (pickedUp) {
        await close();
        return;
      }
      refreshWork();
      if (action.event.type === 'journey') {
        await close();
        resumeRoute();
      }
      return;
    }
    if (name === 'harbor-action' && value === 'hint' && target?.family === 'harbor') {
      await apply({ type: 'harbor-action', id: 'hint' });
      refreshWork();
      return;
    }
    if (name === 'galilee-hint' && target?.family === 'spring') {
      await apply({ type: 'galilee-hint' });
      refreshWork();
      return;
    }
    // Stale commands from an earlier work surface cannot fall through to unrelated handlers.
    if (
      [
        'harbor-action',
        'galilee-action',
        'galilee-turn',
        'galilee-screen',
        'campaign-action',
        'lake-action',
        'journey',
        'work-act',
      ].includes(name)
    )
      return;
  }
  switch (name) {
    case 'harbor-action': {
      const [id, expected] = (value ?? '').split('|');
      if (!id) break;
      const before = state;
      const motion = harborActions(snapshot()).find((action) => action.id === id)?.motion;
      await apply({ type: 'harbor-action', id, expected });
      if (state !== before && motion) await close();
      else if (contextId) ui.context(contextId, snapshot());
      break;
    }
    case 'follow-story': {
      if (!STORY_TRACKS.includes(value as (typeof STORY_TRACKS)[number])) break;
      const story = value as (typeof STORY_TRACKS)[number];
      const suggestion = suggestStory(snapshot(), story);
      if (!suggestion?.available) break;
      await apply({ type: 'track-story', story });
      inspectionWork = undefined;
      await close();
      await navigateTo(suggestion.target);
      break;
    }
    case 'objective-toggle':
      ui.toggleObjective();
      break;
    case 'work-open':
      if (value && !openWork(value)) {
        await close();
        await navigateTo(value);
      }
      break;
    case 'work-visit':
      if (value) {
        await close();
        await navigateTo(value);
      }
      break;
    case 'work-frame':
      world.frameWork();
      break;
    case 'work-inspect': {
      const id = working?.target;
      if (id) {
        pause();
        if (ui.context(id, snapshot())) {
          inspectionWork = id;
          ui.addWorkReturn(id);
        } else {
          openDialogue(id);
          inspectionWork = id;
          ui.addWorkReturn(id);
        }
      }
      break;
    }
    case 'work-preview':
      if (working && /^[0-3]$/.test(value ?? '') && screenCanMove(snapshot(), working.target)) {
        working.preview = {
          site: state.galilee.shelter.site!,
          expected: state.galilee.shelter.screen,
          direction: Number(value) as Direction,
        };
        refreshWork();
      }
      break;
    case 'work-preview-cancel':
      if (working) {
        working.preview = undefined;
        refreshWork();
      }
      break;
    case 'work-preview-apply':
      if (working?.preview && validPreview(snapshot(), working.target, working.preview)) {
        const session = working;
        const { expected, direction } = working.preview;
        working.preview = undefined;
        await apply({ type: 'galilee-screen', expected, direction });
        if (working === session) {
          working.feedback = 'Screen placed. ' + checkArrangement(state.galilee.shelter).message;
          refreshWork();
        }
      }
      break;
    case 'recap':
      pause();
      menuRequest++;
      ui.recap(snapshot());
      break;
    case 'replay-library':
      pause();
      menuRequest++;
      ui.replayLibrary(snapshot());
      break;
    case 'replay-open':
    case 'replay-next':
    case 'replay-previous': {
      const [account, checkpoint] = (value ?? '').split(':');
      if (!ACCOUNTS.includes(account as AccountId) || !checkpoint) break;
      await apply({ type: name, account: account as AccountId, checkpoint });
      await close();
      break;
    }
    case 'home-remember': {
      const [visit, choice] = (value ?? '').split(':');
      if (!HOME_VISITS.includes(visit as HomeVisit) || !choice) break;
      await apply({ type: name, visit: visit as HomeVisit, choice });
      if (contextId) ui.context(contextId, snapshot());
      break;
    }
    case 'home-reflect':
      if (HOME_REFLECTIONS.some((id) => id === value)) {
        await apply({ type: name, choice: value as (typeof HOME_REFLECTIONS)[number] });
        await close();
        ui.toast('The way home complete · Your memories are in the journal.');
      }
      break;
    case 'route-resume':
      if (isPresenting(state)) await apply(leavePresentationEvent(state));
      await close();
      resumeRoute();
      break;
    case 'open-story':
      if (STORY_TRACKS.some((id) => id === value)) {
        pause();
        menuRequest++;
        contextId = null;
        ui.journal(snapshot(), 'stories', value as (typeof STORY_TRACKS)[number], 'all');
        ui.showStory();
      }
      break;
    case 'journal-status':
      if (ui.panel === 'journal' && STORY_STATUSES.some((id) => id === value)) {
        ui.journal(snapshot(), 'stories', undefined, value as StoryStatusFilter, false, true);
      }
      break;
    case 'begin':
      await begin();
      break;
    case 'continue': {
      const save = await saves.load('auto');
      if (save) await begin(save.state);
      else await begin();
      break;
    }
    case 'new-journey':
      pause();
      menuRequest++;
      ui.confirmNew(!started);
      break;
    case 'confirm-new':
      await begin();
      break;
    case 'close':
      await close(true);
      break;
    case 'transcript':
    case 'journal':
    case 'inventory':
    case 'map':
    case 'help':
    case 'messages':
      if (ui.panel === name) {
        await close(true);
        break;
      }
      // The satchel beside the world stops nothing.
      if (name === 'inventory' && ui.satchelDocks) {
        clearWorking();
        inspectionWork = undefined;
      } else pause();
      menuRequest++;
      conversation = null;
      audio.play('click');
      if (name === 'journal') {
        if (value === 'memories' || value === 'stories')
          ui.journal(snapshot(), value, 'all', 'all');
        // A finished story's card opens the memories it left, not every story's together.
        else if (value?.startsWith('memories:'))
          ui.journal(snapshot(), 'memories', value.slice(9) as JournalFilter, 'all');
        else ui.journal(snapshot());
      }
      if (name === 'transcript') ui.transcript(state, value);
      if (name === 'inventory') {
        ui.inventory(snapshot());
        syncPause();
      }
      if (name === 'map') ui.map(snapshot());
      if (name === 'help') ui.help();
      if (name === 'messages') ui.messages();
      break;
    case 'settings':
      if (ui.panel === 'settings' && value === 'toggle') await close(true);
      else {
        audio.play('click');
        await showSettings();
      }
      break;
    case 'replay-opening':
      await close();
      // Watched again away from Capernaum's shore, the opening's lake is not the place behind it.
      await playOpening(true, started && state.region !== 'capernaum');
      if (!started) await close();
      break;
    case 'journey-map':
    case 'local-map':
      pause();
      menuRequest++;
      conversation = null;
      contextId = null;
      ui.map(snapshot(), name === 'journey-map');
      break;
    case 'road-guide':
    case 'road-company':
    case 'lake-guide':
      pause();
      menuRequest++;
      conversation = null;
      contextId = null;
      ui.journal(
        snapshot(),
        'stories',
        name === 'lake-guide' ? 'crossing' : name === 'road-guide' ? 'trail' : 'company',
        'all',
      );
      if (name === 'lake-guide') ui.focusCrossing('review');
      if (name === 'road-guide') ui.focusTrail('review');
      if (name === 'road-company') ui.showStory();
      break;
    case 'cancel-navigation':
      if (state.connection.replay) await apply(leavePresentationEvent(state));
      world.cancelNavigation();
      await apply({ type: 'route-cancel' });
      if (ui.panel === 'recap') ui.recap(snapshot());
      else canvas.focus();
      break;
    case 'navigate':
      if (started && !ui.reading && value) await navigateTo(value);
      break;
    case 'travel':
      inspectionWork = undefined;
      if (value) {
        if (isPresenting(state)) await apply(leavePresentationEvent(state));
        await leaveReading();
        await navigateTo(value);
      }
      break;
    case 'nearest': {
      const p = world.nearest();
      if (p) await navigateTo(p.id);
      break;
    }
    case 'rotate-left':
      world.rotate(0.9);
      break;
    case 'rotate-right':
      world.rotate(-0.9);
      break;
    case 'zoom-in':
      world.zoom(-1, true);
      break;
    case 'zoom-out':
      world.zoom(1, true);
      break;
    case 'reset-camera':
      world.resetCamera(true);
      break;
    case 'face-north':
      world.faceNorth();
      break;
    case 'look':
      if (value === 'north' || value === 'east' || value === 'south' || value === 'west')
        world.look(value);
      break;
    case 'music-play':
    case 'music-area': {
      const id = name === 'music-play' ? value : undefined;
      if (
        id &&
        !(
          id in musicTracks &&
          (musicUnlocks.list().includes(id) || journeyTracks(state).has(id as TrackId))
        )
      )
        break;
      audio.setManualTrack(id as TrackId | undefined);
      ui.chosenTrack = id;
      audio.play('click');
      // The Music tab updates in place; the list inside Settings redraws that panel.
      if (ui.musicOpen) ui.renderMusic();
      else await showSettings();
      break;
    }
    case 'music-locked':
      // A score still ahead answers in the chatbox with where it is first heard.
      if (value && value in trackPlaces) {
        audio.play('click');
        ui.examine(`You have not heard this music yet. It plays ${trackPlaces[value as TrackId]}.`);
      }
      break;
    case 'music':
      audio.play('click');
      ui.toggleMusic();
      break;
    case 'logout-panel':
      audio.play('click');
      ui.toggleLogout();
      break;
    case 'logout': {
      // Resting returns to the title, so it only leaves once the journey is safely stored.
      if (!saves.persistent) {
        ui.toast(
          'This browser cannot keep your journey. Export it from Settings before you rest.',
          'warning',
        );
        break;
      }
      try {
        await enqueueSave('auto', true);
      } catch {
        break;
      }
      location.reload();
      break;
    }
    case 'toggle-sound':
      await updateSetting('sound', !settings.sound);
      ui.setSoundOn(settings.sound);
      break;
    case 'emotes':
      audio.play('click');
      ui.toggleEmotes();
      break;
    case 'emote': {
      const chosenEmote = emote(value);
      if (!chosenEmote) break;
      if (heldReturn(state) || state.episode.carrying) ui.toast('Your hands are full.', 'warning');
      else if (!world.emote(chosenEmote.clip)) ui.toast('You can’t do that right now.', 'warning');
      break;
    }
    case 'run-toggle': {
      audio.play('click');
      const toggled = world.toggleRun();
      if (toggled) {
        lastRun = toggled.run;
        ui.setRun(toggled.run.on, toggled.run.energy);
        if (toggled.notice) ui.toast(toggled.notice);
      }
      break;
    }
    case 'choice': {
      if (!chosen) break;
      // The clicked choice is captured before asynchronous work, never looked up in a later dialogue.
      if (chosen.event) await apply(chosen.event);
      if (chosen.next && chosen.say && conversation) {
        conversation = travelerSays(chosen.label, chosen.next);
        ui.dialogue(conversation);
      } else if (chosen.next) openDialogue(chosen.next);
      else if (chosen.close) await close();
      break;
    }
    case 'prelude-reading':
      openDialogue('jesus-scripture');
      break;
    case 'journey':
      if (value) {
        const before = state.region;
        await apply({ type: 'journey', gateway: value });
        await leaveReading();
        if (state.region !== before) resumeRoute();
      }
      break;
    case 'quick-action': {
      if (ui.reading) break;
      const action = practicalActions(snapshot()).find((a) => a.id === value);
      if (!action || action.blocker) {
        ui.toast(action?.blocker ?? 'This action is no longer available.');
        break;
      }
      const before = displayRegion(state);
      await apply(action.event);
      if (displayRegion(state) !== before) {
        await leaveReading();
        if (action.event.type === 'journey') resumeRoute();
      }
      break;
    }
    case 'galilee-action':
    case 'galilee-turn':
    case 'galilee-screen':
    case 'galilee-hint': {
      const hintsOpen = Boolean(document.querySelector<HTMLDetailsElement>('.work-hints')?.open);
      const workScroll = document.querySelector('.panel-body')?.scrollTop ?? 0;
      const focus =
        document.activeElement instanceof HTMLElement
          ? document.activeElement.dataset.value
          : undefined;
      const event = parseStoryCommand(name, value);
      if (event) await apply(event);
      const action =
        name === 'galilee-action' ? galileeActions.find((a) => a.id === value) : undefined;
      if (
        action?.motion === 'PickUp' ||
        action?.motion === 'PutDown' ||
        action?.motion === 'Repair'
      )
        await close();
      else if (contextId) {
        ui.context(contextId, snapshot());
        const hints = document.querySelector<HTMLDetailsElement>('.work-hints');
        if (hints) hints.open = hintsOpen;
        const body = document.querySelector('.panel-body');
        if (body) body.scrollTop = workScroll;
        requestAnimationFrame(() => {
          if (!focusLost()) return;
          if (name === 'galilee-hint') {
            (
              document.querySelector<HTMLElement>('[data-action="galilee-hint"]') ??
              document.querySelector<HTMLElement>('.work-hints summary')
            )?.focus({ preventScroll: true });
            return;
          }
          const candidates = [
            ...document.querySelectorAll<HTMLElement>('#overlay button:not([disabled])'),
          ];
          (
            candidates.find(
              (b) =>
                b.dataset.value === focus || (name === 'galilee-turn' && b.dataset.action === name),
            ) ?? candidates[0]
          )?.focus();
        });
      }
      break;
    }
    case 'campaign-action':
      if (value) {
        await apply(parseStoryCommand(name, value)!);
        if (
          isPresenting(state) ||
          worldAction(value)?.verb === 'Accompany' ||
          (!!(worldAction(value) && actionMotion(worldAction(value)!)) &&
            !conversationContinues(value, snapshot()))
        )
          await close();
        else if (contextId) await answered(contextId);
      }
      break;
    case 'neighbor-note':
      if (parseStoryCommand(name, value)) {
        await apply(parseStoryCommand(name, value)!);
        if (contextId) await answered(contextId);
      }
      break;
    case 'road-action':
    case 'road-evidence':
    case 'road-interpret':
    case 'road-ending':
    case 'road-route':
    case 'nain-reflect': {
      const event = parseStoryCommand(name, value);
      if (!event) break;
      await apply(event);
      if (
        isPresenting(state) ||
        value === 'company-start' ||
        name === 'nain-reflect' ||
        name === 'road-ending'
      )
        await close();
      else if (contextId) await answered(contextId);
      if (name === 'road-interpret') ui.focusTrail('feedback');
      break;
    }
    case 'road-hint':
      await apply(parseStoryCommand(name)!);
      if (contextId && ui.panel === 'context') ui.context(contextId, snapshot());
      else ui.journal(snapshot(), 'stories', 'trail', 'all');
      ui.focusTrailHint();
      break;
    case 'lake-action':
    case 'lake-interpret':
    case 'lake-ending':
    case 'lake-hint':
    case 'storm-reflect': {
      const event = parseStoryCommand(name, value);
      if (event) await apply(event);
      if (state.region === 'storm-account' || name === 'storm-reflect' || name === 'lake-ending')
        await close();
      else if (contextId && ui.panel === 'context') await answered(contextId);
      else ui.journal(snapshot(), 'stories', 'crossing', 'all');
      if (name === 'lake-hint') {
        const hints = document.querySelector<HTMLDetailsElement>('.crossing-hints');
        if (hints) hints.open = true;
        ui.focusCrossing('hint');
      }
      if (name === 'lake-interpret') ui.focusCrossing('feedback');
      break;
    }
    case 'storm-next':
    case 'storm-summary':
    case 'nain-next':
    case 'nain-summary':
    case 'roof-reflect':
    case 'roof-next':
    case 'roof-summary': {
      const event = parseStoryCommand(name, value);
      if (event) {
        await apply(event);
        await close();
      }
      break;
    }

    case 'journal-category':
      if (ui.panel === 'journal' && JOURNAL_CATEGORIES.some((id) => id === value))
        ui.journal(snapshot(), value as JournalCategory);
      break;
    case 'journal-filter':
      if (ui.panel === 'journal' && (value === 'all' || STORY_TRACKS.some((id) => id === value)))
        ui.journal(snapshot(), undefined, value as JournalFilter, undefined, false, true);
      break;
    case 'track-story':
      if (STORY_TRACKS.some((id) => id === value)) {
        const wasJournal = ui.panel === 'journal';
        await apply({ type: 'track-story', story: value as (typeof STORY_TRACKS)[number] });
        if (wasJournal) ui.journal(state, undefined, undefined, undefined, true);
      }
      break;
    case 'scene-next':
    case 'scene-skip':
      if (SCENE_IDS.some((id) => id === value)) {
        await apply({
          type: name === 'scene-next' ? 'advance-scene' : 'skip-scene',
          checkpoint: value as (typeof SCENE_IDS)[number],
        });
        await close();
      }
      break;
    case 'scene-leave':
      await apply(leavePresentationEvent(state));
      await close();
      break;
    case 'scene-summary':
      if (state.connection.replay) {
        ui.replayLibrary(snapshot());
        break;
      }
      if (isPresenting(state)) {
        pause();
        ui.sceneSummary(state);
      }
      break;
    case 'scene-pause':
      pauseScene(!scenePaused);
      syncPause();
      break;
    case 'diagnostics': {
      const snapshot = world.diagnostics();
      pause();
      ui.diagnostics(snapshot);
      break;
    }
    case 'save-slot':
      if (value && SLOT_IDS.includes(value as SlotId)) {
        void keepSaves();
        await enqueueSave(value as SlotId, true);
        await showSettings();
      }
      break;
    case 'load-slot':
      if (value && SLOT_IDS.includes(value as SlotId)) {
        await saveQueue.catch(() => {});
        const save = await saves.load(value as SlotId);
        if (save) {
          await begin(save.state);
          ui.toast(
            value === 'auto'
              ? 'Your autosave has been restored.'
              : `Journey ${value.at(-1)} has been restored.`,
          );
        }
      }
      break;
    case 'export': {
      await enqueueSave();
      const json = JSON.stringify(makeSave(snapshot()), null, 2);
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = exportName();
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      ui.toast('Journey exported. Keep the file somewhere safe.');
      break;
    }
  }
}

const keydown = (event: KeyboardEvent) => {
  // Safari's engine takes a Backspace that erases nothing for Back, which left the game: one
  // pressed too many, or held on after the chat had closed, lost the player their place.
  if (event.key === 'Backspace' && !event.ctrlKey && !event.metaKey && !event.altKey) {
    const at = event.target;
    if (!(at instanceof Element && at.matches('textarea, input:not([type]), input[type="text"]')))
      event.preventDefault();
    return;
  }
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.repeat ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey
  )
    return;
  // Nothing here answers a key once the journey has gone on elsewhere but its one button.
  if (journey.lost) return;
  const key = gameKey(event);
  if (key === 'escape') {
    // Cancel an open native picker while retaining its reading menu and selected control.
    if (
      event.target instanceof HTMLSelectElement &&
      CSS.supports('selector(select:open)') &&
      event.target.matches(':open')
    ) {
      event.preventDefault();
      const select = event.target;
      select.blur();
      select.focus({ preventScroll: true });
      return;
    }
    event.preventDefault();
    runAction(() => (ui.panel ? close(true) : showSettings()));
    return;
  }
  if (
    event.target instanceof HTMLInputElement ||
    event.target instanceof HTMLSelectElement ||
    event.target instanceof HTMLTextAreaElement
  )
    return;
  if (ui.panel === 'dialogue' && /^[1-9]$/.test(key) && conversation?.choices[Number(key) - 1]) {
    event.preventDefault();
    const choice = conversation.choices[Number(key) - 1];
    runAction(() => handleAction('choice', String(Number(key) - 1), choice));
    return;
  }
  // Space continues a single-answer conversation, as in the classic dialogue; a focused
  // button keeps its own native Space activation.
  if (
    ui.panel === 'dialogue' &&
    key === ' ' &&
    conversation?.choices.length === 1 &&
    !(event.target instanceof HTMLButtonElement)
  ) {
    event.preventDefault();
    const choice = conversation.choices[0];
    runAction(() => handleAction('choice', '0', choice));
    return;
  }
  // People met outside the story answer to the same keys.
  if (
    (/^[1-9]$/.test(key) && ui.answerConversation(Number(key) - 1, false)) ||
    (key === ' ' && !(event.target instanceof HTMLButtonElement) && ui.answerConversation(0, true))
  ) {
    event.preventDefault();
    return;
  }
  if (!started || ui.panel === 'welcome' || ui.panel === 'dialogue') return;
  if (
    key === 'enter' &&
    ui.atLarge &&
    (event.target === canvas || event.target === document.body) &&
    !isPresenting(state) &&
    ui.focusChat()
  ) {
    event.preventDefault();
    return;
  }
  const shortcuts: Record<string, string> = {
    j: 'journal',
    i: 'inventory',
    m: 'map',
    '?': 'help',
    f3: 'diagnostics',
  };
  if (shortcuts[key]) {
    event.preventDefault();
    runAction(() => handleAction(shortcuts[key]!));
  }
};
const visibility = () => {
  if (journey.lost) return;
  syncPause();
  if (document.hidden) {
    audio.pause();
    void enqueueSave();
  } else audio.resume();
};
const releasePresses = focusPressed();
const unlockAudio = () => {
  if (started) audio.unlock();
};
window.addEventListener('pointerdown', unlockAudio, { capture: true });
window.addEventListener('keydown', unlockAudio, { capture: true });
window.addEventListener('keydown', keydown);
document.addEventListener('visibilitychange', visibility);
const pagehide = () => {
  if (started && !regionLoading) void enqueueSave();
};
window.addEventListener('pagehide', pagehide);

async function boot(): Promise<void> {
  await saves.init();
  settings = saves.getSettings();
  audio.set(settings);
  if (document.hidden) audio.pause();
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) settings.reducedMotion = true;
  world = new GameRuntime(canvas, {
    requestNavigate: (id) => runAction(() => navigateTo(id)),
    manualMove: () => {
      if (ui.panel === 'work') {
        clearWorking();
        contextId = null;
        ui.close();
        syncPause();
      }
    },
    interact: (id) =>
      runAction(async () => {
        ui.setHandover(true);
        try {
          await apply({ type: 'route-arrive', target: id });
          // The world met them where they actually stand, which a walking companion's saved
          // place may not be: a route to them is over either way.
          if (snapshot().connection.route?.target === id) await apply({ type: 'route-cancel' });
          if (walksThrough(id)) await handleAction('journey', id);
          else openDialogue(id);
        } finally {
          ui.setHandover(false);
        }
      }),
    walkCheckpoint: () => runAction(() => apply({ type: 'walk-step' })),
    roadCheckpoint: (step) => runAction(() => apply({ type: 'road-step', step })),
    notice: (message) => ui.toast(message),
    examined: (message) => ui.examine(message),
    stepped: (at) => {
      if (
        started &&
        !regionLoading &&
        !graphicsLost &&
        !document.hidden &&
        !ui.reading &&
        !isPresenting(state)
      )
        audio.step(at);
    },
    seated: () => audio.motion('SitDown'),
    run: (run) => {
      lastRun = run;
      ui.setRun(run.on, run.energy);
    },
    runState: () => lastRun,
    creatures: (points) => ui.setCreatures(points),
    people: (points) => ui.setPeople(points),
    calls: (lines) => ui.setCalls(lines),
    frame: (position, labels, heading, nearest, destination, walkTarget, head) => {
      state.position = { ...position };
      ui.frame(position, labels, heading, nearest, destination, walkTarget, head);
    },
  });
  bindThroughNames(document.querySelector<HTMLElement>('#world-labels')!, canvas);
  world.engine.onContextLostObservable.add(() => {
    graphicsLost = true;
    ui.setGraphicsPaused(true);
    syncPause();
    ui.holdNotice('Graphics paused. Waiting for your browser to restore the view…');
  });
  world.engine.onContextRestoredObservable.add(() => {
    graphicsLost = false;
    ui.setGraphicsPaused(false);
    syncPause();
    ui.holdNotice();
    ui.toast('The view has been restored.');
  });
  world.applySettings(settings);
  void world.showTitle().catch((error) => console.warn('Title view unavailable', error));
  document.documentElement.classList.toggle('reduce-motion', settings.reducedMotion);
  document.documentElement.dataset.textSize = settings.textSize;
  document.documentElement.dataset.quality = settings.quality;
  document.documentElement.dataset.guidance = settings.guidance ?? 'full';
  const autosave = await saves.load('auto').catch(() => {
    ui.toast('The autosave could not be read. You can import a backup in Settings.');
    return null;
  });
  ui.update(state);
  ui.soundOn = settings.sound;
  ui.welcome(Boolean(autosave), saves.persistent, autosave?.state);
  loading.hidden = true;
  // The built site carries a worker that keeps the game on the device; the dev server has none.
  // It starts once the title is up, so that its fetching does not compete with the first load.
  if (import.meta.env.PROD) void offline.keep();
  let ticks = 0;
  timer = setInterval(() => {
    if (
      !started ||
      journey.lost ||
      document.hidden ||
      ui.reading ||
      regionLoading ||
      graphicsLost ||
      (isPresenting(state) && scenePaused)
    )
      return;
    if (state.connection.replay) return;
    state.playTime += 1;
    if (++ticks % 20 === 0) void enqueueSave();
  }, 1000);
}

void boot().catch((error) => {
  console.error('Could not start The Way', error);
  world?.dispose();
  world = undefined;
  // An error written for the player says what to do; any other gets the plain advice.
  const known = error instanceof ToldError;
  loading.innerHTML = `<div class="loading-error">${logoMark('loading-mark')}<h1>A pause on the journey</h1><p>${escapeHtml(known ? error.message : 'The village could not be loaded.')}</p><p>${known ? '' : 'Check your connection and use a current browser, then try again. '}Existing saves stay on this device.</p><button class="primary-button" id="retry">Try again</button></div>`;
  const retry = loading.querySelector<HTMLButtonElement>('#retry');
  retry?.addEventListener('click', () => window.location.reload());
  // The only thing to do here: Enter tries again.
  retry?.focus();
});

if (import.meta.hot)
  import.meta.hot.dispose(() => {
    disposed = true;
    clearInterval(timer);
    ui.dispose();
    world?.dispose();
    audio.dispose();
    saves.close();
    journey.dispose();
    awake.dispose();
    offline.dispose();
    clearTimeout(fillTimer);
    releasePresses();
    window.removeEventListener('pointerdown', unlockAudio, { capture: true });
    window.removeEventListener('keydown', unlockAudio, { capture: true });
    window.removeEventListener('keydown', keydown);
    document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('pagehide', pagehide);
  });
