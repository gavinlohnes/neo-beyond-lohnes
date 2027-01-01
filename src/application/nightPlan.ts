import { db } from "../persistence/db";
import { parseNightPlanSetPayload } from "../persistence/nightPlanValidation";
import { livedDayShiftWindow, scheduledWorkContextForLivedDay } from "../engine/scheduledContext";
import { WORKOUT_TEMPLATES } from "../domain/workout/types";
import {
  blockEndMs, blockStartMs, BLOCK_NAME_MAX, FIXED_BLOCK_KINDS, FLEXIBLE_BLOCK_KINDS, nightPlanProblem, NIGHT_PLAN_DEFAULTS, sortBlocks,
  type NightBlock, type NightBlockKind, type NightPlan, type NightPlanAction, type NightPlanSetPayload,
} from "../domain/nightPlan";
import { DAY_WRITE_TABLES, writeAtomically } from "./atomicWrite";
import { logEvent, newId } from "./commands";
import { getActiveDay, getSchedulePattern } from "./queries";
import { getShiftSleepPlan } from "./shiftSleepPlan";
import { getTodayPlannedTemplate } from "./weekPlan";
import { getCustomTemplates } from "./customTemplateQueries";
import { getSessionMinutesEstimate } from "./trainQueries";
import { getMemoryFacts } from "./memory";
import { applyStandingOrders, livedDayYmd, orderDateWords, standingOrders } from "./standingOrders";
import { mostRecentBoundaryAtOrBefore } from "../engine/dayRollover";
import { historyLine, historySource, isHistorySource, nightHistory, type HistoryBlock, type NightHistory, type PastNight } from "./nightHistory";
import { getWholePicture } from "./wholePictureQueries";
import { runPositions } from "./rotationProjection";
import { getFoodDiary } from "./foodDiaryQueries";
import { getEffectiveSessionsOnDay } from "./effectiveSessions";

/**
 * GRAYSON-NIGHTPLAN-001 L7a, the 16:30 briefing (Night Loop piece 1; Gavin, 2026-12-28: "Build the Night Loop"). The
 * app drafts tonight from his own data: the shift (his hours and exceptions), travel and get ready (defaults, his to
 * change), the locked sleep block (his usual post-shift sleep), a pre-shift meal and tonight's planned workout. He edits
 * it and approves it with ADD TO MY NIGHT; only an approved plan is stored. Nothing here writes anything else.
 */

const MINUTE = 60_000;
const fail = (code: string, words: string) => new Error(`${code}: ${words}`);
const ceil5 = (ms: number) => Math.ceil(ms / (5 * MINUTE)) * 5 * MINUTE;
const iso = (ms: number) => new Date(ms).toISOString();

export interface NightAnchors {
  beyondDayId: string;
  /** When the lived day started (its clock times read from here). */
  dayStartedAt: string;
  work: boolean;
  shift: { start: string; end: string } | null;
  sleep: { start: string; minutes: number; source: string };
  /** The caffeine cutoff the shift plan states, shown on the card as a line (never a block). */
  caffeineAt: string | null;
  contextKey: string;
}

