import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { galileePlaces } from '../../src/content/galilee/places';
import { homePlaces } from '../../src/content/connection/home';
import { allInteractables } from '../../src/content/region';
import {
  HintFade,
  LABEL_NEAR,
  labelExpanded,
  labelPlacementPriority,
  labelPriority,
  noticeTime,
  PointedName,
  SHARED_SPOT,
  sharesSpot,
  toastKind,
  TOAST_ICONS,
  TOAST_KINDS,
  type LabelState,
} from '../../src/ui/hud';
import {
  COLD_OPEN_TIMING,
  coldOpenCardTime,
  coldOpenStep,
  type ColdOpenState,
} from '../../src/ui/cinematic';
import { openingCards } from '../../src/content/opening';
import { chapters } from '../../src/content/campaign/chapters';
import { noticeFor } from '../../src/content/notices';
import { newGame, type GameEvent } from '../../src/game/types';
import { roadActions } from '../../src/content/road/actions';
import { examinations } from '../../src/content/examine';
import { sceneryExaminations } from '../../src/content/scenery-examine';
import { icon, iconNames } from '../../src/ui/icons';
import { logoMark } from '../../src/ui/logo';
import { worldAction, worldActions } from '../../src/content/campaign/actions';
import { galileeActions } from '../../src/content/galilee/actions';
import { lifeActions } from '../../src/content/life/actions';

const label = (over: Partial<LabelState> = {}): LabelState => ({
  kind: 'person',
  distance: 20,
  nearest: false,
  target: false,
  selected: false,
  hovered: false,
  focused: false,
  ...over,
});

describe('world label hierarchy', () => {
  it('points at a name the mouse was moved onto, not at one that slid beneath it', () => {
    const over = { hovered: false };
    const name = {
      closest: (selector: string) => (selector === '.world-label' ? name : null),
      matches: () => over.hovered,
    } as unknown as Element;
    const pointed = new PointedName();
    // The name passes under a mouse at rest.
    over.hovered = true;
    expect(pointed.is(name)).toBe(false);
    // The mouse is moved onto it.
    pointed.move({ pointerType: 'mouse', target: name });
    expect(pointed.is(name)).toBe(true);
    // It is carried off, and back beneath the resting mouse: it has to be found again.
    over.hovered = false;
    expect(pointed.is(name)).toBe(false);
    over.hovered = true;
    expect(pointed.is(name)).toBe(false);
    pointed.move({ pointerType: 'mouse', target: name });
    expect(pointed.is(name)).toBe(true);
    // The mouse goes on over the world, and a finger points at nothing by lifting off it.
    pointed.move({ pointerType: 'mouse', target: { closest: () => null } as unknown as Element });
    expect(pointed.is(name)).toBe(false);
    pointed.move({ pointerType: 'touch', target: name });
    expect(pointed.is(name)).toBe(false);
  });
  it('shows distant people and places as markers only', () => {
    expect(labelExpanded(label())).toBe(false);
    expect(labelExpanded(label({ kind: 'place', distance: LABEL_NEAR.person }))).toBe(false);
  });
  it('opens a name when near, nearest, tracked, selected, hovered or focused', () => {
    expect(labelExpanded(label({ distance: LABEL_NEAR.person }))).toBe(true);
    expect(labelExpanded(label({ kind: 'place', distance: LABEL_NEAR.place - 0.1 }))).toBe(true);
    for (const key of ['nearest', 'target', 'selected', 'hovered', 'focused'] as const)
      expect(labelExpanded(label({ [key]: true }))).toBe(true);
  });
  it('places interaction first, then guidance, then proximity', () => {
    const order = [
      label({ focused: true }),
      label({ target: true }),
      label({ nearest: true }),
      label({ selected: true }),
      label({ distance: 2 }),
      label(),
      label({ kind: 'place' }),
    ].map(labelPriority);
    expect([...order].sort((a, b) => b - a)).toEqual(order);
    expect(new Set(order).size).toBe(order.length);
  });
  it('treats unknown positions as distant', () => {
    expect(labelExpanded(label({ distance: Infinity }))).toBe(false);
  });
});

