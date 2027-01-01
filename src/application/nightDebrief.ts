import { db } from "../persistence/db";
import { parseNightTagSetPayload } from "../persistence/nightTagValidation";
import { blockEndMs, blockStartMs, NEAR_MEAL_MINUTES, NEAR_WORKOUT_MINUTES, sortBlocks, type NightBlock } from "../domain/nightPlan";
import type { NightTag, NightTagSetPayload } from "../domain/nightTag";
import { DAY_WRITE_TABLES, writeAtomically } from "./atomicWrite";
import { logEvent, newId } from "./commands";
import { getWorkPeriodEnded, getWorkPeriodStarted } from "./queries";
import { getFoodDiary } from "./foodDiaryQueries";
import { getEffectiveSessionsOnDay } from "./effectiveSessions";
import { getNightAnchors, getNightPlan, SLEEP_MOVE_MAX_MINUTES } from "./nightPlan";

/**
 * GRAYSON-NIGHT-DEBRIEF-001 (Night Loop piece 2; Gavin, 2026-12-28: "Build the Night Loop"). After WORK ENDED, one screen:
 * the night against the plan he added, in plain facts from what he recorded (never a verdict, a score or a count of what
 * he didn't do), his own word for the night (CALM / NORMAL / BUSY, nothing preselected, UNDO), then shift-down and the
 * sleep plan. Reads only, except the tag he picks.
 */

const MINUTE = 60_000;
const fail = (code: string, words: string) => new Error(`${code}: ${words}`);
const hhmm = (ms: number) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export interface NightTagState { tag: NightTag | null; eventId: string | null }

async function tagEvents(dayId: string) {
  return (await db.events.where("beyondDayId").equals(dayId).toArray()).filter((e) => e.type === "NIGHT_TAG_SET").sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
}

/** His word for the night (the latest wins; null when none or taken off). */
export async function getNightTag(dayId: string): Promise<NightTagState> {
  const events = await tagEvents(dayId);
  for (let i = events.length - 1; i >= 0; i--) {
    const payload = parseNightTagSetPayload(events[i]!.payload);
    if (payload) return { tag: payload.tag, eventId: events[i]!.id };
  }
  return { tag: null, eventId: null };
}

async function write(dayId: string, tag: NightTag | null, undoesEventId?: string): Promise<string> {
  const commandId = newId();
  const payload: NightTagSetPayload = { commandId, tag, ...(undoesEventId ? { undoesEventId } : {}) };
  if (!parseNightTagSetPayload(payload)) throw fail("NIGHT_TAG_INVALID", "That isn't a night tag BEYOND can store. Nothing was saved.");
  return logEvent(dayId, "NIGHT_TAG_SET", payload, "USER", commandId, undoesEventId);
}

/** CALM / NORMAL / BUSY, or null to take it off. Only on a lived day that is still open; the same tag again writes nothing. */
export function setNightTag(dayId: string, tag: NightTag | null): Promise<{ eventId: string } | null> {
  return writeAtomically(DAY_WRITE_TABLES, async () => {
    const day = await db.beyondDays.get(dayId);
    if (!day || day.status !== "ACTIVE") throw fail("NIGHT_TAG_OTHER_DAY", "That night has closed. Nothing was saved.");
    if ((await getNightTag(dayId)).tag === tag) return null;
    return { eventId: await write(dayId, tag) };
  });
}

/** UNDO: the tag as it stood before that save, or none. Only the latest save can be taken back. */
export function undoNightTag(dayId: string, eventId: string): Promise<boolean> {
  return writeAtomically(DAY_WRITE_TABLES, async () => {
    const day = await db.beyondDays.get(dayId);
    if (!day || day.status !== "ACTIVE") return false;
    const events = await tagEvents(dayId);
    const at = events.findIndex((e) => e.id === eventId);
    if (at < 0 || at !== events.length - 1) return false;
    let before: NightTag | null = null;
    for (let i = at - 1; i >= 0; i--) { const p = parseNightTagSetPayload(events[i]!.payload); if (p) { before = p.tag; break; } }
    await write(dayId, before, eventId);
    return true;
  });
}

