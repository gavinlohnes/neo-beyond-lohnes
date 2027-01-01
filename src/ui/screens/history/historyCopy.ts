import { PREPARATION_LABELS, type PreparationValue } from "../../../domain/preparation";
import { formatStandardValue, isStandardTestKind, STANDARD_TEST } from "../../../domain/workout/standardTests";
import type { CheckInCorrectedPayload, DomainEvent, StateCheckIn, UrgeTrigger } from "../../../domain/common/types";
import { URGE_TRIGGER_LABELS } from "../body/quitCopy";
import { formatDuration } from "../body/bodyScreenCopy";
import { formatDate } from "../../formatDate";
import { clock24 } from "../../../domain/time/clock24";
import { drinkDetailsOf, drinkLine } from "../../../domain/body/drinks";
import { entrySourceLabel } from "../../../application/mealSourceCopy";
import { MEAL_SOURCES, type MealSource } from "../../../domain/common/types";
const isMealSource = (v: unknown): v is MealSource => typeof v === "string" && (MEAL_SOURCES as readonly string[]).includes(v);

/** Drop 1.6a: plain names for recommendation kinds — the same titles TODAY shows. */
const RECOMMENDATION_KIND_LABELS: Record<string, string> = {
  STABILIZE: "Stabilize first",
  POST_SHIFT_TRANSITION: "Shift down after work",
  RECOVER: "Protect recovery",
  EXECUTE_PLANNED_WORK: "Proceed with planned work",
  OBLIGATION_DUE: "A commitment was due",
  NO_ACTION_REQUIRED: "No action required",
};

function kindLabel(kind: unknown): string {
  return RECOMMENDATION_KIND_LABELS[String(kind)] ?? String(kind);
}

/** "In progress · work day" — a history day's status and work context, in words. */
export function describeHistoryDayMeta(status: string, workContext: string, eventCount: number): string {
  const state = status === "ACTIVE" ? "In progress" : "Ended";
  const work = workContext === "WORK" ? "work day" : workContext === "OFF" ? "day off" : "work not set";
  return `${state} · ${work} · ${eventCount} ${eventCount === 1 ? "event" : "events"}`;
}

/** GRAYSON-FIX-UNDO-001: the log a put-back names, by the removal it takes back. */
const PUT_BACK_NAMES: Record<string, string> = {
  MEAL_LOG_VOIDED: "Meal", PROTEIN_LOG_VOIDED: "Protein", WATER_LOG_VOIDED: "Water",
  SLEEP_LOG_VOIDED: "Sleep", BODYWEIGHT_LOG_VOIDED: "Bodyweight", MEASUREMENT_LOG_VOIDED: "Measurement",
  STANDARD_TEST_VOIDED: "Standards test", CLEAN_DAY_VOIDED: "Clean day",
  DRINK_LOG_VOIDED: "Drink",
};

/**
 * Priority 1 (HISTORY screen): one-line, human-readable summary per
 * event type — purely presentational, reads the exact payload shapes
 * already confirmed in domain/common/types.ts. Never interprets or
 * changes anything; falls back to the raw type name for anything
 * unmapped so a future event type shows up as unpolished text rather
 * than silently vanishing from history.
 */
