/**
 * A touch screen keeps the last tap as a hover: the tab just tapped shut stays lit as though
 * still open, and whatever is drawn next under the finger is lit as though pointed at, until
 * something else is tapped. So a `:hover` rule holds only where something can hover, and
 * where nothing can, the same look is given while a finger is down on the control: lit under
 * the press, at rest when it lifts.
 *
 * This is a PostCSS plugin. A rule's selectors that name a plain `:hover` move, with the
 * rule's declarations, into `@media (any-hover: hover)` set straight after it, and again as
 * `:active` into `@media (any-hover: none)` after that, so the cascade keeps its order (a
 * press look written by hand comes later in its stylesheet and still wins). Left as written:
 * `:hover` inside `:not()`, `:is()` or `:where()` (those say what a control looks like when
 * it is not hovered, or share a state with the keyboard's ring), keyframes, and any rule its
 * author already set under a hover media query.
 */

const HOVERS = '(any-hover: hover)';
const TOUCH_ONLY = '(any-hover: none)';

/** Where a selector names `:hover` outright, outside any `:not()`, `:is()` or `[...]`. */
function outrightHovers(selector: string): number[] {
  const found: number[] = [];
  let depth = 0;
  let quote = '';
  for (let i = 0; i < selector.length; i++) {
    const char = selector[i]!;
    if (quote) {
      if (char === '\\') i++;
      else if (char === quote) quote = '';
    } else if (char === '"' || char === "'") quote = char;
    else if (char === '\\') i++;
    else if (char === '(' || char === '[') depth++;
    else if (char === ')' || char === ']') depth--;
    else if (
      depth === 0 &&
      char === ':' &&
      selector.startsWith(':hover', i) &&
      !/[\w-]/.test(selector[i + 6] ?? '')
    )
      found.push(i);
  }
  return found;
}
/** Whether a selector names `:hover` outright. */
export function hoversOutright(selector: string): boolean {
  return outrightHovers(selector).length > 0;
}
/** The same selector for a control under a press: each outright `:hover` as `:active`. */
export function pressed(selector: string): string {
  let out = selector;
  for (const at of outrightHovers(selector).reverse())
    out = `${out.slice(0, at)}:active${out.slice(at + 6)}`;
  return out;
}

interface Parent {
  type: string;
  name?: string;
  params?: string;
  parent?: Parent;
}
interface Rule {
  selectors: string[];
  parent?: Parent;
  clone(overrides: { selectors: string[] }): Rule;
  after(node: unknown): unknown;
  replaceWith(node: unknown): unknown;
}
interface Helpers {
  AtRule: new (props: { name: string; params: string }) => { append(node: unknown): unknown };
}

/** Whether the rule sits in keyframes, or under a media query that already speaks of hover. */
function settled(rule: Rule): boolean {
  for (let at = rule.parent; at; at = at.parent) {
    if (at.type !== 'atrule') continue;
    if (/keyframes$/.test(at.name ?? '')) return true;
    if (at.name === 'media' && /hover/.test(at.params ?? '')) return true;
  }
  return false;
}

export function hoverWhereItCanHover() {
  return {
    postcssPlugin: 'hover-where-it-can-hover',
    Rule(rule: Rule, { AtRule }: Helpers): void {
      if (settled(rule)) return;
      const hovering = rule.selectors.filter(hoversOutright);
      if (!hovering.length) return;
      const rest = rule.selectors.filter((selector) => !hoversOutright(selector));
      const media = new AtRule({ name: 'media', params: HOVERS });
      media.append(rule.clone({ selectors: hovering }));
      const touch = new AtRule({ name: 'media', params: TOUCH_ONLY });
      touch.append(rule.clone({ selectors: hovering.map(pressed) }));
      if (rest.length) {
        rule.selectors = rest;
        rule.after(touch);
        rule.after(media);
      } else {
        rule.after(touch);
        rule.replaceWith(media);
      }
    },
  };
}
