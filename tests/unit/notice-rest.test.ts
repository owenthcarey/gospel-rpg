import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepNoticeRoom, restAtFoot, takeNoticeRoom } from '../../src/ui/notice-rest';

/**
 * A scrolling page as a browser lays one out: `content` tall with its own padding beneath, shown
 * through a box `clientHeight` tall, its scroll never past the foot.
 */
class Page extends EventTarget {
  readonly style = { paddingBottom: '' };
  private top = 0;
  constructor(
    private readonly content: number,
    public clientHeight: number,
    private readonly padding = 28,
  ) {
    super();
  }
  get scrollHeight(): number {
    return (
      this.content +
      (this.style.paddingBottom ? parseFloat(this.style.paddingBottom) : this.padding)
    );
  }
  get scrollTop(): number {
    return (this.top = Math.max(0, Math.min(this.top, this.scrollHeight - this.clientHeight)));
  }
  set scrollTop(value: number) {
    this.top = value;
  }
  /** Where a line `y` down the page stands on the screen. */
  onScreen(y: number): number {
    return y - this.scrollTop;
  }
  scrollBy(delta: number): void {
    this.scrollTop = this.scrollTop + delta;
    this.dispatchEvent(new Event('scroll'));
  }
}
const page = (content: number, clientHeight: number) => new Page(content, clientHeight);

describe('a page in a window when its notice leaves', () => {
  beforeEach(() =>
    vi.stubGlobal('getComputedStyle', (node: { style: { paddingBottom: string } }) => ({
      paddingBottom: node.style.paddingBottom || '28px',
    })),
  );
  afterEach(() => vi.unstubAllGlobals());

  it('stays where the reader had it at the foot, and closes its blank as they scroll up', () => {
    // The notice took 96px above the footer: the page showed 404px of its 1000.
    const body = page(1000, 404),
      changed = vi.fn();
    body.scrollTop = 1e6;
    const top = body.scrollTop,
      button = body.onScreen(950);
    expect(top).toBe(624);
    // The notice leaves and the page has its 500px again: the browser slides it down 96px.
    body.clientHeight = 500;
    expect(body.onScreen(950)).toBe(button + 96);
    restAtFoot(body as unknown as HTMLElement, top, changed);
    expect(body.onScreen(950)).toBe(button);
    expect(body.style.paddingBottom).toBe('124px');
    expect(changed).toHaveBeenCalledTimes(1);
    // Scrolling up 40px takes 40px of the blank, and the page moves by the scroll alone.
    body.scrollBy(-40);
    expect(body.onScreen(950)).toBe(button + 40);
    expect(body.style.paddingBottom).toBe('84px');
    // Scrolling back down stops at the shorter foot rather than at the old blank.
    body.scrollBy(40);
    expect(body.onScreen(950)).toBe(button + 40);
    // Past the blank's height it is gone, with the page's own padding as it was.
    body.scrollBy(-200);
    expect(body.style.paddingBottom).toBe('');
    const calls = changed.mock.calls.length;
    body.scrollBy(-50);
    body.scrollBy(1e6);
    expect(changed).toHaveBeenCalledTimes(calls);
    expect(body.scrollTop).toBe(1000 + 28 - 500);
  });

  it('leaves a page alone that did not slide', () => {
    const body = page(1000, 404);
    body.scrollTop = 200;
    body.clientHeight = 500;
    restAtFoot(body as unknown as HTMLElement, 200);
    expect(body.style.paddingBottom).toBe('');
    expect(body.scrollTop).toBe(200);
  });

  it('keeps only as much blank as the page slid, when it was a little above its foot', () => {
    const body = page(1000, 404);
    body.scrollTop = 600;
    const line = body.onScreen(900);
    body.clientHeight = 500;
    // The foot is now at 528: the page slid 72px of the notice's 96.
    restAtFoot(body as unknown as HTMLElement, 600);
    expect(body.style.paddingBottom).toBe('100px');
    expect(body.onScreen(900)).toBe(line);
  });

  it('adds a second notice’s room to the blank a first one left', () => {
    const body = page(1000, 404);
    body.scrollTop = 1e6;
    let top = body.scrollTop;
    body.clientHeight = 500;
    restAtFoot(body as unknown as HTMLElement, top);
    // A second notice comes and goes with the reader still at the foot.
    body.clientHeight = 420;
    body.scrollTop = 1e6;
    top = body.scrollTop;
    const button = body.onScreen(950);
    body.clientHeight = 500;
    restAtFoot(body as unknown as HTMLElement, top);
    expect(body.onScreen(950)).toBe(button);
    expect(body.style.paddingBottom).toBe('204px');
  });
});

describe('a window grown for a notice', () => {
  beforeEach(() => vi.stubGlobal('getComputedStyle', () => ({ paddingBottom: '20px' })));
  afterEach(() => vi.unstubAllGlobals());

  /** A window as tall as its words, with whatever room its page keeps at its foot. */
  const grown = (words: number, tallest = Infinity) => {
    const body = {
      style: { paddingBottom: '', removeProperty: () => '' },
      scrollHeight: words,
      clientHeight: Math.min(words, tallest),
    };
    const names = new Set<string>();
    const node = {
      classList: {
        add: (name: string) => void names.add(name),
        remove: (name: string) => void names.delete(name),
        contains: (name: string) => names.has(name),
      },
      querySelector: () => body,
      get offsetHeight() {
        const room = body.style.paddingBottom ? parseFloat(body.style.paddingBottom) - 20 : 0;
        return Math.min(tallest, words + room);
      },
    };
    return { body, node: node as unknown as HTMLElement };
  };

  it('keeps its height when the notice leaves, and gives the room to the next one', () => {
    const { body, node } = grown(361);
    keepNoticeRoom(node, 389);
    expect(node.offsetHeight).toBe(389);
    takeNoticeRoom(node);
    expect(body.style.paddingBottom).toBe('');
    expect(node.offsetHeight).toBe(361);
  });

  it('leaves the room to a speech with more waiting below', () => {
    const { body, node } = grown(900, 389);
    keepNoticeRoom(node, 389);
    expect(body.style.paddingBottom).toBe('');
    takeNoticeRoom(node);
    takeNoticeRoom(null);
    expect(body.style.paddingBottom).toBe('');
  });
});
