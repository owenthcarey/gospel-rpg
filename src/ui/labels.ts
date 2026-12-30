import type { ScreenLabel } from '../scene/world';
export interface LabelBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
export interface LabelCandidate extends ScreenLabel {
  priority: number;
  /** The actual focus owner may use one additional nearby placement step. */
  focused?: boolean;
  /** One of several alike set close together: moved a whole line off, it would name another. */
  close?: boolean;
  /** It carries the story's gold arrow, which is no use far from what it points at. */
  marked?: boolean;
  /** The step it has only just taken from its place, kept for a moment while it still fits. */
  held?: NameStep;
}
/** How far a name stands from its own place, and whether it points up from beneath it. */
export interface NameStep {
  offset: number;
  below: boolean;
}
/**
 * Where a name's step is measured from: over the head, or for one standing under a person, the
 * feet. As the view draws back a figure shrinks, and a name measured from the head would be left
 * hanging in the grass the tall figure's height below them.
 */
const stepBase = (label: ScreenLabel, below: boolean): number =>
  below ? (label.feet ?? label.foot ?? label.y) : label.y;
export interface SizedLabel extends LabelCandidate {
  width: number;
  height: number;
}
export type LabelMeasureNode = Pick<HTMLElement, 'hidden' | 'offsetWidth' | 'offsetHeight'>;
const drawsRounded =
  typeof CSS !== 'undefined' && !!CSS.supports?.('transform', 'translate(round(-50%, 1px), 0)');
/**
 * Stands a name, or words said overhead, on a place in the world: centered on it, its foot there.
 * The letters are drawn on whole pixels, as the classic game set them; between two they smear, and
 * one name was sharp beside another that was not.
 */
export function standAt({ x, y }: { x: number; y: number }): string {
  const pixels = globalThis.devicePixelRatio || 1;
  const whole = (at: number) => Math.round(at * pixels) / pixels;
  const back = (part: string) => (drawsRounded ? `round(${part}, ${1 / pixels}px)` : part);
  return `translate(${whole(x)}px,${whole(y)}px) translate(${back('-50%')},${back('-100%')})`;
}
export const overlaps = (a: LabelBox, b: LabelBox) =>
  a.left < b.right + 5 && a.right > b.left - 5 && a.top < b.bottom + 5 && a.bottom > b.top - 5;

/** Read current layout sizes even when the previous placement hid an expanded name. */
export function measureLabels(
  labels: readonly LabelCandidate[],
  nodes: ReadonlyMap<string, LabelMeasureNode>,
): SizedLabel[] {
  const hidden = new Set<LabelMeasureNode>();
  try {
    // Batch writes before reads; the caller applies final placement before the next paint.
    for (const label of labels) {
      const node = nodes.get(label.id);
      if (label.visible && node?.hidden) {
        hidden.add(node);
        node.hidden = false;
      }
    }
    return labels.map((label) => {
      const node = nodes.get(label.id);
      const width = label.visible ? (node?.offsetWidth ?? 0) : 0;
      const height = label.visible ? (node?.offsetHeight ?? 0) : 0;
      return { ...label, width, height, visible: label.visible && width > 0 && height > 0 };
    });
  } finally {
    for (const node of hidden) node.hidden = true;
  }
}

/** How long a name that has stepped aside stays there before it may step back, in ms. */
export const STEP_HOLD = 800;
/** How long there must be room again for a name crowded out by others before it returns, in ms. */
export const RETURN_WAIT = 250;
/** A smaller change is a name being nudged along by a neighbor, not a step. */
const STEP = 8;
/**
 * Where names have stepped to. In a crowd on the move, room opens and closes from frame to frame;
 * a name that took its own place back at the first chance would leap off again a moment later.
 */