/** The anchors tonight's plan is built on, for the active lived day. Null without an active day. */
export async function getNightAnchors(now = new Date()): Promise<NightAnchors | null> {
  const day = await getActiveDay();
  if (!day || day.status !== "ACTIVE") return null;
  const pattern = await getSchedulePattern();
  const started = new Date(day.startedAt);
  const work = (day.workContext === "UNKNOWN" ? scheduledWorkContextForLivedDay(started, pattern) : day.workContext) === "WORK";
  const window = work ? livedDayShiftWindow(started, pattern) : null;
  const shift = window ? { start: window.start.toISOString(), end: window.end.toISOString() } : null;
  const plan = await getShiftSleepPlan(now).catch(() => null);
  const after = shift ? Date.parse(shift.end) : null;
  // The sleep window must be this lived day's: after tonight's shift on a work night, or inside the lived day on a night
  // off (the shift plan looks up to 24 h ahead, so after 18:00 on a night off it already offers the sleep after
  // tomorrow's shift).
  const dayStart = started.getTime(), dayEnd = dayStart + 24 * 60 * MINUTE;
  const usual = plan?.windows.find((w) => w.kind === "SLEEP" && (after === null
    ? Date.parse(w.start) >= dayStart && Date.parse(w.start) < dayEnd
    : Date.parse(w.start) >= after && Date.parse(w.start) - after <= 8 * 60 * MINUTE));
  let sleep: NightAnchors["sleep"];
  if (usual) {
    sleep = { start: usual.start, minutes: Math.round((Date.parse(usual.end) - Date.parse(usual.start)) / MINUTE), source: usual.basis === "RHYTHM" ? "your usual sleep (Garmin)" : "your past nights" };
  } else if (after !== null) {
    sleep = { start: iso(after + NIGHT_PLAN_DEFAULTS.sleepAfterShiftMinutes * MINUTE), minutes: NIGHT_PLAN_DEFAULTS.sleepMinutes, source: "default, change it" };
  } else {
    // A night off with no rhythm yet: the same morning sleep as a work night, his to move.
    const at = new Date(started); at.setDate(at.getDate() + 1); at.setHours(6, 45, 0, 0);
    sleep = { start: at.toISOString(), minutes: NIGHT_PLAN_DEFAULTS.sleepMinutes, source: "default, change it" };
  }
  const caffeineAt = shift && plan?.caffeineAt ? plan.caffeineAt : null;
  return { beyondDayId: day.id, dayStartedAt: day.startedAt, work, shift, sleep, caffeineAt, contextKey: [day.id, shift?.start ?? "OFF", shift?.end ?? "", sleep.start, sleep.minutes].join("|") };
}

const block = (kind: NightBlock["kind"], name: string, startMs: number, minutes: number, source: string, fixed = FIXED_BLOCK_KINDS.includes(kind)): NightBlock =>
  ({ id: newId(), kind, name, start: iso(startMs), minutes, fixed, source });

/** GRAYSON-NIGHT-HISTORY-001: travel and get-ready lengths from his like nights, with the source they show. */
interface HistoryLengths { TRAVEL?: number | undefined; GET_READY?: number | undefined; source: string }

/**
 * The app's own blocks for these anchors, keeping his lengths for travel and get ready and his sleep when he set them.
 * GRAYSON-NIGHT-HISTORY-001: a draft can pass his like nights' travel and get-ready lengths; on save, a block that still
 * carries that history source keeps its length too (it isn't a hand edit, and isn't reset to the default).
 */
function fixedBlocks(anchors: NightAnchors, kept: readonly NightBlock[] = [], lengths?: HistoryLengths): NightBlock[] {
  const fromHistory = (kind: "TRAVEL" | "GET_READY", start: number, name: string): NightBlock | null =>
    lengths?.[kind] ? block(kind, name, start - lengths[kind]! * MINUTE, lengths[kind]!, lengths.source) : null;
  const his = (kind: NightBlock["kind"]) => kept.find((b) => b.kind === kind && (b.byHand || (kind !== "SLEEP" && isHistorySource(b.source))));
  const out: NightBlock[] = [];
  if (anchors.shift) {
    const start = Date.parse(anchors.shift.start), end = Date.parse(anchors.shift.end);
    out.push({ ...block("SHIFT", "Shift", start, Math.round((end - start) / MINUTE), "your shift"), ...(kept.find((b) => b.kind === "SHIFT") ? { id: kept.find((b) => b.kind === "SHIFT")!.id } : {}) });
    const travel = his("TRAVEL") ?? fromHistory("TRAVEL", start, "Travel to work");
    const travelMin = travel?.minutes ?? NIGHT_PLAN_DEFAULTS.travelMinutes;
    const ready = his("GET_READY") ?? fromHistory("GET_READY", start - travelMin * MINUTE, "Get ready");
    const readyMin = ready?.minutes ?? NIGHT_PLAN_DEFAULTS.getReadyMinutes;
    out.push(travel ? { ...travel, start: iso(start - travelMin * MINUTE) } : block("TRAVEL", "Travel to work", start - travelMin * MINUTE, travelMin, "default, change it"));
    out.push(ready ? { ...ready, start: iso(start - (travelMin + readyMin) * MINUTE) } : block("GET_READY", "Get ready", start - (travelMin + readyMin) * MINUTE, readyMin, "default, change it"));
  }
  const sleep = his("SLEEP");
  out.push(sleep ?? block("SLEEP", "Sleep", Date.parse(anchors.sleep.start), anchors.sleep.minutes, anchors.sleep.source));
  return out;
}

