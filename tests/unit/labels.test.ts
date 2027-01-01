import { expect, it } from 'vitest';
import {
  arrangeLabels,
  callPlace,
  clearOfNames,
  nameBoxes,
  NameSteps,
  overlaps,
  remarkPlace,
  RETURN_WAIT,
  STEP_HOLD,
  type SizedLabel,
} from '../../src/ui/labels';
const label = (id: string, x: number, y: number, priority = 0): SizedLabel => ({
  id,
  x,
  y,
  priority,
  width: 140,
  height: 26,
  visible: true,
});
it('keeps nearby labels readable without overlapping one another or the HUD', () => {
  const reserved = [{ left: 0, right: 390, top: 0, bottom: 180 }];
  const input = [
    label('nearby', 190, 260, 3),
    label('other', 190, 260),
    label('behind-hud', 190, 100),
    label('edge', 370, 480),
  ];
  const result = arrangeLabels(input, reserved, 390, 844);
  expect(result.find((p) => p.id === 'nearby')).toMatchObject({ visible: true, y: 260 });
  expect(result.find((p) => p.id === 'behind-hud')!.visible).toBe(false);
  const occupied = [...reserved];
  for (const p of result.filter((p) => p.visible)) {
    const box = { left: p.x - 70, right: p.x + 70, top: p.y - 26, bottom: p.y };
    expect(box.left).toBeGreaterThanOrEqual(8);
    expect(box.right).toBeLessThanOrEqual(382);
    expect(occupied.some((r) => overlaps(box, r))).toBe(false);
    occupied.push(box);
  }
  expect(input[0]!.y).toBe(260);
});

/** On a phone "Entry" was pushed up a line and its pin marked the north section of the channel. */
it('lets one of several close works wait unnamed rather than be named over another', () => {
  const touch = { width: 44, height: 44, close: true };
  const works = [
    { ...label('spring', 200, 400, 3), ...touch },
    { ...label('entry', 235, 402), ...touch },
    { ...label('north', 260, 330), ...touch },
  ];
  const [spring, entry, north] = arrangeLabels(works, [], 390, 844);
  expect(spring).toMatchObject({ visible: true, y: 400 });
  expect(north).toMatchObject({ visible: true, y: 330 });
  expect(entry!.visible).toBe(false);
  // Keyboard focus never loses its name, and a thing standing alone may still step aside.
  expect(
    arrangeLabels([works[0]!, { ...works[1]!, focused: true }], [], 390, 844)[1],
  ).toMatchObject({ visible: true });
  expect(arrangeLabels([works[0]!, { ...works[1]!, close: false }], [], 390, 844)[1]).toMatchObject(
    { visible: true },
  );
  // A nudge short enough to leave it over its own piece is still taken.
  const below = { ...label('south', 200, 455), ...touch };
  expect(arrangeLabels([works[0]!, { ...below, y: 445 }], [], 390, 844)[1]).toMatchObject({
    visible: true,
    y: 449,
  });
});

/**
 * A portrait phone's quest card once pushed Simon's name 56 px down from over his head, so its
 * arrow lay across his body. With no room over the head, the name stands under the feet.
 */
it('keeps a person’s name off their figure, under the feet when the head has no room', () => {
  const card = [{ left: 0, right: 390, top: 0, bottom: 262 }];
  const simon = { ...label('simon', 346, 270, 3), width: 60, height: 52, feet: 322 };
  const [placed] = arrangeLabels([simon], card, 390, 844);
  expect(placed).toMatchObject({ id: 'simon', visible: true, below: true });
  // Its top clears the feet; the arrow then points up at them.
  expect(placed!.y - simon.height).toBeGreaterThan(simon.feet);
  // With room over the head, the name stays there, unturned.
  const [open] = arrangeLabels([simon], [], 390, 844);
  expect(open).toMatchObject({ y: 270, visible: true });
  expect(open!.below).toBeUndefined();
  // A name for something that is not a standing person keeps the old step down.
  const [place] = arrangeLabels([{ ...simon, feet: undefined }], card, 390, 844);
  expect(place).toMatchObject({ y: 326, visible: true });
  expect(place!.below).toBeUndefined();
});

it('boxes a name from its foot whether it stands over a head or under the feet', () => {
  // The Familiar shore's name, pushed under the traveler's feet: its foot is at 532, and the
  // whole of it stands above that, as a name over a head does. Only its arrow is turned.
  const placed = [
    { id: 'shore', x: 755, y: 532, visible: true, below: true },
    { id: 'simon', x: 300, y: 200, visible: true },
    { id: 'well', x: 100, y: 100, visible: false },
  ];
  const sized = [
    { id: 'shore', width: 104, height: 26 },
    { id: 'simon', width: 60, height: 20 },
    { id: 'well', width: 40, height: 20 },
  ];
  const names = nameBoxes(placed, sized);
  expect(names).toEqual([
    { left: 703, right: 807, top: 506, bottom: 532 },
    { left: 270, right: 330, top: 180, bottom: 200 },
  ]);
  // A dog barks beside it, "Woof!" with its foot at 530: the word is lifted over the name. It
  // used to be measured against a box hanging below the name's foot, and written across it.
  expect(clearOfNames({ text: 'Woof!', x: 693, y: 530 }, names)).toBe(504);
});