export function describeEvent(event: DomainEvent, exerciseNames: Record<string, string> = {}): string {
  const exercise = (id: unknown) => exerciseNames[String(id)] ?? String(id);
  const p = event.payload as Record<string, unknown>;
  switch (event.type) {
    case "DAY_STARTED":
      return "Day started.";
    case "DAY_ENDED":
      // DAY-ROLLOVER-001: inverted from a two-way ternary keyed on the one
      // prior auto-close reason, so a new auto-close reason (this Drop
      // added AUTO_CLOSED_DAY_ROLLOVER) is classified correctly without
      // needing another branch here every time one is added.
      return `Day ended (${p.reason === "EXPLICIT_END_DAY" ? "explicit" : "auto-closed"}).`;
    case "SLEEP_LOGGED":
      return `Sleep logged: ${formatDuration(Number(p.durationMinutes))} (${p.kind === "SUPPLEMENTAL" ? "nap" : "main sleep"}${
        p.draft === "CONFIRMED" ? ", BEYOND's draft as proposed" : p.draft === "ADJUSTED" ? ", BEYOND's draft, adjusted" : (p.source as { kind?: string } | undefined)?.kind === "GARMIN" ? ", from Garmin" : ""
      }).`;
    case "SLEEP_LOG_CORRECTED":
      return `Sleep corrected to ${formatDuration(Number(p.durationMinutes))}.`;
    case "BODYWEIGHT_EXCLUDED_SET":
      return p?.excluded === true ? "Weigh-in marked as not counting." : "Weigh-in counts again.";
    case "BODYWEIGHT_LOGGED":
      return `Bodyweight logged: ${p.weightLbs} lbs.`;
    case "BODYWEIGHT_LOG_CORRECTED":
      return `Bodyweight corrected to ${p.weightLbs} lbs.`;
    case "PROTEIN_LOGGED":
      return `Protein logged: ${p.grams} g.`;
    case "PROTEIN_LOG_CORRECTED":
      return `Protein corrected to ${p.grams} g.`;
    case "WATER_LOGGED":
      return `Water logged: ${p.amountOz} oz.`;
    case "WATER_LOG_CORRECTED":
      return `Water corrected to ${p.amountOz} oz.`;
    case "MEAL_LOGGED": {
      // GRAYSON-MEAL-LOOKUP-001 default 7: where its numbers came from, when recorded.
      const from = entrySourceLabel(isMealSource(p.source) ? p.source : undefined);
      return `Meal logged: ${p.name} (${p.calories} kcal, ${p.proteinG} g protein)${from ? ` · ${from}` : ""}.`;
    }
    case "MEAL_LOG_CORRECTED":
      // Default 12: a correction may rename it.
      return typeof p.name === "string" && p.name ? `Meal renamed to “${p.name}” · ${p.calories} kcal, ${p.proteinG} g protein.` : `Meal corrected to ${p.calories} kcal, ${p.proteinG} g protein.`;
    case "MEAL_LOG_VOIDED":
      return "Meal log deleted.";
    case "PROTEIN_LOG_VOIDED":
      return "Protein log deleted.";
    case "WATER_LOG_VOIDED":
      return "Water log undone.";
    case "SLEEP_LOG_VOIDED":
      return "Sleep log undone.";
    case "BODYWEIGHT_LOG_VOIDED":
      return "Bodyweight log undone.";
    // GRAYSON-TRAIN-STANDARDS-001: a standards test result, and its removal (a fix is a removal plus a new result).
    case "STANDARD_TEST_RECORDED":
      return isStandardTestKind(p.test)
        ? `${STANDARD_TEST[p.test].name} ${p.correctsEventId ? "fixed to" : "test:"} ${formatStandardValue(p.test, Number(p.value))}.`
        : "Standards test recorded.";
    case "STANDARD_TEST_VOIDED":
      return "Standards test result removed.";
    // GRAYSON-HABIT-EDIT-001 (L16a).
    case "CLEAN_DAY_VOIDED":
      return "Clean day removed.";
    // GRAYSON-DAILY-CHECKS-001 (L16c).
    case "DRINK_LOGGED":
      return drinkLine(drinkDetailsOf(event.payload));
    case "DRINK_LOG_VOIDED":
      return "Drink record removed.";
    // GRAYSON-CAFFEINE-LOG-001: log only.
    case "CAFFEINE_LOGGED": {
      const drink = (event.payload as { drink?: unknown } | null)?.drink;
      return `Caffeine: ${typeof drink === "string" && drink.trim() ? drink.trim() : "a drink"}.`;
    }
    case "CAFFEINE_LOG_VOIDED":
      return "Caffeine drink removed.";
    case "CAFFEINE_PUT_BACK":
      return "Caffeine drink put back.";
    case "CAFFEINE_RETIMED":
      return `Caffeine drink moved to ${new Date(String(p.occurredAt)).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}.`;
    // GRAYSON-SHOT-LOG-001 L15a: the shot log's events, named plainly (they belong to no lived day's list today).
    case "SHOT_LOGGED":
      return "Shot logged.";
    case "SHOT_LOG_CORRECTED":
      return "Shot fixed.";
    case "SHOT_LOG_VOIDED":
      return "Shot removed.";
    case "SHOT_LOG_RESTORED":
      return "Shot put back.";
    case "SHOT_SYMPTOMS_SET":
      return "Side effects rated.";
    case "FOOD_NOISE_SET":
      return "Food noise rated.";
    case "SHOT_PLAN_SET":
      // L15b: a change from MOVE THIS WEEK'S SHOT is named as the move.
      { const via = (event.payload as { via?: unknown } | null)?.via; return via === "MOVE" ? "Shot moved." : via === "MOVE_UNDONE" ? "Shot move undone." : "Shot log settings changed."; }
    // GRAYSON-FIX-UNDO-001: a removal taken back; the removal stays above it.
    case "LOG_VOID_UNDONE":
      return `${PUT_BACK_NAMES[String(p.voidedType)] ?? "Log"} log put back.`;
    case "OUTCOME_RATED":
      return `Outcome rated: ${p.rating}.`;
    // GRAYSON-SHIFT-TIMELINE-001: a mark his schedule recorded because nothing was tapped says so.
    case "WORK_PERIOD_ENDED":
      return p.bySchedule === true ? "Shift ended by schedule (nothing was tapped)." : "Work marked ended.";
    case "WORK_PERIOD_STARTED":
      return p.bySchedule === true ? "Shift started by schedule (nothing was tapped)." : "Work marked started.";
    // SHIFT-CORRECT-001: explicit corrections of a work mark; the original stays above them.
    case "WORK_PERIOD_RETIMED":
      return `Shift ${p.mark === "STARTED" ? "start" : "end"} corrected to ${new Date(String(p.occurredAt)).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}.`;
    case "WORK_PERIOD_VOIDED":
      return p.mark === "ENDED" ? "Shift reopened (work-ended mark removed)." : "Shift start mark removed.";
    case "LOG_RETIMED":
      return `${p.loggedType === "WATER_LOGGED" ? "Water" : p.loggedType === "MEAL_LOGGED" ? "Meal" : "Protein"} log moved to ${new Date(String(p.occurredAt)).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}.`;
    case "WORK_CONTEXT_SET":
      return `Work context set to ${p.workContext} (${
        p.source === "MANUAL" ? "manual" : p.source === "SCHEDULE_STANDING" ? "per your saved schedule" : p.source === "SCHEDULE_EXCEPTION" ? "per your confirmed schedule change" : "accepted schedule suggestion"
      }).`;
    case "MINIMUM_DAY_ENABLED":
      return "Minimum Day enabled.";
    case "MEDS_COMPLETED":
      return "Meds marked done.";
    case "HYGIENE_COMPLETED":
      return "Hygiene marked done.";
    case "MOVE_COMPLETED":
      return "Move marked done.";
    case "RECOVER_CONNECT_COMPLETED":
      return p.activity ? `${p.activity === "RECOVER" ? "Recover" : "Connect"} marked done.` : "Recover/Connect marked done.";
    case "STATE_CHECKED_IN":
      return `Check-in: energy ${p.energy}, stress ${p.stress}${p.mood !== undefined ? `, mood ${p.mood}` : ""}, soreness ${p.soreness}, urge ${p.alcoholUrge}${
        p.draft === "CONFIRMED" ? " (BEYOND's draft, as proposed)" : p.draft === "ADJUSTED" ? " (BEYOND's draft, adjusted)" : ""
      }.`;
    // GRAYSON-CHECKIN-EDIT-001: HistoryScreen adds the before and after from the day's events (describeCheckInFix).
    case "CHECK_IN_CORRECTED":
      return "Check-in fixed.";
    case "CHECK_IN_CORRECTION_UNDONE":
      return "Check-in fix undone: the answers before it count again.";
    case "RECOMMENDATION_ISSUED":
      return `Recommendation: ${kindLabel(p.kind)}.`;
    case "RECOMMENDATION_ACCEPTED":
      return `Recommendation accepted: ${kindLabel(p.kind)}.`;
    case "RECOMMENDATION_DECLINED":
      return `Recommendation declined: ${kindLabel(p.kind)}.`;
    case "NO_ACTION_RECORDED":
      return "No action recorded.";
    case "RESET_STARTED":
      return `RESET started at intensity ${p.intensity}.`;
    case "RESET_COMPLETED":
      return "RESET completed.";
    case "RESET_CANCELLED":
      return "RESET cancelled.";
    case "SHIFT_DOWN_STARTED":
      return `SHIFT DOWN started: ${p.durationMinutes} min.`;
    case "SHIFT_DOWN_COMPLETED":
      return "SHIFT DOWN completed.";
    case "SHIFT_DOWN_CANCELLED":
      return "SHIFT DOWN cancelled.";
    case "WORKOUT_STARTED":
      return `Workout started: ${p.templateId ?? "Recovery"} ${p.sessionType}.`;
    case "WORKOUT_COMPLETED":
      return `Workout ${p.status}: ${p.sessionType}${p.durationMinutes !== undefined ? ` (${p.durationMinutes} min)` : ""}.`;
    case "WORKOUT_ABANDONED":
      return `Workout stopped: ${p.sessionType}${p.durationMinutes !== undefined ? ` (${p.durationMinutes} min)` : ""}.`;
    // GRAYSON-OLD-RECORDS-001 L9b: whole-workout fixes.
    case "WORKOUT_REMOVED":
      return `Workout removed from your records.${p.keptNextRevisionId ? " Your next workout stayed the same." : ""}`;
    case "WORKOUT_RETIMED": {
      const after = (p.after ?? {}) as { beyondDayId?: unknown; startedAt?: unknown; endedAt?: unknown };
      const before = (p.before ?? {}) as { beyondDayId?: unknown };
      const clock = (v: unknown) => typeof v === "string" && Number.isFinite(Date.parse(v))
        ? `${formatDate(v, "en-US", { weekday: "short" })} ${clock24(v)}` : "?"; // P-TIME A5: the 24-hour clock
      return `Workout ${before.beyondDayId !== after.beyondDayId ? "moved" : "times changed"}: now ${clock(after.startedAt)} to ${clock(after.endedAt)}.`;
    }
    case "WORKOUT_FIX_UNDONE":
      return "Workout change undone.";
    case "WORKOUT_BACKLOGGED":
      return `Workout logged later.${p.keptNextRevisionId ? " Your next workout stayed the same." : ""}`;
    // GRAYSON-WORKOUT-NOTES-001 (L14): his words stay in the workout's History; the ledger only says a note changed.
    case "WORKOUT_NOTE_SET":
      return p.undoesEventId ? "Note change undone." : `${p.exerciseId ? `Note for today on ${exercise(String(p.exerciseId))}` : "Workout note"} ${typeof p.text === "string" && p.text ? "saved" : "cleared"}.`;
    case "SET_LOGGED":
      return `Set logged: ${exercise(p.exerciseId)}${p.substitutedName ? ` (as ${p.substitutedName})` : ""} #${p.setNumber} — ${p.weight} lb x ${p.reps}.`;
    case "SET_SKIPPED":
      return `Set skipped: ${exercise(p.exerciseId)} #${p.setNumber}.`;
    case "PREPARATION_RECORDED":
      return `Preparation · ${p.item === "FOOD" ? "Food and snacks" : "Bottle"}: ${PREPARATION_LABELS[p.value as PreparationValue] ?? "Unknown"}.`;
    case "MEMORY_RECORDED":
      return `Memory · ${String(p?.action ?? "recorded").toLowerCase()} · ${String(p?.statement ?? "Unreadable statement")} · ${String(p?.status ?? "unknown status")} · ${event.source === "USER" ? "OPERATOR" : event.source}.`;
    case "LEARNING_RESPONDED":
      return `Delta's learning · ${({ KEEP: "kept", NARROW: "narrowed", NOT_TRUE: "marked not true", DROP: "dropped", UNDO: "answer undone" } as Record<string, string>)[String(p?.action)] ?? "answered"} · ${String(p?.statement ?? "Unreadable statement")}.`;
    case "HABIT_LADDER_ANSWERED":
      return `Habit check-in · ${String(p?.habitName ?? "a habit")} · ${({ ASK: "what got in the way", NAME: "the pattern", CHALLENGE: "the challenge", EXAMINE: "the plan" } as Record<string, string>)[String(p?.stage)] ?? "answered"}: ${({ SHIFT: "shift or work ran over", TIRED: "too tired or recovering", FORGOT: "forgot", DIDNT_FEEL: "didn't feel like it", PLAN: "the plan doesn't fit", OTHER: "something else", RIGHT: "that's right", NOT_RIGHT: "not right", CHANGE_PLAN: "change the plan", START_SMALLER: "start smaller", KEEP: "keep it as it is", LATER: "later" } as Record<string, string>)[String(p?.answer)] ?? "answered"}.`;
    case "FOOD_DAY_PARTIAL_SET":
      return p?.partial === true ? "Food marked not fully logged for this day (left out of the burn estimate)." : "Food marked as fully logged for this day.";
    case "WEEKLY_REVIEW_SAVED":
      return `Weekly review ${p?.supersedes ? "revised" : "saved"} for ${String(p?.weekStart ?? "unknown week")}. Note: ${String(p?.note || "None")}. Focus: ${String((p?.focus as { text?: unknown } | null)?.text ?? "None chosen")}.`;
    case "CLEAN_DAY_LOGGED":
      return `Clean day logged${p.habitName ? `: ${p.habitName}` : ""}.`;
    case "URGE_LOGGED":
      return `Urge logged${p.trigger ? ` (${URGE_TRIGGER_LABELS[p.trigger as UrgeTrigger] ?? p.trigger})` : ""}.`;
    case "URGE_UNDONE":
      return "Urge log undone.";
    case "TIME_CAPSULE_SEALED":
      return `Time capsule sealed (opens ${p.opensOn}).`;
    case "TIME_CAPSULE_OPENED":
      return "Time capsule opened.";
    case "SHIFT_HANDOFF_NOTED":
      return `Note for next shift: ${p.note}`;
    case "SHIFT_HANDOFF_READ":
      return "Shift note read.";
    // GRAYSON-ROUTINE-EDIT-001: plain words; the routine itself is in TRAIN · ROUTINES.
    case "ROUTINE_EDITED": {
      const which = typeof p.name === "string" ? p.name : `Workout ${String(p.templateId)}`;
      return p.reason === "RESET" ? `${which} reset.` : p.reason === "UNDO" ? `${which}: a change undone.` : `${which} edited.`;
    }
    // GRAYSON-WORKOUT-CHANGES-001: today only; KEEP FOR NEXT TIME shows as a routine edit.
    case "WORKOUT_PLAN_CHANGED": {
      const c = (p.change ?? {}) as { kind?: string; exercise?: { name?: string }; exerciseId?: string; fromExerciseId?: string; afterExerciseId?: string | null; scope?: string; saved?: { name?: string }[] };
      // GRAYSON-SWAP-SCOPE-001: his choice at the swap, named.
      const saved = (c.saved ?? []).flatMap((s) => (typeof s.name === "string" ? [s.name] : []));
      const scope = c.scope === "TODAY" ? " (today only)" : c.scope === "ROUTINE" && saved.length ? ` (saved to ${saved.join(" and ")})` : "";
      return c.kind === "ADD" ? `Added to the workout: ${c.exercise?.name ?? "an exercise"}.`
        : c.kind === "SWAP" ? `Swapped ${exercise(String(c.fromExerciseId))} for ${c.exercise?.name ?? "another exercise"}${scope}.`
          // GRAYSON-SUPERSETS-001 (PR B): DO NEXT and DO LAST, today's order only.
          : c.kind === "MOVE" ? (c.afterExerciseId ? `Moved ${exercise(String(c.exerciseId))} after ${exercise(String(c.afterExerciseId))}.` : `Moved ${exercise(String(c.exerciseId))} to the start.`)
          : `Removed from today's workout: ${exercise(String(c.exerciseId))}.`;
    }
    // GRAYSON-BLOCK-CYCLE-001: plain words for his block's changes.
    case "BLOCK_REVIEW_SAVED":
      return p.removed ? "Block review removed." : p.undoesEventId ? "Block review updated with Undo." : "Block review saved.";
    case "TRAINING_BLOCK_SET":
      return ({ START: "Block started.", NEXT: "Next block started.", CHANGE: "Block changed.", END: "Block ended early.", NORMAL_WEEK: "Full sets this light week.", SETTINGS: "Block settings saved.", UNDO: "Block change undone.", ROUGH_WEEK: "Block end moved for a rough week." } as Record<string, string>)[String(p.reason)] ?? "Block changed.";
    // GRAYSON-COMEBACK-001 Part B (L12): a plan, in plain words; never a count of what he didn't do.
    case "ROUGH_WEEK_SET":
      return ({ SAVE: "Rough week planned.", CHANGE: "Rough week changed.", REMOVE: "Rough week removed.", UNDO: "Rough week change undone." } as Record<string, string>)[String(p.action)] ?? "Rough week changed.";
    case "NIGHT_PLAN_SET":
      return ({ COMMIT: "Tonight's plan added.", CHANGE: "Tonight's plan changed.", CLEAR: "Tonight's plan cleared.", UNDO: "Tonight's plan change undone." } as Record<string, string>)[String(p.action)] ?? "Tonight's plan changed.";
    case "NIGHT_TAG_SET":
      return p.undoesEventId ? "Night tag change undone." : p.tag ? `Night tagged ${String(p.tag).toLowerCase()}.` : "Night tag taken off.";
    case "ROUGH_WEEK_ENDED":
      return "Rough week ended.";
    // INSIDE-001: never the answers, only that an entry was saved or taken out.
    case "INSIDE_RECORDED":
      return "Inside entry saved.";
    case "INSIDE_VOIDED":
      return "Inside entry taken out.";
    case "INSIDE_VOID_UNDONE":
      return "Inside entry put back.";
    // INSIDE-002: never the card's words.
    case "TOOL_CARD_SAVED":
      return "Tool card saved or pinned.";
    case "TOOL_CARD_ARCHIVED":
      return "Tool card put away.";
    case "TOOL_CARD_RESTORED":
      return "Tool card brought back.";
    case "TOOL_USED":
      return "Tool card used.";
    // INSIDE-005: never the note's words.
    case "INSIDE_NOTE_SAVED":
      return "Session note saved.";
    case "INSIDE_NOTE_VOIDED":
      return "Session note taken out.";
    case "INSIDE_NOTE_VOID_UNDONE":
      return "Session note put back.";
    // INSIDE-012: never the date's notes.
    case "INSIDE_SESSION_RECORDED":
      return "Session recorded.";
    case "INSIDE_SESSION_VOIDED":
      return "Session taken out.";
    // GRAYSON-SLEEP-WRONG-001: what he did to a Garmin night, and which night.
    case "GARMIN_SLEEP_OVERRIDE_SET": {
      const night = typeof p.nightStartTime === "string" ? ` of ${formatDate(p.nightStartTime, "en-US", { weekday: "short", month: "short", day: "numeric" }).replace(",", "")}` : "";
      return p.mode === "SET_ASIDE" ? `Garmin night${night} set aside.` : p.mode === "OWN_TIMES" ? `Garmin night${night}: your times used.` : `Garmin night${night}: Garmin's times used again.`;
    }
    // GRAYSON-HOME-STRETCH-001: the routines themselves are in TRAIN · STRETCH.
    case "STRETCH_ROUTINES_SET":
      return "Stretch routines saved.";
    case "TRAIN_PROGRAM_SET":
      return p.programme === null ? "Training programme cleared." : "Training programme saved.";
    case "EXERCISE_CUE_SET":
      return `${p.cue ? "Cue set" : "Cue cleared"}: ${exercise(p.exerciseId)}.`;
    case "URGE_PLAN_RESPONDED":
      return `Urge plan ${p.used ? "used" : "not used this time"}${p.trigger ? ` (${URGE_TRIGGER_LABELS[p.trigger as UrgeTrigger] ?? p.trigger})` : ""}.`;
    // ROUTINES-001 (review of #357, L2): plain words, no counting.
    case "ROUTINE_STEP_SET":
      return p.done ? "Routine step ticked." : "Routine step unticked.";
    default:
      return event.type;
  }
}