async function workoutName(templateId: string): Promise<string> {
  if (WORKOUT_TEMPLATES[templateId]) return `Workout ${templateId}`;
  const name = (await getCustomTemplates()).find((t) => t.id === templateId)?.name ?? "Workout";
  return (/^Grayson (HOME [ABC])$/.exec(name)?.[1] ?? name).slice(0, 40);
}

export interface NightDraft {
  plan: NightPlan; anchors: NightAnchors;
  /** GRAYSON-NIGHT-HISTORY-001: the draft's source line and the like nights it used (date and place only). */
  history?: { line: string; work: boolean; nights: { start: string; position: number }[] };
  /** GRAYSON-STANDING-ORDERS-001: one plain line per block his orders kept off tonight. */
  leftOff?: string[];
  /** GRAYSON-STANDING-ORDERS-001: orders whose last date passed in the past week, each to be said once. */
  ended?: EndedOrder[];
}

/** The draft card's starting point. Each flexible block is placed only where it fits before leaving and after now. */
export async function draftNightPlan(now = new Date()): Promise<NightDraft | null> {
  const anchors = await getNightAnchors(now);
  if (!anchors) return null;
  // GRAYSON-NIGHT-HISTORY-001 (DN-1): his like nights, when 3 or more were saved, replace the defaults.
  const tonight = await historyForTonight(anchors, now).catch(() => null);
  const h = tonight?.history.used ? tonight.history : null;
  const source = h && tonight ? historySource(h, tonight.place) : "";
  const blocks = fixedBlocks(anchors, [], h ? { TRAVEL: h.travelMinutes, GET_READY: h.getReadyMinutes, source } : undefined);
  const leave = Math.min(...blocks.filter((b) => b.kind !== "SLEEP").map(blockStartMs), blockStartMs(blocks.find((b) => b.kind === "SLEEP")!));
  const earliest = ceil5(now.getTime());
  const dayEnd = mostRecentBoundaryAtOrBefore(new Date(anchors.dayStartedAt)).getTime() + 24 * 60 * MINUTE;
  const anchorMs = anchors.shift ? Date.parse(anchors.shift.start) : Date.parse(anchors.sleep.start);
  /** A history block at his median time, or the next free five minutes after now; left off when it fits nowhere there. */
  const placeHistory = (hb: HistoryBlock, name = hb.name) => {
    const start = Math.max(ceil5(anchorMs + hb.offsetMinutes * MINUTE), earliest), end = start + hb.minutes * MINUTE;
    if (end > dayEnd || blocks.some((b) => start < blockEndMs(b) && end > blockStartMs(b))) return;
    blocks.push(block(hb.kind, name.slice(0, BLOCK_NAME_MAX), start, hb.minutes, source));
  };
  if (h) for (const hb of h.blocks) if (hb.kind !== "WORKOUT") placeHistory(hb);
  if (anchors.shift && !h) {
    const mealStart = Math.max(leave - NIGHT_PLAN_DEFAULTS.mealBeforeLeaveMinutes * MINUTE, earliest);
    if (mealStart + NIGHT_PLAN_DEFAULTS.mealMinutes * MINUTE <= leave) blocks.push(block("MEAL", "Pre-shift meal", mealStart, NIGHT_PLAN_DEFAULTS.mealMinutes, mealStart === leave - NIGHT_PLAN_DEFAULTS.mealBeforeLeaveMinutes * MINUTE ? "default, change it" : "the next free time"));
  }
  const planned = await getTodayPlannedTemplate(now).catch(() => null);
  const historyWorkout = h?.blocks.find((b) => b.kind === "WORKOUT");
  // His like nights place tonight's workout, but only when TRAIN plans one; it keeps TRAIN's name for it.
  if (planned && !planned.restDay && planned.templateId && historyWorkout) placeHistory(historyWorkout, await workoutName(planned.templateId));
  else if (planned && !planned.restDay && planned.templateId) {
    const minutes = (await getSessionMinutesEstimate(planned.templateId, "STANDARD").catch(() => undefined)) ?? NIGHT_PLAN_DEFAULTS.workoutMinutes;
    const train = (await getShiftSleepPlan(now).catch(() => null))?.trainWindow;
    const firstFlexible = Math.min(leave, ...blocks.filter((b) => !b.fixed).map(blockStartMs));
    // The shift plan's train window can belong to tomorrow (it looks 24 h ahead): it is used only when it sits tonight,
    // before leaving (or, on a night off, before tonight's sleep). A workout that fits nowhere tonight is left off.
    const trainStart = train ? Date.parse(train.start) : NaN;
    const inTrain = trainStart >= earliest && trainStart + minutes * MINUTE <= firstFlexible;
    const start = inTrain ? trainStart : firstFlexible - (minutes + NIGHT_PLAN_DEFAULTS.bufferMinutes) * MINUTE;
    const fits = start >= earliest && start + minutes * MINUTE <= firstFlexible;
    if (fits) blocks.push(block("WORKOUT", await workoutName(planned.templateId), start, Math.round(minutes), inTrain ? "your train window" : blocks.some((b) => b.kind === "MEAL") ? "before your meal" : "default, change it"));
  }
  const plan: NightPlan = { beyondDayId: anchors.beyondDayId, blocks: sortBlocks(blocks), contextKey: anchors.contextKey };
  // A default that can't sit outside his sleep is left off rather than offered.
  if (nightPlanProblem(plan)) plan.blocks = sortBlocks(fixedBlocks(anchors));
  // GRAYSON-STANDING-ORDERS-001: his standing orders go on last, over the defaults.
  const history = tonight ? { line: historyLine(tonight.history, tonight.place), work: tonight.place.work, nights: tonight.history.like.filter((n) => n.saved).map(({ start, position }) => ({ start, position })) } : undefined;
  const orders = await ordersForDraft(plan, anchors, earliest).catch(() => null);
  if (!orders) return { plan, anchors, ...(history ? { history } : {}) };
  return { plan: orders.plan, anchors, ...(history ? { history } : {}), ...(orders.leftOff.length ? { leftOff: orders.leftOff } : {}), ...(orders.ended.length ? { ended: orders.ended } : {}) };
}