describe('control hints', () => {
  it('fade only after both walking and acting, and return on reset', () => {
    const hints = new HintFade(10, 3);
    for (let i = 0; i < 20; i++) hints.move(1);
    expect(hints.faded).toBe(false);
    hints.interact();
    hints.interact();
    expect(hints.faded).toBe(false);
    expect(hints.interact()).toBe(true);
    hints.reset();
    expect(hints.faded).toBe(false);
    expect(hints.moved).toBe(0);
  });
  it('ignores teleports and invalid distances', () => {
    const hints = new HintFade(10, 0);
    hints.move(50);
    hints.move(Number.NaN);
    hints.move(-2);
    expect(hints.moved).toBe(0);
    expect(hints.faded).toBe(false);
  });
});

describe('journal ribbons', () => {
  it('infers a notice kind for existing callers', () => {
    expect(toastKind('Progress could not be saved. Export your journey from Settings.')).toBe(
      'warning',
    );
    expect(toastKind('The journey could not load. Try again.')).toBe('warning');
    expect(toastKind('Your imported journey is ready.')).toBe('save');
    expect(toastKind('Added to your journal · One lake, many names.')).toBe('memory');
    expect(toastKind('Supplies delivered · Jesus is waiting by the water.')).toBe('item');
    expect(toastKind('You have arrived together. Speak with Amos.')).toBe('place');
    expect(toastKind('Chapter begun · A place by the water.')).toBe('story');
    // A story's own title, or where it is played, never changes the mark.
    for (const title of [
      ...Object.values(chapters).map((chapter) => chapter.title),
      'A place by the water',
    ])
      for (const which of ['Story', 'Main story'])
        expect(toastKind(`${which} tracked · ${title}.`), title).toBe('story');
    expect(
      toastKind('Village story begun · An ordinary morning. Find your next stop in the journal.'),
    ).toBe('story');
    expect(toastKind('Into the deep · Make room on the shore.')).toBe('story');
    expect(toastKind('Into the deep complete · Your reflection is in the journal.')).toBe('memory');
  });
  it('uses item feedback for authored jug, handle and table operations', () => {
    for (const id of [
      'take-jug',
      'fill-jug',
      'place-bread-courtyard',
      'place-bread-bakehouse',
      'place-water-courtyard',
      'place-water-bakehouse',
      'borrow-handle',
      'return-jug',
      'return-handle',
      'take-bread',
      'return-bread',
    ]) {
      const action = worldAction(id);
      expect(action, id).toBeDefined();
      expect(toastKind(action!.notice), id).toBe('item');
    }
  });
  it('marks a way that cannot be walked as it marks any other refusal', () => {
    for (const text of [
      'There is no clear path to it.',
      'That place is out of reach. Try nearer ground or choose a place on the map.',
      'That route is out of reach. Try the open water or choose a landing on the map.',
      'Move closer to a person or place to interact, or choose a destination in the map.',
      'This action is no longer available.',
    ])
      expect(toastKind(text), text).toBe('warning');
  });
  it('knows anything taken up, set down or put back for an item, whichever story it belongs to', () => {
    const handled = [...worldActions, ...galileeActions, ...lifeActions].filter(
      ({ motion, id }) => motion === 'PickUp' || motion === 'PutDown' || /-(take|return)-/.test(id),
    );
    expect(handled.length).toBeGreaterThan(20);
    for (const a of handled) expect(toastKind(a.notice), a.id).toBe('item');
    expect(toastKind('The plank is back on its rack.')).not.toBe('item');
    // Work that leaves nothing in the hands stays with its story.
    for (const id of ['life-clear-bench', 'open-passage', 'walk-accept'])
      expect(toastKind(worldAction(id)!.notice), id).toBe('story');
  });
  it('keeps warnings, saves and memories ahead of an item result', () => {
    const notice = worldAction('fill-jug')!.notice;
    expect(toastKind(notice + ' Progress could not be saved.')).toBe('warning');
    expect(toastKind(notice + ' Export your journey from Settings.')).toBe('save');
    expect(toastKind(notice + ' Remembered in your journal.')).toBe('memory');
  });
  it('keeps route and table instructions on their existing feedback path', () => {
    for (const [id, kind] of [
      ['walk-passage', 'story'],
      ['open-passage', 'story'],
      ['table-courtyard', 'story'],
      ['table-bakehouse', 'story'],
      ['walk-outer', 'place'],
    ] as const) {
      const action = worldAction(id);
      expect(action, id).toBeDefined();
      expect(toastKind(action!.notice), id).toBe(kind);
    }
  });
  it('marks every finished story alike, as the page it adds to the journal', () => {
    const finished = [
      ...[...worldActions, ...lifeActions, ...galileeActions, ...roadActions].map((a) => a.notice),
      ...[
        { type: 'listen' },
        { type: 'finish-village-story' },
        { type: 'reflect', id: 'trust' },
        { type: 'roof-reflect', id: 'welcome' },
        { type: 'nain-reflect', id: 'wonder' },
        { type: 'storm-reflect', id: 'wonder' },
        { type: 'lake-ending', id: 'welcome' },
        { type: 'road-ending', id: 'company' },
        { type: 'harbor-action', id: 'remember-room' },
      ].map((event) =>
        noticeFor(event as GameEvent, { ...newGame(), quest: 'delivered' }, newGame()),
      ),
    ].filter((notice) => notice && / complete · /.test(notice)) as string[];
    expect(new Set(finished.map((notice) => notice.split(' complete')[0])).size).toBe(16);
    for (const notice of finished) expect(toastKind(notice), notice).toBe('memory');
  });
  it('marks the answers to one question alike', () => {
    const kind = (id: string) =>
      toastKind([...lifeActions, ...roadActions, ...worldActions].find((a) => a.id === id)!.notice);
    for (const id of ['life-method-lashing', 'life-method-brace'])
      expect(kind(id), id).toBe('story');
    for (const id of ['company-accept', 'walk-accept', 'table-accept'])
      expect(kind(id), id).toBe('story');
    for (const text of [
      'The cargo has moved. Check the open approach in the landing plan.',
      'The landing plan has a plainer hint for you.',
      'The north passage is clear. The plank spans the wet strip and both approaches are open.',
      'The jar cargo blocks the southern approach. Move it into its storage bay.',
      'The plank is at the north crossing. Test it when you are ready.',
    ])
      expect(toastKind(text), text).toBe('story');
    // A journey taken up again wears the mark it was put away with.
    for (const text of [
      'Your journey has been saved to Journey 1.',
      'Your autosave has been restored.',
      'Journey 1 has been restored.',
    ])
      expect(toastKind(text), text).toBe('save');
    // Still a place: where a boat may be steered, and the turns of a road.
    expect(
      toastKind(
        'Choose a point on the water or a map destination to steer. Approach a landing to dock.',
      ),
    ).toBe('place');
    expect(toastKind('The view has been restored.')).toBe('story');
  });
  it('maps every kind to an icon in the set', () => {
    for (const kind of TOAST_KINDS) expect(iconNames).toContain(TOAST_ICONS[kind]);
  });
});

