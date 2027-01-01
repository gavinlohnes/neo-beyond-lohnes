import { INTENT_WRITE_TABLES, writeAtomically } from "./atomicWrite";
import { createObligation, modifyObligation, releaseObligation, reopenReleasedObligation } from "./intentCommands";
import { getObligation, getObligations } from "./intentQueries";
import { isClockTime } from "./bridgePlan";
import { getMemories, rememberFact } from "./alfred/alfredMemory";
import { formatLocalDate } from "../engine/scheduledContext";
import { doneDay, repeatRule, restDate, type CountsFrom, type RepeatUnit } from "./homeRepeat";
import type { AlfredMemory } from "../domain/alfred/types";
import type { Obligation, RecurrenceRule } from "../domain/intent/types";
import { matchStepLines, STEP_TEXT_MAX, STEPS_MAX, type ObligationStep } from "../domain/intent/homeSteps";
import { newId } from "./commands";
import { isValidLeadDays } from "../domain/intent/leadDays";

/**
 * HOME-001 (owner go 2026-10-31, "Go home"): keep the house running with records BEYOND already has.
 * A home item is a HOME fact Alfred keeps (filter size, model number, who to call) and, if it
 * repeats, an ordinary repeating commitment titled "Home: …", saved together on the operator's
 * confirm. The visible "Home: " title is how the Home view finds them again, also after a repeat
 * creates the next one. No new store, no nagging, nothing marked overdue beyond its own date.
 */

export const HOME_PREFIX = "Home: ";
export { describeRepeat, REPEAT_UNITS, repeatOf, repeatRule, type CountsFrom, type RepeatUnit } from "./homeRepeat";
export interface HomeItemInput {
  item: string;
  details?: string | undefined;
  /** GRAYSON-HOME-FROM-DONE-001: `countsFrom` is what the next one counts from; the due date unless he says so. */
  repeat?: { every: number; unit: RepeatUnit; firstDue: string; countsFrom?: CountsFrom | undefined } | undefined;
  /** GRAYSON-C3.4a: HH:MM on the due day (REMIND-AT-001's remindAt). Only with a repeat; an omitted time uses the existing 16:00 default. */
  remindAt?: string | undefined;
  /**
   * GRAYSON-SEASON-PACKS-001: false keeps the details as the reminder's words only, with no HOME fact. Defaults to
   * true, so a job typed by hand still keeps its details as something BEYOND knows about the house.
   */
  keepFact?: boolean | undefined;
  /** GRAYSON-COMING-UP-001: Show it early, whole days 3 to 60. Only with a repeat; missing means the usual two days. */
  leadDays?: number | undefined;
  /** GRAYSON-HOME-STEPS-001: the job's steps in his words, one each. Only with a repeat. */
  steps?: readonly string[] | undefined;
}

/**
 * A real calendar date in YYYY-MM-DD. Review of #360: Date.parse rolls "2027-02-30" over to
 * March 2, so the date must read back unchanged, not just look right.
 */
export function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function validate(input: HomeItemInput) {
  const item = input.item.trim(), details = input.details?.trim() || undefined;
  if (!item) throw new Error("ITEM_REQUIRED: say what this is.");
  if (item.length > 80) throw new Error("ITEM_TOO_LONG: keep the name short.");
  if (!details && !input.repeat) throw new Error("NOTHING_TO_KEEP: add details, a repeat, or both.");
  if (input.keepFact === false && !input.repeat) throw new Error("NOTHING_TO_KEEP: without a fact, a job needs a repeat.");
  const r = input.repeat;
  if (r && (!Number.isInteger(r.every) || r.every < 1 || r.every > 60)) throw new Error("INVALID_REPEAT: repeat every 1 to 60.");
  if (r && !isRealDate(r.firstDue)) throw new Error("INVALID_DATE: give a real next due date.");
  const remindAt = input.remindAt?.trim() || undefined;
  if (remindAt && !r) throw new Error("REMIND_AT_NEEDS_REPEAT: an alert time goes with a repeating job.");
  if (remindAt && !isClockTime(remindAt)) throw new Error("INVALID_TIME: give the alert time as HH:MM.");
  const leadDays = input.leadDays ?? undefined;
  if (leadDays !== undefined && !r) throw new Error("LEAD_NEEDS_REPEAT: showing early goes with a repeating job.");
  if (leadDays !== undefined && !isValidLeadDays(leadDays)) throw new Error("INVALID_LEAD: show it early takes 3 to 60 days.");
  const steps = (input.steps ?? []).map((s) => s.trim()).filter(Boolean);
  if (steps.length && !r) throw new Error("STEPS_NEED_REPEAT: steps go with a repeating job.");
  if (steps.length > STEPS_MAX) throw new Error(`TOO_MANY_STEPS: a job takes ${STEPS_MAX} steps at most. Nothing was saved.`);
  if (steps.some((s) => s.length > STEP_TEXT_MAX)) throw new Error(`STEP_TOO_LONG: a step is ${STEP_TEXT_MAX} characters at most. Nothing was saved.`);
  return { item, details, repeat: r, remindAt, keepFact: input.keepFact !== false, leadDays, steps };
}