/**
 * GRAYSON-NIGHT-HISTORY-001 (DN-1): tonight's kind and place in its run, and his like nights (the last 56 finished lived
 * days, placed by ROTATION-002's `runPositions`). Plans, meals and workouts are read only for like nights.
 */
export async function historyForTonight(anchors: NightAnchors, now = new Date()): Promise<{ place: { work: boolean; position: number }; history: NightHistory }> {
  const { rows } = await getWholePicture(now);
  const kind = anchors.work ? "WORK" : "OFF";
  let position = 1;
  for (let i = rows.length - 1; i >= 0 && rows[i]!.context === kind; i--) position++;
  const place = { work: anchors.work, position };
  const like = runPositions(rows).filter((p) => p.context === kind && Math.min(p.position, 3) === Math.min(position, 3))
    .flatMap((p) => p.rows.map((row) => ({ row, position: p.position })))
    .sort((a, b) => b.row.start.localeCompare(a.row.start)).slice(0, 8);
  const nights: PastNight[] = await Promise.all(like.map(async ({ row, position: pos }) => {
    let found: { dayId: string; plan: NightPlan } | null = null;
    for (const dayId of row.dayIds) { const { plan } = await getNightPlan(dayId); if (plan) { found = { dayId, plan }; break; } }
    const dayId = found?.dayId ?? row.dayIds[0] ?? row.start;
    const [diary, sessions] = found ? await Promise.all([getFoodDiary(dayId), getEffectiveSessionsOnDay(dayId)]) : [null, []];
    return { dayId, start: row.start, work: anchors.work, position: pos, plan: found?.plan ?? null,
      meals: diary?.entries.map((e) => ({ at: e.at })) ?? [],
      workouts: sessions.filter((x) => x.status !== "ABANDONED").map((x) => ({ startedAt: x.startedAt, endedAt: x.endedAt ?? null })) };
  }));
  return { place, history: nightHistory(nights, place) };
}

/** GRAYSON-STANDING-ORDERS-001: an order whose last date has passed, with the line the draft says once. */
export interface EndedOrder { factId: string; until: string; line: string }
const ENDED_SAID_FOR_DAYS = 7;

/**
 * GRAYSON-STANDING-ORDERS-001 (DN-3): applies his standing orders to a draft. Orders whose `until` passed leave the
 * draft (and are listed once, for a week, as ended); a plan an order would leave broken keeps the draft as it was.
 */
