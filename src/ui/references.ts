/** A book, chapter and verse, with an optional range: "Mark 4:35–41", "Luke 5:1–11". */
const REFERENCE = /\b(?:[1-3] )?[A-Z][a-z]+ \d+:\d+(?:[–-]\d+(?::\d+)?)?/g;

/**
 * Wraps each scripture reference in already-escaped text so a line never breaks inside it,
 * leaving "41." alone after "Mark 4:35–". The text itself is unchanged.
 */
export const keepReferences = (html: string): string =>
  html.replace(REFERENCE, (reference) => `<span class="scripture-ref">${reference}</span>`);

/**
 * A line of feedback or guidance, escaped: its references stay whole, and the dot between two
 * phrases ends the first one's line where they wrap, rather than beginning the second's.
 */
export const keepWhole = (html: string): string =>
  keepReferences(html.replaceAll(' · ', '&nbsp;· '));

/**
 * The same, over text already in the page: each reference in a text node under `root` is
 * wrapped in place, so a window keeps "Mark 4:35–41" on one line whichever view drew it.
 * Attributes, form fields and references already wrapped are left alone.
 */
export function keepReferencesIn(root: ParentNode): void {
  const doc = (root as Node).ownerDocument ?? (root as Document);
  const walker = doc.createTreeWalker(root as Node, NodeFilter.SHOW_TEXT);
  const found: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text;
    REFERENCE.lastIndex = 0;
    if (!REFERENCE.test(text.data)) continue;
    if (text.parentElement?.closest('.scripture-ref, textarea, script, style, option')) continue;
    found.push(text);
  }
  for (const text of found) {
    const parts = doc.createDocumentFragment();
    let last = 0;
    for (const match of text.data.matchAll(REFERENCE)) {
      const at = match.index;
      if (at > last) parts.append(text.data.slice(last, at));
      const span = doc.createElement('span');
      span.className = 'scripture-ref';
      span.textContent = match[0];
      parts.append(span);
      last = at + match[0].length;
    }
    if (last < text.data.length) parts.append(text.data.slice(last));
    // In a flex or grid row each piece would stand apart as its own item, the row's gap
    // falling inside the sentence; there the pieces stay together as one run.
    const parent = text.parentElement;
    const display = parent ? (doc.defaultView?.getComputedStyle(parent).display ?? '') : '';
    if (/flex|grid/.test(display)) {
      const run = doc.createElement('span');
      run.append(parts);
      text.replaceWith(run);
    } else text.replaceWith(parts);
  }
}
