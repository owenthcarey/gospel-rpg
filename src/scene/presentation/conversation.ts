import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { actorsIn, type Actor } from '../actors/actor';
import { PresentationClock, turnToward, type ScreenRect } from '../../game/presence';
import { applyCameraPose, cameraPose, frameSubject, type CameraPose } from './framing';

interface Participant {
  actor: Actor;
  pose: ReturnType<Actor['conversationPoseScope']>;
  heading: number;
  clip: ReturnType<Actor['snapshotPose']>;
  supportedHold?: boolean;
  settling?: ReturnType<Actor['footSupportContinuation']>;
  locomotion?: ReturnType<Actor['bookmarkLocomotionPresentation']>;
}

/** Read a live participant's genuine current root, including changes within the same render. */
export function conversationAnchor(actor: Actor): Readonly<Vector3> | undefined {
  const root = actor.root;
  if (root.isDisposed() || !root.isEnabled()) return;
  // Babylon can reuse a same-render matrix before checking dirty local/parent transforms.
  if (!root.isSynchronized()) root.computeWorldMatrix(true);
  const at = root.getAbsolutePosition();
  if (!Number.isFinite(at.x) || !Number.isFinite(at.y) || !Number.isFinite(at.z)) return;
  return at;
}

/** How far off the line between two people the conversation camera stays, at least. */
export const CONVERSATION_SIDE_ANGLE = (60 * Math.PI) / 180;
/** How far round from the speaker’s face the camera may stand: short of profile, as seen from above. */
export const CONVERSATION_FRONT_ANGLE = (75 * Math.PI) / 180;

/**
 * The orbit that frames two people talking, `a` speaking to `b`. The camera stays where it
 * was while it sees the speaker's face and both people; otherwise it turns the least it can,
 * staying on the same side, until the one is no longer in front of the other and the speaker
 * is no longer seen from behind.
 */
export function conversationAlpha(
  alpha: number,
  a: Readonly<Vector3>,
  b: Readonly<Vector3>,
): number {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  if (Math.hypot(dx, dz) < 0.3) return alpha;
  // The camera sits at (cos alpha, sin alpha) from its target, and the speaker looks along
  // the line to the listener: an orbit along that line sees the speaker's face.
  const line = Math.atan2(dz, dx);
  const off = Math.atan2(Math.sin(alpha - line), Math.cos(alpha - line)),
    reach = Math.abs(off);
  if (reach >= CONVERSATION_SIDE_ANGLE && reach <= CONVERSATION_FRONT_ANGLE) return alpha;
  const bound =
    reach < CONVERSATION_SIDE_ANGLE ? CONVERSATION_SIDE_ANGLE : CONVERSATION_FRONT_ANGLE;
  return alpha + (off < 0 ? -1 : 1) * bound - off;
}

/**
 * Whether an orbit sees both people, neither standing in front of the other. To see past a
 * neighbour the shot may turn this far, even round to the speaker's shoulder.
 */
export function bothInSight(alpha: number, a: Readonly<Vector3>, b: Readonly<Vector3>): boolean {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  if (Math.hypot(dx, dz) < 0.3) return true;
  const off = Math.abs(
    Math.atan2(Math.sin(alpha - Math.atan2(dz, dx)), Math.cos(alpha - Math.atan2(dz, dx))),
  );
  return off >= CONVERSATION_SIDE_ANGLE - 1e-9 && off <= Math.PI - CONVERSATION_SIDE_ANGLE + 1e-9;
}

/** How near a line of sight to a face a bystander's body may come, in meters: a shoulder's width. */
export const BYSTANDER_REACH = 0.5;
/** Points on a person, above their feet, that stand for the body: seat, chest, head. */
const BODY = [0.7, 1.15, 1.55];
/** Points on a speaker that must be seen: chest and face. */
const FACE = [1.05, 1.5];
/** The farthest the shot turns, either way, to see past a bystander. */
export const BYSTANDER_TURN = 0.9;
const STEP = 0.1;

/**
 * The orbit nearest `alpha` from which no bystander stands across the view of the two people
 * talking. `eyeAt` says where the camera would stand at an orbit, and `allowed` which orbits
 * the shot may take at all; when no turn within reach clears every line, the shot turns
 * to the one that hides the least, and stays where it is if none hides less.
 */