export async function ordersForDraft(plan: NightPlan, anchors: NightAnchors, earliestMs: number): Promise<{ plan: NightPlan; leftOff: string[]; ended: EndedOrder[] }> {
  const dayStart = mostRecentBoundaryAtOrBefore(new Date(anchors.dayStartedAt));
  const today = livedDayYmd(dayStart, (d) => d);
  const { inForce, ended } = standingOrders(await getMemoryFacts(), today);
  const weekAgo = livedDayYmd(new Date(dayStart.getTime() - ENDED_SAID_FOR_DAYS * 86_400_000), (d) => d);
  const endedLines = ended.filter((o) => o.until! >= weekAgo).map((o) => ({ factId: o.factId, until: o.until!, line: `Your order "${o.words}" ended ${orderDateWords(o.until!)}.` }));
  const clockMs = (minutes: number) => Date.parse(clockOnLivedDay(`${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`, dayStart.toISOString())!);
  const applied = applyStandingOrders(plan.blocks, inForce, { work: anchors.work, dayStartMs: dayStart.getTime(), earliestMs, clockMs });
  // A pre-shift meal an order moved past the shift's start is just a meal now.
  const shiftStart = anchors.shift ? Date.parse(anchors.shift.start) : null;
  const renamed = applied.blocks.map((b) => b.kind === "MEAL" && b.name === "Pre-shift meal" && b.source.startsWith("per your order") && shiftStart !== null && blockStartMs(b) >= shiftStart ? { ...b, name: "Meal" } : b);
  const next: NightPlan = { ...plan, blocks: sortBlocks(renamed) };
  if (nightPlanProblem(next)) return { plan, leftOff: [], ended: endedLines };
  return { plan: next, leftOff: applied.leftOff, ended: endedLines };
}

export interface NightPlanState { plan: NightPlan | null; eventId: string | null }

async function planEvents(dayId: string) {
  return (await db.events.where("beyondDayId").equals(dayId).toArray()).filter((e) => e.type === "NIGHT_PLAN_SET").sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
}

/** Tonight's approved plan (the latest save wins; a clear leaves none). */
export async function getNightPlan(dayId: string): Promise<NightPlanState> {
  const events = await planEvents(dayId);
  for (let i = events.length - 1; i >= 0; i--) {
    const payload = parseNightPlanSetPayload(events[i]!.payload);
    if (payload) return { plan: payload.plan, eventId: events[i]!.id };
  }
  return { plan: null, eventId: null };
}

async function write(dayId: string, action: NightPlanAction, plan: NightPlan | null, undoesEventId?: string): Promise<string> {
  const commandId = newId();
  const payload: NightPlanSetPayload = { commandId, action, plan, ...(undoesEventId ? { undoesEventId } : {}) };
  // Never store what the reader would skip: a bad payload would leave the previous plan in force without a word.
  if (!parseNightPlanSetPayload(payload)) throw fail("NIGHT_PLAN_INVALID", "Tonight's plan has a block BEYOND can't store. Check each name, time and length; nothing was saved.");
  return logEvent(dayId, "NIGHT_PLAN_SET", payload, "USER", commandId, undoesEventId);
}

/**
 * ADD TO MY NIGHT (and SAVE CHANGES). Only for the active lived day, and only when the shift and sleep it was drafted
 * against still stand. The shift, travel and get ready are re-placed from the app's own data (his lengths kept); the
 * sleep lock is checked here, so nothing can be stored inside his sleep, whoever asks.
 */
export async function commitNightPlan(plan: NightPlan, now = new Date()): Promise<{ eventId: string }> {
  // The anchors read Garmin, the schedule and past days: read them first, then write in one transaction that checks
  // the day is still the one the plan is for.
  const anchors = await getNightAnchors(now);
  if (!anchors || anchors.beyondDayId !== plan.beyondDayId) throw fail("NIGHT_PLAN_OTHER_DAY", "This plan was made for another day. Start a new one.");
  if (anchors.contextKey !== plan.contextKey) throw fail("NIGHT_PLAN_STALE", "Tonight changed (your shift or sleep). Start the plan again.");
  const flexible = plan.blocks.filter((b) => !FIXED_BLOCK_KINDS.includes(b.kind)).map((b) => ({ ...b, fixed: false, name: b.name.trim() }));
  const next: NightPlan = { ...plan, blocks: sortBlocks([...fixedBlocks(anchors, plan.blocks), ...flexible]) };
  const problem = nightPlanProblem(next);
  if (problem) throw fail("NIGHT_PLAN_INVALID", problem);
  return writeAtomically(DAY_WRITE_TABLES, async () => {
    const day = await db.beyondDays.get(plan.beyondDayId);
    if (!day || day.status !== "ACTIVE") throw fail("NIGHT_PLAN_OTHER_DAY", "This plan was made for another day. Start a new one.");
    const current = await getNightPlan(plan.beyondDayId);
    return { eventId: await write(plan.beyondDayId, current.plan ? "CHANGE" : "COMMIT", next) };
  });
}