describe('cold open progression', () => {
  const start: ColdOpenState = { index: 0, total: 3, result: null };
  it('advances card by card and finishes after the last', () => {
    let s = coldOpenStep(start, 'advance');
    expect(s).toEqual({ index: 1, total: 3, result: null });
    s = coldOpenStep(coldOpenStep(s, 'advance'), 'advance');
    expect(s.result).toBe('finished');
    expect(coldOpenStep(s, 'skip').result).toBe('finished');
  });
  it('skips at any point and ignores later input', () => {
    const s = coldOpenStep(coldOpenStep(start, 'advance'), 'skip');
    expect(s).toMatchObject({ index: 1, result: 'skipped' });
    expect(coldOpenStep(s, 'advance')).toBe(s);
  });
  /** Thirty words once had under four seconds at full strength before fading away unread. */
  it('holds each card long enough to read at 240 words a minute', () => {
    const t = COLD_OPEN_TIMING;
    for (const card of openingCards) {
      const words = card.text.split(/\s+/).length,
        held = coldOpenCardTime(card.text) - t.fadeIn - t.fadeOut;
      expect(held, card.eyebrow).toBeGreaterThanOrEqual(words * 250);
      expect(coldOpenCardTime(card.text)).toBeGreaterThanOrEqual(t.card);
    }
    // The short closing line keeps its time; it is not stretched into a pause.
    expect(coldOpenCardTime(openingCards.at(-1)!.text)).toBe(t.card);
  });
});

