import { expect, it, vi } from 'vitest';
import { JourneyClaim, type ClaimChannel } from '../../src/persistence/claim';

/** Tabs of one browser: what one posts, every other hears, as a BroadcastChannel does. */
function browser() {
  const tabs: ClaimChannel[] = [];
  return (): ClaimChannel => {
    const tab: ClaimChannel = {
      onmessage: null,
      postMessage: (data) => {
        for (const other of tabs) if (other !== tab) other.onmessage?.({ data });
      },
      close: () => void tabs.splice(tabs.indexOf(tab), 1),
    };
    tabs.push(tab);
    return tab;
  };
}

it('the tab a journey is continued in takes it from the tab that held it', () => {
  const open = browser();
  const lostFirst = vi.fn();
  const lostSecond = vi.fn();
  const first = new JourneyClaim(lostFirst, open());
  const second = new JourneyClaim(lostSecond, open());
  first.claim();
  expect(first.lost).toBe(false);
  second.claim();
  expect(first.lost).toBe(true);
  expect(lostFirst).toHaveBeenCalledTimes(1);
  expect(second.lost).toBe(false);
  expect(lostSecond).not.toHaveBeenCalled();
});

it('a tab still on its title screen holds nothing and loses nothing', () => {
  const open = browser();
  const lost = vi.fn();
  const waiting = new JourneyClaim(lost, open());
  const playing = new JourneyClaim(vi.fn(), open());
  playing.claim();
  playing.claim();
  expect(waiting.lost).toBe(false);
  expect(lost).not.toHaveBeenCalled();
});

it('a tab that lost the journey is told once, and cannot take it back without loading again', () => {
  const open = browser();
  const lostFirst = vi.fn();
  const lostSecond = vi.fn();
  const first = new JourneyClaim(lostFirst, open());
  const second = new JourneyClaim(lostSecond, open());
  first.claim();
  second.claim();
  second.claim();
  expect(lostFirst).toHaveBeenCalledTimes(1);
  // Saving a slot or loading one in the lost tab does not seize the journey again.
  first.claim();
  expect(second.lost).toBe(false);
  expect(lostSecond).not.toHaveBeenCalled();
});

it('messages that are not a claim, and its own, are ignored', () => {
  const open = browser();
  const lost = vi.fn();
  const channel = open();
  const tab = new JourneyClaim(lost, channel);
  tab.claim();
  for (const data of [null, undefined, 'claim', { claim: 7 }, {}]) channel.onmessage?.({ data });
  expect(lost).not.toHaveBeenCalled();
});

it('a browser with no channel between tabs plays on as before', () => {
  const lost = vi.fn();
  const tab = new JourneyClaim(lost, undefined);
  tab.claim();
  expect(tab.lost).toBe(false);
  tab.dispose();
  const closed: ClaimChannel = {
    onmessage: null,
    postMessage: () => {
      throw new Error('closed');
    },
    close: () => {},
  };
  expect(() => new JourneyClaim(lost, closed).claim()).not.toThrow();
});
