import type { PerformedSet } from "../../domain/workout/types";
import { addSetToSession, correctSet, removeSet, undoSetFix } from "../trainFixCommands";
import { getEffectiveSessionsOnDay } from "../effectiveSessions";
import { getPerformedSets } from "../trainQueries";
import { getExerciseNames } from "../exerciseLibraryQueries";
import { windowDays } from "./fixEntries";
import { dayLabel } from "./fixEntryRules";

/**
 * GRAYSON-TELL-DELTA-FIX-001 part 3: fix one logged set from the last 7 lived days by telling Delta ("my last bench set
 * was 6 reps, not 5"; "take out that third squat set"; "I forgot a set of 8 at 135 on rows"). Every write goes through
 * TRAIN's own set fixes (correctSet, removeSet, addSetToSession), so HISTORY, records and progression read it exactly as
 * a fix on screen; UNDO through undoSetFix, which refuses when the set changed since.
 */
export type FixSetAction = "correct" | "remove" | "add";
export interface FixSetProposal {
  kind: "fix_set";
  /** The set as day_entries lists it. For "add", any set of the same exercise in that workout. */
  set_id: string;
  action: FixSetAction;
  weight?: number | undefined;
  reps?: number | undefined;
  /** Filled by BEYOND from the record. */
  exercise?: string | undefined;
  set_number?: number | undefined;
  before?: { weight: number; reps: number } | undefined;
  /** His reps-in-reserve on the set, carried through a correction unchanged (review of #1128). */
  reps_in_reserve?: number | undefined;
  /** For "add": how many sets of that exercise the workout had on the card, and the number the new one takes. */
  exercise_sets?: number | undefined;
  new_set_number?: number | undefined;
  session_id?: string | undefined;
  exercise_id?: string | undefined;
  at?: string | undefined;
}
export interface FixSetUndo { kind: "set_fix"; fixEventId: string }

interface WindowSet { set: PerformedSet; name: string; status: string }

const lbs = (w: number) => `${Math.round(w * 10) / 10} lb`;
const describeSet = (s: PerformedSet) => s.durationSec !== undefined ? `${lbs(s.weight)} · ${s.durationSec} s` : `${lbs(s.weight)} × ${s.reps}`;
const kindWord = (s: PerformedSet) => s.setKind === "WARMUP" ? " (warm-up)" : s.setKind === "DROP" ? " (drop)" : s.setKind === "FAILURE" ? " (to failure)" : "";

/** The logged (not skipped) sets of the window's workouts that aren't stopped, in time order. */
export async function windowSets(now = new Date()): Promise<WindowSet[]> {
  const [days, names] = await Promise.all([windowDays(now), getExerciseNames()]);
  const out: WindowSet[] = [];
  for (const day of days) {
    for (const session of await getEffectiveSessionsOnDay(day.id)) {
      if (session.status === "ABANDONED") continue;
      for (const set of await getPerformedSets(session.id)) {
        if (set.skipped) continue;
        out.push({ set, name: set.substitutedName ?? names[set.exerciseId] ?? set.exerciseId, status: session.status });
      }
    }
  }
  return out.sort((a, b) => a.set.recordedAt.localeCompare(b.set.recordedAt));
}

/** day_entries' lines for sets. */
export async function describeRecentSets(now = new Date()): Promise<string[]> {
  return (await windowSets(now)).map(({ set, name }) => `id=${set.id} · SET · ${name} set ${set.setNumber}${kindWord(set)} on ${dayLabel(set.recordedAt)} · ${describeSet(set)}`);
}

const FINISHED = new Set(["COMPLETED", "PARTIAL"]);

