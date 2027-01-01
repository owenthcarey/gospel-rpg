import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import type { Point } from '../game/types';
import { interactionVerb, menuName, thingName, type Interactable } from '../content/region';
import { examineText } from '../content/examine';
import {
  BUTTERFLY_EXAMINE,
  SPARROW_EXAMINE,
  FISHING_SPOT_EXAMINE,
  THRESHING_FLOOR_EXAMINE,
  TRAVELER_EXAMINE,
  isTravelerPlacement,
  sceneryExamine,
  namedScenery,
  type NamedScenery,
  type SceneryExamine,
} from '../content/scenery-examine';
import type { ScreenClick } from './input';
import { TapGesture, leadsMenu, leftMenu, menuPosition, stepLine } from '../game/gestures';
import { gameKey } from '../game/keys';
import { HoldView } from './hold-view';
import '../ui/interaction.css';

export { interactionVerb };

interface InteractionOptions {
  scene: Scene;
  canvas: HTMLCanvasElement;
  paused: () => boolean;
  place: (id: string) => Interactable | undefined;
  navigate: (id: string, click?: ScreenClick) => void;
  walk: (point: Point, click?: ScreenClick, shore?: boolean) => void;
  movementLabel?: 'Walk here' | 'Steer here';
  examine?: (place: Interactable) => string;
  /** A second thing to do with living scenery, such as petting an animal. */
  touch?: (mesh: AbstractMesh) => { verb: string; act: (click?: ScreenClick) => void } | undefined;
  /** A cheap test for the few meshes `touch` answers, so a hover need not pick all scenery. */
  touchable?: (mesh: AbstractMesh) => boolean;
  /**
   * Scenery drawn thin just now because it stands between the view and the traveler: a tree's
   * crown, a house wall. What can be seen through it is looked at and greeted through it.
   */
  faded?: () => ReadonlySet<AbstractMesh>;
  notice: (message: string) => void;
  /** What Examine reads, which the classic chatbox shows without a notice. */
  examined?: (message: string) => void;
  cancelTap: () => void;
}

/** What ordinary scenery a mesh shows, if any; interactive places keep their own Examine. */
export function examinable(mesh: {
  metadata?: {
    examine?: string;
    clickbox?: boolean;
    interactionId?: string;
    dormant?: boolean;
    assetId?: string;
    placement?: string;
  } | null;
  isVisible: boolean;
  isEnabled(): boolean;
  hasThinInstances?: boolean;
  thinInstanceEnablePicking?: boolean;
}): SceneryExamine | undefined {
  // Undrawn targets stand in for effects too small or too scattered to pick themselves.
  if (mesh.metadata?.examine === 'fishing-spot') return FISHING_SPOT_EXAMINE;
  // A field's crop is drawn as thin instances, so a box over it answers for the stalks.
  if (mesh.metadata?.examine === 'wheat' || mesh.metadata?.examine === 'vine')
    return sceneryExamine(mesh.metadata.examine);
  // A threshing floor is painted on the ground and is walked on as well as looked at.
  if (mesh.metadata?.examine === 'threshing-floor') return THRESHING_FLOOR_EXAMINE;
  if (mesh.metadata?.examine === 'butterfly')
    return mesh.isEnabled() ? BUTTERFLY_EXAMINE : undefined;
  if (!mesh.isEnabled() || !mesh.isVisible) return undefined;
  // Thin instances pick as their one base copy, not the plants on screen, unless the mesh
  // has every copy tested, as the undrawn boxes around the ground cover's plants do.
  if (mesh.hasThinInstances && !mesh.thinInstanceEnablePicking) return undefined;
  // A story's prop answers through its story, and as plain scenery while that story sleeps.
  if (mesh.metadata?.interactionId && !mesh.metadata.dormant) return undefined;
  // A piece a layout has named answers for what it is part of, not for its model.
  const named = mesh.metadata?.examine;
  if (named && named in namedScenery) return namedScenery[named as NamedScenery];
  // An open-work piece's undrawn box answers as the piece it covers, and a bird's as the bird.
  if (named && mesh.metadata?.clickbox)
    return named === 'sparrow' ? SPARROW_EXAMINE : sceneryExamine(named);
  if (mesh.metadata?.assetId === 'villager' && isTravelerPlacement(mesh.metadata.placement))
    return TRAVELER_EXAMINE;
  // Scenery built in code has no model, and names the model whose line it shares.
  return sceneryExamine(mesh.metadata?.assetId) ?? sceneryExamine(named);
}

