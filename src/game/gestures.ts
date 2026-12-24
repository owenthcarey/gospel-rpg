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

/** Whether an open menu's light should follow the mouse again after an arrow key took it: only
 * for a mouse that has really moved, as a browser reports one at rest when a menu opens there. */
export function leadsMenu(e: Pick<PointerEvent, 'pointerType' | 'movementX' | 'movementY'>) {
  return e.pointerType === 'mouse' && (e.movementX !== 0 || e.movementY !== 0);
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