/** One planned block beside what was recorded near it, in plain words. */
export interface DebriefRow { id: string; name: string; planned: string; fact: string }
export interface NightDebrief {
  dayId: string;
  /** "In 18:02 · out 06:14, 14 minutes after 06:00"; null on a night off or with no marks. */
  shift: string | null;
  /** The plan's own blocks, in time order; empty when no plan was added. */
  rows: DebriefRow[];
  planned: boolean;
  tag: NightTagState;
  /** The sleep he has ahead: from the plan when he added one, else his sleep plan. */
  sleep: { start: string; minutes: number; source: string } | null;
  /**
   * GRAYSON-SHIFT-TIMELINE-001 slice C part 2: he marked out this many minutes after the scheduled end, and his plan's
   * sleep still starts where it was drafted. MOVE SLEEP offers to move it by that much; null otherwise.
   */
  sleepMove: { minutes: number; to: string } | null;
}

/** Out more than this after the scheduled end moves the sleep (the Night Loop's on-time rule). */
export const SLEEP_MOVE_AFTER_MINUTES = 5;

const span = (a: number, b: number) => `${hhmm(a)}–${hhmm(b)}`;
const near = (at: number, block: NightBlock, minutes: number) => at >= blockStartMs(block) - minutes * MINUTE && at <= blockEndMs(block) + minutes * MINUTE;

/** The facts for one planned block. Only meals and workouts have a record to set beside the plan; the rest just say when. */
export function debriefFact(block: NightBlock, meals: readonly { at: string; name: string }[], workouts: readonly { startedAt: string; endedAt?: string | null | undefined }[]): string {
  if (block.kind === "MEAL") {
    const meal = meals.find((m) => near(Date.parse(m.at), block, NEAR_MEAL_MINUTES));
    return meal ? `Logged ${hhmm(Date.parse(meal.at))}: ${meal.name}` : "No meal logged near it";
  }
  if (block.kind === "WORKOUT") {
    const w = workouts.find((s) => near(Date.parse(s.startedAt), block, NEAR_WORKOUT_MINUTES));
    return w ? `Workout ${w.endedAt ? span(Date.parse(w.startedAt), Date.parse(w.endedAt)) : `from ${hhmm(Date.parse(w.startedAt))}`}` : "No workout recorded near it";
  }
  return `${block.minutes} min planned`;
}

/** The shift line: when he went in and out, and how the end sat against the schedule, in minutes. */
export function shiftFact(started: string | null, ended: string | null, scheduledEnd: string | null): string | null {
  if (!started && !ended) return null;
  const parts = [started ? `In ${hhmm(Date.parse(started))}` : null, ended ? `out ${hhmm(Date.parse(ended))}` : null].filter(Boolean).join(" · ");
  if (!ended || !scheduledEnd) return parts;
  const late = Math.round((Date.parse(ended) - Date.parse(scheduledEnd)) / MINUTE);
  const against = late > 0 ? `, ${late} min after ${hhmm(Date.parse(scheduledEnd))}` : late < 0 ? `, ${-late} min before ${hhmm(Date.parse(scheduledEnd))}` : ", as scheduled";
  return parts.charAt(0).toUpperCase() + parts.slice(1) + against;
}

