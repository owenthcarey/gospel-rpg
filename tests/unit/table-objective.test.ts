import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseSave } from '../../src/persistence/schema';
import { campaignGoal } from '../../src/game/campaign/objectives';
import { action } from '../helpers/campaign';

const fixture = (file: string) =>
  parseSave(JSON.parse(readFileSync(`tests/fixtures/saves/${file}`, 'utf8'))).state;

describe('A table for neighbors', () => {
  it('stops offering water first once the water is already on the table', () => {
    const carrying = fixture('v5-carrying-water.json');
    expect(carrying.campaign.carrying).toBe('water-jug');
    const placed = action(carrying, 'place-water-' + carrying.campaign.table.location);
    expect(placed.campaign.table.delivered).toEqual(['water']);
    const goal = campaignGoal({ ...placed, tracking: 'table' })!;
    expect(goal.text).toBe('Carry bread from the bakehouse shelf.');
  });
});
