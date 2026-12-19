import { expect, it } from 'vitest';
import {
  arrangeLabels,
  clearOfNames,
  nameBoxes,
  overlaps,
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