/**
 * GRAYSON-SHIFT-TIMELINE-001 slice C part 2: MOVE SLEEP. He was out later than the plan's shift end; on his tap, the
 * plan's sleep block moves by that many minutes (its length kept), marked as his (byHand, "your move"), so a later save of
 * the plan keeps it. Refused (null) past SLEEP_MOVE_MAX_MINUTES; refused with the plan's own message when the moved sleep
 * would cover a block he planned after it. It stays a plan on the same lived day. UNDO is the plan's own.
 */
export const SLEEP_MOVE_MAX_MINUTES = 6 * 60;
export function moveNightSleep(dayId: string, minutes: number): Promise<{ eventId: string; start: string } | null> {
  return writeAtomically(DAY_WRITE_TABLES, async () => {
    const day = await db.beyondDays.get(dayId);
    if (!day || day.status !== "ACTIVE") throw fail("NIGHT_PLAN_OTHER_DAY", "That night has closed. Nothing was saved.");
    const current = await getNightPlan(dayId);
    const sleep = current.plan?.blocks.find((b) => b.kind === "SLEEP");
    if (!current.plan || !sleep || !Number.isInteger(minutes) || minutes <= 0 || minutes > SLEEP_MOVE_MAX_MINUTES) return null;
    const start = new Date(blockStartMs(sleep) + minutes * MINUTE).toISOString();
    const next: NightPlan = { ...current.plan, blocks: sortBlocks(current.plan.blocks.map((b) => (b.id === sleep.id ? { ...b, start, byHand: true as const, source: "your move" } : b))) };
    const problem = nightPlanProblem(next);
    if (problem) throw fail("NIGHT_PLAN_INVALID", problem);
    return { eventId: await write(dayId, "CHANGE", next), start };
  });
}

/** CLEAR TONIGHT'S PLAN (after his confirm). */
export function clearNightPlan(dayId: string): Promise<{ eventId: string } | null> {
  return writeAtomically(DAY_WRITE_TABLES, async () => {
    const current = await getNightPlan(dayId);
    if (!current.plan) return null;
    return { eventId: await write(dayId, "CLEAR", null) };
  });
}

/** UNDO (10 s): the plan as it stood before that save, or none. */
export function undoNightPlan(dayId: string, eventId: string): Promise<boolean> {
  return writeAtomically(DAY_WRITE_TABLES, async () => {
    const events = await planEvents(dayId);
    const at = events.findIndex((e) => e.id === eventId);
    if (at < 0 || at !== events.length - 1) return false;
    let before: NightPlan | null = null;
    for (let i = at - 1; i >= 0; i--) { const p = parseNightPlanSetPayload(events[i]!.payload); if (p) { before = p.plan; break; } }
    await write(dayId, "UNDO", before, eventId);
    return true;
  });
}

/** The next block from now, for TODAY's one line ("Next: Pre-shift meal at 16:00"). */
export function nextNightBlock(plan: NightPlan, now: Date): NightBlock | null {
  return sortBlocks(plan.blocks).find((b) => (b.kind === "SHIFT" ? blockStartMs(b) : blockEndMs(b)) > now.getTime()) ?? null;
}

/** GRAYSON-NIGHTPLAN-001 L7a part 2: one block Delta read from his words ("lift at 3:30 for an hour"). */
export interface NightBlockAsk { kind: NightBlockKind; name: string; time: string; minutes: number }

/** "15:30" on the lived day that started at `dayStart`: the first such clock time at or after the day's start. */
export function clockOnLivedDay(value: string, dayStart: string): string | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  const start = new Date(dayStart), at = new Date(start);
  at.setHours(Number(m[1]), Number(m[2]), 0, 0);
  if (at.getTime() < start.getTime()) at.setDate(at.getDate() + 1);
  return at.toISOString();
}

/**
 * Delta's night_plan card, made into a whole plan before it shows: the fixed blocks always come from BEYOND (his shift,
 * travel, get ready and sleep, with his own lengths kept), never from Delta's words; a flexible block he set by hand
 * stays as he set it; Delta's blocks fill the rest. A string goes back to Delta instead of a card. Never writes.
 */