describe('icons and mark', () => {
  it('draw every icon as a bitmap of whole cells on one 16 px grid, hidden from assistive technology', () => {
    for (const name of iconNames) {
      const svg = icon(name);
      expect(svg).toContain('viewBox="0 0 16 16"');
      expect(svg).toContain('shape-rendering="crispEdges"');
      expect(svg).not.toContain('stroke');
      expect(svg).toContain('aria-hidden="true"');
      const paths = [...svg.matchAll(/ d="([^"]*)"/g)].map(([, d]) => d!);
      expect(paths.length, name).toBeGreaterThan(0);
      for (const d of paths) expect(d, name).toMatch(/^(M\d+ \d+h\d+v1h-\d+z)+$/);
      const cells = paths
        .flatMap((d) => [...d.matchAll(/M(\d+) (\d+)h(\d+)/g)])
        .map(([, x, y, run]) => ({ right: Number(x) + Number(run), y: Number(y) }));
      for (const { right, y } of cells) {
        expect(right, name).toBeLessThanOrEqual(16);
        expect(y, name).toBeLessThan(16);
      }
    }
    expect(icon('not-an-icon')).toBe(icon('leaf'));
  });
  it('keeps the logo mark decorative', () => {
    expect(logoMark()).toContain('aria-hidden="true"');
  });
  it('draws the logo mark in whole cells, the same on the loading page before any script runs', () => {
    const paths = (markup: string) =>
      [...markup.matchAll(/<path\s+fill="([^"]+)"\s+d="([^"]+)"/g)].map(([, fill, d]) => [fill, d]);
    const mark = paths(logoMark());
    expect(mark.length).toBeGreaterThan(8);
    for (const [, d] of mark) expect(d).toMatch(/^(M\d+ \d+h\d+v1h-\d+z)+$/);
    const loading = readFileSync('index.html', 'utf8').match(
      /<div class="loading-mark"[\s\S]*?<\/svg>/,
    )![0];
    expect(loading).toContain('viewBox="0 0 32 32"');
    expect(paths(loading)).toEqual(mark);
  });
});

describe('A person beside a place of the same spot', () => {
  it('shares it within a step, so the person’s name keeps its space over the place’s', () => {
    expect(sharesSpot({ x: 0, z: 0 }, { x: 0, z: 0 })).toBe(true);
    expect(sharesSpot({ x: -5, z: -2 }, { x: -5, z: -3 })).toBe(true);
    expect(sharesSpot({ x: 0, z: 0 }, { x: SHARED_SPOT, z: 0 })).toBe(false);
    // The way home's room on the road stands a metre from Leah, its host.
    const leah = galileePlaces['roadside-farm'].find((p) => p.id === 'leah')!,
      room = homePlaces.find((p) => p.id === 'home-farm')!;
    expect(sharesSpot(leah, room)).toBe(true);
    // The familiar shore stands a pace and a half from Miriam, whom it returns to.
    const miriam = allInteractables.find((p) => p.id === 'miriam')!,
      landing = homePlaces.find((p) => p.id === 'home-shore')!;
    expect(sharesSpot(miriam, landing)).toBe(true);
    const nearest = label({ kind: 'place', nearest: true, distance: 1 });
    expect(labelPlacementPriority(nearest, true)).toBeLessThan(
      labelPriority(label({ distance: 2 })),
    );
    // Not only the nearest: a place in view beside its host gives way to the host's name too.
    const beside = label({ kind: 'place', distance: 3 });
    expect(labelPlacementPriority(beside, true)).toBeLessThan(
      labelPriority(label({ distance: 2 })),
    );
    // The story's place goes before other names, but not over the neighbor being spoken with there.
    const goal = labelPlacementPriority(label({ kind: 'place', target: true }), true);
    expect(goal).toBeGreaterThan(labelPriority(label({ distance: 2 })));
    expect(goal).toBeLessThan(labelPriority(label({ nearest: true })));
    // And a place that has receded keeps its low place in the order.
    expect(labelPlacementPriority(label({ kind: 'place', distance: 20 }), true)).toBe(0);
    expect(readFileSync('src/ui/interface.ts', 'utf8')).toContain(
      'nearbyPeople.some((person) => sharesSpot(person, point))',
    );
  });
});

describe('notice timing', () => {
  /**
   * A phone shows Examine as a notice. Every notice once left after 4.8 s, short of the second
   * it takes to see one appear and the time to read Simon's 17 words.
   */
  it('holds each examine text for a glance and a read at 240 words a minute', () => {
    const texts = [
      ...Object.entries(examinations),
      ...Object.entries(sceneryExaminations).map(([id, e]) => [id, e!.text] as const),
    ];
    for (const [id, text] of texts) {
      const words = text.split(/\s+/).length;
      expect(noticeTime(text), id).toBeGreaterThanOrEqual(1000 + words * 250);
    }
  });
  it('keeps a short notice at its familiar 4.8 s', () => {
    expect(noticeTime('Your hands are full.')).toBe(4800);
    expect(noticeTime('')).toBe(4800);
  });
});
