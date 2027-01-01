/** What a press may land on that every other browser hands the keyboard to. */
const PRESSED = 'button, summary, input[type="checkbox"], input[type="radio"], input[type="range"]';

/** Without the keyboard's ring, which a press never asked for, and with the page left where it is. */
const BY_POINTER: FocusOptions & { focusVisible: boolean } = {
  preventScroll: true,
  focusVisible: false,
};

/** The control a press is for: the one it lands on, or the one whose words it lands on. */
function pressed(target: EventTarget | null): HTMLElement | undefined {
  if (!(target instanceof Element)) return undefined;
  const control = target.closest<HTMLElement>(PRESSED) ?? target.closest('label')?.control;
  return control?.matches(PRESSED) ? control : undefined;
}

/**
 * Safari alone does not give a button the keyboard when it is clicked or tapped: it takes the
 * keyboard from whatever had it and leaves it with the page. What the game does for the control
 * in use was then done for none. A score just played slid out of its list's sight, and
 * "Replace?" stayed up on a saved journey after a press elsewhere, since nothing had looked
 * away from it.
 *
 * So a press that its browser gave no one is given to its control, before the game hears of it.
 * Such a browser also takes the keyboard from a control that has it already when that is pressed
 * again, so once it has shown its habit that one press is kept from it. Every other is left to
 * it, for it notes there that a pointer was used, and draws no ring on what the game turns to
 * next. Where the browser gives the keyboard itself, or the game asked it not to, nothing is done.
 */
export function focusPressed(): () => void {
  let press: { control: HTMLElement; event: Event; given: boolean } | undefined;
  let withholds = false;
  const down = (event: Event) => {
    const control = pressed(event.target);
    press =
      control && !control.matches(':disabled')
        ? { control, event, given: control === document.activeElement }
        : undefined;
  };
  const heard = (event: Event) => {
    if (!withholds || !press?.given || press.event !== event || event.defaultPrevented) return;
    const { control } = press;
    // A slider is dragged by what the browser does with its press. A control with the keyboard's
    // ring is let go and given back below, without it; but not one that asks to be pressed again,
    // which would take that for being looked away from.
    if (control.matches('input[type="range"], :focus-visible:not([data-confirm])'))
      press.given = false;
    else event.preventDefault();
  };
  const given = (event: Event) => {
    if (press && event.target === press.control) press.given = true;
  };
  const click = (event: Event) => {
    const last = press;
    press = undefined;
    if (!last || last.given || last.event.defaultPrevented) return;
    if (pressed(event.target) !== last.control || last.control === document.activeElement) return;
    withholds = true;
    last.control.focus(BY_POINTER);
  };
  window.addEventListener('mousedown', down, true);
  window.addEventListener('mousedown', heard);
  window.addEventListener('focusin', given, true);
  window.addEventListener('click', click, true);
  return () => {
    window.removeEventListener('mousedown', down, true);
    window.removeEventListener('mousedown', heard);
    window.removeEventListener('focusin', given, true);
    window.removeEventListener('click', click, true);
  };
}