export class NameSteps {
  private steps = new Map<string, NameStep & { at: number }>();
  /** Names crowded out by others, each with when room for it was first seen again. */
  private crowded = new Map<string, number | undefined>();
  held(id: string, now: number): NameStep | undefined {
    const step = this.steps.get(id);
    return step && now - step.at < STEP_HOLD ? step : undefined;
  }
  /**
   * Hold back the names that were crowded out until their room has lasted. In a crowd on the
   * move it often opens for a frame or two, and a name taking each such chance would flicker.
   * One that keyboard focus rests on, or that has only now come into view, never waits.
   */
  returning(
    labels: readonly LabelCandidate[],
    placed: readonly ScreenLabel[],
    now: number,
  ): ScreenLabel[] {
    return placed.map((label, index) => {
      const { id, visible, focused } = labels[index]!;
      if (!visible || (label.visible && focused)) this.crowded.delete(id);
      else if (!label.visible) this.crowded.set(id, undefined);
      else if (this.crowded.has(id)) {
        const since = this.crowded.get(id) ?? now;
        this.crowded.set(id, since);
        if (now - since < RETURN_WAIT) return { ...label, visible: false };
        this.crowded.delete(id);
      }
      return label;
    });
  }
  settle(labels: readonly ScreenLabel[], placed: readonly ScreenLabel[], now: number): void {
    placed.forEach((label, index) => {
      if (!label.visible) {
        this.steps.delete(label.id);
        return;
      }
      const last = this.steps.get(label.id);
      const below = !!label.below,
        offset = label.y - stepBase(labels[index]!, below);
      const stepped = !!last && (last.below !== below || Math.abs(last.offset - offset) > STEP);
      this.steps.set(label.id, { offset, below, at: stepped ? now : (last?.at ?? -Infinity) });
    });
  }
}

/** Whether any shown name stands under a remark other than its own. */
export function remarksCross(
  placed: readonly ScreenLabel[],
  sized: readonly SizedLabel[],
  remarks: Iterable<LabelBox & { owner?: string }>,
): boolean {
  const boxes = [...remarks];
  if (!boxes.length) return false;
  return placed.some((label, index) => {
    const size = sized[index];
    if (!label.visible || !size) return false;
    const box = {
      left: label.x - size.width / 2,
      right: label.x + size.width / 2,
      top: label.y - size.height,
      bottom: label.y,
    };
    return boxes.some((remark) => remark.owner !== label.id && overlaps(box, remark));
  });
}

/** How far aside a name with the story's arrow leans, its arrow staying over its own thing. */
const LEAN = 24;

