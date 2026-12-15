import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { parseSave } from '../../src/persistence/schema';
import { slotProgress } from '../../src/ui/interface';

const state = (file: string) =>
  parseSave(JSON.parse(readFileSync(`tests/fixtures/saves/${file}.json`, 'utf8'))).state;

/**
 * A save slot named the chapter it had completed, or the scene it was paused in, from Chapter II
 * on; a save in or just after Chapter I named only its place.
 */
test('a save slot names Chapter I as it names the later chapters', () => {
  expect(slotProgress(state('v1-arrival'))).toBe('');
  expect(slotProgress(state('v4-interrupted-lake'))).toBe(' · The net goes down');
  expect(slotProgress(state('v6-living-capernaum'))).toBe(' · Chapter I complete');
  // The furthest chapter still speaks for the save.
  expect(slotProgress(state('v5-interrupted-roof'))).toBe(' · A way through the roof');
  expect(slotProgress(state('v7-nain-checkpoint'))).toBe(' · The bearers stood still');
  expect(slotProgress(state('v9-storm-waking'))).toBe(' · Asleep on the cushion');
  expect(slotProgress(state('v10-way-home-complete'))).toBe(' · Chapter IV complete');
});
