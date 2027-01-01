import { db } from "../../persistence/db";
import { mostRecentBoundaryAtOrBefore } from "../../engine/dayRollover";
import { correctLogEntry, getDayLogEntries, getDayLogEntry, moveLogEntry, removeLogEntry, type DayLogEntry } from "../logEntries";
import { correctBodyweight, correctSleep, voidBodyweightLog, voidSleepLog } from "../commands";
import { getBodyweightEntries, getSleepEntries } from "../queries";
import { findActiveLogVoid, undoLogVoid } from "../logVoidCommands";
import { cleanValues, dayLabel, describeAmount, hhmm, placeTime, snapshotOf, type FixEntry, type FixKind, type FixProposal, type FixSnapshot } from "./fixEntryRules";
export * from "./fixEntryRules";

/**
 * ALFRED-FIX-001 (Gavin, 2026-11-15: "It would be nice if I could find something that was logged wrong and have Alfred
 * or the free helper edit it and update it"; "Approved."): Alfred and the free helper propose a fix to one logged meal,
 * water or protein entry (move its time, correct its amount, or remove it) as a card Gavin confirms. Saving runs
 * TIMELINE-EDIT-001's own fixes (the existing append-only retime, correction and removal facts), so HISTORY keeps the
 * original. The card always shows the record's real before and after: BEYOND fills them from the records, never Alfred.
 */
/** The free helper's window: the current and previous lived day's meal, water and protein entries. */
export async function recentEntries(): Promise<DayLogEntry[]> {
  // The two newest by the startedAt index, not a scan of every day (review of #541).
  const days = await db.beyondDays.orderBy("startedAt").reverse().limit(2).toArray();
  return (await Promise.all(days.map((d) => getDayLogEntries(d.id)))).flat();
}

/**
 * GRAYSON-TELL-DELTA-FIX-001: Delta's window is the last 7 lived days (LOG-WHEN-001's week, so "Tuesday" works all
 * week): the lived day now and the six before it, by the 16:30 boundary.
 */
export const FIX_WINDOW_DAYS = 7;
export function fixWindowStart(now = new Date()): Date {
  const b = mostRecentBoundaryAtOrBefore(now);
  return new Date(b.getFullYear(), b.getMonth(), b.getDate() - (FIX_WINDOW_DAYS - 1), b.getHours(), b.getMinutes());
}
export async function windowDays(now: Date) {
  return db.beyondDays.where("startedAt").aboveOrEqual(fixWindowStart(now).toISOString()).toArray();
}

/** A day's sleeps and weigh-ins as fixable entries (after corrections and removals). */
async function bodyEntries(day: { id: string; startedAt: string }): Promise<FixEntry[]> {
  const [sleeps, weights] = await Promise.all([getSleepEntries(day.id), getBodyweightEntries(day.id)]);
  const base = { beyondDayId: day.id, dayStartedAt: day.startedAt };
  return [
    ...sleeps.map((e): FixEntry => ({ ...base, kind: "SLEEP", rootEventId: e.rootEventId, headEventId: e.headEventId, at: e.occurredAt,
      name: e.kind === "SUPPLEMENTAL" ? "Nap" : "Sleep", minutes: e.effectiveDurationMinutes, ...(e.fromGarmin && e.correctionCount === 0 ? { fromGarmin: true } : {}) })),
    ...weights.map((e): FixEntry => ({ ...base, kind: "WEIGHT", rootEventId: e.rootEventId, headEventId: e.headEventId, at: e.recordedAt, name: "Weight", lbs: e.effectiveWeightLbs })),
  ];
}

/** Which kinds Delta may list (What Delta reads): food entries, sleeps, weigh-ins. */
export interface FixReads { food: boolean; sleep: boolean; weight: boolean }
const ALL_READS: FixReads = { food: true, sleep: true, weight: true };
const allowedKind = (k: FixKind, reads: FixReads) => (k === "SLEEP" ? reads.sleep : k === "WEIGHT" ? reads.weight : reads.food);