/** Keep names near their projection; blocked names remain available on the map. */
export function arrangeLabels(
  labels: readonly SizedLabel[],
  reserved: readonly LabelBox[],
  width: number,
  height: number,
  /** Space kept clear where a name can go elsewhere, but given up before the name is lost. */
  preferClear: readonly LabelBox[] = [],
  /**
   * Space a name never crosses, such as a line said aloud: a name with nowhere else to go waits
   * hidden until the line fades rather than writing over it. A focused name only prefers it
   * clear, as it does preferClear, so keyboard focus is never lost to a passing line. A line's
   * owner, the name it is said above, keeps its place beneath it.
   */
  giveWay: readonly (LabelBox & { owner?: string })[] = [],
  /**
   * The figures of people nearby. A name other than their own keeps off them where it can go
   * elsewhere, but gives that up before it gives up any of the rest.
   */
  figures: readonly (LabelBox & { owner?: string })[] = [],
): ScreenLabel[] {
  const occupied = [...reserved],
    result = new Map<string, ScreenLabel>();
  for (const label of [...labels].sort(
    (a, b) => b.priority - a.priority || a.id.localeCompare(b.id),
  )) {
    let placement: ScreenLabel = { ...label, visible: false };
    if (label.visible) {
      const x = Math.max(label.width / 2 + 8, Math.min(width - label.width / 2 - 8, label.x));
      // A name's box has air of its own over the letters, so it may stand close under the feet.
      const others = figures
        .filter(({ owner }) => owner !== label.id)
        .map((figure) => ({ ...figure, bottom: figure.bottom - 5 }));
      const fit = (avoid: readonly LabelBox[]): boolean => {
        const blocked = [...occupied, ...avoid];
        const place = (y: number, below = false, at = x): boolean => {
          const box = {
            left: at - label.width / 2,
            right: at + label.width / 2,
            top: y - label.height,
            bottom: y,
          };
          if (box.top < 8 || box.bottom > height - 8 || blocked.some((r) => overlaps(r, box)))
            return false;
          placement = {
            id: label.id,
            x: at,
            y,
            visible: true,
            ...(below ? { below } : {}),
            ...(at === x ? {} : { lean: at - x }),
          };
          occupied.push(box);
          return true;
        };
        if (
          label.held &&
          place(stepBase(label, label.held.below) + label.held.offset, label.held.below)
        )
          return true;
        // Preserve the usual placements before fitting a measured gap between occupied edges.
        const tight = !!label.close && !label.focused;
        if (label.marked && !tight) {
          if (place(label.y)) return true;
          // The arrow keeps to its thing: a little to one side of whatever is in the way, then
          // a step up, and then from under a small thing, turned to point up at it.
          const leans = blocked
            .flatMap((r) => [r.right + 5 + label.width / 2 - x, r.left - 5 - label.width / 2 - x])
            .map((lean) => Math.sign(lean) * Math.ceil(Math.abs(lean)))
            .filter(
              (lean) =>
                Math.abs(lean) <= LEAN &&
                x + lean >= label.width / 2 + 8 &&
                x + lean <= width - label.width / 2 - 8,
            )
            .sort((a, b) => Math.abs(a) - Math.abs(b));
          for (const lean of leans) if (place(label.y, false, x + lean)) return true;
          if (place(label.y - 28)) return true;
          if (label.foot !== undefined && place(label.foot + 6 + label.height, true)) return true;
        }
        if ((tight ? [0] : [0, -28, 28, -56, 56]).some((offset) => place(label.y + offset)))
          return true;
        // A name keeping off a neighbor's figure may go a little further, over their own name.
        const reach = label.focused
          ? 84
          : tight
            ? 20
            : others.length && avoid.includes(others[0]!)
              ? 70
              : 56;
        const edges = blocked
          .filter((r) => x - label.width / 2 < r.right + 5 && x + label.width / 2 > r.left - 5)
          .flatMap((r) => [r.bottom + label.height + 5, r.top - 5])
          // A new notice can cover the label just restored by Examine. Give only
          // its real focus owner one extra 28px step before hiding it loses focus.
          .filter((y) => Math.abs(y - label.y) <= reach);
        for (const y of [...new Set(edges)].sort(
          (a, b) => Math.abs(a - label.y) - Math.abs(b - label.y) || a - b,
        ))
          if (place(y)) return true;
        // A place where a neighbor stands is named at their feet, however tall they are drawn,
        // rather than across their face once their own name and line have filled the air above.
        for (const r of tight ? [] : others)
          if (
            avoid.includes(r) &&
            label.y > r.top &&
            label.y - label.height < r.bottom &&
            x - label.width / 2 < r.right &&
            x + label.width / 2 > r.left &&
            place(r.bottom + 5 + label.height)
          )
            return true;
        // A name kept off the traveler, with no room over the head, stands under the feet,
        // pointing up at the spot where the traveler stands, rather than across the body. One
        // whose own place is elsewhere, kept from it by a window, would point at nothing there.
        for (const r of tight ? [] : preferClear)
          if (
            avoid.includes(r) &&
            label.y > r.top - label.height &&
            label.y - label.height < r.bottom + 5 &&
            x - label.width / 2 < r.right + 5 &&
            x + label.width / 2 > r.left - 5 &&
            place(r.bottom + 6 + label.height, true)
          )
            return true;
        // With no room over the head, a person's name stands at the feet, pointing up at them.
        return body.length > 0 && place(label.feet! + 6 + label.height, true);
      };
      // A person's own figure, from the crown (about 1.8 m of the 2.18 m point) to the feet,
      // which their name and arrow would hide from the very tap that finds them.
      const tall = label.feet === undefined ? 0 : label.feet - label.y,
        body: LabelBox[] =
          tall > 8
            ? [
                {
                  left: label.x - tall * 0.12,
                  right: label.x + tall * 0.12,
                  top: label.y + tall * 0.17,
                  bottom: label.feet!,
                },
              ]
            : [];
      const lines = giveWay.filter(({ owner }) => owner !== label.id),
        kept = label.focused ? [] : lines,
        preferred = [...body, ...(label.focused ? [...preferClear, ...lines] : preferClear)];
      // Over the head of someone standing behind them, a person's name reads as that other's.
      // The air above such a figure is kept from it too, which leaves the ground at their feet.
      const clear = [...preferred, ...others],
        apart = clear.map((r) => (r.top < label.y && !body.includes(r) ? { ...r, top: 0 } : r));
      // Each time giving up the least of what is asked for: the figures, then the rest.
      const asks = [
        ...(body.length ? [[...kept, ...apart]] : []),
        ...(others.length ? [[...kept, ...preferred, ...others]] : []),
        ...(preferred.length ? [[...kept, ...preferred]] : []),
        kept,
      ];
      asks.some(fit);
    }
    result.set(label.id, placement);
  }
  return labels.map((label) => result.get(label.id)!);
}