/** Action previews and deliberate mouse, keyboard and touch alternatives to the default tap. */
export class InteractionFeedback {
  private hint = document.createElement('div');
  /** Open ground under the pointer reads "Walk here" in the classic corner. */
  private walkHint = document.createElement('div');
  private menu = document.createElement('div');
  private flash = document.createElement('div');
  private origin?: { x: number; y: number; moved: boolean };
  private pending?: { id: string; click: ScreenClick };
  private labelGesture = new TapGesture();
  private labelPointer?: number;
  private touches = new Map<number, ScreenClick>();
  private touchRejected = false;
  private suppressClick = false;
  private hold?: { id: number; click: ScreenClick; target: HTMLElement; view?: HoldView };
  private holdTimer?: ReturnType<typeof setTimeout>;
  private hoverView?: HoldView;
  /** The view that a resting mouse is waiting on, until it moves by more than a hair. */
  private stillView?: HoldView;
  private disposed = false;
  private lastPick = 0;
  private returnFocus?: HTMLElement;
  /** The open menu came up under the pointer, not from the keyboard. */
  private pointerOpened = false;
  private timer?: ReturnType<typeof setTimeout>;
  /** Waits for the pointer to rest on open ground before the slower look for scenery. */
  private settle?: ReturnType<typeof setTimeout>;
  /** A pick put off until the spacing between picks allows it. */
  private trailing?: ReturnType<typeof setTimeout>;
  private pointer = { x: 0, y: 0 };
  /** Where a mouse with no button held was last seen. */
  private resting?: ScreenClick;
  /** Waits for the view to stop before looking again under a resting mouse. */
  private again?: ReturnType<typeof setTimeout>;
  /** Watches for what lies under a resting mouse to be replaced, or to walk away. */
  private watch?: ReturnType<typeof setTimeout>;
  /** The element, and the animal or villager, that the corner was last read over. */
  private over: { target: EventTarget | null; life?: AbstractMesh } = { target: null };
  private releaseView?: () => void;
  private readonly previousCursorHandling: boolean;
  constructor(private input: InteractionOptions) {
    // Feedback owns the cursor; Babylon otherwise resets it after each native move.
    this.previousCursorHandling = input.scene.doNotHandleCursors;
    input.scene.doNotHandleCursors = true;
    this.hint.className = 'world-action-hint';
    this.hint.hidden = true;
    this.hint.setAttribute('aria-hidden', 'true');
    this.menu.className = 'world-option-menu';
    this.menu.hidden = true;
    this.menu.setAttribute('role', 'menu');
    this.menu.setAttribute('aria-label', 'Choose Option');
    this.walkHint.className = 'world-walk-hint';
    this.walkHint.hidden = true;
    this.walkHint.setAttribute('aria-hidden', 'true');
    this.flash.className = 'world-click-feedback';
    this.flash.hidden = true;
    this.flash.setAttribute('aria-hidden', 'true');
    document.body.append(this.hint, this.menu, this.flash, this.walkHint);
    document.addEventListener('pointerdown', this.down, true);
    document.addEventListener('pointermove', this.move, true);
    document.addEventListener('pointerup', this.up, true);
    document.addEventListener('click', this.click, true);
    document.addEventListener('pointercancel', this.cancel, true);
    document.addEventListener('visibilitychange', this.visibility);
    document.addEventListener('contextmenu', this.context);
    document.addEventListener('keydown', this.key, true);
    window.addEventListener('blur', this.loseFocus);
    window.addEventListener('resize', this.resize);
    const camera = input.scene.activeCamera;
    if (camera) {
      const observer = camera.onViewMatrixChangedObservable.add(this.viewChanged);
      const projection = camera.onProjectionMatrixChangedObservable.add(this.viewChanged);
      this.releaseView = () => {
        camera.onViewMatrixChangedObservable.remove(observer);
        camera.onProjectionMatrixChangedObservable.remove(projection);
      };
    }
  }
  private label(target: EventTarget | null) {
    return target instanceof Element ? target.closest<HTMLElement>('.world-label') : null;
  }
  private pick(x: number, y: number) {
    const rect = this.input.canvas.getBoundingClientRect();
    // Scene.pick uses CSS-local pointer coordinates, even on scaled/HiDPI canvases.
    return this.input.scene.pick(x - rect.left, y - rect.top);
  }
  private down = (e: PointerEvent) => {
    clearTimeout(this.trailing);
    this.trailing = undefined;
    this.resting = undefined;
    if (e.pointerType === 'touch') {
      // A repeated ID belongs to a new sequence after a lost release (for example app switching).
      if (this.touches.has(e.pointerId)) {
        this.cancelHold();
        this.touches.clear();
      }
      if (!this.touches.size) {
        this.touchRejected = false;
        this.suppressClick = false;
      }
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      // A second finger on the HUD or a label must also disqualify a canvas tap.
      if (this.touches.size > 1) this.rejectTouches();
    } else if (!this.touches.size) this.suppressClick = false;
    if (this.menu.contains(e.target as Node)) return;
    // The orbs and the satchel put up the same menu from the interface's side.
    const open = !this.menu.hidden || !!document.querySelector('.item-option-menu');
    this.close(false);
    this.pending = undefined;
    const label = this.label(e.target);
    // A finger that touches the world to put a menu away has done that and no more: it is not
    // also a tap on the ground or the name under it. A mouse never meets this, since its menu
    // goes as soon as it wanders off.
    if (open && e.pointerType === 'touch' && (e.target === this.input.canvas || label)) {
      this.rejectTouches();
      return;
    }
    if (this.input.paused() || (e.target !== this.input.canvas && !label)) return;
    this.clearHover();
    this.labelGesture.down(e.pointerId, e.clientX, e.clientY, e.button);
    if (label && e.button === 0) this.labelPointer = e.pointerId;
    if (e.button === 2) this.origin = { x: e.clientX, y: e.clientY, moved: false };
    if (e.pointerType === 'touch' && e.button === 0 && !this.touchRejected) {
      const target = label ?? this.input.canvas;
      if (target.hasAttribute('disabled')) return;
      const view = this.captureView();
      this.hold = { id: e.pointerId, click: { x: e.clientX, y: e.clientY }, target, view };
      this.holdTimer = setTimeout(this.openHold, 500);
    }
  };
  private click = (e: MouseEvent) => {
    // The release of a hold can synthesize a click on the label or the menu now under it.
    // A fresh pointerdown permits the next intentional option; keyboard activation stays available.
    if (this.suppressClick && e.detail > 0) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    const label = this.label(e.target);
    // Keyboard activation has no pointer position and keeps its regular focus feedback.
    if (label && e.detail === 0) {
      this.pending = undefined;
      this.labelGesture.clear();
      this.labelPointer = undefined;
    }
    if (label && !label.hasAttribute('disabled') && e.button === 0 && e.detail > 0) {
      const allowed =
        this.labelPointer !== undefined && this.labelGesture.consume(this.labelPointer);
      this.labelPointer = undefined;
      if (!allowed || this.input.paused()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      this.prepareNavigate(label.dataset.value!, { x: e.clientX, y: e.clientY });
    }
  };
  prepareNavigate(id: string, click?: ScreenClick) {
    this.pending = !this.input.paused() && click ? { id, click } : undefined;
  }
  completeNavigate(id: string, accepted: boolean) {
    const pending = this.pending;
    if (pending?.id !== id) return;
    this.pending = undefined;
    if (accepted) this.accepted('object', pending.click);
  }
  private move = (e: PointerEvent) => {
    this.pointer = { x: e.clientX, y: e.clientY };
    this.rest(e);
    const touch = this.touches.get(e.pointerId);
    if (touch && Math.hypot(e.clientX - touch.x, e.clientY - touch.y) > 8) this.rejectTouches();
    this.labelGesture.move(e.pointerId, e.clientX, e.clientY);
    if (this.origin && Math.hypot(e.clientX - this.origin.x, e.clientY - this.origin.y) > 8)
      this.origin.moved = true;
    if (!this.pointerOpened && this.menu.contains(e.target as Node) && leadsMenu(e)) {
      this.pointerOpened = true;
      this.menu.classList.add('pointer-opened');
    }
    // As the classic menu does, one opened by the mouse goes once the mouse wanders off it.
    if (
      !this.menu.hidden &&
      e.pointerType === 'mouse' &&
      this.pointerOpened &&
      leftMenu(this.menu.getBoundingClientRect(), e.clientX, e.clientY)
    )
      this.close(false);
    this.hover(e);
  };
  private rest(e: PointerEvent) {
    this.resting =
      e.pointerType === 'mouse' && !e.buttons ? { x: e.clientX, y: e.clientY } : undefined;
  }
  /**
   * The corner says nothing while the view turns or follows a walk. Once the view is still it
   * names what now lies under the mouse, which need not stir for it.
   */
  private lookAgain() {
    clearTimeout(this.again);
    this.again = undefined;
    if (!this.resting) return;
    this.again = setTimeout(() => {
      this.again = undefined;
      this.hoverAtRest();
    }, 150);
  }
  private hoverAtRest() {
    const at = this.resting;
    if (this.disposed || !at) return;
    this.hover({
      clientX: at.x,
      clientY: at.y,
      target: document.elementFromPoint(at.x, at.y),
      buttons: 0,
      pointerType: 'mouse',
    });
  }
  /**
   * Animals and villagers move of themselves, and windows come and go over the world, so the
   * corner is read again when either changes what lies under a mouse that has not stirred.
   */
  private watchRest() {
    clearTimeout(this.watch);
    this.watch = setTimeout(() => {
      this.watch = undefined;
      const at = this.resting;
      if (this.disposed || !at) return;
      const target = document.elementFromPoint(at.x, at.y);
      // While the view moves the corner is quiet, and is read when that ends.
      const changed =
        !this.again &&
        (target !== this.over.target ||
          (target === this.input.canvas && this.creatureAt(at.x, at.y)?.mesh !== this.over.life));
      if (changed) this.hoverAtRest();
      else this.watchRest();
    }, 250);
  }
  /** The corner text for what lies under a resting or moving mouse. */
  private hover(
    e: Pick<PointerEvent, 'clientX' | 'clientY' | 'target' | 'buttons' | 'pointerType'>,
  ) {
    clearTimeout(this.trailing);
    this.trailing = undefined;
    this.over = { target: e.target };
    if (this.resting) this.watchRest();
    if (this.input.paused() || e.buttons || !this.menu.hidden || e.pointerType === 'touch') {
      this.clearHover();
      return;
    }
    const label = this.label(e.target);
    if (e.target !== this.input.canvas && !label) {
      this.clearHover();
      return;
    }
    // Picks are spaced out, but the mouse may stop before the next is due: look once more
    // where it came to rest, or the corner keeps naming what lay under it a moment before.
    const wait = 80 - (performance.now() - this.lastPick);
    if (wait > 0) {
      this.trailing = setTimeout(() => this.hover(e), wait);
      return;
    }
    this.lastPick = performance.now();
    if (!label) this.over.life = this.creatureAt(e.clientX, e.clientY)?.mesh;
    const hit = label ? undefined : this.pick(e.clientX, e.clientY);
    const picked = hit?.pickedMesh?.metadata;
    const id = label?.dataset.value ?? picked?.interactionId;
    const place = typeof id === 'string' ? this.input.place(id) : undefined;
    if (!place) {
      this.clearHover();
      const living = label
        ? undefined
        : this.touchAt(e.clientX, e.clientY, hit?.hit ? hit.distance : undefined);
      if (living) {
        // As with a person: the plain click does what the hint says.
        this.hoverView = this.captureView();
        this.input.canvas.style.cursor = 'pointer';
        this.describe(this.hint, { name: living.name, kind: 'person' }, living.verb);
        // Choose Option adds what can be examined, and Walk here when ground is under the pointer.
        const looks = this.sceneries(e.clientX, e.clientY, hit?.hit ? hit.distance : undefined);
        this.hint.dataset.more = String(looks.length + (picked?.ground ? 1 : 0));
        this.hint.hidden = false;
        this.position(this.hint, e.clientX + 16, e.clientY + 18);
        return;
      }
      if (picked?.ground) {
        this.hoverView = this.captureView();
        this.walkHint.textContent = this.input.movementLabel ?? 'Walk here';
        this.walkHint.hidden = false;
        this.examineAtRest();
      }
      return;
    }
    // The ground's Walk here gives way to the thing's own action in the same corner.
    this.hideWalkHint();
    // A new native pointer pick owns the baseline; camera notifications never refresh it.
    this.hoverView = this.captureView();
    this.input.canvas.style.cursor = 'pointer';
    this.describe(this.hint, place);
    // Walk here and Examine; Cancel is never counted.
    this.hint.dataset.more = '2';
    this.hint.hidden = false;
    this.position(this.hint, e.clientX + 16, e.clientY + 18);
  }
  private up = (e: PointerEvent) => {
    if (e.pointerType === 'touch') {
      const touch = this.touches.get(e.pointerId);
      if (touch && Math.hypot(e.clientX - touch.x, e.clientY - touch.y) > 8) this.rejectTouches();
      // The window's canonical pointerup has already run. Reject its candidate before Babylon's tap.
      if (this.touchRejected) {
        this.input.cancelTap();
        this.labelGesture.reject();
      }
      this.touches.delete(e.pointerId);
      if (this.hold?.id === e.pointerId) this.cancelHold();
    }
    this.labelGesture.up(e.pointerId, e.clientX, e.clientY);
    this.rest(e);
    this.lookAgain();
    const origin = this.origin;
    this.origin = undefined;
    if (e.button !== 2 || !origin || origin.moved || this.input.paused()) return;
    // A drag that returns to its starting point is still a drag.
    if (Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > 8) return;
    this.open(e.clientX, e.clientY, e.target, { x: e.clientX, y: e.clientY });
  };
  private cancelHold() {
    if (this.holdTimer) clearTimeout(this.holdTimer);
    this.holdTimer = undefined;
    this.hold = undefined;
  }
  private rejectTouches() {
    this.cancelHold();
    this.touchRejected = true;
    this.suppressClick = true;
    this.input.cancelTap();
    this.labelGesture.reject();
    this.labelPointer = undefined;
  }
  private openHold = () => {
    const hold = this.hold;
    this.cancelHold();
    if (!hold) return;
    if (
      this.disposed ||
      this.input.paused() ||
      this.touchRejected ||
      this.touches.size !== 1 ||
      !this.touches.has(hold.id) ||
      !hold.target.isConnected ||
      hold.target.hasAttribute('disabled')
    ) {
      this.rejectTouches();
      return;
    }
    this.rejectTouches();
    this.open(hold.click.x, hold.click.y, hold.target, hold.click);
  };
  private cancel = (e: PointerEvent) => {
    this.clear();
    this.resting = undefined;
    this.touches.delete(e.pointerId);
  };
  private visibility = () => {
    if (document.hidden) this.loseFocus();
  };
  private loseFocus = () => {
    this.clear();
    this.resting = undefined;
    // The browser may never deliver a release while another app owns focus.
    // Blur clears canonical input; hidden documents also pause the world and clear it.
    this.touches.clear();
  };
  private captureView() {
    const camera = this.input.scene.activeCamera;
    if (!(camera instanceof TargetCamera)) return undefined;
    // Synchronize before assigning a hold or hover: observers cannot reject its new baseline.
    camera.getViewMatrix();
    camera.getProjectionMatrix();
    return this.presentView();
  }
  /** The view as last computed, which is all a view observer may ask for. */
  private presentView() {
    const camera = this.input.scene.activeCamera;
    if (!(camera instanceof TargetCamera)) return undefined;
    const rect = this.input.canvas.getBoundingClientRect();
    return HoldView.capture(
      camera.getTransformationMatrix(),
      camera.getTarget(),
      camera.viewport.toGlobal(rect.width, rect.height),
      rect,
    );
  }
  private changedView(view?: HoldView) {
    const camera = this.input.scene.activeCamera;
    const rect = this.input.canvas.getBoundingClientRect();
    // Observables fire after the new matrix is computed. Use cached view/projection
    // matrices, avoiding reentrant getViewMatrix and stale scene transforms.
    return (
      !camera ||
      !view ||
      view.changed(
        camera.getTransformationMatrix(),
        camera.viewport.toGlobal(rect.width, rect.height),
        rect,
      )
    );
  }
  private viewChanged = () => {
    if (this.hold && this.changedView(this.hold.view)) this.rejectTouches();
    const gone = (!this.hint.hidden || !this.walkHint.hidden) && this.changedView(this.hoverView);
    if (gone) this.clearHover();
    // A camera easing to rest goes on by hair's breadths for seconds: that is still enough.
    if (this.resting && (gone || this.changedView(this.stillView))) {
      this.stillView = this.presentView();
      this.lookAgain();
    }
  };
  /** Scenery is unpickable for speed; a right-click alone looks for something to examine. */
  private scenery(
    x: number,
    y: number,
    ground?: number,
    past?: SceneryExamine,
  ): { examine: SceneryExamine; mesh: AbstractMesh } | undefined {
    const rect = this.input.canvas.getBoundingClientRect();
    const look = (through?: ReadonlySet<AbstractMesh>) => {
      const hit = this.input.scene.pick(x - rect.left, y - rect.top, (mesh) => {
        if (through?.has(mesh)) return false;
        const line = examinable(mesh);
        return Boolean(line) && line !== past;
      });
      return hit?.hit && hit.pickedMesh && !(ground !== undefined && hit.distance > ground + 0.05)
        ? hit.pickedMesh
        : undefined;
    };
    // A faded crown answers for itself only where nothing else is seen through it.
    const faded = this.input.faded?.();
    const mesh = (faded?.size ? look(faded) : undefined) ?? look();
    const examine = mesh && examinable(mesh);
    return examine && mesh && { examine, mesh };
  }
  /**
   * All that Examine offers at a point, nearest first. An animal wanders or flies across what it
   * stands before, so that is offered as well, as the classic menu lists all under the pointer.
   */
  private sceneries(x: number, y: number, ground?: number) {
    const front = this.scenery(x, y, ground);
    if (!front) return [];
    const behind = front.examine.living && this.scenery(x, y, ground, front.examine);
    return behind ? [front, behind] : [front];
  }
  /** The nearest animal or villager on the pointer's line, whatever may stand in front. */
  private creatureAt(x: number, y: number): { mesh: AbstractMesh; distance: number } | undefined {
    const { touchable } = this.input;
    if (!touchable || this.input.paused()) return undefined;
    const rect = this.input.canvas.getBoundingClientRect();
    const near = this.input.scene.pick(x - rect.left, y - rect.top, touchable);
    return near?.hit && near.pickedMesh
      ? { mesh: near.pickedMesh, distance: near.distance }
      : undefined;
  }
  /**
   * The living thing under a screen point that offers a touch, if nothing stands in front
   * of it and it is nearer than `within` along the view.
   */
  touchAt(
    x: number,
    y: number,
    within?: number,
  ): { name: string; verb: string; act: (click?: ScreenClick) => void } | undefined {
    const { touch } = this.input;
    const near = touch && this.creatureAt(x, y);
    if (!near) return undefined;
    if (within !== undefined && near.distance > within + 0.05) return undefined;
    // Only now is the slower look through all scenery worth it: a wall may hide the animal.
    const found = this.scenery(x, y, within);
    if (found?.mesh !== near.mesh) return undefined;
    const offer = touch(found.mesh);
    return offer && { ...offer, name: found.examine.name };
  }
  private open(x: number, y: number, target: EventTarget | null, click?: ScreenClick) {
    const label = this.label(target);
    const pick = this.pick(x, y);
    const id = label?.dataset.value ?? pick?.pickedMesh?.metadata?.interactionId;
    const place = typeof id === 'string' ? this.input.place(id) : undefined;
    const ground =
      !label && pick?.pickedPoint && pick.pickedMesh?.metadata?.ground
        ? { x: pick.pickedPoint.x, z: pick.pickedPoint.z }
        : undefined;
    const sceneries = !label && !place ? this.sceneries(x, y, ground && pick?.distance) : [];
    const found = sceneries[0];
    const scenery = found?.examine;
    const touch = found && scenery?.living ? this.input.touch?.(found.mesh) : undefined;
    if (!place && !ground && !scenery) return;
    this.menu.replaceChildren();
    const heading = document.createElement('div');
    heading.className = 'world-option-title';
    heading.textContent = 'Choose Option';
    this.menu.append(heading);
    this.returnFocus?.removeAttribute('data-menu-open');
    this.returnFocus = label ?? this.input.canvas;
    // While its menu holds focus, the label still owns it: it keeps its place so focus can return.
    label?.setAttribute('data-menu-open', '');
    if (place) this.option(place, () => this.input.navigate(place.id, click));
    if (touch && scenery)
      this.option({ name: scenery.name, kind: 'person' }, () => touch.act(click), touch.verb);
    if (ground || place)
      this.option(this.input.movementLabel ?? 'Walk here', () =>
        this.input.walk(
          ground ?? place!,
          click,
          !!ground && pick?.pickedMesh?.metadata?.shore === true,
        ),
      );
    if (place)
      this.option(
        // Examine names the thing: the way to the road, not "Continue to the road".
        { ...place, name: thingName(place.name) },
        () =>
          (this.input.examined ?? this.input.notice)(
            this.input.examine?.(place) ?? examineText(place),
          ),
        'Examine',
      );
    else
      for (const { examine } of sceneries)
        this.option(
          { name: examine.name, kind: examine.living ? 'person' : 'object' },
          () => (this.input.examined ?? this.input.notice)(examine.text),
          'Examine',
        );
    this.option('Cancel', () => {});
    this.menu.hidden = false;
    this.clearHover();
    this.position(this.menu, x, y);
    // Opened under the pointer, no entry lights until the pointer or a key goes to one.
    this.pointerOpened = !!click;
    this.menu.className = 'world-option-menu' + (click ? ' pointer-opened' : '');
    this.menu.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
  }
  private describe(
    node: HTMLElement,
    place: Pick<Interactable, 'name' | 'kind' | 'verb'>,
    verb = interactionVerb(place.kind, place.name, place.verb),
  ) {
    const name = document.createElement('span');
    name.className = 'world-option-name ' + (place.kind === 'person' ? 'is-person' : 'is-object');
    name.textContent = menuName(place.name);
    if (verb) node.replaceChildren(document.createTextNode(verb + ' '), name);
    else node.replaceChildren(name);
  }
  private option(
    label: string | Pick<Interactable, 'name' | 'kind' | 'verb'>,
    action: () => void,
    verb?: string,
  ) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('role', 'menuitem');
    if (typeof label === 'string') button.textContent = label;
    else this.describe(button, label, verb);
    button.addEventListener('click', () => {
      this.close(true);
      if (!this.input.paused()) action();
    });
    this.menu.append(button);
  }
  private position(node: HTMLElement, x: number, y: number) {
    // Its drawn size, not offsetHeight's whole pixels: rows of 44 px with fractional borders
    // once ran a fifth of a pixel past the margin at the foot of a short screen.
    const size = node.getBoundingClientRect();
    const pos = menuPosition(x, y, size.width, size.height, innerWidth, innerHeight);
    node.style.left = pos.x + 'px';
    node.style.top = pos.y + 'px';
  }
  private key = (e: KeyboardEvent) => {
    if (!this.input.paused() && (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10'))) {
      const target =
        this.label(e.target) ?? (e.target === this.input.canvas ? this.input.canvas : null);
      if (target) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const rect = target.getBoundingClientRect();
        this.open(rect.left + rect.width / 2, rect.top + rect.height / 2, target);
      }
      return;
    }
    if (this.menu.hidden) return;
    if (e.key === 'Escape' || e.key === 'Tab') {
      this.close(true);
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      return;
    }
    const next = stepLine([...this.menu.querySelectorAll('button')], e.key, this.pointerOpened);
    if (next) {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.pointerOpened = false;
      this.menu.className = 'world-option-menu';
      next.focus();
    } else if (['j', 'i', 'm', '?', 'f3'].includes(gameKey(e))) {
      // The regular panel records its return target after this event bubbles.
      // Restore a visible world control before that panel captures the focus bookmark.
      this.close(true);
    }
  };
  private context = (e: Event) => {
    if (
      e.target === this.input.canvas ||
      this.label(e.target) ||
      this.menu.contains(e.target as Node)
    )
      e.preventDefault();
  };
  accepted(kind: 'ground' | 'object', click: ScreenClick) {
    if (this.disposed || this.input.paused()) return;
    if (this.timer) clearTimeout(this.timer);
    // Restart the cross's shrinking frames when one click follows another.
    this.flash.hidden = true;
    void this.flash.offsetWidth;
    this.flash.hidden = false;
    this.flash.dataset.kind = kind;
    this.flash.style.left = click.x + 'px';
    this.flash.style.top = click.y + 'px';
    this.timer = setTimeout(() => {
      this.flash.hidden = true;
    }, 400);
  }
  private close(restore: boolean) {
    const returnToWorld = !this.menu.hidden && restore;
    // Remove the menu before checking whether its former label is exposed.
    this.menu.hidden = true;
    this.returnFocus?.removeAttribute('data-menu-open');
    if (returnToWorld) this.restoreWorldFocus();
  }
  private restoreWorldFocus() {
    const target = [this.returnFocus, this.input.canvas].find((node): node is HTMLElement => {
      if (!node?.isConnected || node.hasAttribute('disabled') || node.closest('[hidden], [inert]'))
        return false;
      const css = getComputedStyle(node);
      if (css.visibility !== 'visible' || Number(css.opacity) === 0) return false;
      const rect = node.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return !!hit && (hit === node || node.contains(hit));
    });
    target?.focus({ preventScroll: true });
  }
  private clear = () => {
    clearTimeout(this.trailing);
    this.trailing = undefined;
    this.cancelHold();
    if (this.touches.size) this.rejectTouches();
    this.origin = undefined;
    this.pending = undefined;
    this.labelGesture.clear();
    this.labelPointer = undefined;
    this.close(false);
    this.clearHover();
    this.flash.hidden = true;
  };
  private resize = () => {
    const restore =
      !this.disposed &&
      !this.input.paused() &&
      !document.hidden &&
      !this.menu.hidden &&
      this.menu.contains(document.activeElement);
    this.clear();
    if (!restore) return;
    // A resized label can disappear. Keep keyboard control on the visible world.
    this.restoreWorldFocus();
  };
  /**
   * As the classic corner does, open ground with scenery on it counts the Examine that Choose
   * Option will offer. The look through all scenery waits until the pointer rests.
   */
  private examineAtRest() {
    if (this.settle) clearTimeout(this.settle);
    delete this.walkHint.dataset.more;
    this.settle = setTimeout(() => {
      this.settle = undefined;
      if (this.walkHint.hidden || this.disposed || this.input.paused()) return;
      const { x, y } = this.pointer;
      const hit = this.pick(x, y);
      if (!hit?.pickedMesh?.metadata?.ground) return;
      const more = this.sceneries(x, y, hit.distance).length;
      if (more) this.walkHint.dataset.more = String(more);
    }, 120);
  }
  private hideWalkHint() {
    this.walkHint.hidden = true;
    if (this.settle) clearTimeout(this.settle);
    this.settle = undefined;
    delete this.walkHint.dataset.more;
  }
  private clearHover = () => {
    this.hoverView = undefined;
    this.hint.hidden = true;
    this.hideWalkHint();
    this.input.canvas.style.cursor = '';
  };
  /** Menus and hints must disappear as soon as the world pauses or changes region. */
  setPaused(paused: boolean) {
    if (paused) this.clear();
    else this.lookAgain();
  }
  dispose() {
    clearTimeout(this.trailing);
    clearTimeout(this.again);
    clearTimeout(this.watch);
    if (this.disposed) return;
    this.clear();
    this.disposed = true;
    this.touches.clear();
    if (this.timer) clearTimeout(this.timer);
    if (this.settle) clearTimeout(this.settle);
    this.releaseView?.();
    document.removeEventListener('pointerdown', this.down, true);
    document.removeEventListener('pointermove', this.move, true);
    document.removeEventListener('pointerup', this.up, true);
    document.removeEventListener('click', this.click, true);
    document.removeEventListener('pointercancel', this.cancel, true);
    document.removeEventListener('visibilitychange', this.visibility);
    document.removeEventListener('contextmenu', this.context);
    document.removeEventListener('keydown', this.key, true);
    window.removeEventListener('blur', this.loseFocus);
    window.removeEventListener('resize', this.resize);
    this.hint.remove();
    this.walkHint.remove();
    this.menu.remove();
    this.flash.remove();
    this.input.scene.doNotHandleCursors = this.previousCursorHandling;
  }
}
