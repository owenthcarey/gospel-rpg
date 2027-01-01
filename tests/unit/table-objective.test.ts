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

// Before a table was chosen, the courtyard's and the bakehouse's read word for word alike.
it('says where each table stands while the choice between them is open', async () => {
  const { neighborhoodText } = await import('../../src/content/campaign/conversations');
  const { district } = await import('../helpers/campaign');
  const s = district();
  expect(s.campaign.table.location).toBeNull();
  const courtyard = neighborhoodText('courtyard-table', s),
    bakehouse = neighborhoodText('bakehouse-table', s);
  expect(courtyard).not.toBe(bakehouse);
  expect(courtyard).toContain('courtyard');
  expect(bakehouse).toContain('oven');
  for (const text of [courtyard, bakehouse]) expect(text).toContain('Hannah can help you choose');
});

// Before any table was chosen, the courtyard's read “Bring bread to the table you chose with
// Hannah.”
it('asks for a table to be chosen before speaking of the one chosen', async () => {
  const { contextView } = await import('../../src/ui/views/campaign');
  const { at, district } = await import('../helpers/campaign');
  // Nor did the jug's shelf, which sent it on “to your chosen table”.
  expect(contextView('jug-shelf', at(district(), 'jug-shelf'))!.body).not.toContain('your chosen');
  for (const id of ['courtyard-table', 'bakehouse-table']) {
    const body = contextView(id, at(district(), id))!.body;
    expect(body).not.toContain('you chose');
    expect(body).toContain('Choose a table with Hannah in her bakehouse first, then bring bread');
  }
  const chosen = fixture('v5-carrying-water.json');
  expect(chosen.campaign.table.location).toBe('courtyard');
  expect(contextView('bakehouse-table', at(chosen, 'bakehouse-table'))!.body).toContain(
    'You chose the courtyard table',
  );
  const jugReady = { ...chosen, campaign: { ...chosen.campaign, carrying: null } };
  expect(contextView('jug-shelf', at(jugReady, 'jug-shelf'))!.body).toContain(
    'bring it to your chosen table',
  );
});

// With the courtyard table chosen and the jug in hand, the bakehouse table said "this one
// stays as it is", then closed on "Bring bread to the table you chose with Hannah."
it('asks nothing at the table not chosen', async () => {
  const { contextView } = await import('../../src/ui/views/campaign');
  const { at } = await import('../helpers/campaign');
  const chosen = fixture('v5-carrying-water.json');
  const body = contextView('bakehouse-table', at(chosen, 'bakehouse-table'))!.body;
  expect(body).toContain('this one stays as it is');
  expect(body).not.toContain('Bring bread');
  expect(body).not.toContain('content-note');
});
