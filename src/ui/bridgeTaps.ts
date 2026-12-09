import { applyBridgeTaps, bridgeTapsLine, parseBridgeTaps } from "../application/bridgeMarks";

/**
 * L16f: lock screen taps that came in on a Health Bridge link (`?bm=`). Read once, written, then dropped from the
 * address so a reload doesn't repeat them (it couldn't double them anyway: a saved tap is skipped). TODAY's Eating
 * Window card shows the one line saying what was saved, and reloads.
 */
export const BRIDGE_TAPS_EVENT = "beyond:bridge-taps";
const LINE_KEY = "beyond.bridgeTaps.line";

export async function takeBridgeTapsFromUrl(): Promise<void> {
  const url = new URL(window.location.href);
  const raw = url.searchParams.get("bm");
  if (raw === null) return;
  url.searchParams.delete("bm");
  window.history.replaceState(null, "", url.toString());
  const taps = parseBridgeTaps(raw);
  if (!taps.length) return;
  const line = bridgeTapsLine(await applyBridgeTaps(taps).catch(() => taps.map((tap) => ({ tap, outcome: "NOT_SAVED" as const }))));
  try { if (line) sessionStorage.setItem(LINE_KEY, line); } catch { /* the card just won't say it */ }
  window.dispatchEvent(new Event(BRIDGE_TAPS_EVENT));
}

/** The line to show, for this visit. */
export function bridgeTapsNotice(): string | null {
  try { return sessionStorage.getItem(LINE_KEY); } catch { return null; }
}
export function clearBridgeTapsNotice(): void {
  try { sessionStorage.removeItem(LINE_KEY); } catch { /* nothing to clear */ }
}
