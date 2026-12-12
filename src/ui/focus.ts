/**
 * Whether a control lies folded inside a closed disclosure. Chrome now lays such content out
 * while refusing it focus, so its boxes alone cannot say.
 */
function folded(el: HTMLElement): boolean {
  const closed = el.closest('details:not([open])');
  if (!closed) return false;
  if (el.tagName !== 'SUMMARY' || el.parentElement !== closed) return true;
  return !!closed.parentElement?.closest('details:not([open])');
}
/** Native visibility includes closed disclosures and CSS-hidden ancestors. */
export function focusableElements(root: HTMLElement): HTMLElement[] {
  return [
    ...root.querySelectorAll<HTMLElement>(
      'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex="0"]',
    ),
  ].filter(
    (el) =>
      !el.closest('[inert]') &&
      !folded(el) &&
      el.getClientRects().length > 0 &&
      getComputedStyle(el).visibility !== 'hidden' &&
      (el.checkVisibility?.() ?? true),
  );
}
export function trapFocus(event: KeyboardEvent, root: HTMLElement): void {
  if (event.key !== 'Tab') return;
  const nodes = focusableElements(root),
    first = nodes[0],
    last = nodes.at(-1);
  if (!first) return;
  const active = document.activeElement;
  const index = nodes.indexOf(active as HTMLElement);
  let next =
    index < 0
      ? event.shiftKey
        ? last
        : first
      : nodes[(index + (event.shiftKey ? -1 : 1) + nodes.length) % nodes.length];
  // A reading heading is focusable without being a Tab stop. Continue from its
  // actual position in this panel instead of treating it as outside focus.
  if (index < 0 && active && root.contains(active)) {
    const direction = event.shiftKey
      ? Node.DOCUMENT_POSITION_PRECEDING
      : Node.DOCUMENT_POSITION_FOLLOWING;
    const ordered = event.shiftKey ? [...nodes].reverse() : nodes;
    next =
      ordered.find((node) => {
        const position = active.compareDocumentPosition(node);
        return !(position & Node.DOCUMENT_POSITION_DISCONNECTED) && !!(position & direction);
      }) ?? next;
  }
  // Keep every visible control reachable even when Safari's native Tab preference skips buttons.
  event.preventDefault();
  next?.focus();
}
/** True when a re-render removed the focused control, so nothing (or only the page) has focus. */
export function focusLost(): boolean {
  const active = document.activeElement;
  return !active || active === document.body || !active.isConnected;
}
export function restoreFocus(
  root: HTMLElement,
  action?: string,
  value?: string,
  workId?: string,
): void {
  const nodes = focusableElements(root);
  const match = nodes.find(
    (node) =>
      (workId && node.dataset.workId === workId) ||
      (action && node.dataset.action === action && node.dataset.value === value),
  );
  (match || nodes[0])?.focus({ preventScroll: true });
}
