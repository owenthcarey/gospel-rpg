/**
 * A pinch on a laptop's trackpad reaches the page as a wheel turned with Ctrl held (Chromium,
 * Firefox) or as a gesture of its own (Safari). Left unanswered over the world it magnifies
 * the whole page, sliding the frame off the window, while the camera's own wheel input takes
 * the pinch's small turns for a few hundredths of a notch and barely moves. The world answers
 * the pinch itself: the page stays as it is, and the camera moves in or out by how far the
 * fingers spread. Over a window or the chat the browser keeps its own zoom, for reading.
 */

/** Camera steps for a pinch that doubles or halves the spread of the fingers. */
const STEPS_PER_DOUBLING = 4;

/**
 * A browser reports a pinch's wheel turn as minus a hundred times the natural logarithm of
 * the change in spread, so a doubling is a turn of about 69.
 */
const TURN_PER_DOUBLING = 100 * Math.LN2;
/** A real wheel turned with Ctrl held comes a whole notch at a time: one step and a half. */
const MOST_STEPS = 1.5;
const LINE = 33;

type Gesture = Event & { scale?: number };

export function bindPinch(canvas: HTMLElement, zoom: (steps: number) => void): () => void {
  let spread = 1;
  const wheel = (event: WheelEvent) => {
    if (!event.ctrlKey) return;
    event.preventDefault();
    // The camera's wheel input, bound after this, would add its own small answer.
    event.stopImmediatePropagation();
    const turn = event.deltaY * (event.deltaMode === 1 ? LINE : 1);
    if (!Number.isFinite(turn) || !turn) return;
    const steps = (turn / TURN_PER_DOUBLING) * STEPS_PER_DOUBLING;
    zoom(Math.max(-MOST_STEPS, Math.min(MOST_STEPS, steps)));
  };
  const begin = (event: Event) => {
    event.preventDefault();
    spread = 1;
  };
  const change = (event: Gesture) => {
    event.preventDefault();
    const next = event.scale;
    if (!next || !Number.isFinite(next) || next <= 0) return;
    // Spreading the fingers draws the camera in, as it enlarges a page.
    const steps = -Math.log2(next / spread) * STEPS_PER_DOUBLING;
    spread = next;
    if (steps) zoom(steps);
  };
  canvas.addEventListener('wheel', wheel, { passive: false });
  canvas.addEventListener('gesturestart', begin);
  canvas.addEventListener('gesturechange', change);
  canvas.addEventListener('gestureend', begin);
  return () => {
    canvas.removeEventListener('wheel', wheel);
    canvas.removeEventListener('gesturestart', begin);
    canvas.removeEventListener('gesturechange', change);
    canvas.removeEventListener('gestureend', begin);
  };
}