it('lifts an overhead word clear of the names it would be written across', () => {
  // "Peace to you, traveler." is 23 letters: 161 pixels wide, a line of 14 high.
  const word = { text: 'Peace to you, traveler.', x: 400, y: 300 };
  const table = { left: 350, right: 450, top: 288, bottom: 304 };
  // Nothing near: it stays over the speaker's head.
  expect(clearOfNames(word, [])).toBe(300);
  expect(clearOfNames(word, [{ ...table, left: 500, right: 600 }])).toBe(300);
  expect(clearOfNames(word, [{ ...table, top: 310, bottom: 326 }])).toBe(300);
  // A name where it would stand: the word goes just above it.
  expect(clearOfNames(word, [table])).toBe(286);
  // Lifted there it would cross a second name, a remark say, so it clears that one too.
  const remark = { left: 300, right: 500, top: 268, bottom: 284 };
  expect(clearOfNames(word, [table, remark])).toBe(266);
  expect(clearOfNames(word, [remark, table])).toBe(266);
  // A short word beside the name is left alone where the long one was moved.
  expect(clearOfNames({ text: 'Baa!', x: 330, y: 300 }, [table])).toBe(300);
});

it('writes an animal’s call clear of the panels, or not at all from behind one', () => {
  const chat = { left: 0, right: 520, top: 740, bottom: 900 };
  const place = (x: number, y: number, names: (typeof chat)[] = []) =>
    callPlace({ text: 'Woof!', x, y }, names, [chat], 1440);
  // In the open it stands over the animal's head.
  expect(place(700, 800)).toEqual({ x: 700, y: 800 });
  // Partly under the chatbox's edge, it steps out to be read whole.
  expect(place(530, 800)).toEqual({ x: 543.5, y: 800 });
  // The dog is behind the chatbox: its bark is not written off to one side of it.
  expect(place(300, 800)).toBeNull();
  // Nor is a sliver left showing over the top edge.
  expect(place(300, 745)).toBeNull();
  // At the screen's edge the word stays whole while the animal is there to be seen.
  expect(place(1435, 300)).toEqual({ x: 1416.5, y: 300 });
  expect(place(1500, 300)).toBeNull();
  // Stepping aside, it still keeps off a name.
  const name = { left: 530, right: 600, top: 790, bottom: 806 };
  expect(place(530, 800, [name])).toEqual({ x: 543.5, y: 788 });
});

it('keeps a remark off names that stay where they are', () => {
  // A phone's names do not move, so "My sandals have seen better days." keeps off them itself.
  const line = { width: 212, height: 12 };
  const place = (names: { left: number; right: number; top: number; bottom: number }[]) =>
    remarkPlace({ x: 262, over: 488 }, [line], names, [], 390);
  expect(place([])).toEqual({ x: 262, y: 488, size: line });
  // A marker under its first letters: it steps along, still over the one who says it.
  const tamar = { left: 128, right: 164, top: 460, bottom: 496 };
  expect(place([tamar])).toEqual({ x: 276, y: 488, size: line });
  // No room to step aside before the screen's edge: it is lifted just over the name instead.
  const nearer = { left: 142, right: 178, top: 460, bottom: 496 };
  expect(place([nearer])).toEqual({ x: 262, y: 455, size: line });
  // Another name close above leaves it only a narrow gap, and it takes that.
  const gap = { left: 200, right: 300, top: 400, bottom: 446 };
  expect(place([nearer, gap])).toEqual({ x: 262, y: 459, size: line });
  // Hemmed in above as well, it waits: written across a name, neither could be read.
  const above = { left: 200, right: 300, top: 400, bottom: 458 };
  expect(place([nearer, above])).toBeNull();
});

it('folds a remark, or writes it beneath the name, before a panel hides part of it', () => {
  const line = { width: 212, height: 12 },
    folded = { width: 120, height: 24 };
  const bar = { left: 0, right: 740, top: 0, bottom: 64 },
    card = { left: 0, right: 300, top: 74, bottom: 280 },
    map = { left: 486, right: 740, top: 74, bottom: 280 };
  const place = (over: number, panels: (typeof bar)[]) =>
    remarkPlace({ x: 400, over, under: over + 26 }, [line, folded], [], panels, 740);
  expect(place(120, [bar])).toEqual({ x: 400, y: 120, size: line });
  // Between the story card and the map there is room for two lines and not for one.
  expect(place(120, [bar, card, map])).toEqual({ x: 400, y: 120, size: folded });
  // The name is close under the bar: words above it would run behind the bar.
  expect(place(70, [bar])).toEqual({ x: 400, y: 108, size: line });
  // Nowhere is clear of a panel: it is not drawn, rather than drawn in part.
  expect(place(70, [bar, { ...bar, top: 80, bottom: 300 }])).toBeNull();
});

