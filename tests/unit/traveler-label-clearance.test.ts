import { describe, expect, it } from 'vitest';
import {
  arrangeLabels,
  overlaps,
  remarksCross,
  travelerClearance,
  type SizedLabel,
} from '../../src/ui/labels';

describe('names beside the traveler', () => {
  // The traveler 120 px tall on the page: the speech point 2.18 m up at y 400, the feet at 520.
  const head = { x: 640, y: 400, feet: 520 };
  const exit: SizedLabel = {
    id: 'to-shore',
    x: 650,
    // An exit just arrived through projects across the traveler's chest.
    y: 470,
    visible: true,
    priority: 4,
    width: 150,
    height: 16,
  };
  it('keeps the head and body clear and steps a name up over the head', () => {
    const [box] = travelerClearance(head);
    expect(box).toBeDefined();
    const placed = arrangeLabels([exit], [], 1280, 800, travelerClearance(head))[0]!;
    expect(placed.visible).toBe(true);
    expect(placed.y).toBeLessThan(exit.y);
    const label = {
      left: placed.x - exit.width / 2,
      right: placed.x + exit.width / 2,
      top: placed.y - exit.height,
      bottom: placed.y,
    };
    expect(overlaps(label, box!)).toBe(false);
    expect(placed.y).toBeLessThanOrEqual(box!.top);
  });
  it('leaves a name above the head where it is', () => {
    const above = { ...exit, y: 410 };
    expect(arrangeLabels([above], [], 1280, 800, travelerClearance(head))[0]).toMatchObject({
      x: 650,
      y: 410,
      visible: true,
    });
  });
  it('keeps nothing while the traveler is off the page', () => {
    expect(travelerClearance()).toEqual([]);
    expect(travelerClearance({ x: 10, y: 10 })).toEqual([]);
    expect(travelerClearance({ x: 10, y: 10, feet: 12 })).toEqual([]);
  });
});

describe('a name with nowhere else to go', () => {
  it('still shows over the traveler rather than vanishing', () => {
    // A tall traveler at the foot of a phone, and a rack's name at the feet, too far below the
    // head to step over it and with no room under the feet.
    const head = { x: 200, y: 520, feet: 820 };
    const rack: SizedLabel = {
      id: 'rack',
      x: 200,
      y: 760,
      visible: true,
      priority: 3,
      width: 110,
      height: 16,
    };
    const placed = arrangeLabels([rack], [], 390, 844, travelerClearance(head))[0]!;
    expect(placed.visible).toBe(true);
    expect(placed.y).toBe(760);
  });
});

/**
 * The traveler, standing on Capernaum's familiar shore, said something aloud. The line took the
 * space over the head, and the shore's name, kept off the traveler, settled across the chest.
 */
describe('a name standing where the traveler speaks', () => {
  // The traveler 72 px tall, a wide line said over the head, and a neighbor's name above it.
  const head = { x: 671, y: 398, feet: 470 };
  const speech = { left: 431, right: 913, top: 367, bottom: 379 };
  const neighbor = { left: 560, right: 780, top: 300, bottom: 367 };
  const shore: SizedLabel = {
    id: 'familiar-shore',
    x: 671,
    y: 398,
    visible: true,
    priority: 4,
    width: 104,
    height: 26,
  };
  it('stands under the feet, pointing up at the spot, clear of the traveler and the line', () => {
    const [placed] = arrangeLabels([shore], [neighbor], 1280, 800, travelerClearance(head), [
      speech,
    ]);
    expect(placed).toMatchObject({ visible: true, below: true });
    const box = {
      left: placed!.x - shore.width / 2,
      right: placed!.x + shore.width / 2,
      top: placed!.y - shore.height,
      bottom: placed!.y,
    };
    expect(overlaps(box, travelerClearance(head)[0]!)).toBe(false);
    expect(overlaps(box, speech)).toBe(false);
    expect(box.top).toBeGreaterThanOrEqual(head.feet);
  });
  it('is for a name whose own place is there, not one far behind that a window covers', () => {
    // The road out of the village, up the page behind the title card: under the traveler's feet
    // its arrow pointed at a roof.
    const far = { ...shore, id: 'to-lanes', y: 230, height: 48, marked: true };
    const card = { left: 540, right: 740, top: 150, bottom: 380 };
    const [placed] = arrangeLabels([far], [card], 1280, 800, travelerClearance(head));
    expect(placed!.visible).toBe(false);
  });
});

