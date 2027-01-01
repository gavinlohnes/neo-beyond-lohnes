import { formatLocalDate } from "../engine/scheduledContext";
import { mostRecentBoundaryAtOrBefore } from "../engine/dayRollover";

/**
 * GRAYSON-WEEKLY-REVIEW-V2-001 slice B: PLAN FOR IT. On WEEK IN REVIEW, a Delta notice he chooses (grey, never
 * preselected) is carried into the 16:30 briefings of the week ahead, word for word, so he sees his own pattern when he
 * plans the night. Nothing else reads it: not the Engine, recommendations, Delta or the close. This phone only (one
 * week's state, like tonight's home pick); TAKE IT OFF and UNDO remove it.
 */
export const PLAN_FOR_IT_KEY = "beyond.planForIt.v1";
/** Kept at most; the oldest go first. */
export const PLAN_FOR_IT_MAX = 12;

export interface PlanForIt {
  id: string;
  /** The notice as he read it. */
  line: string;
  /** First and last lived dates (YYYY-MM-DD) whose 16:30 briefing shows it. */
  from: string;
  until: string;
}

const valid = (p: unknown): p is PlanForIt => {
  const x = p as Partial<PlanForIt> | null;
  return !!x && typeof x.id === "string" && typeof x.line === "string" && x.line.length > 0 && x.line.length <= 400
    && typeof x.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x.from) && typeof x.until === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x.until);
};

export function readPlanForIt(): PlanForIt[] {
  try {
    const raw = JSON.parse(localStorage.getItem(PLAN_FOR_IT_KEY) ?? "[]") as unknown;
    return Array.isArray(raw) ? raw.filter(valid) : [];
  } catch { return []; }
}
function save(items: readonly PlanForIt[]): void {
  localStorage.setItem(PLAN_FOR_IT_KEY, JSON.stringify(items.slice(-PLAN_FOR_IT_MAX)));
}

/**
 * The plan for this notice that covers any of these dates, if he already added it. Review of #1123: the week ahead
 * moves a day each calendar day, so the same notice with overlapping dates is the same plan (never a second line, and
 * TAKE IT OFF reaches it).
 */
export function findPlanForIt(items: readonly PlanForIt[], line: string, from: string, until: string): PlanForIt | undefined {
  return items.find((p) => p.line === line && p.from <= until && from <= p.until);
}

/** PLAN FOR IT: add the notice for these dates (the same one twice is one). Returns its id. */
export function addPlanForIt(line: string, from: string, until: string): string {
  const items = readPlanForIt();
  const same = findPlanForIt(items, line, from, until);
  if (same) return same.id;
  const id = `pfi-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  save([...items, { id, line, from, until }]);
  return id;
}

/** TAKE IT OFF / UNDO. */
export function removePlanForIt(id: string): boolean {
  const items = readPlanForIt();
  const next = items.filter((p) => p.id !== id);
  if (next.length === items.length) return false;
  save(next);
  return true;
}

/** Pure: the plans whose dates hold this lived date, in the order he added them. */
export function plansOn(items: readonly PlanForIt[], livedDate: string): PlanForIt[] {
  return items.filter((p) => p.from <= livedDate && livedDate <= p.until);
}

/** The plans for the lived day `now` is in (16:30 to 16:30). */
export function getPlanForItNow(now: Date = new Date()): PlanForIt[] {
  return plansOn(readPlanForIt(), formatLocalDate(mostRecentBoundaryAtOrBefore(now)));
}
