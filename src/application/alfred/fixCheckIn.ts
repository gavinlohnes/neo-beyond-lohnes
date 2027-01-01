import { db } from "../../persistence/db";
import { CHECK_IN_VALUE_KEYS, checkInChains, sameAnswers, type CheckInAnswers, type CheckInChain, type CheckInValueKey } from "../../domain/checkInCorrections";
import { correctCheckIn, undoCheckInCorrection } from "../checkInCorrectionCommands";
import { windowDays } from "./fixEntries";
import { dayLabel, hhmm } from "./fixEntryRules";

/**
 * GRAYSON-TELL-DELTA-FIX-001 part 2: fix one check-in from the last 7 lived days by telling Delta ("my stress was a 2
 * this morning, not a 4"). It names only the answers that change, in correctCheckIn's own ranges, and keeps the rest as
 * recorded. CONFIRM goes through correctCheckIn (HISTORY marks it edited; a fix to today's latest check-in re-works
 * today's advice, as a fix on screen does); UNDO through undoCheckInCorrection.
 */
export interface FixCheckInProposal {
  kind: "fix_check_in";
  /** The check-in as day_entries lists it (its original id). */
  check_in_id: string;
  /** Only the answers he named. */
  values: Partial<CheckInAnswers>;
  /** Filled by BEYOND from the record: the answers that count now, and the row they are on. */
  before?: CheckInAnswers | undefined;
  current_id?: string | undefined;
  at?: string | undefined;
}

export interface FixCheckInUndo { kind: "checkin_fix"; correctionEventId: string }

const WORDS: Record<CheckInValueKey, string> = { energy: "energy", stress: "stress", mood: "mood", soreness: "soreness", alcoholUrge: "urge" };
const RANGES: Record<CheckInValueKey, readonly [number, number]> = { energy: [1, 5], stress: [1, 5], mood: [1, 5], soreness: [0, 5], alcoholUrge: [0, 5] };
const answersOf = (c: CheckInAnswers): CheckInAnswers => ({
  energy: c.energy, stress: c.stress, ...(c.mood !== undefined ? { mood: c.mood } : {}), soreness: c.soreness, alcoholUrge: c.alcoholUrge,
});
const describeAnswers = (a: CheckInAnswers) => CHECK_IN_VALUE_KEYS.filter((k) => a[k] !== undefined).map((k) => `${WORDS[k]} ${a[k]}`).join(", ");

/** The check-ins of the window (the answers that count now), in time order. */
export async function windowCheckIns(now = new Date()): Promise<CheckInChain[]> {
  const days = await windowDays(now);
  const chains = await Promise.all(days.map(async (d) => checkInChains(await db.events.where("beyondDayId").equals(d.id).toArray())));
  return chains.flat().sort((a, b) => a.at.localeCompare(b.at));
}

/** day_entries' lines for check-ins. */
export async function describeRecentCheckIns(now = new Date()): Promise<string[]> {
  return (await windowCheckIns(now)).map((c) => `id=${c.originalCheckInId} · CHECK_IN · ${hhmm(c.at)} on ${dayLabel(c.at)} · ${describeAnswers(c.current)}${c.fixes.length ? " · fixed before" : ""}`);
}

/** Fills the card from the record, or says what to tell Alfred instead. */
export async function resolveFixCheckIn(p: FixCheckInProposal, now = new Date()): Promise<FixCheckInProposal | string> {
  const chain = (await windowCheckIns(now)).find((c) => c.originalCheckInId === p.check_in_id);
  if (!chain) return "No check-in with that id in the last 7 lived days. Call day_entries for the ids; say so if it isn't there.";
  const before = answersOf(chain.current);
  for (const key of CHECK_IN_VALUE_KEYS) {
    const v = p.values[key];
    if (v === undefined) continue;
    const [min, max] = RANGES[key];
    if (!Number.isInteger(v) || v < min || v > max) return `${WORDS[key]} must be a whole number from ${min} to ${max}. Ask him for the right one.`;
  }
  const after = { ...before, ...p.values } as CheckInAnswers;
  if (sameAnswers(before, after)) return "Nothing to change: those are the answers recorded. Say so.";
  return { ...p, before, current_id: chain.current.id, at: chain.at };
}

/** "Check-in on Tue, Nov 24 at 08:00: stress 4 → 2" */
export function describeFixCheckIn(p: FixCheckInProposal): string {
  const before = p.before;
  if (!before || !p.at) return "Fix a check-in";
  const changes = CHECK_IN_VALUE_KEYS.filter((k) => p.values[k] !== undefined && p.values[k] !== before[k])
    .map((k) => `${WORDS[k]} ${before[k] ?? "none"} → ${p.values[k]}`);
  return `Check-in on ${dayLabel(p.at)} at ${hhmm(p.at)}: ${changes.join(", ")}`;
}

/** The confirm: the check-in must still read as the card showed it; then correctCheckIn. */
export async function confirmFixCheckIn(p: FixCheckInProposal): Promise<FixCheckInUndo> {
  if (!p.before || !p.current_id) throw new Error("FIX_UNRESOLVED: this card has no record behind it.");
  const row = await db.checkIns.get(p.current_id);
  if (!row) throw new Error("LOG_NOT_FOUND: that check-in is no longer there.");
  const result = await correctCheckIn(p.current_id, { ...p.before, ...p.values } as CheckInAnswers);
  if (result.status === "STALE") throw new Error("CHANGED_SINCE_CARD: that check-in changed since this card was made; ask again.");
  if (result.status === "NOT_FOUND") throw new Error("LOG_NOT_FOUND: that check-in is no longer there.");
  if (result.status !== "CORRECTED") throw new Error("CHANGED_SINCE_CARD: that check-in already reads that way; nothing was saved.");
  return { kind: "checkin_fix", correctionEventId: result.correctionEventId };
}

/** UNDO on the saved card: the answers before this fix count again. */
export async function undoFixCheckIn(u: FixCheckInUndo): Promise<boolean> {
  return (await undoCheckInCorrection(u.correctionEventId)).status === "UNDONE";
}