describe('a name beneath a line said aloud', () => {
  // The traveler's line across the head, and a wide place name standing right where it is said.
  const speech = { left: 431, right: 913, top: 367, bottom: 379 };
  const place: SizedLabel = {
    id: 'familiar-shore',
    x: 671,
    y: 398,
    visible: true,
    priority: 4,
    width: 104,
    height: 26,
  };
  // Neighbors' names just above and below leave the place name only its own spot.
  const neighbors = [
    { left: 560, right: 780, top: 300, bottom: 367 },
    { left: 560, right: 780, top: 403, bottom: 470 },
  ];
  it('waits hidden rather than writing over the line', () => {
    const [placed] = arrangeLabels([place], neighbors, 1280, 800, [], [speech]);
    expect(placed!.visible).toBe(false);
  });
  it('steps clear of the line where it can', () => {
    const [placed] = arrangeLabels([place], [], 1280, 800, [], [speech]);
    expect(placed!.visible).toBe(true);
    const box = {
      left: placed!.x - place.width / 2,
      right: placed!.x + place.width / 2,
      top: placed!.y - place.height,
      bottom: placed!.y,
    };
    expect(overlaps(box, speech)).toBe(false);
  });
  it('keeps a focused name, so the keyboard does not lose it to a passing line', () => {
    const [placed] = arrangeLabels(
      [{ ...place, focused: true }],
      neighbors,
      1280,
      800,
      [],
      [speech],
    );
    expect(placed!.visible).toBe(true);
  });
});

describe('a name beneath its own remark', () => {
  it('keeps its place under what its neighbor says, while other names give way', () => {
    const remark = { left: 520, right: 760, top: 300, bottom: 316, owner: 'miriam' };
    const speaker: SizedLabel = {
      id: 'miriam',
      x: 640,
      // Close enough beneath that any other name would have to step away.
      y: 330,
      visible: true,
      priority: 3,
      width: 60,
      height: 16,
    };
    const crossing = { ...speaker, id: 'well', x: 600, y: 316 };
    const placed = arrangeLabels([speaker, crossing], [], 1280, 800, [], [remark]);
    expect(placed[0]).toMatchObject({ x: 640, y: 330, visible: true });
    const well = placed[1]!;
    expect(well.visible).toBe(true);
    expect(
      overlaps({ left: well.x - 30, right: well.x + 30, top: well.y - 16, bottom: well.y }, remark),
    ).toBe(false);
  });
});

describe('a remark said for the first time', () => {
  const remark = { left: 520, right: 760, top: 300, bottom: 316, owner: 'miriam' };
  const sized: SizedLabel[] = [
    { id: 'miriam', x: 640, y: 330, visible: true, priority: 3, width: 60, height: 16 },
    { id: 'well', x: 600, y: 316, visible: true, priority: 2, width: 60, height: 16 },
  ];
  it('finds a name standing under it, but never its own speaker', () => {
    const placed = sized.map(({ id, x, y }) => ({ id, x, y, visible: true }));
    expect(remarksCross(placed, sized, [remark])).toBe(true);
    expect(remarksCross(placed.slice(0, 1), sized.slice(0, 1), [remark])).toBe(false);
    expect(remarksCross([{ ...placed[1]!, visible: false }], sized.slice(1), [remark])).toBe(false);
    expect(remarksCross(placed, sized, [])).toBe(false);
  });
});

it('names a place beside the neighbor who stands there, not across them', () => {
  const place: SizedLabel = {
    id: 'home-farm',
    x: 768,
    y: 470,
    width: 108,
    height: 16,
    visible: true,
    priority: 0,
  };
  const leah = { left: 742, right: 758, top: 446, bottom: 508, owner: 'leah' };
  const boxOf = (at: { x: number; y: number }) => ({
    left: at.x - place.width / 2,
    right: at.x + place.width / 2,
    top: at.y - place.height,
    bottom: at.y,
  });
  const arrange = (
    figures: readonly (typeof leah)[],
    reserved: Parameters<typeof arrangeLabels>[1] = [],
    label = place,
  ) => arrangeLabels([label], reserved, 1440, 900, [], [], figures)[0]!;
  // Unasked, the name lies where it always has, across her.
  expect(overlaps(boxOf(arrange([])), leah)).toBe(true);
  const beside = arrange([leah]);
  expect(beside.visible).toBe(true);
  expect(overlaps(boxOf(beside), leah)).toBe(false);
  // Hemmed in, it is still shown: her figure is given up before the name is.
  const walls = [
    { left: 600, right: 1000, top: 300, bottom: 445 },
    { left: 600, right: 1000, top: 480, bottom: 700 },
  ];
  expect(arrange([leah], walls)).toMatchObject({ visible: true, x: 768 });
  // Her own name is not kept off her by this: arrangeLabels already sees to that itself.
  expect(arrange([leah], [], { ...place, id: 'leah' })).toMatchObject({ x: 768, y: 470 });
});

