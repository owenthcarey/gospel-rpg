/** Pure HUD rules: label hierarchy, control-hint fading and notice kinds. No DOM access. */

export type LabelKind = 'person' | 'place';
export interface LabelState {
  kind: LabelKind;
  /** Meters from the traveler; Infinity when unknown. */
  distance: number;
  nearest: boolean;
  /** The tracked story's current destination. */
  target: boolean;
  /** The destination the traveler is currently walking to. */
  selected: boolean;
  hovered: boolean;
  focused: boolean;
}
/** Distance within which a label opens to its name without any interaction. */
export const LABEL_NEAR: Record<LabelKind, number> = { person: 7, place: 4.5 };

/** People and places show a small marker until they matter; the name then opens. */
export function labelExpanded(s: LabelState): boolean {
  return (
    s.nearest ||
    s.selected ||
    s.target ||
    s.hovered ||
    s.focused ||
    s.distance <= LABEL_NEAR[s.kind]
  );
}
/**
 * The name a mouse was moved onto. A name that slides beneath a resting mouse, or stands where a
 * finger last tapped, is not pointed at. Placed first for lying there, it would step out from
 * under the pointer, lose its place for having gone, step back, and so on every other frame.
 */
export class PointedName {
  private node?: Element;
  move(event: { pointerType: string; target: EventTarget | null }): void {
    const target = event.target as Partial<Element> | null;
    this.node =
      event.pointerType === 'touch' ? undefined : (target?.closest?.('.world-label') ?? undefined);
  }
  /** Whether this name is still the one pointed at. Once it has moved away, only the mouse finds it again. */
  is(node: Pick<Element, 'matches'>): boolean {
    if (node !== this.node) return false;
    if (node.matches(':hover')) return true;
    this.node = undefined;
    return false;
  }
}
/**
 * Placement priority: interaction first, then guidance, then proximity. The story's own place
 * goes before the nearest: its name carries the gold arrow, which pushed aside by a name half a
 * step nearer hung over some other thing and pointed at that.
 */
export function labelPriority(s: LabelState): number {
  if (s.hovered || s.focused) return 5;
  if (s.target) return 4.5;
  if (s.nearest) return 4;
  if (s.selected) return 3.5;
  if (labelExpanded(s)) return 2;
  return s.kind === 'person' ? 1 : 0;
}

/**
 * A place and a person a step apart share a spot: the way home's places stand beside the
 * person they return to, a metre or so off (the familiar shore is a pace and a half from
 * Miriam), and on screen their names would take the same space.
 */
export const SHARED_SPOT = 1.5;
export function sharesSpot(a: { x: number; z: number }, b: { x: number; z: number }): boolean {
  return Math.hypot(a.x - b.x, a.z - b.z) < SHARED_SPOT;
}

/**
 * Let a nearby person keep its space over an ordinary place of the same spot, nearest or not: the
 * person's name stays over the head and the place's name finds room beside it.
 */
export function labelPlacementPriority(s: LabelState, nearbyPersonSharesPoint: boolean): number {
  if (s.kind === 'place' && nearbyPersonSharesPoint && !s.hovered && !s.focused) {
    // The story's place still goes before the names around it, but not before the one being
    // spoken with there.
    if (s.target) return s.selected ? 3.5 : 3;
    if (!s.selected) return Math.min(labelPriority(s), 1.5);
  }
  return labelPriority(s);
}

/**
 * Control hints recede once the traveler has walked a little and acted a few times.
 * Session-only; Help brings them back.
 */
export class HintFade {
  moved = 0;
  interactions = 0;
  faded = false;
  constructor(
    readonly distance = 12,
    readonly actions = 3,
  ) {}
  /** Record travel; teleports (region changes, restores) are ignored. */
  move(meters: number): boolean {
    if (Number.isFinite(meters) && meters > 0 && meters < 3) this.moved += meters;
    return this.settle();
  }
  interact(): boolean {
    this.interactions += 1;
    return this.settle();
  }
  reset(): void {
    this.moved = 0;
    this.interactions = 0;
    this.faded = false;
  }
  private settle(): boolean {
    if (!this.faded && this.moved >= this.distance && this.interactions >= this.actions)
      this.faded = true;
    return this.faded;
  }
}

export const TOAST_KINDS = ['story', 'memory', 'item', 'place', 'warning', 'save'] as const;
export type ToastKind = (typeof TOAST_KINDS)[number];
export const TOAST_ICONS: Record<ToastKind, string> = {
  story: 'scroll',
  memory: 'memory',
  item: 'bag',
  place: 'pin',
  warning: 'warning',
  save: 'save',
};
/**
 * How long a notice stays up: long enough to read at an unhurried 230 words a minute, and never
 * less than the short notice's 4.8 s. The chatbox and message log keep every line besides.
 */
export function noticeTime(message: string): number {
  const words = message.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(4800, 1000 + words * 260);
}
/** Infer a notice's kind from its text when the caller does not say. */
export function toastKind(message: string): ToastKind {
  const text = message.toLowerCase();
  if (
    /could not|couldn|unavailable|failed|went wrong|try again|not be saved|cannot|can’t|can't|out of reach|no clear path|no longer available|^move closer/.test(
      text,
    )
  )
    return 'warning';
  if (/\bsaved?\b|export|import|^(?:your autosave|journey \d) has been restored/.test(text))
    return 'save';
  // Every story ends with a page in the journal, whether or not its last line mentions one.
  if (/^[^·.]+ complete · /.test(text)) return 'memory';
  // A story taken up is a story's notice, whatever its title speaks of: "A way remembered" showed
  // the mark of a memory written down, and the shore's second errand a place's.
  if (/^(?:(?:main |village )?story (?:tracked|begun)|chapter begun|into the deep) · /.test(text))
    return 'story';
  if (
    /journal|memory|memories|remembered|reflection|observation|you note|both (?:markers|landmarks) found/.test(
      text,
    )
  )
    return 'memory';
  // What a look at the resting place finds wanting puts nothing in the satchel.
  if (/^still needed here:/.test(text)) return 'place';
  // A choice offered or made belongs to its story, as its fellow does: the lashing with the brace,
  // Neri's two routes with Amos's. So does work on Eliab's landing, whose plan only names a place.
  if (
    /^(?:a rope lashing ·|choose the |the (?:cargo has moved|landing plan|(?:net|jar) cargo|(?:north|south) passage))/.test(
      text,
    )
  )
    return 'story';
  // A thing taken up, filled, set down or put back, whichever it is. Eliab's plank and cargo are
  // moved about his landing and never carried.
  if (
    /^(?:\w+ (?:in hand|filled|placed) ·|the (?!plank|cargo)[\w ]+ is back (?:on|in) |you set the )/.test(
      text,
    )
  )
    return 'item';
  if (
    /satchel|delivered|basket|supplies|in your hands|carry|carrying|handle back|pouch back/.test(
      text,
    )
  )
    return 'item';
  if (/arrived|welcome to|landing|dock|shore|steer|route|walk|approach/.test(text)) return 'place';
  return 'story';
}