/**
 * The traveler's head and shoulders on the page, kept clear of names, so a name that stands
 * where the traveler stands (an exit just arrived through, a person close behind) steps up
 * over the head instead of lying across the body. `head` is the point 2.18 m up, where the
 * traveler's own speech hangs; nothing is kept while either end is off the page. Pass it as
 * `arrangeLabels`' preferClear: a name with no room over the head stands under the feet, and
 * one with nowhere else to go still shows over the traveler.
 */
export function travelerClearance(head?: { x: number; y: number; feet?: number }): LabelBox[] {
  if (!head || head.feet === undefined) return [];
  const tall = head.feet - head.y;
  if (!(tall > 8)) return [];
  const half = tall * 0.12;
  // From the crown, about 1.8 m up, down to the feet: a name moved off the face goes over the
  // head, not across the waist.
  return [
    { left: head.x - half, right: head.x + half, top: head.y + tall * 0.17, bottom: head.feet },
  ];
}

/**
 * Where to centre an overhead line, of the given width with its foot at `bottom`, so that it
 * stays clear of the interface: a line that would run under a panel steps sideways to the near
 * side of it, and stays on screen. A line with nowhere clear to go keeps its place.
 */
export function sidestep(
  x: number,
  bottom: number,
  size: { width: number; height: number },
  reserved: readonly LabelBox[],
  width: number,
  gap = 6,
): number {
  const half = size.width / 2;
  const box = (at: number): LabelBox => ({
    left: at - half,
    right: at + half,
    top: bottom - size.height,
    bottom,
  });
  const onScreen = (at: number) => Math.min(Math.max(at, half + gap), width - half - gap);
  const start = onScreen(x);
  if (!reserved.some((r) => overlaps(box(start), r))) return start;
  const tries = reserved
    .flatMap((r) => [r.right + gap + half, r.left - gap - half])
    .map(onScreen)
    .filter((at) => !reserved.some((r) => overlaps(box(at), r)))
    .sort((a, b) => Math.abs(a - x) - Math.abs(b - x));
  return tries[0] ?? start;
}

/**
 * The box each shown name stands in. A name's point is the foot of its box wherever it has been
 * placed: one set under a person's feet is placed by its foot as well, the whole of it below
 * them, and only its arrow is turned.
 */
export function nameBoxes(
  placed: readonly ScreenLabel[],
  sized: readonly { id: string; width: number; height: number }[],
): LabelBox[] {
  return placed.flatMap((label) => {
    const size = label.visible ? sized.find(({ id }) => id === label.id) : undefined;
    return size
      ? [
          {
            left: label.x - size.width / 2,
            right: label.x + size.width / 2,
            top: label.y - size.height,
            bottom: label.y,
          },
        ]
      : [];
  });
}

/**
 * Where the foot of an overhead word goes so that it crosses none of the names on screen: it
 * is centred on `x`, about seven pixels a letter wide and a line high, and is lifted over
 * each name it would otherwise be written across.
 */