const CHECK_IN_LABELS = [["energy", "energy"], ["stress", "stress"], ["mood", "mood"], ["soreness", "soreness"], ["alcoholUrge", "urge"]] as const;

/**
 * GRAYSON-CHECKIN-EDIT-001: "Check-in fixed: energy 2 → 4." The before comes from the row the fix superseded, found in
 * the same day's events; falls back to the fixed answers alone if that row isn't there.
 */
export function describeCheckInFix(event: DomainEvent, dayEvents: readonly DomainEvent[]): string {
  const { supersedesCheckInId, checkIn: after } = event.payload as CheckInCorrectedPayload;
  let before: StateCheckIn | undefined;
  for (const e of dayEvents) {
    if (e.type === "STATE_CHECKED_IN" && (e.payload as StateCheckIn).id === supersedesCheckInId) before = e.payload as StateCheckIn;
    if (e.type === "CHECK_IN_CORRECTED" && (e.payload as CheckInCorrectedPayload).checkIn.id === supersedesCheckInId) before = (e.payload as CheckInCorrectedPayload).checkIn;
  }
  // INSIDE-015: a mood that wasn't given is left out, never shown as a value.
  const shown = (v: unknown) => v !== undefined;
  if (!before) return `Check-in fixed: ${CHECK_IN_LABELS.filter(([key]) => shown(after[key])).map(([key, label]) => `${label} ${after[key]}`).join(", ")}.`;
  const b = before;
  const changed = CHECK_IN_LABELS.filter(([key]) => b[key] !== after[key]).map(([key, label]) =>
    shown(b[key]) && shown(after[key]) ? `${label} ${b[key]} → ${after[key]}` : shown(after[key]) ? `${label} ${after[key]}` : `${label} cleared`);
  return changed.length ? `Check-in fixed: ${changed.join(", ")}.` : "Check-in fixed.";
}
