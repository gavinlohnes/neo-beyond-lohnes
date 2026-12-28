import { startWhatsNewIfUnset } from "./whatsNew/whatsNewSeen";

/**
 * GRAYSON-TAP-FIXES-001 (row D1b): the welcome shows on the first plain open on a device. "Seen" is a
 * per-device setting next to the boot sequence's own flag: localStorage, never Dexie, never in a backup.
 */
const SEEN = "beyond.welcomeSeen";
/** Set just before a restore reloads the page, so the welcome waits for the next plain open. */
const SKIP_THIS_LOAD = "beyond.welcomeSkipThisLoad";

/** Whether this page load may show the welcome. Takes (and clears) a restore's skip mark. */
export function welcomeDue(): boolean {
  try {
    if (sessionStorage.getItem(SKIP_THIS_LOAD) !== null) {
      sessionStorage.removeItem(SKIP_THIS_LOAD);
      return false;
    }
    return localStorage.getItem(SEEN) === null;
  } catch {
    return false;
  }
}

export function markWelcomeSeen(): void {
  try { localStorage.setItem(SEEN, new Date().toISOString()); } catch { /* shows again next open */ }
  // GRAYSON-WHATS-NEW-001: a phone meeting the welcome starts with nothing new; only later updates show on TODAY.
  startWhatsNewIfUnset();
}

/** A restore reloads the page; that load isn't a plain open. */
export function skipWelcomeOnNextLoad(): void {
  try { sessionStorage.setItem(SKIP_THIS_LOAD, "1"); } catch { /* none */ }
}