export function clearOfNames(
  word: { text: string; x: number; y: number },
  names: readonly LabelBox[],
  letter = 7,
  line = 14,
): number {
  const half = (word.text.length * letter) / 2;
  let y = word.y;
  // Lifting it over one name may bring it against another, so look again each time.
  for (let tries = 0; tries < names.length; tries++) {
    const under = names.find(
      (name) =>
        name.left < word.x + half &&
        name.right > word.x - half &&
        name.top < y &&
        name.bottom > y - line,
    );
    if (!under) break;
    y = under.top - 2;
  }
  return y;
}

/**
 * Where an animal's call or a greeted neighbor's answer is written, or null for nowhere. It is
 * lifted clear of the names and steps aside from a panel as a remark does, but only while it
 * still stands over whoever makes it: a word from behind the chatbox is left unwritten rather
 * than showing as a sliver at its edge, or away from an animal nobody can see.
 */
export function callPlace(
  word: { text: string; x: number; y: number },
  names: readonly LabelBox[],
  reserved: readonly LabelBox[],
  width: number,
  letter = 7,
  line = 14,
  gap = 6,
): { x: number; y: number } | null {
  const size = { width: word.text.length * letter, height: line };
  const half = size.width / 2;
  const x = sidestep(word.x, word.y, size, reserved, width, gap);
  if (Math.abs(x - word.x) > half + gap) return null;
  const y = clearOfNames({ ...word, x }, names, letter, line);
  const box = { left: x - half, right: x + half, top: y - line, bottom: y };
  return reserved.some((r) => overlaps(box, r)) ? null : { x, y };
}

/**
 * Where a neighbor's remark goes, and in which of its `sizes` (one line, or failing that two), or
 * null for nowhere. With its foot at `over`, above the speaker's name, it steps aside from the
 * panels, and from names that do not move for it, as a phone's do not, while it still reaches
 * over its speaker; failing that it is lifted above those names, no further than a few lines so
 * it is still seen to be theirs. With no room above, as for someone just under the top bar, its
 * top stands at `under`, beneath the name. A panel never hides part of it, and it is never written
 * across a name: with no clear place it waits, since neither could be read through the other.
 */
export function remarkPlace<Size extends { width: number; height: number }>(
  speaker: { x: number; over?: number; under?: number },
  sizes: readonly Size[],
  names: readonly LabelBox[],
  reserved: readonly LabelBox[],
  width: number,
): { x: number; y: number; size: Size } | null {
  const { x, over, under } = speaker;
  const all = [...reserved, ...names];
  const clear = (at: { x: number; y: number; size: Size }, of: readonly LabelBox[], room: number) =>
    !of.some(
      (r) =>
        at.x - at.size.width / 2 < r.right + room &&
        at.x + at.size.width / 2 > r.left - room &&
        at.y - at.size.height < r.bottom + room &&
        at.y > r.top - room,
    );
  const beside = (y: number, size: Size) => {
    for (const blocked of [reserved, all]) {
      const at = { x: sidestep(x, y, size, blocked, width), y, size };
      if (Math.abs(at.x - x) <= size.width / 2 && clear(at, all, 5)) return at;
    }
    return undefined;
  };
  if (over !== undefined)
    for (const size of sizes) {
      const at = beside(over, size);
      if (at) return at;
      // Its foot over each name in its way, nearest first: with the usual room about it, or,
      // where that brings it against the next name up, with just enough to be read.
      for (const room of [5, 1]) {
        const lifted = names
          .map((name) => ({
            x: sidestep(x, over, size, reserved, width),
            y: Math.min(over, name.top - room),
            size,
          }))
          .filter((at) => over - at.y <= 48 && clear(at, all, room))
          .sort((a, b) => b.y - a.y);
        if (lifted[0]) return lifted[0];
      }
    }
  if (under !== undefined)
    for (const size of sizes) {
      const at = beside(under + size.height, size);
      if (at) return at;
    }
  return null;
}