const homeRecurrence = (every: number, unit: RepeatUnit, firstDue: string, countsFrom: CountsFrom | undefined): RecurrenceRule =>
  ({ rrule: repeatRule(every, unit, firstDue), ...(countsFrom === "DONE" ? { from: "DONE" as const } : {}) });

const HOME_WRITE_TABLES = ["alfredMemories", "beyondDays", ...INTENT_WRITE_TABLES];

/** The fact (if any) and the repeating reminder (if any), together or not at all. */
export async function addHomeItem(input: HomeItemInput): Promise<{ memory: AlfredMemory | null; reminder: Obligation | null }> {
  const valid = validate(input);
  // Keep the callback async and awaiting: Dexie follows native await only inside it, and a plain
  // `() => writeHomeItem(valid)` commits the transaction early (PrematureCommitError).
  return writeAtomically(HOME_WRITE_TABLES, async () => await writeHomeItem(valid));
}

/**
 * GRAYSON-SEASON-PACKS-001: several home jobs on one confirm, all or none. Every job is checked before anything
 * is written, so one bad job saves nothing.
 */
export async function addHomeItems(inputs: readonly HomeItemInput[]): Promise<{ memory: AlfredMemory | null; reminder: Obligation | null }[]> {
  if (inputs.length === 0) throw new Error("NOTHING_TO_KEEP: tick at least one job.");
  const valid = inputs.map(validate);
  return writeAtomically(HOME_WRITE_TABLES, async () => {
    const saved = [];
    for (const one of valid) saved.push(await writeHomeItem(one));
    return saved;
  });
}

async function writeHomeItem({ item, details, repeat, remindAt, keepFact, leadDays, steps }: ReturnType<typeof validate>) {
  const memory = details && keepFact ? await rememberFact(`${item}: ${details}`, "HOME", "HOME") : null;
  const reminder = repeat ? await createObligation({
    title: `${HOME_PREFIX}${item}`,
    dueAt: repeat.firstDue,
    ...(remindAt ? { remindAt } : {}),
    ...(leadDays !== undefined ? { leadDays } : {}),
    ...(steps.length ? { steps: matchStepLines(undefined, steps, newId) } : {}),
    recurrence: homeRecurrence(repeat.every, repeat.unit, repeat.firstDue, repeat.countsFrom),
    ...(details ? { description: details } : {}),
  }) : null;
  return { memory, reminder };
}

/** GRAYSON-HOME-LASTDONE-001: one past done of a home job, on his lived day (16:30 to 16:30), with the note he left. */
export interface HomeDone { on: string; note?: string }
export const HOME_HISTORY_MAX = 10;

/**
 * Pure. The dones of one home job: SATISFIED "Home: " obligations with exactly this title, newest first, at most 10.
 * Occurrences carry no series id, so the exact title is the join (a renamed job starts a fresh history). RELEASED
 * ("not a task") instances are not dones.
 */
export function homeHistory(all: readonly Obligation[], title: string): HomeDone[] {
  return all
    .filter((o) => o.status === "SATISFIED" && o.title === title && o.title.startsWith(HOME_PREFIX) && o.resolvedAt)
    .sort((a, b) => b.resolvedAt!.localeCompare(a.resolvedAt!) || b.id.localeCompare(a.id))
    .slice(0, HOME_HISTORY_MAX)
    .map((o) => ({ on: doneDay(new Date(o.resolvedAt!)), ...(o.resolutionNote?.trim() ? { note: o.resolutionNote.trim() } : {}) }));
}

export interface HomeView {
  /**
   * Open "Home: " commitments, soonest first, with whole days until each (negative: still open after its date).
   * GRAYSON-HOME-LASTDONE-001: with its last done and its dones (newest first, up to 10).
   */
  due: { reminder: Obligation; daysAway: number | null; lastDone?: HomeDone; history: HomeDone[]; doneCount: number }[];
  /** What the operator asked Alfred to keep about the home, newest first. */
  facts: AlfredMemory[];
}

