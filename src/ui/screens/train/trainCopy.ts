import type { ExercisePrescription, SessionType, WorkoutSessionStatus, WorkoutTemplateId } from "../../../domain/workout/types";
import { formatHold, WORKOUT_TEMPLATE_ORDER, WORKOUT_TEMPLATES } from "../../../domain/workout/types";
import type { CustomWorkoutTemplate } from "../../../domain/workout/customTemplate";
import type { SessionVariantSuggestion } from "../../../engine/trainSuggestion";
import { doesSessionAdvanceRotation, deriveRecoverySessionStatus } from "../../../engine/trainSuggestion";
import type { ProgressionSuggestion } from "../../../engine/progression";
import type { LastStrengthSessionSummary, RecentStrengthSessionEntry } from "../../../application/trainQueries";
import type { SessionRecordSet, TrainingHistoryEntry } from "../../../application/trainHistoryQueries";
import type { BeyondDay } from "../../../domain/common/types";
import { formatDate } from "../../formatDate";
// GRAYSON-YOUR-NUMBERS-001: RE-ENTRY and DELOAD say his share of the load.
import { readYourNumbers } from "../../../application/yourNumbers";
import { lastMainSleeps } from "../../../domain/yourNumbers";

/**
 * Phase 6 (TRAIN redesign): pure copy/derivation helpers, kept separate
 * from TrainScreen so they're unit tested without a DOM. Nothing here
 * changes the locked A/B/C rotation, STANDARD/REDUCED/RECOVERY
 * semantics, or rotation-advancement rules — every function either
 * calls the real locked engine function directly or only rewords an
 * already-computed result.
 */

