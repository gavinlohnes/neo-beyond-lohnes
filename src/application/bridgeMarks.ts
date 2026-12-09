import { db } from "../persistence/db";
import { mostRecentBoundaryAtOrBefore } from "../engine/dayRollover";
import { getRecentMarks, markEatingWindow, setDayMark } from "./eatingWindow";

/** L16f: how far back the plan's marks reach (the phone keeps an unsent tap at most this long; BEYOND takes none older). */
export const TIMER_MARKS_MS = 48 * 3_600_000;

/**
 * GRAYSON-DAILY-CHECKS-001 L16f (brief L16f, idea 2): END FAST and CLOSE WINDOW tapped on Health Bridge's lock screen
 * timer. The Bridge can't write to BEYOND, so it keeps each tap with its time and adds them to every BEYOND page it opens
 * (`?bm=O1765296000000.C1765332000000`: O for the fast ended, C for the window closed). BEYOND writes each one as the
 * same mark TODAY's buttons write, at the tap's own time, once: a tap already saved (the same boundary within a
 * minute, or one this phone already handled) is skipped, so opening BEYOND from the Bridge again writes nothing new,
 * and a mark he undid doesn't come back.
 */
export interface BridgeTap { boundary: "OPENED" | "CLOSED"; at: number }

/** Up to this many taps are read from one link; anything more is ignored. */
const MAX_TAPS = 8;
/** A tap counts as already saved when a mark of its kind sits within this of it. */
const SAME_MS = 60_000;

/** Pure. The taps in a `bm` value; anything that isn't one is dropped. */
export function parseBridgeTaps(raw: string | null | undefined): BridgeTap[] {
  if (!raw) return [];
  return raw.split(".").slice(0, MAX_TAPS).flatMap((part) => {
    const m = /^([OC])(\d{12,14})$/.exec(part);
    return m ? [{ boundary: m[1] === "O" ? "OPENED" as const : "CLOSED" as const, at: Number(m[2]) }] : [];
  }).sort((a, b) => a.at - b.at);
}

export interface BridgeTapResult { tap: BridgeTap; outcome: "SAVED" | "ALREADY" | "NOT_SAVED" }

/**
 * The taps this phone has already handled. The Bridge keeps adding a tap until a plan shows BEYOND has it, so without
 * this a mark he undid in BEYOND would come back on the next Bridge link. Device state (the Bridge is on this phone),
 * kept two days.
 */
export const HANDLED_TAPS_KEY = "beyond.bridgeTaps.handled.v1";
const tapKey = (t: BridgeTap) => `${t.boundary === "OPENED" ? "O" : "C"}${t.at}`;
function readHandled(now: number): Map<string, number> {
  try {
    const raw = JSON.parse(localStorage.getItem(HANDLED_TAPS_KEY) ?? "{}") as Record<string, unknown>;
    return new Map(Object.entries(raw).filter((e): e is [string, number] => typeof e[1] === "number" && e[1] > now - TIMER_MARKS_MS));
  } catch { return new Map(); }
}
function writeHandled(handled: Map<string, number>): void {
  try { localStorage.setItem(HANDLED_TAPS_KEY, JSON.stringify(Object.fromEntries(handled))); } catch { /* a repeat is still skipped while its mark stands */ }
}

const hhmm = (at: number) => { const d = new Date(at); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

/**
 * Writes each tap not already saved, oldest first. One inside today's record goes in as TODAY's button would put it;
 * one from an earlier lived day goes on that day's record, as fixing a past day does. A tap in the future, older than
 * two days, or on a day with no record isn't saved, and the result says so.
 */
export async function applyBridgeTaps(taps: readonly BridgeTap[], now: Date = new Date()): Promise<BridgeTapResult[]> {
  const out: BridgeTapResult[] = [];
  const handled = readHandled(now.getTime());
  try {
    for (const tap of taps) {
      if (handled.has(tapKey(tap))) { out.push({ tap, outcome: "ALREADY" }); continue; }
      const result = await applyOne(tap, now);
      out.push(result);
      // #827 review N3: a tap that couldn't be saved is handled too, so its "Not saved" line is said once.
      handled.set(tapKey(tap), tap.at);
    }
  } finally { writeHandled(handled); }
  return out;
}

async function applyOne(tap: BridgeTap, now: Date): Promise<BridgeTapResult> {
  if (tap.at > now.getTime() + SAME_MS || tap.at < now.getTime() - TIMER_MARKS_MS) return { tap, outcome: "NOT_SAVED" };
  const at = Math.min(tap.at, now.getTime());
  const marks = await getRecentMarks(new Date(at - SAME_MS));
  if (marks.some((m) => m.boundary === tap.boundary && Math.abs(m.at - at) <= SAME_MS)) return { tap, outcome: "ALREADY" };
  try {
    await markEatingWindow(tap.boundary, new Date(at).toISOString(), now);
    return { tap, outcome: "SAVED" };
  } catch {
    // Not inside today's record: on its own lived day's record, as fixing a past day does.
    const day = await recordOf(at);
    if (!day) return { tap, outcome: "NOT_SAVED" };
    try { await setDayMark(day, tap.boundary, hhmm(at), null, now); return { tap, outcome: "SAVED" }; }
    catch { return { tap, outcome: "NOT_SAVED" }; }
  }
}

/**
 * #827 review B1: the taps this phone handled (saved, already there, or not savable), for the plan's `marks`: the Bridge
 * drops a tap BEYOND has seen, even one whose mark he then undid.
 */
export function handledTaps(now: Date = new Date()): BridgeTap[] {
  return [...readHandled(now.getTime()).keys()].flatMap((k) => parseBridgeTaps(k));
}

/** The record of the lived day `at` falls in, if there is one. */
async function recordOf(at: number): Promise<string | null> {
  const start = mostRecentBoundaryAtOrBefore(new Date(at)).getTime();
  const from = new Date(start - 36 * 3_600_000).toISOString(), to = new Date(start + 36 * 3_600_000).toISOString();
  const days = await db.beyondDays.where("startedAt").between(from, to, true, true).toArray();
  return days.find((d) => mostRecentBoundaryAtOrBefore(new Date(d.startedAt)).getTime() === start)?.id ?? null;
}

/** The one line TODAY's Eating Window card shows after taps came in, or null when there's nothing to say. */
export function bridgeTapsLine(results: readonly BridgeTapResult[]): string | null {
  const saved = results.filter((r) => r.outcome === "SAVED").map((r) => `${r.tap.boundary === "OPENED" ? "fast ended" : "window closed"} at ${hhmm(r.tap.at)}`);
  const lost = results.filter((r) => r.outcome === "NOT_SAVED").map((r) => `${r.tap.boundary === "OPENED" ? "END FAST" : "CLOSE WINDOW"} at ${hhmm(r.tap.at)}`);
  const parts: string[] = [];
  if (saved.length) parts.push(`From your lock screen: ${saved.join(", ")}.`);
  if (lost.length) parts.push(`Not saved: ${lost.join(", ")}. Set it on the day under Daily checks.`);
  return parts.length ? parts.join(" ") : null;
}
