import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseSave } from '../../src/persistence/schema';
import { boatWhereabouts, lakeContext, lakeSummary } from '../../src/ui/views/lake';

const fixture = (file: string) =>
  parseSave(JSON.parse(readFileSync(`tests/fixtures/saves/${file}`, 'utf8'))).state;

describe('the lake journal’s boat', () => {
  it.each([
    [
      'v9-crossing-evidence.json',
      'Your boat is out on the water, and what you carry rides aboard.',
    ],
    ['v9-cove-berthed.json', 'Your boat waits at the sheltered cove for your return.'],
    ['v9-ready-to-cross.json', 'Your boat waits at Capernaum’s landing for your return.'],
  ])('says where the boat is for %s', (file, text) => {
    const state = fixture(file);
    expect(boatWhereabouts(state)).toBe(text);
    expect(lakeSummary(state)).toContain(text);
    expect(lakeSummary(state)).not.toContain('stay at the cove');
  });
});

describe('the boat’s windows', () => {
  it('gives crossing advice when boarding and leaves it out when stepping ashore', () => {
    const boarding = lakeContext('board-capernaum', fixture('v9-ready-to-cross.json'))!.body;
    expect(boarding).toContain('The boat rests while a menu is open');
    const docking = lakeContext('dock-sheltered-cove', fixture('v9-crossing-evidence.json'))!.body;
    expect(docking).not.toContain('while a menu is open');
    expect(docking).toContain('board again from this landing');
  });
});
