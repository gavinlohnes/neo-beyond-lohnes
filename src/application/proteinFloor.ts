import { db } from "../persistence/db";
import { mostRecentBoundaryAtOrBefore } from "../engine/dayRollover";
import { formatLocalDate } from "../engine/scheduledContext";
import { hoursFor, isPausedOn } from "../domain/body/eatingPlan";
import type { EatingWindowSettings } from "../domain/common/types";
import { getEatingWindowView, readDayAdjustment, readMarks, widenChange, windowKindFor, type EatingWindowView } from "./eatingWindow";
import { getDayProteinTotalG, getSchedulePattern } from "./queries";
import { deriveLifeState, lifeStateInput } from "./lifeState";
import { getConfirmedKinds } from "./scheduleExceptions";
import { getSleepBlocks } from "./eatingPlanQueries";
import { sleepClash } from "../domain/body/eatingPlan";

/**
 * GRAYSON-DAILY-CHECKS-001 L16e · Protect protein (Gavin, brief L16e). Read only, facts not blame.
 * - In the hour before the window opens (three hours while L6a's strength guardrail offers a slower pace), TODAY's card
 *   says the protein still to go and shows the same meals FITS-NOW offers.
 * - The floor rule: when the protein left is more than he usually eats in that many window hours (his own last 28
 *   lived days, or 50 g an hour with fewer than 7 such days), the card says so plainly and offers WIDEN TODAY (+1 h or
 *   +2 h, today only) and PROTEIN FIRST. It never suggests narrowing the window or skipping a meal.
 */
export const DEFAULT_PROTEIN_G_PER_HOUR = 50;
export const RATE_MIN_DAYS = 7;
export const RATE_LOOKBACK_DAYS = 28;
export const LEAD_IN_MINUTES = 60;
export const GUARDRAIL_LEAD_IN_MINUTES = 180;

export interface ProteinDay { proteinG: number; hours: number }
export interface ProteinRate { gPerHour: number; days: number; own: boolean }

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = Math.floor(s.length / 2); return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };

/** Pure. His usual protein per window hour: the median over days with protein logged, else 50 g/h under 7 such days. */
export function usualProteinRate(days: readonly ProteinDay[]): ProteinRate {
  const rates = days.filter((d) => d.proteinG > 0 && d.hours > 0).map((d) => d.proteinG / d.hours);
  if (rates.length < RATE_MIN_DAYS) return { gPerHour: DEFAULT_PROTEIN_G_PER_HOUR, days: rates.length, own: false };
  return { gPerHour: median(rates), days: rates.length, own: true };
}

/** Pure. The floor rule: more protein left than his usual intake fits in the window hours left. */
export const proteinShort = (leftG: number, hours: number, rate: ProteinRate): boolean => leftG > 0 && leftG > rate.gPerHour * hours;

const hoursWord = (h: number) => {
  const r = Math.round(h * 10) / 10;
  return `${Number.isInteger(r) ? r : r.toFixed(1)} ${r === 1 ? "hour" : "hours"}`;
};
/** The floor line, in fact: "120 g protein left and 4 hours of window." */
export const floorLine = (leftG: number, hours: number): string => `${Math.round(leftG)} g protein left and ${hoursWord(hours)} of window.`;
/** The lead-in line: "Window opens at 16:00. 120 g protein to go." */
export const opensLine = (opensAt: string, leftG: number | null): string =>
  `Window opens at ${opensAt}.${leftG !== null && leftG > 0 ? ` ${Math.round(leftG)} g protein to go.` : ""}`;

/** Each finished lived day of the last 28 with protein logged: that day's protein and its planned window hours. */
export async function getProteinDays(settings: EatingWindowSettings, now: Date = new Date()): Promise<ProteinDay[]> {
  const today = mostRecentBoundaryAtOrBefore(now);
  // Calendar days, so a clock change inside the 28 days doesn't drop the first one.
  const first = new Date(today.getFullYear(), today.getMonth(), today.getDate() - RATE_LOOKBACK_DAYS, today.getHours(), today.getMinutes());
  const from = new Date(first.getTime() - 2 * 3_600_000);
  const [pattern, confirmed, records, events] = await Promise.all([
    getSchedulePattern(), getConfirmedKinds().catch(() => new Map<string, "WORK" | "OFF">()),
    db.beyondDays.where("startedAt").between(from.toISOString(), now.toISOString(), true, true).toArray(),
    db.events.where("type").anyOf(["EATING_WINDOW_DAY_SKIPPED", "EATING_WINDOW_MARK_VOIDED", "EATING_WINDOW_DAY_ADJUSTED"]).toArray(),
  ]);
  const recorded = new Map<number, "WORK" | "OFF">();
  for (const r of records) {
    const k = mostRecentBoundaryAtOrBefore(new Date(r.startedAt)).getTime();
    if (r.workContext === "WORK") recorded.set(k, "WORK");
    else if (r.workContext === "OFF" && !recorded.has(k)) recorded.set(k, "OFF");
  }
  const byDay = new Map<number, { proteinG: number; hours: number | null }>();
  for (const r of records) {
    const start = mostRecentBoundaryAtOrBefore(new Date(r.startedAt));
    if (start.getTime() >= today.getTime() || start.getTime() < first.getTime()) continue;
    if (isPausedOn(settings.pauses, formatLocalDate(start)) || readMarks(events, r.id).skipId) continue;
    const prior = mostRecentBoundaryAtOrBefore(new Date(start.getTime() - 3_600_000)).getTime();
    const kind = windowKindFor(deriveLifeState(lifeStateInput(start, pattern, recorded.get(start.getTime()) ?? null, recorded.get(prior) ?? null, undefined, confirmed))?.state);
    const adjusted = readDayAdjustment(events, r.id)?.eatingHours;
    const hours = adjusted ?? (kind ? hoursFor(settings, kind) : settings.eatingHours);
    const protein = await getDayProteinTotalG(r.id).catch(() => 0);
    const slot = byDay.get(start.getTime()) ?? { proteinG: 0, hours: null };
    byDay.set(start.getTime(), { proteinG: slot.proteinG + protein, hours: slot.hours ?? hours });
  }
  return [...byDay.values()].map((d) => ({ proteinG: d.proteinG, hours: d.hours ?? settings.eatingHours }));
}

