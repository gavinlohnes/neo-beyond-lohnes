import { newestWhatsNewId } from "../../domain/whatsNew";

/**
 * GRAYSON-WHATS-NEW-001: the newest entry he closed, per phone (device bookkeeping, like the welcome's flag: never an
 * event, never in a backup). A phone that has never shown the welcome starts at the newest (saved, so its second open
 * stays quiet): a new install sees the welcome, not a list of changes it never knew. A phone that used BEYOND before this
 * card existed starts at 0, so its first card covers the recent updates (up to three, then "And N earlier").
 */
export const WHATS_NEW_SEEN_KEY = "beyond.whatsNew.seen.v1";

export function readWhatsNewSeen(): number | null {
  try {
    const raw = localStorage.getItem(WHATS_NEW_SEEN_KEY);
    if (raw === null) {
      if (localStorage.getItem("beyond.welcomeSeen") !== null) return 0;
      markWhatsNewSeen();
      return newestWhatsNewId();
    }
    const n = raw.trim() === "" ? NaN : Number(raw);
    return Number.isInteger(n) && n >= 0 ? n : null;
  } catch { return newestWhatsNewId(); }
}

export function markWhatsNewSeen(id = newestWhatsNewId()): void {
  try { localStorage.setItem(WHATS_NEW_SEEN_KEY, String(id)); } catch { /* shows again next open */ }
}

/** The welcome calls this when it is first seen: a new phone starts at the newest entry, so nothing old shows. */
export function startWhatsNewIfUnset(): void {
  try { if (localStorage.getItem(WHATS_NEW_SEEN_KEY) === null) markWhatsNewSeen(); } catch { /* none */ }
}
