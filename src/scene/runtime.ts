import { ToldError } from '../game/told';
import { presentationState } from '../game/connection/accounts';
import type { RunState } from '../game/run';
import { StormRegion } from './regions/storm';
import { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation';
import { Engine } from '@babylonjs/core/Engines/engine';
import type { GameState, Point, Settings } from '../game/types';
import { regions } from '../content/regions';
import type { RegionId } from '../game/episode/types';
import { World, type WorldCallbacks } from './world';
import { RoofRegion } from './regions/roof';
import { NainRegion } from './regions/nain';
import { LakeRegion } from './regions/lake';
import { TitleView } from './regions/title';
import { isExplorationView, type RegionView } from './regions/types';
import { sceneAssets, type AssetVisibility } from './assets';
import { isSoftwareEngine } from './environment/renderer';
import { renderScale } from './render-scale';
import { keyCap } from '../game/keys';
import { releaseTheMouseThatIsDown } from './mouse-pointer';
import { bindPinch } from './pinch';

/** The walking keys as this keyboard prints them: W, A, S, D on an English one. */
const walkingKeys = () => (['KeyW', 'KeyA', 'KeyS', 'KeyD'] as const).map(keyCap).join(', ');

export interface Diagnostics {
  region: RegionId | null;
  meshes: number;
  materials: number;
  textures: number;
  activeMeshes: number;
  fps: number;
  drawCalls: number;
  scenes: number;
  assets: Record<string, AssetVisibility>;
  inventory: string[];
}
/** One engine, one render loop, transactional replacement of disposable region scenes. */
export class GameRuntime {
  readonly engine: Engine;
  private view?: RegionView;
  private title?: TitleView;
  private pendingTitle?: TitleView;
  private titleLoad?: Promise<void>;
  private instrumentation?: SceneInstrumentation;
  private region?: RegionId;
  private settings?: Settings;
  private paused = true;
  private graphicsReady = true;
  private disposed = false;
  private switching = false;
  private diagnosticTimer = 0;
  private resize: () => void;
  private unbindPinch?: () => void;
  private unbindMouse?: () => void;
  private foreground = () => {
    if (!document.hidden) this.refreshFrame();
  };
  constructor(
    private canvas: HTMLCanvasElement,
    private callbacks: WorldCallbacks,
  ) {
    // The world keeps its place in the page's own order of keyboard stops. Left to itself the
    // engine gives the canvas a tab index of 1 at every move of the pointer, which ranks it
    // ahead of everything else on the page.
    this.engine = new Engine(
      canvas,
      true,
      {
        stencil: true,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance',
        canvasTabIndex: 0,
      },
      false,
    );
    if (this.engine.webGLVersion < 2) {
      this.engine.dispose();
      throw new ToldError(
        'The Way needs WebGL 2 to draw its world. Use a current browser with hardware acceleration turned on.',
      );
    }
    this.engine.renderEvenInBackground = false;
    this.unbindMouse = releaseTheMouseThatIsDown();
    this.unbindPinch = bindPinch(canvas, (steps) => {
      if (!this.paused) this.zoom(steps);
    });
    this.engine.onContextLostObservable.add(() => {
      this.graphicsReady = false;
    });
    this.engine.onContextRestoredObservable.add(() => {
      this.graphicsReady = true;
      this.refreshFrame();
    });
    this.resize = () => {
      // Orientation, window size and moving between displays can change the pixel budget.
      const scale = renderScale({
        quality: this.settings?.quality === 'low' ? 'low' : 'high',
        width: window.innerWidth,
        coarse: window.matchMedia('(pointer: coarse)').matches,
        devicePixelRatio: window.devicePixelRatio,
        software: isSoftwareEngine(this.engine),
      });
      if (this.engine.getHardwareScalingLevel() !== scale)
        this.engine.setHardwareScalingLevel(scale);
      else this.engine.resize();
      this.refreshFrame(false);
    };
    window.addEventListener('resize', this.resize);
    window.addEventListener('focus', this.foreground);
    document.addEventListener('visibilitychange', this.foreground);
    this.engine.runRenderLoop(() => {
      if (!this.graphicsReady) return;
      if (this.view) this.view.renderFrame();
      else this.title?.renderFrame();
      if (import.meta.env.DEV && performance.now() - this.diagnosticTimer > 1000) {
        this.diagnosticTimer = performance.now();
        this.canvas.dataset.diagnostics = JSON.stringify(this.diagnostics());
      }
    });
  }
  private refreshFrame(resetClock = true): void {
    if (this.disposed) return;
    this.view?.refreshFrame(resetClock);
    this.title?.refreshFrame(resetClock);
    this.pendingTitle?.refreshFrame(resetClock);
  }
  async load(state: GameState, progress: (message: string) => void): Promise<void> {
    state = presentationState(state);
    if (this.disposed) throw new Error('The game has been closed.');
    if (this.switching) throw new Error('A region is already being opened.');
    if (this.region === state.region && this.view) {
      this.update(state);
      if (isExplorationView(this.view)) this.view.setPosition(state.position, true);
      return;
    }
    this.switching = true;
    const prior = this.view;
    prior?.deactivate();
    let candidate: RegionView | undefined;
    try {
      const definition = regions[state.region];
      progress('Opening ' + definition.title + '…');
      const quality = this.settings?.quality ?? 'high';
      const explore = () => new World(this.canvas, this.callbacks, this.engine, state, quality);
      const factories: Record<RegionId, () => RegionView> = {
        'galilee-water': explore,
        'reed-landing': explore,
        'sheltered-cove': explore,
        'storm-account': () => new StormRegion(this.engine, state, quality),
        capernaum: explore,
        'capernaum-lanes': explore,
        'gathering-house': explore,
        bakehouse: explore,
        'galilean-road': explore,
        'roadside-farm': explore,
        'nain-gate': explore,
        'nain-account': () => new NainRegion(this.engine, state, quality),
        'lake-gennesaret': () => new LakeRegion(this.engine, state, quality),
        'roof-account': () => new RoofRegion(this.engine, state, quality),
      };
      candidate = factories[state.region]();
      await candidate.load(progress);
      if (this.disposed) throw new Error('Region loading was cancelled.');
      candidate.update(state);
      if (isExplorationView(candidate)) candidate.setPosition(state.position, true);
      if (this.settings) candidate.applySettings(this.settings);
      this.instrumentation?.dispose();
      this.instrumentation = new SceneInstrumentation(candidate.scene);
      this.view = candidate;
      this.region = state.region;
      prior?.dispose();
      this.title?.dispose();
      this.pendingTitle?.dispose();
      this.title = undefined;
      candidate.activate();
      candidate.setPaused(this.paused);
      this.canvas.dataset.region = state.region;
      this.canvas.dataset.worldStage = state.episode.stage;
      this.canvas.setAttribute(
        'aria-label',
        definition.mode === 'exploration'
          ? definition.title +
              (state.region === 'galilee-water'
                ? ` game world. Click to steer; use ${walkingKeys()} or arrow keys to steer the boat.`
                : ` game world. Click to walk; use ${walkingKeys()} or arrow keys to move.`)
          : 'A narrated Gospel scene. Use the scene controls to read and continue.',
      );
    } catch (error) {
      candidate?.dispose();
      this.view = prior;
      prior?.activate();
      prior?.setPaused(this.paused);
      throw error;
    } finally {
      this.switching = false;
    }
  }
  /** The model-free welcome backdrop; replaced by the first region that opens. */
  showTitle(): Promise<void> {
    if (this.view || this.title || this.disposed) return Promise.resolve();
    if (!this.titleLoad)
      this.titleLoad = this.prepareTitle().finally(() => {
        this.titleLoad = undefined;
      });
    return this.titleLoad;
  }
  private async prepareTitle(): Promise<void> {
    const title = new TitleView(this.engine, this.settings?.quality, () => {
      const box = document.querySelector('.welcome-card')?.getBoundingClientRect();
      const width = this.canvas.clientWidth;
      return box?.width && width ? { left: box.left / width, right: box.right / width } : undefined;
    });
    this.pendingTitle = title;
    try {
      // Apply preferences before compilation and retain choices made during loading.
      if (this.settings) title.applySettings(this.settings);
      await title.load();
      if (this.view || this.disposed) return;
      if (this.settings) title.applySettings(this.settings);
      this.title = title;
      title.setPaused(this.paused && Boolean(this.view));
      this.canvas.dataset.title = 'true';
    } catch (error) {
      // A journey or disposal can legitimately retire the unfinished backdrop.
      if (!this.view && !this.disposed) throw error;
    } finally {
      if (this.pendingTitle === title) this.pendingTitle = undefined;
      if (this.title !== title) title.dispose();
    }
  }
  /** The HUD line describing the current stage's hour and weather. */
  atmosphere(): string {
    const view = this.view as (RegionView & { atmosphere?: string }) | undefined;
    return view?.atmosphere ?? '';
  }
  update(state: GameState): void {
    state = presentationState(state);
    this.view?.update(state);
    this.canvas.dataset.worldStage = state.episode.stage;
    this.canvas.dataset.checkpoint =
      state.region === 'storm-account'
        ? (state.lake.chapter.checkpoint ?? '')
        : state.region === 'nain-account'
          ? (state.road.chapter.checkpoint ?? '')
          : state.region === 'roof-account'
            ? (state.campaign.roof.checkpoint ?? '')
            : (state.episode.checkpoint ?? '');
    this.canvas.dataset.carrying = state.campaign.carrying ?? state.episode.carrying ?? '';
  }
  setPaused(value: boolean): void {
    this.paused = value;
    this.view?.setPaused(value);
  }
  getPosition(): Point {
    return this.view?.getPosition() ?? { x: -1, z: -3 };
  }
  getBoatHeading(): number | undefined {
    return this.view instanceof World ? this.view.getBoatHeading() : undefined;
  }
  getCompanionPosition(): Point | undefined {
    return isExplorationView(this.view) ? this.view.getCompanionPosition() : undefined;
  }
  getRoadCompanionPosition(): Point | undefined {
    return isExplorationView(this.view) ? this.view.getRoadCompanionPosition() : undefined;
  }
  applySettings(settings: Settings): void {
    this.settings = { ...settings };
    this.view?.applySettings(settings);
    this.title?.applySettings(settings);
    this.pendingTitle?.applySettings(settings);
    this.resize();
  }
  setWorkFocus(
    target?: import('../content/exploration/work').WorkTarget,
    preview?: import('../content/exploration/work').ScreenPreview,
  ): void {
    if (isExplorationView(this.view)) this.view.setWorkFocus(target, preview);
  }
  setWorkBounds(rect?: import('./work').WorkRect): void {
    if (isExplorationView(this.view)) this.view.setWorkBounds(rect);
  }
  frameWork(): void {
    if (isExplorationView(this.view)) this.view.frameWork();
  }
  setCloseLook(id?: string, rect?: import('../game/presence').ScreenRect): void {
    if (this.view instanceof World) this.view.setCloseLook(id, rect);
  }
  setConversation(id?: string, rect?: import('../game/presence').ScreenRect, paused = false): void {
    if (this.view instanceof World) this.view.setConversation(id, rect, paused);
  }
  /** The reader stops an account's motion, or lets it go on. */
  setStill(still: boolean): void {
    this.view?.setStill?.(still);
  }
  setReadingBounds(rect?: import('../game/presence').ReadingRect): void {
    this.view?.setReadingBounds?.(rect);
  }
  playArrival(): void {
    if (this.view instanceof World) this.view.playArrival();
  }
  cancelNavigation(): void {
    if (isExplorationView(this.view)) this.view.stop();
  }
  navigate(id: string): void {
    if (isExplorationView(this.view)) this.view.navigate(id);
  }
  attend(id: string): void {
    if (this.view instanceof World) this.view.attend(id);
  }
  walkTo(point: Point): boolean {
    if (this.paused || !(this.view instanceof World)) return false;
    this.callbacks.manualMove?.();
    return this.view.walkTo(point);
  }
  emote(clip: import('../content/assets').ActorClip): boolean {
    return this.view instanceof World ? this.view.emote(clip) : false;
  }
  fireworks(): void {
    if (this.view instanceof World) this.view.fireworks();
  }
  toggleRun(): { run: RunState; notice?: string } | undefined {
    return this.view instanceof World ? this.view.toggleRun() : undefined;
  }
  flushFrame(): void {
    if (this.view instanceof World) this.view.flushFrame();
  }
  faceNorth(): void {
    if (this.view instanceof World) this.view.faceNorth();
  }
  look(direction: import('./world').CompassPoint): void {
    if (this.view instanceof World) this.view.look(direction);
  }
  nearest(): ReturnType<World['nearest']> {
    return isExplorationView(this.view) ? this.view.nearest() : undefined;
  }
  rotate(direction: number): void {
    if (isExplorationView(this.view)) this.view.rotate(direction);
  }
  zoom(direction: number, glide = false): void {
    if (isExplorationView(this.view)) this.view.zoom(direction, glide);
  }
  resetCamera(glide = false): void {
    if (isExplorationView(this.view)) this.view.resetCamera(glide);
  }
  performInteraction(
    motion?: import('../content/campaign/actions').ActionMotion,
    target?: string,
  ): boolean {
    return isExplorationView(this.view) && this.view.performInteraction(motion, target);
  }
  diagnostics(): Diagnostics {
    const scene = this.view?.scene;
    return {
      region: this.region ?? null,
      meshes: scene?.meshes.length ?? 0,
      materials: scene?.materials.length ?? 0,
      textures: scene?.textures.length ?? 0,
      activeMeshes: scene?.getActiveMeshes().length ?? 0,
      fps: Math.round(this.engine.getFps()),
      drawCalls: this.instrumentation?.drawCallsCounter.current ?? 0,
      scenes: this.engine.scenes.length,
      assets: scene ? sceneAssets(scene) : {},
      inventory: scene?.metadata?.assetInventory ?? [],
    };
  }
  dispose(): void {
    this.disposed = true;
    this.unbindPinch?.();
    this.unbindMouse?.();
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('focus', this.foreground);
    document.removeEventListener('visibilitychange', this.foreground);
    this.engine.stopRenderLoop();
    this.instrumentation?.dispose();
    this.view?.dispose();
    this.title?.dispose();
    this.pendingTitle?.dispose();
    this.engine.dispose();
  }
}
