import { RRule } from "rrule";
import { INTENT_WRITE_TABLES, writeAtomically } from "./atomicWrite";
import { createObligation } from "./intentCommands";
import { getObligations } from "./intentQueries";
import { isClockTime } from "./bridgePlan";
import { getMemories, rememberFact } from "./alfred/alfredMemory";
import { formatLocalDate } from "../engine/scheduledContext";
import type { AlfredMemory } from "../domain/alfred/types";
import type { Obligation } from "../domain/intent/types";

/**
 * HOME-001 (owner go 2026-10-31, "Go home"): keep the house running with records BEYOND already has.
 * A home item is a HOME fact Alfred keeps (filter size, model number, who to call) and, if it
 * repeats, an ordinary repeating commitment titled "Home: …", saved together on the operator's
 * confirm. The visible "Home: " title is how the Home view finds them again, also after a repeat
 * creates the next one. No new store, no nagging, nothing marked overdue beyond its own date.
 */

export const HOME_PREFIX = "Home: ";
export const REPEAT_UNITS = ["WEEKS", "MONTHS", "YEARS"] as const;
export type RepeatUnit = (typeof REPEAT_UNITS)[number];
export interface HomeItemInput {
  item: string;
  details?: string | undefined;
  repeat?: { every: number; unit: RepeatUnit; firstDue: string } | undefined;
  /** GRAYSON-C3.4a: HH:MM on the due day (REMIND-AT-001's remindAt). Only with a repeat; an omitted time uses the existing 16:00 default. */
  remindAt?: string | undefined;
  /**
   * GRAYSON-SEASON-PACKS-001: false keeps the details as the reminder's words only, with no HOME fact. Defaults to
   * true, so a job typed by hand still keeps its details as something BEYOND knows about the house.
   */
  keepFact?: boolean | undefined;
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
const UNIT_WORD: Record<RepeatUnit, [string, string]> = { WEEKS: ["week", "weeks"], MONTHS: ["month", "months"], YEARS: ["year", "years"] };
export const describeRepeat = (every: number, unit: RepeatUnit) => `every ${every === 1 ? UNIT_WORD[unit][0] : `${every} ${UNIT_WORD[unit][1]}`}`;

/** An anchored rule (DTSTART on the first due date), the same form buildRecurrenceRule writes. */
export function repeatRule(every: number, unit: RepeatUnit, firstDue: string): string {
  const freq = unit === "WEEKS" ? RRule.WEEKLY : unit === "MONTHS" ? RRule.MONTHLY : RRule.YEARLY;
  return new RRule({ freq, interval: every, dtstart: new Date(`${firstDue}T00:00:00Z`) }).toString();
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
  return { item, details, repeat: r, remindAt, keepFact: input.keepFact !== false };
}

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

async function writeHomeItem({ item, details, repeat, remindAt, keepFact }: ReturnType<typeof validate>) {
  const memory = details && keepFact ? await rememberFact(`${item}: ${details}`, "HOME", "HOME") : null;
  const reminder = repeat ? await createObligation({
    title: `${HOME_PREFIX}${item}`,
    dueAt: repeat.firstDue,
    ...(remindAt ? { remindAt } : {}),
    recurrence: { rrule: repeatRule(repeat.every, repeat.unit, repeat.firstDue) },
    ...(details ? { description: details } : {}),
  }) : null;
  return { memory, reminder };
}

/** GRAYSON-HOME-LASTDONE-001: one past done of a home job, on his local date, with the note he left. */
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
    .map((o) => ({ on: formatLocalDate(new Date(o.resolvedAt!)), ...(o.resolutionNote?.trim() ? { note: o.resolutionNote.trim() } : {}) }));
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