/** Whether L6a's strength guardrail has an active slower-pace offer now. Loaded only when it changes the answer. */
export async function strengthGuardrailActive(now: Date = new Date()): Promise<boolean> {
  const [{ getStrengthGuardrail }, { getBodyweightHistory }, { getNutritionTargets }, { getEffectiveWorkoutSessions, shiftMovedSets }, { getUndoneSetIds }] = await Promise.all([
    import("./strengthGuardrailQueries"), import("./bodyTrendQueries"), import("./nutritionTargetQueries"), import("./effectiveSessions"), import("./trainQueries"),
  ]);
  const [history, targets, sessions, undone, raw] = await Promise.all([
    getBodyweightHistory(), getNutritionTargets(), getEffectiveWorkoutSessions(), getUndoneSetIds(), db.performedSets.toArray(),
  ]);
  const sets = await shiftMovedSets((raw as unknown as import("../domain/workout/types").PerformedSet[]).filter((s) => !undone.has(s.id) && s.setKind !== "WARMUP"));
  return (await getStrengthGuardrail(now, history, targets, sessions, sets)) !== null;
}

export interface ProteinFloorView {
  /** BEFORE: inside the lead-in before the window opens. OPEN: the window is open (or its planned time has come). */
  phase: "BEFORE" | "OPEN";
  /** BEFORE only: "Window opens at 16:00. 120 g protein to go." */
  opensLine: string | null;
  leftG: number;
  /** The floor rule's line and the widen offers that fit (none past 16 hours or into his planned sleep). */
  short: { line: string; widen: { extra: 1 | 2; hours: number }[] } | null;
  /** Minutes before opening the lead-in starts (60, or 180 with the strength guardrail's offer). */
  leadIn: number;
}

/** Pure. Where today stands against the window: minutes to its opening, and the hours of window still ahead. */
export function windowPhase(view: Pick<EatingWindowView, "state" | "plan">, now: Date): { phase: "BEFORE"; minutesToOpen: number; hours: number } | { phase: "OPEN"; hours: number } | null {
  const { state, plan } = view;
  if (state.kind === "OPEN") return state.leftMinutes > 0 ? { phase: "OPEN", hours: state.leftMinutes / 60 } : null;
  if (state.kind !== "PLANNED" && state.kind !== "FASTING") return null;
  const open = Date.parse(plan.opensAtIso), close = Date.parse(plan.closesAtIso);
  if (state.kind === "FASTING" && state.opensAt === null) return null;
  if (now.getTime() < open) return { phase: "BEFORE", minutesToOpen: Math.ceil((open - now.getTime()) / 60_000), hours: plan.hours };
  // Planned and no marks: the planned window is running.
  return state.kind === "PLANNED" && now.getTime() < close ? { phase: "OPEN", hours: (close - now.getTime()) / 3_600_000 } : null;
}

/** Read only. What TODAY's eating window card adds for protein, or null when there's nothing to say. */
export async function getProteinFloor(now: Date = new Date(), given?: EatingWindowView | null): Promise<ProteinFloorView | null> {
  const view = given === undefined ? await getEatingWindowView(now) : given;
  if (!view?.fuel || view.fuel.leftG <= 0) return null;
  const at = windowPhase(view, now);
  if (!at) return null;
  let leadIn = LEAD_IN_MINUTES;
  if (at.phase === "BEFORE") {
    if (at.minutesToOpen > GUARDRAIL_LEAD_IN_MINUTES) return null;
    if (at.minutesToOpen > LEAD_IN_MINUTES) {
      if (!await strengthGuardrailActive(now).catch(() => false)) return null;
      leadIn = GUARDRAIL_LEAD_IN_MINUTES;
    }
  }
  const leftG = view.fuel.leftG;
  const rate = usualProteinRate(await getProteinDays(view.settings, now).catch(() => []));
  let short: ProteinFloorView["short"] = null;
  if (proteinShort(leftG, at.hours, rate)) {
    const block = (await getSleepBlocks(now).catch(() => null))?.[view.kind] ?? null;
    // Each offer carries the length it makes (lengths are whole hours, so a lift day's 9.5 h becomes 11 with +1 H).
    const widen = ([1, 2] as const).flatMap((extra) => {
      const change = widenChange({ open: new Date(view.plan.opensAtIso), hours: view.plan.hours, extra, now, opened: view.state.kind === "OPEN" });
      return change && !sleepClash(change.opensAt, change.eatingHours, block) ? [{ extra, hours: change.eatingHours }] : [];
    });
    short = { line: floorLine(leftG, at.hours), widen };
  }
  // The floor line already says the protein left, so the opening line then gives only the time.
  return { phase: at.phase, opensLine: at.phase === "BEFORE" ? opensLine(view.plan.opensAt, short ? null : leftG) : null, leftG, short, leadIn };
}
