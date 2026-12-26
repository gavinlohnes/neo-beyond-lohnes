/**
 * RELIABILITY-001 (EVOLUTION-BACKLOG R3): ask the browser to keep BEYOND's storage, so IndexedDB isn't cleared under
 * storage pressure. Asked at every start; an installed Chrome app grants it without a prompt, and asking again once
 * granted is harmless. Never throws: an unsupported browser or a refusal just leaves storage as it was.
 */
export async function requestPersistentStorage(storage: StorageManager | undefined = globalThis.navigator?.storage): Promise<boolean> {
  try {
    if (!storage?.persist) return false;
    if (storage.persisted && (await storage.persisted())) return true;
    return await storage.persist();
  } catch {
    return false;
  }
}
