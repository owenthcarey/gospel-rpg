import { describe, expect, it } from 'vitest';
import { arrangeLabels, overlaps, travelerClearance, type SizedLabel } from '../../src/ui/labels';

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
    // A tall traveler on a phone, and a rack's name at the feet with the head's space taken.
    const head = { x: 200, y: 300, feet: 560 };
    const rack: SizedLabel = {
      id: 'rack',
      x: 200,
      y: 500,
      visible: true,
      priority: 3,
      width: 110,
      height: 16,
    };
    const placed = arrangeLabels([rack], [], 390, 844, travelerClearance(head))[0]!;
    expect(placed.visible).toBe(true);
    expect(placed.y).toBe(500);
  });
});