export function pastBystanders(
  alpha: number,
  eyeAt: (alpha: number) => Readonly<Vector3>,
  people: readonly Readonly<Vector3>[],
  bystanders: readonly Readonly<Vector3>[],
  allowed: (alpha: number) => boolean = () => true,
): number {
  if (!bystanders.length) return alpha;
  const hidden = (orbit: number) => {
    const eye = eyeAt(orbit);
    let count = 0;
    for (const person of people)
      for (const h of FACE) {
        const face = person.add(new Vector3(0, h, 0)),
          along = face.subtract(eye),
          length = along.lengthSquared();
        for (const other of bystanders)
          for (const b of BODY) {
            const body = other.add(new Vector3(0, b, 0));
            const t = Vector3.Dot(body.subtract(eye), along) / length;
            // Only what stands between the camera and the face, not beside or behind it.
            if (t <= 0 || t >= 1 || Vector3.Distance(body, face) < BYSTANDER_REACH) continue;
            if (Vector3.Distance(body, eye.add(along.scale(t))) < BYSTANDER_REACH) count++;
          }
      }
    return count;
  };
  let best = alpha,
    least = hidden(alpha);
  for (let turn = STEP; least > 0 && turn <= BYSTANDER_TURN + 1e-9; turn += STEP)
    for (const orbit of [alpha + turn, alpha - turn]) {
      if (!allowed(orbit)) continue;
      const count = hidden(orbit);
      if (count < least) [best, least] = [orbit, count];
      if (!least) break;
    }
  return best;
}

/** How long, in seconds, a new shot may still be cut to its place as the page lays itself out. */
const LAYING_OUT = 0.3;