/** Delta's window: every meal, water, protein, sleep and weight entry of the last 7 lived days, in time order. */
export async function fixWindowEntries(now = new Date(), reads: FixReads = ALL_READS): Promise<FixEntry[]> {
  const days = await windowDays(now);
  const all = (await Promise.all(days.map(async (d) => [...(await getDayLogEntries(d.id)), ...(await bodyEntries(d))]))).flat();
  return all.filter((e) => allowedKind(e.kind, reads)).sort((a, b) => a.at.localeCompare(b.at));
}

/** Delta's read: the window's entries with their ids, so a fix can name the right one. */
export async function describeRecentEntries(now = new Date(), reads: FixReads = ALL_READS): Promise<string> {
  const entries = await fixWindowEntries(now, reads);
  if (!entries.length) return "No entries Delta may read in the last 7 lived days.";
  return entries.map((e) => `id=${e.rootEventId} · ${e.kind} · ${e.name} · ${hhmm(e.at)} on ${dayLabel(e.at)} · ${describeAmount(snapshotOf(e))}${e.fromGarmin ? " · from Garmin" : ""}`).join("\n");
}

/** One entry of the window by its root id, re-read from the records. */
async function findEntry(rootId: string, now: Date): Promise<FixEntry | undefined> {
  return (await fixWindowEntries(now)).find((e) => e.rootEventId === rootId);
}
/** The same entry as it stands now, on its own lived day (the confirm's re-read). */
async function currentEntry(s: FixSnapshot, rootId: string): Promise<FixEntry | null> {
  if (s.kind === "SLEEP" || s.kind === "WEIGHT") {
    const day = await db.beyondDays.get(s.beyond_day_id);
    if (!day) return null;
    return (await bodyEntries(day)).find((e) => e.rootEventId === rootId) ?? null;
  }
  return getDayLogEntry(s.beyond_day_id, rootId);
}

const HOW_TO_CORRECT: Record<FixKind, string> = {
  MEAL: "a meal give calories, protein_g, carbs_g or fat_g (0 or more), or a new name",
  WATER: "water give oz above 0", PROTEIN: "protein give grams above 0",
  SLEEP: "sleep give minutes, a whole number from 1 to 1440", WEIGHT: "weight give lbs from 50 to 700",
};

/**
 * Fills a fix from the records. A string is what to tell Alfred instead of showing a card (an unknown id, a time
 * outside its lived day, nothing to change).
 */
export async function resolveFix(p: FixProposal, now = new Date()): Promise<FixProposal | string> {
  const entry = await findEntry(p.entry_id, now);
  if (!entry) return "No entry with that id in the last 7 lived days. Call day_entries for the ids; say so if it isn't there.";
  const snap = snapshotOf(entry);
  if (p.action === "move") {
    if (entry.kind === "SLEEP" || entry.kind === "WEIGHT") return `A ${entry.kind === "SLEEP" ? "sleep" : "weigh-in"} can be corrected or removed here, not moved.`;
    const to = p.time ? placeTime(p.time, entry.dayStartedAt, now) : null;
    if (!to) return `That time can't be placed in ${entry.name}'s lived day. Give a real time as HH:MM, 24-hour.`;
    if (Date.parse(to) === Date.parse(entry.at)) return `${entry.name} is already at ${hhmm(entry.at)}.`;
    return { ...p, entry: snap, to_at: to };
  }
  if (p.action === "correct") {
    const values = cleanValues(entry.kind, p.values, snap);
    if (!values) return `Nothing to change for ${entry.name}, or a value is out of range. For ${HOW_TO_CORRECT[entry.kind]}; to take it out, propose remove.`;
    return { ...p, values, entry: snap };
  }
  return { ...p, entry: snap };
}

/**
 * GRAYSON-TELL-DELTA-FIX-001: what UNDO puts back. A correction is corrected back to the card's before (a new
 * correction, so HISTORY keeps all three); a removal is put back (the LOG sheet's own UNDO); a move goes back to its time.
 */
export interface FixUndo { kind: "fix"; dayId: string; rootId: string; action: "move" | "correct" | "remove"; before: FixSnapshot; after?: FixSnapshot | undefined }

