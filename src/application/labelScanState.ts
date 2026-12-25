import { capReached } from "./alfred/alfredSpend";
import { readFoodLookupSettings } from "./foodLookup";

/**
 * GRAYSON-LABEL-SCAN-001 L3a (defaults 7 and 8): whether PHOTO OF LABEL can read a label now, and the lines that say
 * why not. Light on purpose: the reader itself (labelScan.ts) brings the Anthropic SDK and loads only when used.
 */
export type LabelReaderState = "ready" | "off" | "offline" | "nokey" | "cap";

/** Why PHOTO OF LABEL can't read a label right now, or "ready". */
export function labelReaderState(key: string | null, online = typeof navigator === "undefined" ? true : navigator.onLine): LabelReaderState {
  if (!readFoodLookupSettings().labelScan) return "off";
  if (!key) return "nokey";
  if (capReached()) return "cap";
  if (!online) return "offline";
  return "ready";
}

/** Default 8: the one line that says why, with NEW MEAL beside it. */
export const LABEL_STATE_LINES: Readonly<Record<Exclude<LabelReaderState, "ready">, string>> = {
  off: "Label photos are off in Food lookup settings. Add it with NEW MEAL.",
  nokey: "Reading a label needs your Delta key (Connect Delta). Add it with NEW MEAL for now.",
  cap: "Delta has reached this month's limit, so labels can't be read until it resets or you change it. Add it with NEW MEAL.",
  offline: "Reading a label needs a connection. Add it with NEW MEAL, or try again with a signal.",
};

/** Default 7: shown until his first label is sent. */
export const LABEL_FIRST_USE_LINE = "The photo goes to Anthropic with your key to read the numbers, and isn't kept.";
const FIRST_USE_KEY = "beyond.labelScan.sent";
export function labelFirstUseShown(): boolean { try { return localStorage.getItem(FIRST_USE_KEY) !== "1"; } catch { return true; } }
export function markLabelSent() { try { localStorage.setItem(FIRST_USE_KEY, "1"); } catch { /* the line shows again: harmless */ } }

