import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { lakeGateways } from '../../src/content/lake/places';
import { interactionVerb, menuName } from '../../src/content/region';

describe('The words a place is offered with', () => {
  it('board a lake boat rather than visit it', () => {
    const boats = lakeGateways.filter((g) => g.id.startsWith('board-'));
    expect(boats.length).toBeGreaterThan(0);
    for (const boat of boats)
      expect(`${interactionVerb(boat.kind, boat.name, boat.verb)} ${menuName(boat.name)}`).toBe(
        'Board Lake boat',
      );
  });

  it('are the same on a world label as in the E prompt and the menus', () => {
    const source = readFileSync('src/ui/interface.ts', 'utf8');
    const made = source.slice(source.indexOf('button.className = `world-label'));
    expect(made.slice(0, 600)).toContain('nameLabel(button, p)');
    // Labels are named, and renamed as places change, by the one helper.
    const label = source.slice(source.indexOf('function nameLabel('));
    expect(label.slice(0, 600)).toContain('interactionVerb(p.kind, p.name, p.verb)');
    expect(label.slice(0, 600)).toContain('menuName(p.name)');
  });
});
