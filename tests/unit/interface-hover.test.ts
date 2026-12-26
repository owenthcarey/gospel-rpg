import { describe, expect, it } from 'vitest';
import { interfaceHover } from '../../src/ui/interface-hover';

type Fake = {
  classes: string[];
  action?: string;
  label?: string;
  title?: string;
  quietTitle?: string;
  filter?: string;
  parent?: Fake;
};
const element = (fake: Fake): Element => {
  const matches = (selector: string) =>
    selector.split(',').some((part) => {
      const classes = [...part.trim().matchAll(/\.([\w-]+)/g)].map((m) => m[1]!);
      const last = classes.at(-1);
      return !!last && fake.classes.includes(last);
    });
  const self: Record<string, unknown> = {
    dataset: { action: fake.action, quietTitle: fake.quietTitle, chatFilter: fake.filter },
    matches,
    getAttribute: (name: string) =>
      name === 'aria-label' ? (fake.label ?? null) : name === 'title' ? (fake.title ?? null) : null,
    closest: (selector: string) =>
      matches(selector) ? self : fake.parent ? element(fake.parent).closest(selector) : null,
  };
  return self as unknown as Element;
};

describe('interface hover text', () => {
  it('names stone tabs, orbs and the compass', () => {
    expect(interfaceHover(element({ classes: ['run-orb'], action: 'run-toggle' }))).toEqual({
      verb: 'Toggle Run',
    });
    // The compass and the globe offer more on a right-click, and the corner counts it.
    expect(interfaceHover(element({ classes: ['minimap-compass'], action: 'face-north' }))).toEqual(
      { verb: 'Look North', more: 3 },
    );
    expect(interfaceHover(element({ classes: ['minimap-open'], action: 'map' }))).toEqual({
      verb: 'Local Map',
      more: 1,
    });
    expect(interfaceHover(element({ classes: ['control-hints'], action: 'messages' }))).toEqual({
      verb: 'Messages',
    });
    expect(interfaceHover(element({ classes: ['toolbar'], action: 'emotes' }))).toEqual({
      verb: 'Emotes',
    });
    expect(interfaceHover(element({ classes: ['minimap'], label: 'Walk using minimap' }))).toEqual({
      verb: 'Walk here',
    });
    expect(interfaceHover(element({ classes: ['minimap'], label: 'Steer using minimap' }))).toEqual(
      { verb: 'Steer here' },
    );
    const icon = element({
      classes: ['pixel-icon'],
      parent: { classes: ['button'], action: 'inventory' },
    });
    expect(interfaceHover(icon)).toBeUndefined();
  });

  it('says which lines each of the chatbox stones keeps', () => {
    const stone = (filter: string) =>
      interfaceHover(
        element({ classes: ['chat-filter'], filter, parent: { classes: ['control-hints'] } }),
      );
    expect(stone('all')).toEqual({ verb: 'All messages' });
    expect(stone('game')).toEqual({ verb: 'Game messages' });
    expect(stone('public')).toEqual({ verb: 'Public chat' });
    expect(stone('other')).toBeUndefined();
  });

  it('offers to examine satchel items by name and falls back to labels', () => {
    expect(
      interfaceHover(element({ classes: ['satchel-slot-button'], title: 'Barley loaves' })),
    ).toEqual({ verb: 'Examine', item: 'Barley loaves' });
    // Under the mouse the slot's tooltip waits in its dataset; the corner still names it.
    expect(
      interfaceHover(element({ classes: ['satchel-slot-button'], quietTitle: 'Barley loaves' })),
    ).toEqual({ verb: 'Examine', item: 'Barley loaves' });
    expect(interfaceHover(element({ classes: ['run-orb'], label: 'Unknown' }))).toEqual({
      verb: 'Unknown',
    });
    expect(interfaceHover(element({ classes: ['panel'] }))).toBeUndefined();
  });

  it('says what a click does with an emote or a music track, and names it', () => {
    const entry = (classes: string[], text: string, first = text) =>
      ({
        closest: (selector: string) =>
          classes.some((name) => selector.includes('.' + name))
            ? entry(classes, text, first)
            : null,
        matches: (selector: string) => classes.some((name) => selector === '.' + name),
        textContent: text,
        childNodes: [{ textContent: first }],
      }) as unknown as Element;
    expect(interfaceHover(entry(['emote-grid'], ' Wave '))).toEqual({
      verb: 'Perform',
      item: 'Wave',
    });
    expect(
      interfaceHover(
        entry(['music-track'], 'Lanterns in the Lanes · heard', 'Lanterns in the Lanes'),
      ),
    ).toEqual({ verb: 'Play', item: 'Lanterns in the Lanes' });
    // A score still ahead is not played by a click: it says where it will be heard.
    expect(
      interfaceHover(
        entry(['music-locked'], 'Small Sails, Wide Sky · not yet heard', 'Small Sails, Wide Sky'),
      ),
    ).toEqual({ verb: 'Unlock hint', item: 'Small Sails, Wide Sky' });
  });

  it('names a window’s cross, and a journal entry by its story', () => {
    const button = (action: string, story?: string) =>
      ({
        dataset: { action },
        matches: () => false,
        closest: (selector: string) =>
          selector === 'article' && story
            ? { querySelector: () => ({ textContent: ` ${story} ` }) }
            : selector === (story ? '.story-actions button' : '.icon-button[data-action="close"]')
              ? button(action, story)
              : null,
      }) as unknown as Element;
    expect(interfaceHover(button('close'))).toEqual({ verb: 'Close' });
    expect(interfaceHover(button('open-story', 'An ordinary morning'))).toEqual({
      verb: 'Read',
      item: 'An ordinary morning',
    });
    expect(interfaceHover(button('follow-story', 'An ordinary morning'))).toEqual({
      verb: 'Follow',
      item: 'An ordinary morning',
    });
    expect(interfaceHover(button('track-story', 'An ordinary morning'))).toBeUndefined();
  });
});