export async function proposeNightPlan(asks: readonly NightBlockAsk[], now = new Date()): Promise<NightPlan | string> {
  const anchors = await getNightAnchors(now);
  if (!anchors) return "There's no lived day started yet; he starts the day first. Say so.";
  const saved = (await getNightPlan(anchors.beyondDayId)).plan;
  const kept = saved?.blocks ?? [];
  const same = (b: NightBlock, ask: NightBlockAsk) => b.name.toLowerCase() === ask.name.trim().toLowerCase();
  const his = kept.filter((b) => !b.fixed && b.byHand);
  // Review of #1102 (2): every flexible block already on tonight's plan stays unless the new card renames it; before,
  // only his hand-set blocks did, so "add a call at 19:00" dropped the earlier pre-shift meal.
  const earlier = kept.filter((b) => !b.fixed && !b.byHand && !asks.some((ask) => same(b, ask)));
  const blocks: NightBlock[] = [...fixedBlocks(anchors, kept), ...his, ...earlier];
  const handHeld: string[] = [];
  let added = 0;
  for (const ask of asks) {
    if (!FLEXIBLE_BLOCK_KINDS.includes(ask.kind)) continue;
    const mine = his.find((b) => same(b, ask));
    if (mine) { handHeld.push(mine.name); continue; }
    const start = clockOnLivedDay(ask.time, anchors.dayStartedAt);
    if (!start) return `"${ask.time}" isn't a time on tonight's lived day; use HH:MM, 24-hour.`;
    blocks.push({ id: newId(), kind: ask.kind, name: ask.name.trim().slice(0, BLOCK_NAME_MAX), start, minutes: Math.round(ask.minutes), fixed: false, source: "from Delta" });
    added++;
  }
  // Review of #1102 (3): a change to a block he set by hand isn't made, and Delta is told why instead of a card that
  // looks unchanged.
  if (added === 0 && handHeld.length > 0) return `${handHeld.join(", ")} ${handHeld.length === 1 ? "is" : "are"} his own edit; he changes ${handHeld.length === 1 ? "it" : "them"} on the sheet (TODAY › tonight's plan › EDIT). Tell him that; don't propose it again.`;
  const plan: NightPlan = { beyondDayId: anchors.beyondDayId, blocks: sortBlocks(blocks), contextKey: anchors.contextKey };
  const problem = nightPlanProblem(plan);
  if (problem) {
    // Review of #1102 (5): when the clash is with a block already on his plan (not one Delta just asked for), say so;
    // Delta can't move his blocks.
    const without = nightPlanProblem({ ...plan, blocks: sortBlocks(blocks.filter((b) => b.source !== "from Delta" || kept.some((k) => k.id === b.id))) });
    const facts = `His sleep is ${hhmm(Date.parse(anchors.sleep.start))} for ${anchors.sleep.minutes} minutes${anchors.shift ? `; his shift is ${hhmm(Date.parse(anchors.shift.start))}–${hhmm(Date.parse(anchors.shift.end))}` : ""}.`;
    if (without) return `${without} ${facts} That block is already on his plan, not one you asked for; he moves it on the sheet. Tell him that.`;
    return `${problem} ${facts} Propose again without it.`;
  }
  return plan;
}

const hhmm = (ms: number) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

// Delta's card opens TONIGHT'S PLAN with its blocks; TODAY takes the offer when it shows (the rough week's pattern).
// Review of #1102 (1): an offer TODAY couldn't show (a workout, a reset, shift-down) expires after a few minutes instead of
// popping the sheet open whenever the plan next shows, maybe hours later. Nothing is lost: it was never saved.
export const NIGHT_PLAN_OFFER_MS = 5 * 60_000;
let offered: { plan: NightPlan; at: number } | null = null;
const offerListeners = new Set<() => void>();
export function offerNightPlan(plan: NightPlan, now = Date.now()): void { offered = { plan, at: now }; offerListeners.forEach((l) => l()); }
export function onOfferedNightPlan(listener: () => void): () => void { offerListeners.add(listener); return () => { offerListeners.delete(listener); }; }
export function takeOfferedNightPlan(now = Date.now()): NightPlan | null {
  const o = offered;
  offered = null;
  return o && now - o.at <= NIGHT_PLAN_OFFER_MS ? o.plan : null;
}