it('sets a name at its own person’s feet before it hangs over someone behind them', () => {
  const tamar: SizedLabel = {
    id: 'tamar',
    x: 546,
    y: 335,
    feet: 383,
    width: 36,
    height: 16,
    visible: true,
    priority: 0,
  };
  const behind = [{ left: 540, right: 558, top: 319, bottom: 358 }];
  const at = (
    preferClear: Parameters<typeof arrangeLabels>[4],
    reserved: Parameters<typeof arrangeLabels>[1] = [],
  ) => arrangeLabels([tamar], reserved, 1024, 600, preferClear)[0]!;
  expect(at([])).toMatchObject({ x: 546, y: 335, visible: true });
  // Under her feet, pointing up at her, not in the free air over the other's head.
  expect(at(behind)).toMatchObject({ y: 383 + 6 + 16, below: true, visible: true });
  // With a panel at her feet the air above is still better than no name.
  const above = at(behind, [{ left: 400, right: 700, top: 384, bottom: 600 }]);
  expect(above.visible).toBe(true);
  expect(above.y).toBeLessThan(319);
  // Someone in front of her, whose head is lower than her name, does not move it.
  expect(at([{ left: 540, right: 558, top: 350, bottom: 400 }])).toMatchObject({ y: 335 });
});

describe('a place where a neighbor stands', () => {
  // Leah at the farm as the page measured her: her name and line over her, two names nearby.
  const leah = { left: 567.6, right: 579.9, top: 392.6, bottom: 435.1, owner: 'leah' };
  const line = { left: 465.7, right: 681.7, top: 343.9, bottom: 355.9, owner: 'leah' };
  const name = (id: string, x: number, y: number, priority: number, width: number) => ({
    ...{ id, x, y, priority, width, height: 26, visible: true },
  });
  const room = name('home-farm', 588.7, 415.6, 1.5, 126);
  const around: SizedLabel[] = [
    { ...name('leah', 573.7, 383.9, 2, 47), feet: 435.1 },
    name('rest-supplies', 610.5, 327.7, 2, 117),
    name('rest-shade', 622, 495.6, 2, 87),
  ];

  it('is named at their feet, not across their face, between the names around it', () => {
    const [placed] = arrangeLabels([room, ...around], [], 1280, 720, [], [line], [leah]);
    expect(placed!.visible).toBe(true);
    // The letters stand inside a 26 px box, 5 px of it air over them.
    expect(placed!.y - 26).toBeGreaterThanOrEqual(leah.bottom - 0.01);
    expect(placed!.y).toBeLessThan(495.6 - 26);
  });

  it('is named at their feet close to, where they are drawn far taller', () => {
    const tall = { ...leah, bottom: 520 };
    const [placed] = arrangeLabels(
      [room, { ...around[0]!, feet: 520 }],
      [],
      1280,
      720,
      [],
      [line],
      [tall],
    );
    expect(placed!.visible).toBe(true);
    expect(placed!.y - 26).toBeGreaterThanOrEqual(tall.bottom - 0.01);
  });
});

describe('the name with the story’s arrow', () => {
  // The pouch on the sand beside the traveler, its name wide enough to brush their shoulder.
  const head = { x: 640, y: 400, feet: 520 };
  const pouch: SizedLabel = {
    id: 'sewing-rest',
    x: 712,
    y: 495,
    foot: 516,
    visible: true,
    priority: 4.5,
    width: 125,
    height: 48,
    marked: true,
  };
  const place = (label: SizedLabel) =>
    arrangeLabels([label], [], 1280, 800, travelerClearance(head))[0]!;
  it('leans aside at its own height rather than leaping up away from its thing', () => {
    const [body] = travelerClearance(head);
    const placed = place(pouch);
    expect(placed).toMatchObject({ visible: true, y: pouch.y });
    expect(placed.lean).toBeGreaterThan(0);
    expect(placed.lean).toBeLessThanOrEqual(24);
    // The name moves; what it leaned is told, so that the arrow can stay over the thing.
    expect(placed.x - placed.lean!).toBe(pouch.x);
    expect(placed.x - pouch.width / 2).toBeGreaterThanOrEqual(body!.right + 5);
    // A name without the arrow keeps its own middle, and steps up.
    const plain = place({ ...pouch, marked: false });
    expect(plain.x).toBe(pouch.x);
    expect(plain.y).not.toBe(pouch.y);
  });
  it('stands under a small thing, pointing up at it, before going far above it', () => {
    const window = { left: 600, right: 900, top: 380, bottom: 500 };
    const [under] = arrangeLabels([pouch], [window], 1280, 800);
    expect(under).toMatchObject({ visible: true, below: true, y: 516 + 6 + 48 });
    // A large thing has no foot to stand under: its name goes where any other would.
    const [large] = arrangeLabels([{ ...pouch, foot: undefined }], [window], 1280, 800);
    expect(large!.below).toBeUndefined();
  });
});
