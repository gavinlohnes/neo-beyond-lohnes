/**
 * GRAYSON-DATA-WONT-OPEN-001: reload into the newest BEYOND on this phone. The update banner lives in the app, which
 * isn't showing when his records can't open, so a version that is already downloaded and waiting is switched on first.
 */
const SWITCH_WAIT_MS = 2_000;

/** Look for a newer version in the background, so it may be ready by the time he taps. Offline, nothing happens. */
export function lookForNewest(workers: ServiceWorkerContainer | undefined = globalThis.navigator?.serviceWorker): void {
  void workers?.getRegistration().then((registration) => registration?.update()).catch(() => {});
}

export async function reloadNewest(
  workers: ServiceWorkerContainer | undefined = globalThis.navigator?.serviceWorker,
  reload: () => void = () => window.location.reload(),
): Promise<void> {
  try {
    const waiting = (await workers?.getRegistration())?.waiting;
    if (workers && waiting) {
      const switched = new Promise<void>((resolve) => { workers.addEventListener("controllerchange", () => resolve(), { once: true }); });
      waiting.postMessage({ type: "SKIP_WAITING" });
      await Promise.race([switched, new Promise<void>((resolve) => setTimeout(resolve, SWITCH_WAIT_MS))]);
    }
  } catch { /* a plain reload still works */ }
  reload();
}
