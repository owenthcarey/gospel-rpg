import { expect, it, vi } from 'vitest';
import { savesKeeper } from '../../src/persistence/keep';

it('asks the browser to keep the saves, once however many saves follow', async () => {
  const storage = { persisted: vi.fn(async () => false), persist: vi.fn(async () => true) };
  const keep = savesKeeper(storage);
  expect(storage.persist).not.toHaveBeenCalled();
  expect(await keep()).toBe(true);
  expect(await keep()).toBe(true);
  expect(storage.persist).toHaveBeenCalledTimes(1);
});

it('does not ask when the storage is already kept', async () => {
  const storage = { persisted: vi.fn(async () => true), persist: vi.fn(async () => true) };
  expect(await savesKeeper(storage)()).toBe(true);
  expect(storage.persist).not.toHaveBeenCalled();
});

it('a refusal is not asked again this visit', async () => {
  const storage = { persisted: vi.fn(async () => false), persist: vi.fn(async () => false) };
  const keep = savesKeeper(storage);
  expect(await keep()).toBe(false);
  expect(await keep()).toBe(false);
  expect(storage.persist).toHaveBeenCalledTimes(1);
});

it('a browser that cannot answer, or throws, leaves saving as it was', async () => {
  expect(await savesKeeper(undefined)()).toBe(false);
  expect(await savesKeeper({})()).toBe(false);
  const broken = {
    persisted: async () => {
      throw new Error('SecurityError');
    },
    persist: vi.fn(async () => true),
  };
  expect(await savesKeeper(broken)()).toBe(false);
  // A browser with no way to say whether it is kept is simply asked.
  const plain = { persist: vi.fn(async () => true) };
  expect(await savesKeeper(plain)()).toBe(true);
});