it('leaves a name where it has stepped for a moment, not back at the first chance', () => {
  const steps = new NameSteps();
  const shore = label('shore', 190, 260);
  const passing = { left: 0, right: 390, top: 236, bottom: 262 };
  const frame = (now: number, reserved: (typeof passing)[], at = shore) => {
    const sized = [{ ...at, held: steps.held(at.id, now) }];
    const placed = arrangeLabels(sized, reserved, 390, 844);
    steps.settle(sized, placed, now);
    return placed[0]!;
  };
  expect(frame(0, []).y).toBe(260);
  // Someone's name crosses it: it steps aside at once.
  const aside = frame(50, [passing]).y - 260;
  expect(Math.abs(aside)).toBeGreaterThan(20);
  // Room opens at its own place, but the crossing goes on; it keeps its step beside the place.
  expect(frame(100, []).y).toBe(260 + aside);
  expect(frame(150, [passing]).y).toBe(260 + aside);
  expect(frame(200, [], { ...shore, y: 265 }).y).toBe(265 + aside);
  // Something else needs that space: it does not wait to give it up.
  const taken = { ...passing, top: 236 + aside, bottom: 262 + aside };
  expect(frame(250, [taken]).y).toBe(260);
  frame(300, [passing]);
  // The way has been clear long enough: home again, and there it stays.
  expect(frame(300 + STEP_HOLD, []).y).toBe(260);
  expect(frame(350 + STEP_HOLD, []).y).toBe(260);
});

it('keeps a name at the feet it stands under while the view draws back from a talk', () => {
  const steps = new NameSteps();
  const card = [{ left: 0, right: 390, top: 0, bottom: 262 }];
  /** Ezra on the page as the camera leaves him: his figure shrinks as it comes down the page. */
  const frame = (now: number, y: number, feet: number, reserved = card) => {
    const ezra = { ...label('ezra', 180, y, 3), width: 60, height: 52, feet };
    const sized = [{ ...ezra, held: steps.held('ezra', now) }];
    const placed = arrangeLabels(sized, reserved, 390, 844);
    steps.settle(sized, placed, now);
    return placed[0]!;
  };
  // The story card comes back over his head as the talk closes, and his name steps down.
  expect(frame(-50, 215, 375, [])).toMatchObject({ y: 215, visible: true });
  for (const [now, y, feet] of [
    [0, 215, 375],
    [150, 270, 390],
    [300, 320, 400],
    [450, 340, 398],
  ] as const) {
    const placed = frame(now, y, feet);
    expect(placed).toMatchObject({ visible: true, below: true });
    // Its top stays 6px under the feet, however tall the figure was when it stepped there.
    expect(placed.y - 52 - feet).toBe(6);
  }
  // The talk is well behind, and there is room over his head again.
  expect(frame(STEP_HOLD, 345, 400)).toMatchObject({ y: 345, visible: true });
});

it('brings a crowded-out name back once its room has lasted, not for a frame or two', () => {
  const steps = new NameSteps();
  const crowd = [{ left: 0, right: 390, top: 0, bottom: 844 }];
  const frame = (now: number, reserved: typeof crowd, name: Partial<SizedLabel> = {}) => {
    const sized = [{ ...label('well', 190, 260), ...name }];
    return steps.returning(sized, arrangeLabels(sized, reserved, 390, 844), now)[0]!.visible;
  };
  // Come into view, it is named at once.
  expect(frame(0, [])).toBe(true);
  // Where there is no room it goes at once, for it would lie across another name.
  expect(frame(16, crowd)).toBe(false);
  // Room opens for two frames and closes again.
  expect(frame(32, [])).toBe(false);
  expect(frame(48, [])).toBe(false);
  expect(frame(64, crowd)).toBe(false);
  // It opens for good: the wait is counted from now, not from the first chance.
  expect(frame(80, [])).toBe(false);
  expect(frame(64 + RETURN_WAIT, [])).toBe(false);
  expect(frame(80 + RETURN_WAIT, [])).toBe(true);
  expect(frame(96 + RETURN_WAIT, [])).toBe(true);
  // Keyboard focus never waits for its name.
  expect(frame(1000, crowd)).toBe(false);
  expect(frame(1016, [], { focused: true })).toBe(true);
  // Nor does a name that left the view while it was crowded out, and has only now come back.
  expect(frame(1032, crowd)).toBe(false);
  expect(frame(1048, crowd, { visible: false })).toBe(false);
  expect(frame(1064, [])).toBe(true);
});
