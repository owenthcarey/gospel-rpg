/** How far a press moves before it is a drag, in pixels, as over the world itself. */
const DRAG = 8;

/**
 * The names of people and places are buttons floating over the world, and each took the camera's
 * input for itself: with the pointer resting on a name the wheel no longer zoomed, a trackpad
 * pinch magnified the whole page, a drag of the middle or right button begun there turned
 * nothing, and on a phone neither did two fingers when one of them had landed on a name. What is meant for
 * the camera goes through a name to the world under it.
 */
export function bindThroughNames(names: HTMLElement, canvas: HTMLElement): () => void {
  /** Fingers now on the glass; those that came down on a name, with how they did. */
  const fingers = new Map<number, PointerEvent | undefined>();
  /** A right press on a name: its menu if released there, the camera's once it is dragged. */
  let right: PointerEvent | undefined;
  /** Gives the world the same event, and declines the page's own answer if the world did. */
  const pass = (event: Event, copy: Event) => {
    if (!canvas.dispatchEvent(copy)) event.preventDefault();
  };
  /** Gives the world a press begun on a name, and all that follows it wherever it goes. */
  const give = (event: PointerEvent) => {
    canvas.dispatchEvent(new PointerEvent('pointerdown', event));
    canvas.setPointerCapture(event.pointerId);
  };
  const wheel = (event: WheelEvent) => pass(event, new WheelEvent('wheel', event));
  // Safari's own pinch: a plain event that says how far the fingers have spread.
  const gesture = (event: Event & { scale?: number }) =>
    pass(event, Object.assign(new Event(event.type, { cancelable: true }), { scale: event.scale }));
  const press = (event: PointerEvent) => {
    // What is given to the world comes through here again.
    if (!event.isTrusted) return;
    const named = event.target instanceof Node && names.contains(event.target);
    if (event.pointerType === 'mouse') {
      right = named && event.button === 2 ? event : undefined;
      if (!named || event.button !== 1) return;
      event.preventDefault();
      give(event);
      return;
    }
    if (!named && event.target !== canvas) return;
    fingers.set(event.pointerId, named ? event : undefined);
    if (fingers.size < 2) return;
    // One finger presses a name; two are the camera's.
    for (const [id, begun] of fingers) {
      if (!begun) continue;
      fingers.set(id, undefined);
      give(begun);
    }
  };
  const move = (event: PointerEvent) => {
    if (!right || event.pointerId !== right.pointerId) return;
    // Released outside the window, where no one heard it.
    if (!(event.buttons & 2)) right = undefined;
    else if (Math.hypot(event.clientX - right.clientX, event.clientY - right.clientY) > DRAG) {
      const begun = right;
      right = undefined;
      give(begun);
    }
  };
  const lift = (event: PointerEvent) => {
    fingers.delete(event.pointerId);
    right = undefined;
  };
  const gestures = ['gesturestart', 'gesturechange', 'gestureend'];
  names.addEventListener('wheel', wheel, { passive: false });
  for (const type of gestures) names.addEventListener(type, gesture);
  window.addEventListener('pointerdown', press, true);
  window.addEventListener('pointermove', move, true);
  for (const type of ['pointerup', 'pointercancel'] as const)
    window.addEventListener(type, lift, true);
  return () => {
    names.removeEventListener('wheel', wheel);
    for (const type of gestures) names.removeEventListener(type, gesture);
    window.removeEventListener('pointerdown', press, true);
    window.removeEventListener('pointermove', move, true);
    for (const type of ['pointerup', 'pointercancel'] as const)
      window.removeEventListener(type, lift, true);
  };
}