/** Fills the card from the record, or says what to tell Delta instead. */
export async function resolveFixSet(p: FixSetProposal, now = new Date()): Promise<FixSetProposal | string> {
  const found = (await windowSets(now)).find((w) => w.set.id === p.set_id);
  if (!found) return "No set with that id in the last 7 lived days. Call day_entries for the ids; say so if it isn't there.";
  const { set, name, status } = found;
  if (set.durationSec !== undefined && p.action !== "remove") return "That's a timed set; fix it on TRAIN's workout record. Say so.";
  const base = { ...p, exercise: name, set_number: set.setNumber, before: { weight: set.weight, reps: set.reps }, session_id: set.sessionId, exercise_id: set.exerciseId, at: set.recordedAt,
    ...(set.repsInReserve !== undefined ? { reps_in_reserve: set.repsInReserve } : {}) };
  if (p.action === "remove") return { ...base, weight: undefined, reps: undefined };
  if (p.action === "add" && !FINISHED.has(status)) return "That workout is still going: he logs the set on TRAIN as usual. Say so.";
  const weight = p.weight ?? (p.action === "correct" ? set.weight : undefined);
  const reps = p.reps ?? (p.action === "correct" ? set.reps : undefined);
  if (weight === undefined || reps === undefined) return "An added set needs its weight and reps. Ask him.";
  if (!Number.isFinite(weight) || weight < 0 || weight > 2000) return "Weight must be 0 to 2000 lb. Ask him for the right one.";
  if (!Number.isInteger(reps) || reps < 1 || reps > 100) return "Reps must be a whole number from 1 to 100. Ask him for the right one.";
  if (p.action === "correct" && weight === set.weight && reps === set.reps) return "Nothing to change: that's what the set says. Say so.";
  if (p.action === "add") {
    const same = (await getPerformedSets(set.sessionId)).filter((s) => s.exerciseId === set.exerciseId);
    return { ...base, weight, reps, exercise_sets: same.length, new_set_number: Math.max(0, ...same.map((s) => s.setNumber)) + 1 };
  }
  return { ...base, weight, reps };
}

/** "Bench Press set 2 on Tue, Nov 24: 185 lb × 5 → 185 lb × 6" */
export function describeFixSet(p: FixSetProposal): string {
  if (!p.before || !p.at || !p.exercise) return "Fix a set";
  const was = `${lbs(p.before.weight)} × ${p.before.reps}`;
  if (p.action === "remove") return `Remove ${p.exercise} set ${p.set_number} on ${dayLabel(p.at)}: ${was}`;
  if (p.action === "add") return `Add ${p.exercise} set ${p.new_set_number ?? ""} on ${dayLabel(p.at)}: ${lbs(p.weight!)} × ${p.reps}`.replace("  ", " ");
  return `${p.exercise} set ${p.set_number} on ${dayLabel(p.at)}: ${was} → ${lbs(p.weight!)} × ${p.reps}`;
}

/** The confirm: the set must still read as the card showed it. */
export async function confirmFixSet(p: FixSetProposal): Promise<FixSetUndo> {
  if (!p.before || !p.session_id || !p.exercise_id) throw new Error("FIX_UNRESOLVED: this card has no record behind it.");
  const sets = await getPerformedSets(p.session_id);
  if (p.action !== "add") {
    const now = sets.find((s) => s.id === p.set_id);
    if (!now || now.weight !== p.before.weight || now.reps !== p.before.reps) throw new Error("CHANGED_SINCE_CARD: that set changed since this card was made; ask again.");
  } else if (p.exercise_sets !== undefined && sets.filter((s) => s.exerciseId === p.exercise_id).length !== p.exercise_sets) {
    // Review of #1128: a second CONFIRM, or a set added on screen since, would add a duplicate.
    throw new Error("CHANGED_SINCE_CARD: that exercise's sets changed since this card was made; ask again.");
  }
  // Review of #1128: his reps-in-reserve stays as recorded; the card changes only the weight and reps he named.
  const rir = p.reps_in_reserve !== undefined ? { repsInReserve: p.reps_in_reserve } : {};
  const result = p.action === "remove" ? await removeSet(p.set_id)
    : p.action === "add" ? await addSetToSession(p.session_id, p.exercise_id, { weight: p.weight!, reps: p.reps! })
    : await correctSet(p.set_id, { weight: p.weight!, reps: p.reps!, ...rir });
  return { kind: "set_fix", fixEventId: result.fixEventId };
}

/** UNDO on the saved card: refused (false) when the set changed since, as TRAIN's own undo refuses. */
export async function undoFixSet(u: FixSetUndo): Promise<boolean> {
  try { await undoSetFix(u.fixEventId); return true; } catch { return false; }
}