export async function getHomeView(now = new Date()): Promise<HomeView> {
  const today = formatLocalDate(now);
  // One obligations read for the whole view: the open jobs and their past dones both come from it.
  const [all, memories] = await Promise.all([getObligations(), getMemories()]);
  const tasks = all.filter((o) => o.status === "OPEN" || o.status === "WAITING");
  const days = (date: string) => Math.round((Date.parse(`${date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
  const doneCount = (title: string) => all.filter((o) => o.status === "SATISFIED" && o.title === title && o.resolvedAt).length;
  return {
    due: tasks.filter((t) => t.title.startsWith(HOME_PREFIX))
      .map((t) => { const history = homeHistory(all, t.title); return { reminder: t, daysAway: t.dueAt ? days(t.dueAt) : null, ...(history[0] ? { lastDone: history[0] } : {}), history, doneCount: doneCount(t.title) }; })
      .sort((a, b) => (a.reminder.dueAt ?? "9999").localeCompare(b.reminder.dueAt ?? "9999")),
    facts: memories.filter((m) => m.topic === "HOME").reverse(),
  };
}

/** GRAYSON-COMING-UP-001: `leadDays` null takes Show it early off; left out keeps what the job has, as `countsFrom` does. */
export interface HomeJobEdit { item: string; details?: string | undefined; every: number; unit: RepeatUnit; nextDue: string; remindAt?: string | undefined; leadDays?: number | null | undefined; countsFrom?: CountsFrom | undefined; /** One per line; left out keeps the job's own, empty takes them off. */ steps?: readonly string[] | undefined }
/** What EDIT changed, so UNDO can put the job back exactly. */
export interface HomeJobUndo { obligationId: string; afterUpdatedAt: string; before: { title: string; description?: string; dueAt?: string; remindAt?: string; rrule?: string; from?: "DONE"; leadDays?: number; plannedAt?: string; steps?: ObligationStep[] } }

const jobBefore = (job: Obligation): HomeJobUndo["before"] => ({
  title: job.title, ...(job.description ? { description: job.description } : {}),
  ...(job.dueAt ? { dueAt: job.dueAt } : {}), ...(job.remindAt ? { remindAt: job.remindAt } : {}),
  ...(job.recurrence ? { rrule: job.recurrence.rrule, ...(job.recurrence.from ? { from: job.recurrence.from } : {}) } : {}),
  ...(job.leadDays !== undefined ? { leadDays: job.leadDays } : {}), ...(job.plannedAt ? { plannedAt: job.plannedAt } : {}),
  ...(job.steps ? { steps: job.steps } : {}),
});

async function openHomeJob(obligationId: string) {
  const job = await getObligation(obligationId);
  if (!job || !job.title.startsWith(HOME_PREFIX)) throw new Error("HOME_JOB_NOT_FOUND: that home job could not be found.");
  if (job.status !== "OPEN" && job.status !== "WAITING") throw new Error("HOME_JOB_RESOLVED: that home job is already done or removed.");
  return job;
}

/**
 * GRAYSON-HOME-PEOPLE-EDIT-001: EDIT a home job. Changes the open reminder itself (never adds a second), through
 * modifyObligation: the "Home: " title, its details, the next due date, the alert time, and the repeat rebuilt from
 * the new repeat and next due date. Past done ones stay as they were; the next one is made from the new rule.
 */
export async function editHomeItem(obligationId: string, input: HomeJobEdit): Promise<HomeJobUndo> {
  const valid = validate({ item: input.item, details: input.details, repeat: { every: input.every, unit: input.unit, firstDue: input.nextDue }, remindAt: input.remindAt,
    ...(typeof input.leadDays === "number" ? { leadDays: input.leadDays } : {}), steps: input.steps });
  // Read and written together, so a step he ticks at the same moment isn't lost.
  return writeAtomically(INTENT_WRITE_TABLES, async () => {
    const job = await openHomeJob(obligationId);
    // modifyObligation can't clear a description, so emptied details would silently keep the old ones.
    if (!valid.details && job.description) throw new Error("DETAILS_CANNOT_BE_EMPTIED: details can be changed here, not emptied. Nothing changed.");
    const before = jobBefore(job);
    const after = await modifyObligation(obligationId, {
      title: `${HOME_PREFIX}${valid.item}`,
      ...(valid.details ? { description: valid.details } : {}),
      dueAt: valid.repeat!.firstDue,
      recurrence: homeRecurrence(valid.repeat!.every, valid.repeat!.unit, valid.repeat!.firstDue, input.countsFrom ?? (job.recurrence?.from === "DONE" ? "DONE" : "DUE")),
      remindAt: valid.remindAt ?? null,
      ...(input.leadDays !== undefined ? { leadDays: valid.leadDays ?? null } : {}),
      ...(input.steps !== undefined ? { steps: matchStepLines(job.steps, valid.steps, newId) } : {}),
    });
    return { obligationId, afterUpdatedAt: after.updatedAt, before };
  });
}

/** UNDO after EDIT: the job as it was before the change. */
export async function undoHomeItemEdit(undo: HomeJobUndo): Promise<void> {
  // Read and written together, as EDIT is.
  await writeAtomically(INTENT_WRITE_TABLES, async () => {
    const job = await openHomeJob(undo.obligationId);
    if (job.updatedAt !== undo.afterUpdatedAt) throw new Error("CHANGED_SINCE: it changed again since, so nothing was undone.");
    const b = undo.before;
    await modifyObligation(undo.obligationId, {
      title: b.title, ...(b.description ? { description: b.description } : {}), ...(b.dueAt ? { dueAt: b.dueAt } : {}),
      ...(b.rrule ? { recurrence: { rrule: b.rrule, ...(b.from ? { from: b.from } : {}) } } : {}), remindAt: b.remindAt ?? null, leadDays: b.leadDays ?? null, plannedAt: b.plannedAt ?? null, steps: b.steps ?? null,
    });
  });
}

/** GRAYSON-HOME-STEPS-001: tick one step of an open home job, or untick it. Read and written together, so quick taps on two steps both stick. */
export async function tickHomeStep(obligationId: string, stepId: string, done: boolean): Promise<void> {
  await writeAtomically(INTENT_WRITE_TABLES, async () => {
    const job = await openHomeJob(obligationId);
    const step = job.steps?.find((s) => s.id === stepId);
    if (!step) throw new Error("STEP_NOT_FOUND: that step isn't on this job any more.");
    if (!!step.done === done) return;
    await modifyObligation(obligationId, { steps: job.steps!.map((s) => s.id === stepId ? { id: s.id, text: s.text, ...(done ? { done: true as const } : {}) } : s) });
  });
}

/**
 * GRAYSON-HOME-REST-001: rest a repeating home job until a later day. Only its next due date moves, to its own first
 * repeat date on or after that day; the repeat and everything else on it stay as they are. A day he had planned it for
 * goes too, or it would still show on that day. Never brings a job forward. UNDO is EDIT's.
 */
export async function restHomeItem(obligationId: string, until: string, now = new Date()): Promise<{ undo: HomeJobUndo; next: string }> {
  if (!isRealDate(until) || until <= formatLocalDate(now)) throw new Error("INVALID_DATE: pick a day after today. Nothing changed.");
  const job = await openHomeJob(obligationId);
  if (!job.recurrence) throw new Error("NO_REPEAT: this job doesn't repeat. Use NEW DATE. Nothing changed.");
  // A due date can't be taken away again (`modifyObligation`), so UNDO couldn't put this one back.
  if (!job.dueAt) throw new Error("NO_DATE: this job has no due date to move. Use NEW DATE. Nothing changed.");
  // Against the day he named, not where it would land: NEW DATE can leave a job due off its own repeat dates.
  if (job.dueAt >= until) throw new Error("ALREADY_LATER: it isn't due before then anyway. Nothing changed.");
  const next = restDate(job.recurrence, until);
  if (!next) throw new Error("REPEAT_HAS_END: this job's end can't be kept here yet. Nothing changed.");
  const after = await modifyObligation(obligationId, { dueAt: next, ...(job.plannedAt ? { plannedAt: null } : {}) });
  return { undo: { obligationId, afterUpdatedAt: after.updatedAt, before: jobBefore(job) }, next };
}

/** GRAYSON-HOME-PEOPLE-EDIT-001: REMOVE a home job. A release ("Removed in Home"), so no next one is made; UNDO reopens it. */
export async function removeHomeItem(obligationId: string): Promise<void> {
  await openHomeJob(obligationId);
  await releaseObligation(obligationId, "Removed in Home");
}

/** UNDO after REMOVE: the job is back with its date and repeat. */
export async function undoHomeItemRemove(obligationId: string): Promise<void> {
  await reopenReleasedObligation(obligationId);
}
