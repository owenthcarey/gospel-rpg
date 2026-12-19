/**
 * A browser may clear a site's storage when the device runs short of space, and saved
 * journeys go with it. A traveler who saves to a slot has asked for that moment to be kept,
 * so that is when the browser is asked to keep this site's storage. Chrome and Safari decide
 * quietly; Firefox puts the question to the player, which is why it waits for a save and is
 * not asked as the game opens.
 *
 * Asked at most once a visit, and not at all when the storage is already kept.
 */
export interface StorageKeeper {
  persisted?(): Promise<boolean>;
  persist?(): Promise<boolean>;
}

async function ask(storage: StorageKeeper | undefined): Promise<boolean> {
  try {
    if (!storage?.persist) return false;
    if (await storage.persisted?.()) return true;
    return await storage.persist();
  } catch {
    return false;
  }
}

/** Returns the question to ask on a save; its answer is whether the saves are now kept. */
export function savesKeeper(
  storage: StorageKeeper | undefined = (navigator as { storage?: StorageKeeper }).storage,
): () => Promise<boolean> {
  let answer: Promise<boolean> | undefined;
  return () => (answer ??= ask(storage));
}