/** Read only: tonight's debrief for the active lived day. */
export async function getNightDebrief(dayId: string, now = new Date()): Promise<NightDebrief> {
  const [{ plan }, tag, started, ended, diary, sessions, anchors] = await Promise.all([
    getNightPlan(dayId), getNightTag(dayId), getWorkPeriodStarted(dayId), getWorkPeriodEnded(dayId), getFoodDiary(dayId),
    getEffectiveSessionsOnDay(dayId), getNightAnchors(now).catch(() => null),
  ]);
  const ours = anchors && anchors.beyondDayId === dayId ? anchors : null;
  const workouts = sessions.filter((s) => s.status !== "ABANDONED").map((s) => ({ startedAt: s.startedAt, endedAt: s.endedAt ?? null }));
  // Review of #1105 (3): a logged meal (or workout) answers one planned block only, the earliest one near it, so two
  // meal blocks can't both claim the same meal.
  const meals = [...diary.entries], lifts = [...workouts];
  const rows = plan ? sortBlocks(plan.blocks).filter((b) => !b.fixed).map((b) => {
    const fact = debriefFact(b, meals, lifts);
    if (b.kind === "MEAL") { const i = meals.findIndex((m) => near(Date.parse(m.at), b, NEAR_MEAL_MINUTES)); if (i >= 0) meals.splice(i, 1); }
    if (b.kind === "WORKOUT") { const i = lifts.findIndex((w) => near(Date.parse(w.startedAt), b, NEAR_WORKOUT_MINUTES)); if (i >= 0) lifts.splice(i, 1); }
    return { id: b.id, name: b.name, planned: span(blockStartMs(b), blockEndMs(b)), fact };
  }) : [];
  const planSleep = plan?.blocks.find((b) => b.kind === "SLEEP");
  // The real end: his own WORK ENDED (or one he moved), not one the schedule wrote at its own time.
  const realEnd = ended && !(ended.bySchedule && !ended.retimed) ? Date.parse(ended.occurredAt) : null;
  const late = realEnd !== null && ours?.shift ? Math.round((realEnd - Date.parse(ours.shift.end)) / MINUTE) : 0;
  let sleep: NightDebrief["sleep"] = planSleep ? { start: planSleep.start, minutes: planSleep.minutes, source: "your plan" } : ours ? { start: ours.sleep.start, minutes: ours.sleep.minutes, source: ours.sleep.source } : null;
  let sleepMove: NightDebrief["sleepMove"] = null;
  // Only while the sleep still starts where the scheduled end put it (no later than tonight's drafted sleep): once he
  // has moved it, or planned it later himself, nothing is offered.
  const drafted = ours ? Date.parse(ours.sleep.start) : null;
  if (sleep && late > SLEEP_MOVE_AFTER_MINUTES && realEnd !== null && drafted !== null && Date.parse(sleep.start) <= drafted) {
    const to = new Date(Date.parse(sleep.start) + late * MINUTE).toISOString();
    // His plan's sleep is his: it moves only on his tap. The sleep BEYOND worked out moves with the real end.
    // Review of #1122: past the longest move, no button that can't work; the plan stays his to edit.
    if (planSleep) sleepMove = late <= SLEEP_MOVE_MAX_MINUTES ? { minutes: late, to } : null;
    else sleep = { ...sleep, start: to, source: `${sleep.source}, moved ${late} min for your ${hhmm(realEnd)} out` };
  }
  return {
    dayId, rows, planned: !!plan, tag, sleep, sleepMove,
    shift: shiftFact(started?.occurredAt ?? null, ended?.occurredAt ?? null, ours?.shift?.end ?? null),
  };
}

// WORK ENDED asks for the debrief; TODAY opens it when it shows (the night plan offer's pattern). The ask lasts a few
// minutes only: a tap made where THE NIGHT can't show (a workout, TODAY TOOLS) never opens it later by surprise, over
// another screen; the quiet THE NIGHT › line is there for that.
export const NIGHT_DEBRIEF_REQUEST_MS = 5 * 60_000;
let requested: { dayId: string; at: number } | null = null;
const listeners = new Set<() => void>();
export function requestNightDebrief(dayId: string, now = Date.now()): void { requested = { dayId, at: now }; listeners.forEach((l) => l()); }
export function onNightDebriefRequest(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function takeNightDebriefRequest(dayId: string, now = Date.now()): boolean {
  if (!requested || requested.dayId !== dayId) return false;
  const fresh = now - requested.at <= NIGHT_DEBRIEF_REQUEST_MS;
  requested = null;
  return fresh;
}