function joinWithAnd(items: string[]): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0]!;
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items.at(-1)}`;
}

/**
 * Presentational-only body-area tagging for each exercise, used purely to
 * build a descriptive summary ("chest, legs, and triceps") instead of
 * leading with a bare template letter — not a domain concept, not stored
 * anywhere, easy to adjust independently of the locked exercise
 * prescriptions themselves (domain/workout/types.ts).
 */
const BODY_AREA_BY_EXERCISE: Record<string, string> = {
  "machine-chest-press": "chest",
  "pec-deck": "chest",
  "leg-press": "legs",
  "triceps-pressdown": "triceps",
  "lat-pulldown": "back",
  "seated-cable-row": "back",
  "leg-curl": "legs",
  "preacher-curl": "biceps",
  "machine-shoulder-press": "shoulders",
  "reverse-pec-deck": "back",
};

export interface TemplateSummary {
  bodyAreas: string;
  exerciseNames: string[];
}

export function describeTemplateSummary(exercises: ExercisePrescription[]): TemplateSummary {
  const areas: string[] = [];
  for (const ex of exercises) {
    const area = BODY_AREA_BY_EXERCISE[ex.exerciseId];
    if (area && !areas.includes(area)) areas.push(area);
  }
  return { bodyAreas: joinWithAnd(areas), exerciseNames: exercises.map((ex) => ex.name) };
}

/**
 * Product Experience Sprint, P7 (microcopy sweep): describeVariantSuggestion
 * below explains WHY one variant is suggested; this explains WHAT each of
 * the three options generically means, since only the suggested one gets
 * a sentence otherwise — a first-time look at the STANDARD/REDUCED/
 * RECOVERY chips with no other context is exactly the kind of hesitation
 * point the sprint's outsider test calls out. Shown once, next to the
 * picker, regardless of which is currently suggested.
 */
export const VARIANT_MEANINGS =
  "STANDARD: the full session. REDUCED: the same exercises, fewer sets. RECOVERY: light movement only, tracked by duration.";

/** Item 2: plain-language explanation for the suggested variant, same spirit as TODAY's capacity sentence. */
export function describeVariantSuggestion(suggestion: SessionVariantSuggestion): string {
  if (suggestion.noCheckIn) {
    return "No check-in yet. STANDARD is the default, not a suggestion.";
  }
  if (suggestion.variant === "RESET") {
    return "Capacity is RED, so training itself isn't suggested right now — RESET on TODAY comes first.";
  }
  if (suggestion.variant === "REDUCED" && suggestion.shortSleep) {
    return `Capacity is GREEN, but ${lastMainSleeps(readYourNumbers().shortSleepNights).replace(/^Your/, "your")} below your usual range, so a REDUCED session is suggested — the same exercises, fewer sets. STANDARD is still yours to choose.`;
  }
  if (suggestion.variant === "REDUCED") {
    return "Capacity is YELLOW, so a REDUCED session is suggested — the same exercises, fewer sets.";
  }
  return "Capacity is GREEN, so a full STANDARD session is suggested.";
}

/** Item 2: plain-language explanation for the suggested A/B/C template, without presuming false history. */
export function describeTemplateSuggestion(
  suggestedTemplate: WorkoutTemplateId,
  lastAdvancingTemplate: WorkoutTemplateId | null,
): string {
  const order = WORKOUT_TEMPLATE_ORDER.join(" → ");
  if (!lastAdvancingTemplate) {
    return `${suggestedTemplate} is first in your ${order} rotation — nothing has completed yet.`;
  }
  return `${suggestedTemplate} is next in your ${order} rotation, after ${lastAdvancingTemplate}.`;
}

/** Item 6: neutral label for the stop/abandon action — "couldn't start" when nothing was logged, "stop workout" once something was. */
export function describeStopAction(hasLoggedAnySet: boolean): string {
  return hasLoggedAnySet ? "STOP WORKOUT" : "COULDN'T START";
}

export function describeStopConfirm(loggedSetCount: number): string {
  return `${loggedSetCount} logged ${loggedSetCount === 1 ? "set won't" : "sets won't"} count as a completed workout. Stop anyway?`;
}

/**
 * Item 6: whether saving as PARTIAL will advance the rotation, using the
 * real locked rule (doesSessionAdvanceRotation) — never reimplemented,
 * only reworded. STANDARD PARTIAL never advances; REDUCED PARTIAL always
 * does.
 */
export function describePartialAdvancement(sessionType: SessionType): string {
  const advances = doesSessionAdvanceRotation(sessionType, "PARTIAL" as WorkoutSessionStatus);
  if (advances) {
    return "PARTIAL finishes early, and you still move on to the next workout, same as COMPLETE.";
  }
  return "PARTIAL finishes early, and you stay on this workout next time.";
}

/**
 * Product Experience Sprint, P4 (workout completion state): the past-tense
 * sibling of describePartialAdvancement, for restating in the completion
 * summary what actually just happened rather than what would happen —
 * same real locked rule (doesSessionAdvanceRotation), only reworded.
 */
export function describePartialAdvancementResult(sessionType: SessionType): string {
  const advances = doesSessionAdvanceRotation(sessionType, "PARTIAL" as WorkoutSessionStatus);
  if (advances) {
    return "Saved as partial, and you still move on to the next workout.";
  }
  return "Saved as partial, so this workout comes up again next time.";
}

/**
 * CLEANUP-003 (walk-through finding 6): the progression engine's fixed
 * reasons (src/engine/progression.ts) in the words TRAIN shows. A display
 * map only, like capacityCopy.ts; an unknown reason shows as written.
 */
const PLAIN_ADVICE_REASONS: Record<string, string> = {
  "No prior performance recorded for this exercise in this context yet.":
    "First time doing this one here, so there's nothing to compare yet.",
  "Incomplete evidence last time (fewer sets performed than prescribed, or one was skipped).":
    "Last time a set was skipped or short, so keep the same weight.",
  "Mixed weights across sets last time — not clean evidence either way.":
    "Last time the weight changed between sets, so keep it the same.",
};

/** ADVISORY-002: the same display map, for TODAY's ADVISORY WHY lines. */
export function describePlainAdviceReason(reason: string): string {
  return PLAIN_ADVICE_REASONS[reason] ?? reason;
}

/**
 * Product Experience Sprint, P4 (workout completion state): a short label
 * for evaluateProgression's recommendation, used only to say which way an
 * advisory changed ("hold -> increase") in the completion summary — never
 * a replacement for describeProgressionAdvisory's full sentence, which
 * remains the only advisory text shown during an active workout.
 */
export function describeRecommendationLabel(recommendation: ProgressionSuggestion["recommendation"]): string {
  switch (recommendation) {
    case "INCREASE":
      return "add weight";
    case "HOLD":
      return "same weight";
    case "REDUCE":
      return "lower the weight";
    case "NO_HISTORY":
      // CLEANUP-003 (walk-through finding 5): plain words.
      return "first time";
    case "RE_ENTRY":
      return "ease back in";
    case "DELOAD":
      return "one lighter session";
  }
}

/** Drop 1.6a: LOG with no reps entered asks instead of saving an empty set. */
export const TRAIN_REPS_REQUIRED = "Enter your reps first — or SKIP if you didn't do this set.";

/** Item 7: live preview of how the entered RECOVERY duration will be recorded, using the real locked thresholds. */
export function describeRecoveryPreview(durationMinutes: number): string {
  const status = deriveRecoverySessionStatus(durationMinutes);
  if (status === "COMPLETED") return `At ${durationMinutes} min, this will save as COMPLETED.`;
  if (status === "PARTIAL") return `At ${durationMinutes} min, this will save as PARTIAL.`;
  return "At 0 min, this will save as stopped early (no movement) — recorded as ABANDONED.";
}

/**
 * Priority 1 (prominent advisory signal): plain-language rendering of
 * evaluateProgression's real recommendation — never reimplements the
 * advisory logic (engine/progression.ts stays the sole source of truth),
 * only rewords its already-computed output so it can lead the exercise
 * block instead of hiding behind a disclosure. null for NO_HISTORY,
 * matching the existing "nothing to advise on yet" distinction from HOLD.
 */
export function describeProgressionAdvisory(suggestion: ProgressionSuggestion): string | null {
  if (suggestion.recommendation === "NO_HISTORY") return null;
  // GRAYSON-SET-TYPES-001: a timed exercise's suggestion is a time, not a weight.
  if (suggestion.lastTargetSec !== undefined) {
    return suggestion.suggestedTargetSec !== undefined
      ? `Last time every set held ${formatHold(suggestion.lastTargetSec)} — suggests ${formatHold(suggestion.suggestedTargetSec)} next.`
      : `Suggests holding ${formatHold(suggestion.lastTargetSec)} again.`;
  }
  if (
    suggestion.recommendation === "RE_ENTRY" &&
    suggestion.suggestedNextWeight !== undefined &&
    suggestion.lastWeight !== undefined &&
    suggestion.daysSinceLastPerformed !== undefined
  ) {
    return `${suggestion.daysSinceLastPerformed} days since you last did this — suggests easing back in at ${suggestion.suggestedNextWeight}lb (about ${readYourNumbers().reEntryPercent}% of ${suggestion.lastWeight}lb).`;
  }
  if (suggestion.recommendation === "DELOAD" && suggestion.suggestedNextWeight !== undefined && suggestion.lastWeight !== undefined) {
    return `No new record in your last ${suggestion.stallTopWeights?.length ?? 4} sessions — suggests one lighter session at ${suggestion.suggestedNextWeight}lb (about ${readYourNumbers().deloadPercent}% of ${suggestion.lastWeight}lb), then building back.`;
  }
  // GRAYSON-PROGRESSION-RULE-001: advice his own rule shaped says so; without a rule these lines are unchanged.
  const yours = suggestion.ownRule ? " (your rule)" : "";
  if (suggestion.recommendation === "INCREASE" && suggestion.suggestedNextWeight !== undefined) {
    return suggestion.ownRule?.twoInARow
      ? `Two sessions in a row at the top of the rep range — suggests increasing to ${suggestion.suggestedNextWeight}lb${yours}.`
      : `Last time hit the top of the rep range — suggests increasing to ${suggestion.suggestedNextWeight}lb${yours}.`;
  }
  if (suggestion.recommendation === "REDUCE" && suggestion.suggestedNextWeight !== undefined) {
    return `Last time was below the rep-range minimum — suggests reducing to ${suggestion.suggestedNextWeight}lb${yours}.`;
  }
  if (suggestion.recommendation === "HOLD" && suggestion.lastWeight !== undefined && suggestion.ownRule?.waitingStepLbs !== undefined) {
    return `Every set hit the top at ${suggestion.lastWeight}lb. One more session at the top, then up ${suggestion.ownRule.waitingStepLbs}lb (your rule).`;
  }
  if (suggestion.recommendation === "HOLD" && suggestion.lastWeight !== undefined) {
    return `Suggests holding at ${suggestion.lastWeight}lb.`;
  }
  // HOLD from incomplete evidence or mixed weights carries no single
  // lastWeight/suggestedNextWeight to name, so it explains itself instead.
  // CLEANUP-003 (walk-through finding 6): the engine's reason, in plain words.
  return describePlainAdviceReason(suggestion.reason);
}

/**
 * TRAIN-003 (Performance Brief): the honest, human-facing sentence for
 * getLastStrengthSession's result. null (no eligible session yet) is a
 * calm, expected state — never phrased as if something's missing or
 * wrong, matching the same "no false completeness/negative framing" rule
 * PROGRESSION's copy below follows.
 */
export function describeLastStrengthSession(summary: LastStrengthSessionSummary | null): string {
  if (!summary) return "Training history will appear here once you complete or partially complete a strength session.";
  const variant = summary.sessionType === "REDUCED" ? " (REDUCED)" : "";
  const statusWord = summary.status === "COMPLETED" ? "Completed" : "Partial";
  const sets = `${summary.workingSetCount} working ${summary.workingSetCount === 1 ? "set" : "sets"}`;
  const duration = summary.durationMinutes !== null ? `${summary.durationMinutes} min` : "time not recorded";
  return `${summary.templateId ? `Template ${summary.templateId}` : ONE_OFF_LABEL}${variant} — ${statusWord} · ${sets} · ${duration}`;
}

/**
 * VISUAL-FOUNDATION-002: LAST SESSION's line under its working-set numeral: the template (your name for a custom one),
 * REDUCED when it was, the real status, the duration when known and the date. The count is the numeral, not repeated.
 */
export function describeLastSessionLine(summary: LastStrengthSessionSummary, customTemplates: readonly CustomWorkoutTemplate[]): string {
  const name = WORKOUT_TEMPLATES[summary.templateId] ? `Template ${summary.templateId}` : trainTemplateLabel(summary.templateId, customTemplates);
  const parts = [`${name}${summary.sessionType === "REDUCED" ? " · REDUCED" : ""}`, summary.status === "COMPLETED" ? "Completed" : "Partial"];
  parts.push(summary.durationMinutes !== null ? `${summary.durationMinutes} min` : "time not recorded");
  if (summary.startedAt) parts.push(new Date(summary.startedAt).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }));
  return parts.join(" · ");
}

/** TRAIN-003: the real WorkoutSessionStatus word, never softened or reworded to look like a different outcome. */
export function describeSessionStatusLabel(status: "COMPLETED" | "PARTIAL" | "ABANDONED"): string {
  switch (status) {
    case "COMPLETED":
      return "Completed";
    case "PARTIAL":
      return "Partial";
    case "ABANDONED":
      return "Abandoned";
  }
}

/** TRAIN-003: one compact line per getRecentStrengthSessions entry — template, variant (only when REDUCED), and real status. */
export function describeRecentStrengthEntry(entry: RecentStrengthSessionEntry): string {
  const variant = entry.sessionType === "REDUCED" ? " REDUCED" : "";
  return `${entry.templateId ? `Template ${entry.templateId}` : ONE_OFF_LABEL}${variant} — ${describeSessionStatusLabel(entry.status)}`;
}

/** TRAIN-003: calm empty-history copy for RECENT, distinct from LAST's own empty copy so neither reads as an error. */
export const RECENT_STRENGTH_EMPTY = "Recent training will appear here as sessions are recorded.";

export interface ProgressionSummaryCounts {
  increase: number;
  hold: number;
  reduce: number;
  /** RE-ENTRY (2026-10-03): back after 14+ days. */
  reEntry: number;
  /** DELOAD (4.0-b): a steady stall. */
  deload: number;
  noHistory: number;
  total: number;
}

/**
 * TRAIN-003 (Performance Brief): pure aggregation over
 * getCurrentProgressionSuggestions()'s already-fetched result — counts
 * only, no new progression logic (engine/progression.ts remains the sole
 * source of the recommendation itself).
 */
export function summarizeProgressionSuggestions(
  suggestions: { suggestion: ProgressionSuggestion }[],
): ProgressionSummaryCounts {
  const counts: ProgressionSummaryCounts = { increase: 0, hold: 0, reduce: 0, reEntry: 0, deload: 0, noHistory: 0, total: suggestions.length };
  for (const { suggestion } of suggestions) {
    if (suggestion.recommendation === "INCREASE") counts.increase++;
    else if (suggestion.recommendation === "HOLD") counts.hold++;
    else if (suggestion.recommendation === "REDUCE") counts.reduce++;
    else if (suggestion.recommendation === "RE_ENTRY") counts.reEntry++;
    else if (suggestion.recommendation === "DELOAD") counts.deload++;
    else counts.noHistory++;
  }
  return counts;
}

/**
 * TRAIN-003: NO_HISTORY must never read as a negative/failure state — an
 * exercise with no history yet is an expected, calm fact (nothing has
 * been logged for it in this context), not a gap or a problem. When
 * every exercise is NO_HISTORY (a fresh install, or a rotation context
 * never yet trained), the whole sentence stays purely informational.
 */
export function describeProgressionSummary(counts: ProgressionSummaryCounts): string {
  if (counts.total === 0) return "No exercises tracked yet.";
  if (counts.noHistory === counts.total) {
    return "No exercise history yet — advisories will appear once you log sets.";
  }
  const parts: string[] = [];
  if (counts.increase > 0) parts.push(`${counts.increase} ready to increase`);
  if (counts.hold > 0) parts.push(`${counts.hold} holding steady`);
  if (counts.reduce > 0) parts.push(`${counts.reduce} suggest reducing`);
  if (counts.reEntry > 0) parts.push(`${counts.reEntry} easing back in`);
  if (counts.deload > 0) parts.push(`${counts.deload} due a lighter session`);
  if (counts.noHistory > 0) parts.push(`${counts.noHistory} without history yet`);
  return `${joinWithAnd(parts)}.`;
}

/** GRAYSON-ONE-OFF-001: an empty workout with no routine, wherever a session's template is named. */
export const ONE_OFF_LABEL = "Workout (one-off)";

/**
 * Bare id for a built-in template ("A"/"B"/"C"); the template's own name for
 * a custom one. Shared by TRAIN and TODAY's Shift Clock workout rows (Drop 2).
 */
export function templateLabel(templateId: WorkoutTemplateId, customTemplates: readonly CustomWorkoutTemplate[]): string {
  if (!templateId) return ONE_OFF_LABEL;
  if (WORKOUT_TEMPLATES[templateId]) return templateId;
  return customTemplates.find((t) => t.id === templateId)?.name ?? templateId;
}

/**
 * GRAYSON-TRAIN-LAYOUT-002 add-on (Gavin, 2026-11-30): his three home routines read "HOME A", "HOME B" and "HOME C"
 * wherever TRAIN names them. Display only: the saved names stay "Grayson HOME A/B/C" and nothing stored changes. Only
 * those exact saved names are shortened, so a routine he renames himself shows as he typed it.
 */
export function trainRoutineName(name: string): string {
  return /^Grayson (HOME [ABC])$/.exec(name)?.[1] ?? name;
}

/** templateLabel for TRAIN's own screens: the same label, with the home routines shown as HOME A/B/C. */
export function trainTemplateLabel(templateId: WorkoutTemplateId, customTemplates: readonly CustomWorkoutTemplate[]): string {
  return trainRoutineName(templateLabel(templateId, customTemplates));
}

/** ULTIMATE-FOUNDATION-002: "Template A · REDUCED" — the variant only when REDUCED, as RECENT words it. */
export function describeHistoryTitle(entry: Pick<TrainingHistoryEntry, "templateId" | "sessionType" | "programmeForm">, customTemplates: readonly CustomWorkoutTemplate[]): string {
  const label = trainTemplateLabel(entry.templateId, customTemplates);
  // A linked form is named once: "Bench A · SHORT", never "Bench A · SHORT · SHORT".
  return `WORKOUT ${label}${entry.programmeForm ? (label.toUpperCase().includes(entry.programmeForm) ? "" : ` · ${entry.programmeForm}`) : entry.sessionType === "REDUCED" ? " · REDUCED" : ""}`;
}

/** ULTIMATE-FOUNDATION-002: one history row's facts — real status, then only what was recorded. */
export function describeHistoryFacts(entry: TrainingHistoryEntry): string {
  const parts = [describeSessionStatusLabel(entry.status)];
  const minutes = entry.displayDurationMinutes === undefined ? entry.durationMinutes : entry.displayDurationMinutes;
  parts.push(minutes !== null ? `${minutes} min` : "time not recorded");
  parts.push(`${entry.workingSetCount} working ${entry.workingSetCount === 1 ? "set" : "sets"}`);
  if (entry.volumeLbs > 0) parts.push(`total lifted ${entry.volumeLbs.toLocaleString("en-US")} lb`);
  if (entry.recordCount > 0) parts.push(`${entry.recordCount} ${entry.recordCount === 1 ? "record" : "records"}`);
  // GRAYSON-OLD-RECORDS-001 L9b: its time or day was changed. GRAYSON-EDITED-MARK-001: one word for every fixed value;
  // the workout's record says what changed, with PUT IT BACK.
  if (entry.moved) parts.push("edited");
  // GRAYSON-OLD-RECORDS-001 L9c.
  if (entry.loggedLater) parts.push("logged later");
  return parts.join(" · ");
}

/** ULTIMATE-FOUNDATION-002: a session-record set line. */
export function describeRecordedSet(set: SessionRecordSet): string {
  if (set.skipped) return `Set ${set.setNumber} · skipped`;
  // GRAYSON-SET-TYPES-001: a timed set reads as its hold ("0:45", with any added weight).
  const done = set.durationSec !== undefined
    ? `Set ${set.setNumber} · ${set.weight > 0 ? `${set.weight} lb · ` : ""}held ${formatHold(set.durationSec)}`
    : `Set ${set.setNumber} · ${set.weight} lb × ${set.reps}`;
  return set.substitutedName ? `${done} · as ${set.substitutedName}` : done;
}

export const TRAINING_HISTORY_EMPTY = "Finished and stopped strength sessions will appear here.";

// GRAYSON-TRAIN-EDIT-001 (Gavin, 2026-11-24): set fix copy.
/** "145 lb × 12", "warm-up 95 lb × 10", "skipped", plus reps left when recorded. */
export function describeSetValues(v: { weight: number; reps: number; skipped: boolean; setKind?: string | undefined; repsInReserve?: number | undefined; durationSec?: number | undefined }): string {
  if (v.skipped) return "skipped";
  // GRAYSON-SET-TYPES-001: the kind in words, and a timed set as its hold.
  const kind = ({ WARMUP: "warm-up ", DROP: "drop ", FAILURE: "to failure: " } as Record<string, string>)[v.setKind ?? ""] ?? "";
  const base = `${kind}${v.durationSec !== undefined ? `${v.weight > 0 ? `${v.weight} lb, ` : ""}held ${formatHold(v.durationSec)}` : `${v.weight} lb × ${v.reps}`}`;
  if (v.setKind === "FAILURE") return base;
  return v.repsInReserve !== undefined ? `${base}, ${v.repsInReserve} reps left` : base;
}

/** One line of a set's "edited" detail: what it was and what it became. */
export function describeSetFix(f: { kind: "CORRECTED" | "REMOVED" | "ADDED"; before?: Parameters<typeof describeSetValues>[0]; after?: Parameters<typeof describeSetValues>[0] }): string {
  if (f.kind === "ADDED") return "Added after the workout";
  if (f.kind === "REMOVED") return "Removed";
  return f.before && f.after ? `Was ${describeSetValues(f.before)}, now ${describeSetValues(f.after)}` : "Corrected";
}
// ---------------------------------------------------------------------------------------------------------------
// GRAYSON-TRAIN-RUN-001 (Gavin, 2026-11-24): running copy. "run" only in words he reads; identifiers say "running".

/** "28 min 30 s", "25 min", "45 s". */
export function describeRunningLength(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const min = Math.floor(s / 60);
  const sec = s % 60;
  if (min === 0) return `${sec} s`;
  return sec === 0 ? `${min} min` : `${min} min ${sec} s`;
}

/** A countdown: "4:05", "0:09", "1:02:00". */
export function formatRunningClock(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** TDP-2: what sits beside a day's lift, and the day in a few words ("Workout A + run", "Run", "Rest"). */
export function describeWeekDay(lift: string, beside: string | null): string {
  if (!beside) return trainRoutineName(lift);
  return lift === "Rest" ? beside : `${trainRoutineName(lift)} + ${lowerFirst(beside)}`;
}
export const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
/** TDP-3: this week's cardio in one line. A count and a time, never a target. */
export const describeCardioWeek = (week: { sessions: number; seconds: number }) =>
  `Cardio: ${week.sessions} ${week.sessions === 1 ? "session" : "sessions"} · ${Math.round(week.seconds / 60)} min`;
export const BACK_TO_BACK_LINE = "Legs and intervals back to back. Keep it, or move the run?";

export const describeRunningPosition = (p: { week: number; run: number }) => `Week ${p.week}, run ${p.run}`;

export const RUNNING_SEGMENT_LABEL = { WARMUP: "WARM-UP WALK", RUN: "RUN", WALK: "WALK", COOLDOWN: "COOL-DOWN WALK" } as const;
/** TDP-1: phase two's words for a run part, by how it should feel. */
export const RUNNING_EFFORT_LABEL = { EASY: "EASY JOG", STEADY: "STEADY RUN", FAST: "FAST", TIMED: "1.5 MILES" } as const;
export const RUNNING_EFFORT_NAME = { EASY: "Run, easy", STEADY: "Run, steady", FAST: "Run, fast", TIMED: "1.5 miles, timed" } as const;
export const RUNNING_KIND_NAME = { WARMUP: "Warm-up walk", RUN: "Run", WALK: "Walk", COOLDOWN: "Cool-down walk" } as const;

const ORDINAL = ["", "a first", "a second", "a third", "a fourth", "a fifth"];
/** "2 of 2 done · a third is optional". Information only: never "missed" or behind. */
export function describeRunningWeek(week: { done: number; expected: number; showOptional: boolean }): string {
  const base = `${week.done} of ${week.expected} done this week`;
  return week.showOptional ? `${base} · ${ORDINAL[week.expected + 1] ?? "one more"} is optional` : base;
}

export const RUNNING_SCREEN_ON = "Keep the screen on, or turn on VOICE CUES to hear them with the phone locked.";

// GRAYSON-TRAIN-RUN-CUES-001: VOICE CUES and CUE WORDS.
export const RUN_CUE_LOCKED = "You can lock the phone: Health Bridge speaks and buzzes the cues.";
export const RUN_CUE_SWITCH = "Voice and buzz with the phone locked (Health Bridge)";
export const RUN_CUE_INSTALL = "Install the newest Health Bridge to hear cues with the phone locked.";
export const RUN_CUE_BRIDGE_MISSING = "Health Bridge didn't answer, so cues stay on this screen. Install the newest Health Bridge to hear them with the phone locked.";
export const RUN_CUE_NOT_ANDROID = "Health Bridge runs on Android phones, so cues stay on this screen.";
export const RUN_CUE_TOO_LARGE = "This run has too many cues to hand to Health Bridge, so cues stay on this screen.";
export const RUN_CUE_PLACEHOLDERS = "Write each cue your way. {minutes} and {seconds} stand for its length: 1 and 30 for a 90-second walk. A blank line uses the default.";
export const RUN_CUE_VOICE_SETTINGS = "Voice and speed follow your phone's text-to-speech settings.";
export const RUN_CUE_NAME = { WARMUP: "Warm-up walk", RUN: "Run", WALK: "Walk", HALFWAY: "Halfway", COOLDOWN: "Cool-down walk", FINISH: "Finish" } as const;
export const RUNNING_FIRST_TIME = "Every run starts and ends with a 5-minute walk. Repeat any run or week whenever you like, and aim for a rest day between runs.";
export const RUNNING_FOUNDATION_DONE = "Foundation done: 30 minutes running. The 1.5-mile phase comes next.";
export const RUNNING_PHASE_TWO_DONE = "Phase two done: 8 weeks toward your 1.5 miles. Run any week again from the plan.";
export const RUNNING_PHASE_TWO_OFFER = "Phase two is 8 weeks toward your 1.5 miles: an easy run, a fast-and-easy run and an optional steady one, with a timed 1.5 miles at the end.";
export const RUNNING_PHASE_TWO_WEEKS = "One easy run, one with fast parts, and a steady one that's optional at 2 runs a week. Weeks 13 and 17 are lighter.";
export const runningDoneLine = (phase: "FOUNDATION" | "SPECIFIC") => (phase === "SPECIFIC" ? RUNNING_PHASE_TWO_DONE : RUNNING_FOUNDATION_DONE);
export const RUNNING_TIMED_HOW = "About 6 laps of a 400 m track, or watch the distance on your Garmin. Tap when you've covered it.";
export const RUNNING_TIMED_WAIT = "The button works from 5 minutes in.";
export const RUNNING_TIMED_COOL = "Walk for 5 minutes to cool down.";
export const RUNNING_PAIN_LINE = "The run is stopped. No diagnosis here: if pain is sharp, or doesn't ease with rest, get it checked before running again.";
export const CARDIO_PAIN_LINE = "The session is stopped. No diagnosis here: if pain is sharp, or doesn't ease with rest, get it checked before training again.";
export const RUNNING_LIFT_ACTIVE = "Finish or stop your workout before starting a run.";
export const RUNNING_HISTORY_EMPTY = "Runs you start will appear here.";

export const RUNNING_STATUS_LABEL = { ACTIVE: "In progress", COMPLETED: "Completed", PARTIAL: "Partial", ABANDONED: "Stopped" } as const;

/** GRAYSON-SET-TYPES-001: each set kind in words, and what it does to his numbers (said where he picks it). */
export const SET_KIND_LABEL: Record<import("../../../domain/workout/types").SetKind, string> = {
  WORKING: "Working", WARMUP: "Warm-up", DROP: "Drop", FAILURE: "Failure",
};
export const SET_KIND_EFFECT: Record<import("../../../domain/workout/types").SetKind, string> = {
  WORKING: "Counts toward your best and your next weight.",
  WARMUP: "Preparation only. Your next working set stays open.",
  DROP: "Drop sets count in total lifted, not toward your best or your next weight.",
  FAILURE: "A working set to failure: 0 reps left. Counts like any working set.",
};
/** How a logged set's kind reads in history, export and Delta: "drop", "to failure", "warm-up"; nothing for working. */
export function describeSetKind(kind: string | undefined): string {
  return kind === "DROP" ? "drop" : kind === "FAILURE" ? "to failure" : kind === "WARMUP" ? "warm-up" : "";
}

/** The lived day as he knows it: "work night Tue, Nov 17", "day off Sat, Nov 21", or just "Wed, Nov 18". */
export function describeLivedDay(day: Pick<BeyondDay, "startedAt" | "workContext">): string {
  const date = formatDate(day.startedAt, "en-US", { weekday: "short", month: "short", day: "numeric" });
  return `${day.workContext === "WORK" ? "work night " : day.workContext === "OFF" ? "day off " : ""}${date}`;
}

const clock24 = (iso: string) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

/**
 * When a workout in History happened (Gavin, 2026-12-13, "Go with that": label by his night, with the clock time
 * beside it). His days run 1800 to 0600, so a 0130 workout belongs to the night it was part of, not the next calendar
 * day: "Work night Sun, Dec 13 · 02:10", "Day off Sat, Dec 12 · 01:30". The lived day comes from the workout's own day
 * (after any EDIT WORKOUT move). With no day to read, the calendar date. The year shows only when it isn't this year.
 */
export function describeWorkoutWhen(workout: { startedAt: string; livedDay?: Pick<BeyondDay, "startedAt" | "workContext"> }, now: Date = new Date()): string {
  const dayStart = workout.livedDay?.startedAt ?? workout.startedAt;
  const label = workout.livedDay ? describeLivedDay(workout.livedDay) : formatDate(dayStart, "en-US", { weekday: "short", month: "short", day: "numeric" });
  const year = new Date(dayStart).getFullYear();
  const withYear = Number.isNaN(year) || year === now.getFullYear() ? label : `${label}, ${year}`;
  return `${withYear.charAt(0).toUpperCase()}${withYear.slice(1)} · ${clock24(workout.startedAt)}`;
}

// GRAYSON-REST-ALERT-001: REST ALERT, under the rest ring.
// Dry-run sweep (Dec 25): this switch is the phone-locked alert; the rest ring's own "Buzz on this screen" is the other.
export const REST_ALERT_SWITCH = "Buzz and speak with the phone locked (Health Bridge)";
export const REST_ALERT_INSTALL = "Install the newest Health Bridge to feel and hear rest's end with the phone locked.";
export const REST_ALERT_BRIDGE_MISSING = "Health Bridge didn't answer, so rest ends on this screen only. Install the newest Health Bridge for the alert with the phone locked.";
export const REST_ALERT_NOT_ANDROID = "Health Bridge runs on Android phones, so rest ends on this screen only.";
export const REST_ALERT_LOCK_SCREEN_DONE = "Rests started from the lock screen show their end time but don't alert.";
export const REST_ALERT_VOICE = { FULL: "Rest's up, and the next set", SHORT: "\"Rest's up\" only", NONE: "Buzz only" } as const;
export const REST_ALERT_EXAMPLE = "\"Rest's up. Bench press, set 3 of 4, 185 for 8.\"";