/** The confirm: re-read the entry and refuse if it changed since the card, then run the existing fix. */
export async function confirmFix(p: FixProposal): Promise<FixUndo> {
  const e = p.entry;
  if (!e) throw new Error("FIX_UNRESOLVED: this card has no record behind it.");
  const current = await currentEntry(e, p.entry_id);
  if (!current) throw new Error("LOG_NOT_FOUND: that entry was removed since this card was made.");
  if (JSON.stringify(snapshotOf(current)) !== JSON.stringify(e)) throw new Error("CHANGED_SINCE_CARD: that entry changed since this card was made; ask again.");
  const undo: FixUndo = { kind: "fix", dayId: current.beyondDayId, rootId: current.rootEventId, action: p.action, before: e };
  const v = p.values ?? {};
  if (current.kind === "SLEEP" || current.kind === "WEIGHT") {
    const sleep = current.kind === "SLEEP";
    if (p.action === "remove") { await (sleep ? voidSleepLog : voidBodyweightLog)(current.beyondDayId, current.rootEventId); return undo; }
    if (p.action !== "correct") throw new Error("FIX_UNRESOLVED: a sleep or weigh-in can't be moved here.");
    if (sleep) await correctSleep(current.beyondDayId, current.headEventId, v.minutes!);
    else await correctBodyweight(current.beyondDayId, current.headEventId, v.lbs!);
    return withAfter(undo);
  }
  const food = current as DayLogEntry;
  if (p.action === "move") { await moveLogEntry(food, p.to_at!); return withAfter(undo); }
  if (p.action === "remove") { await removeLogEntry(food); return undo; }
  await correctLogEntry(food, {
    ...(v.calories !== undefined ? { calories: v.calories } : {}), ...(v.protein_g !== undefined ? { proteinG: v.protein_g } : {}),
    ...(v.carbs_g !== undefined ? { carbsG: v.carbs_g } : {}), ...(v.fat_g !== undefined ? { fatG: v.fat_g } : {}),
    ...(v.oz !== undefined ? { oz: v.oz } : {}), ...(v.grams !== undefined ? { grams: v.grams } : {}),
    ...(v.name !== undefined ? { name: v.name } : {}),
  });
  return withAfter(undo);
}

/** The entry as the fix left it, so UNDO can tell whether anything changed it since. */
async function withAfter(u: FixUndo): Promise<FixUndo> {
  const now = await currentEntry(u.before, u.rootId);
  return now ? { ...u, after: snapshotOf(now) } : u;
}

/** UNDO on a saved fix card: put the entry back as the card showed it before. False when there is nothing to put back. */
export async function undoFix(u: FixUndo): Promise<boolean> {
  const b = u.before;
  if (u.action === "remove") {
    const removal = await findActiveLogVoid(u.rootId);
    if (!removal) return false;
    return (await undoLogVoid(u.dayId, removal.id)) === "PUT_BACK";
  }
  const current = await currentEntry(b, u.rootId);
  if (!current) return false;
  // Review of #1125: changed again since the fix (his own edit, or Garmin's): UNDO leaves it and says so.
  if (u.after && JSON.stringify(snapshotOf(current)) !== JSON.stringify(u.after)) return false;
  if (u.action === "move") return moveLogEntry(current as DayLogEntry, b.at);
  if (current.kind === "SLEEP") { await correctSleep(u.dayId, current.headEventId, b.minutes!); return true; }
  if (current.kind === "WEIGHT") { await correctBodyweight(u.dayId, current.headEventId, b.lbs!); return true; }
  await correctLogEntry(current as DayLogEntry, {
    ...(b.calories !== undefined ? { calories: b.calories } : {}), ...(b.protein_g !== undefined ? { proteinG: b.protein_g } : {}),
    ...(b.carbs_g !== undefined ? { carbsG: b.carbs_g } : {}), ...(b.fat_g !== undefined ? { fatG: b.fat_g } : {}),
    ...(b.oz !== undefined ? { oz: b.oz } : {}), ...(b.grams !== undefined ? { grams: b.grams } : {}),
    ...(current.name !== b.name ? { name: b.name } : {}),
  });
  return true;
}