/** Moves only the camera and rig poses; participant navigation roots never change position. */
export class ConversationPresentation {
  private bookmark?: CameraPose & {
    min: number | null;
    max: number | null;
    betaMin: number | null;
    betaMax: number | null;
  };
  private speaker?: Participant;
  private listener?: Participant;
  private targetId?: string;
  private panel?: ScreenRect;
  private clock = new PresentationClock();
  private paused = false;
  private layoutChanged = true;
  /** Seconds since the shot was cut to, and the size of the view it was cut for. */
  private shown = 0;
  private view = '';
  /** The orbit chosen to see past bystanders, and the orbit it was chosen from. */
  private clearOrbit?: { from: number; alpha: number };
  constructor(
    private camera: ArcRotateCamera,
    private canvas: HTMLCanvasElement,
  ) {}
  get active(): boolean {
    return !!this.speaker;
  }
  get animated(): boolean {
    return this.active && !this.paused;
  }
  /** Whoever the traveler is speaking to. */
  get partner(): Actor | undefined {
    return this.speaker?.actor;
  }
  get id(): string | undefined {
    return this.targetId;
  }
  /** Current navigation anchors for the people framed together, including paused dialogue. */
  get occlusionAnchors(): readonly [Readonly<Vector3>, Readonly<Vector3>] | undefined {
    if (!this.speaker || !this.listener) return;
    const a = conversationAnchor(this.speaker.actor),
      b = conversationAnchor(this.listener.actor);
    if (!a || !b) return;
    return [a, b];
  }
  /**
   * Each is put back at the end as they stand now, or as they were about to: `facing` is the
   * heading the listener was still turning to, `stood` the one the speaker was going back to.
   */
  select(
    id: string,
    speaker: Actor,
    listener: Actor,
    rect?: ScreenRect,
    headings: { facing?: number; stood?: number } = {},
  ): void {
    const same = this.targetId === id && this.speaker?.actor === speaker;
    if (same) rect = this.roomFor(rect);
    if (JSON.stringify(this.panel) !== JSON.stringify(rect)) this.layoutChanged = true;
    this.panel = rect;
    if (same) return;
    this.clear();
    this.panel = rect;
    this.targetId = id;
    const speakerLocomotion = speaker.bookmarkLocomotionPresentation(),
      listenerLocomotion = listener.bookmarkLocomotionPresentation();
    const speakerPose = speaker.conversationPoseScope(),
      listenerPose = listener.conversationPoseScope();
    speaker.suppressLocomotionPresentation(true);
    listener.suppressLocomotionPresentation(true);
    this.bookmark = {
      ...cameraPose(this.camera),
      min: this.camera.lowerRadiusLimit,
      max: this.camera.upperRadiusLimit,
      betaMin: this.camera.lowerBetaLimit,
      betaMax: this.camera.upperBetaLimit,
    };
    this.speaker = {
      actor: speaker,
      pose: speakerPose,
      heading: headings.stood ?? speaker.root.rotation.y,
      clip: speaker.snapshotPose(),
      locomotion: speakerLocomotion,
    };
    this.listener = {
      actor: listener,
      pose: listenerPose,
      heading: headings.facing ?? listener.root.rotation.y,
      clip: listener.snapshotPose(),
      locomotion: listenerLocomotion,
      supportedHold:
        ['Carry', 'MatCarry'].includes(listener.playback.clip) &&
        listener.hasFootSupport &&
        !listener.performing,
    };
    if (this.listener.supportedHold) this.listener.settling = listener.footSupportContinuation();
    this.camera.lowerRadiusLimit = 3;
    this.camera.upperRadiusLimit = 100;
    this.camera.lowerBetaLimit = 0.3;
    this.camera.upperBetaLimit = 1.45;
    this.paused = false;
    this.layoutChanged = true;
    this.shown = 0;
  }
  /**
   * Each page of a talk is as tall as its words, and the view went up and down with every one.
   * Once it has made room for a page it keeps it, for as long as they talk in the same window.
   */
  private roomFor(rect?: ScreenRect): ScreenRect | undefined {
    const was = this.panel;
    if (!rect || !was || this.shown < LAYING_OUT || this.view !== this.size) return rect;
    const same = (['left', 'right', 'bottom'] as const).every(
      (side) => Math.abs(rect[side] - was[side]) < 2,
    );
    return same ? { ...rect, top: Math.min(rect.top, was.top) } : rect;
  }
  private get size(): string {
    return this.canvas.clientWidth + 'x' + this.canvas.clientHeight;
  }
  setPaused(value: boolean): void {
    this.paused = value;
  }
  tick(dt: number, reduced: boolean): void {
    if (
      !this.speaker ||
      !this.listener ||
      !this.bookmark ||
      document.hidden ||
      (this.paused && !this.layoutChanged)
    )
      return;
    const anchors = this.occlusionAnchors;
    if (!anchors) return;
    const time = this.clock.advance(dt, !this.paused, reduced);
    const [a, b] = anchors;
    // Keep the existing camera side to avoid a disorienting reverse shot on approach, turning
    // only enough that the nearer person never stands in front of the other.
    const center = a
      .add(b)
      .scale(0.5)
      .add(new Vector3(0, 0.95, 0));
    const frame = (alpha: number) =>
      frameSubject(
        this.camera,
        Math.max(1, this.canvas.clientWidth),
        Math.max(1, this.canvas.clientHeight),
        center,
        Math.max(1.4, Vector3.Distance(a, b) * 0.5 + 0.8),
        alpha,
        1.12,
        this.panel,
      );
    const from = conversationAlpha(this.bookmark.alpha, a, b);
    // Neighbours stay where they sit; the shot turns until none sits across a face. Chosen
    // once for the shot, so a neighbour's own small movements never swing the camera.
    if (this.layoutChanged || this.clearOrbit?.from !== from)
      this.clearOrbit = { from, alpha: this.pastBystanders(from, a, b, frame) };
    const pose = frame(this.clearOrbit.alpha);
    if (this.size !== this.view) this.shown = 0;
    this.view = this.size;
    // A longer answer, or a notice come and gone, moves the panel's edge under a shot already
    // being watched: the camera glides to make room, where a cut would be a jolt.
    const cut = this.layoutChanged && this.shown < LAYING_OUT;
    this.shown += dt;
    const amount = reduced || this.paused || cut ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * 6);
    // A cut is whole: turned to its place afterwards, the shot drifted on for half a second.
    this.camera.alpha = turnToward(this.camera.alpha, pose.alpha, amount === 1 ? 10 : dt, 6);
    this.camera.beta += (pose.beta - this.camera.beta) * amount;
    this.camera.radius += (pose.radius - this.camera.radius) * amount;
    Vector3.LerpToRef(this.camera.target, pose.target, amount, this.camera.target);
    this.layoutChanged = false;
    for (const [person, other, speaking] of [
      [this.speaker, b, true],
      [this.listener, a, false],
    ] as const) {
      if (this.paused) break;
      const actor = person.actor;
      if (!person.pose.active) continue;
      // Keep the paused world's upper/held pose while its supported legs finish settling.
      if (this.keepsSupportedHold(person)) {
        person.settling?.step(dt, reduced);
        continue;
      }
      // Seated/working characters retain their supported base pose while acknowledging a visitor.
      if (
        ['Sit', 'BenchSit', 'Row', 'Recline', 'Kneel', 'Carry', 'MatCarry'].includes(
          person.clip.clip,
        )
      ) {
        // Whoever is on a bench stays facing out from it, and turns their head to the visitor.
        if (person.clip.clip === 'BenchSit') actor.lookAt(other.add(new Vector3(0, 1.6, 0)));
        person.pose.sample(person.clip.clip, dt, reduced || person.clip.clip === 'Carry');
        continue;
      }
      actor.turnTo(other, reduced ? 10 : dt, 8);
      actor.lookAt(other.add(new Vector3(0, 1.6, 0)));
      person.pose.sample(
        speaking && !reduced
          ? time < 1.4
            ? 'Greet'
            : Math.floor(time / 4) % 3 === 1
              ? 'Respond'
              : 'Listen'
          : 'Listen',
        dt,
        reduced,
      );
    }
    this.canvas.dataset.conversation = this.targetId;
    this.canvas.dataset.conversationTime = time.toFixed(2);
  }
  private pastBystanders(
    from: number,
    a: Readonly<Vector3>,
    b: Readonly<Vector3>,
    frame: (alpha: number) => CameraPose,
  ): number {
    const talking = [this.speaker?.actor, this.listener?.actor];
    const bystanders = actorsIn(this.camera.getScene())
      .filter((actor) => !talking.includes(actor))
      .map((actor) => actor.root.getAbsolutePosition());
    return pastBystanders(
      from,
      (alpha) => {
        const pose = frame(alpha);
        return pose.target.add(
          new Vector3(
            Math.cos(alpha) * Math.sin(pose.beta),
            Math.cos(pose.beta),
            Math.sin(alpha) * Math.sin(pose.beta),
          ).scale(pose.radius),
        );
      },
      [a, b],
      bystanders,
      (alpha) => bothInSight(alpha, a, b),
    );
  }
  private keepsSupportedHold(person: Participant): boolean {
    return (
      person === this.listener &&
      Boolean(person.supportedHold) &&
      person.actor.hasFootSupport &&
      person.actor.playback.clip === person.clip.clip &&
      !person.actor.performing
    );
  }
  clear(): void {
    for (const person of [this.speaker, this.listener]) {
      if (!person) continue;
      if (person.actor.root.isDisposed()) {
        person.pose.release();
        person.locomotion?.release();
        person.settling?.release();
        continue;
      }
      const restored = person.pose.restore(person.heading, person.locomotion);
      if (restored === undefined) {
        person.actor.lookAt(null);
        person.actor.root.rotation.y = person.heading;
        // Arrival or a settings update may settle the same held pose after select.
        // Keep that current support instead of restoring a stale animation frame.
        if (!this.keepsSupportedHold(person))
          person.actor.restorePose(person.clip, person.locomotion);
      }
      person.pose.release();
      person.locomotion?.release();
      person.settling?.release();
      person.actor.suppressLocomotionPresentation(false);
    }
    if (this.bookmark) {
      applyCameraPose(this.camera, this.bookmark);
      this.camera.lowerRadiusLimit = this.bookmark.min;
      this.camera.upperRadiusLimit = this.bookmark.max;
      this.camera.lowerBetaLimit = this.bookmark.betaMin;
      this.camera.upperBetaLimit = this.bookmark.betaMax;
      this.camera.inertialAlphaOffset =
        this.camera.inertialBetaOffset =
        this.camera.inertialRadiusOffset =
          0;
    }
    this.targetId = undefined;
    this.clearOrbit = undefined;
    this.speaker = this.listener = undefined;
    this.bookmark = undefined;
    this.panel = undefined;
    this.clock.reset();
    delete this.canvas.dataset.conversation;
    delete this.canvas.dataset.conversationTime;
  }
  dispose(): void {
    this.clear();
  }
}
