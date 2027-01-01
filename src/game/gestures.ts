interface Contact {
  x: number;
  y: number;
}
/** Pointer ownership outlives the first finger's release; a pinch can never turn into a tap. */
export class TapGesture {
  private contacts = new Map<number, Contact>();
  private rejected = false;
  private candidate: number | undefined;
  down(id: number, x: number, y: number, button: number): void {
    if (!this.contacts.size) {
      this.rejected = button !== 0;
      this.candidate = undefined;
    }
    this.contacts.set(id, { x, y });
    if (this.contacts.size > 1) this.rejected = true;
  }
  move(id: number, x: number, y: number): void {
    const origin = this.contacts.get(id);
    if (origin && Math.hypot(x - origin.x, y - origin.y) > 8) this.rejected = true;
  }
  up(id: number, x: number, y: number): void {
    this.move(id, x, y);
    if (this.contacts.has(id) && !this.rejected && this.contacts.size === 1) this.candidate = id;
    this.contacts.delete(id);
  }
  consume(id: number): boolean {
    const allowed = this.candidate === id && !this.rejected;
    this.candidate = undefined;
    return allowed;
  }
  /** Consume a hold without losing ownership of fingers that are still touching. */
  reject(): void {
    this.rejected = true;
    this.candidate = undefined;
  }
  clear(): void {
    this.contacts.clear();
    this.rejected = true;
    this.candidate = undefined;
  }
}

type MousePlace = Pick<PointerEvent, 'pointerType' | 'clientX' | 'clientY'> &
  Partial<Pick<PointerEvent, 'movementX' | 'movementY'>>;
/** Where the mouse last was, and whether the event that said so had moved it. */
let mouse: { event: MousePlace; moved: boolean } | undefined;
/** Whether an open menu's light should follow the mouse again after an arrow key took it: only
 * for a mouse that has really moved, as a browser reports one at rest when a menu opens there.
 * Its place is compared with the last, since Safari's engine can report every move as none; the
 * answer for one event is the same however many listeners ask. */
export function leadsMenu(event: MousePlace): boolean {
  if (event.pointerType !== 'mouse') return false;
  if (mouse?.event !== event) {
    const last = mouse?.event;
    const moved =
      !!event.movementX ||
      !!event.movementY ||
      (!!last && (last.clientX !== event.clientX || last.clientY !== event.clientY));
    mouse = { event, moved };
  }
  return mouse.moved;
}

const STEPS = ['ArrowDown', 'ArrowUp', 'Home', 'End'];
/**
 * The line of a menu, or of a conversation's answers, that a key goes to next; nothing for a key
 * that does not step. It goes on from the line a leading mouse is over, or else from the one that
 * holds the keyboard.
 */
export function stepLine<T extends Element>(
  lines: readonly T[],
  key: string,
  mouseLed: boolean,
): T | undefined {
  if (!STEPS.includes(key)) return undefined;
  if (key === 'Home') return lines[0];
  if (key === 'End') return lines.at(-1);
  const over = mouseLed ? lines.findIndex((line) => line.matches(':hover')) : -1;
  const at =
    over >= 0 ? over : lines.findIndex((line) => line === line.ownerDocument.activeElement);
  if (at < 0) return key === 'ArrowDown' ? lines[0] : lines.at(-1);
  return lines[(at + (key === 'ArrowDown' ? 1 : -1) + lines.length) % lines.length];
}

/** Whether a pointer at (x, y) has gone further than a short way outside an open menu's box,
 * where the classic menu closes itself. */
export function leftMenu(
  box: { left: number; right: number; top: number; bottom: number },
  x: number,
  y: number,
  margin = 12,
): boolean {
  return (
    x < box.left - margin ||
    x > box.right + margin ||
    y < box.top - margin ||
    y > box.bottom + margin
  );
}

/**
 * Open a menu centred under the pointer, its title where the pointer is, as the classic client
 * does; then keep it inside the viewport, including short landscape screens.
 */
export function menuPosition(x: number, y: number, w: number, h: number, vw: number, vh: number) {
  return {
    x: Math.max(8, Math.min(x - w / 2, vw - w - 8)),
    y: Math.max(8, Math.min(y, vh - h - 8)),
  };
}
