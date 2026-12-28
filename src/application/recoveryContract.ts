import { livedDayDates } from "./lifeTransition";
import { db } from "../persistence/db";

/**
 * LIFE-STATE-003: the recovery contract, offered when slice 2 names RUN OVER. A short, optional set of plan items for
 * the first full day off: sleep first, easy training or rest, and a light day. The operator picks which, sees them,
 * and they're written only on CONFIRM through the existing plan-item path. Nothing changes the schedule or the
 * training programme, and it's never an Engine input.
 */
export interface ContractItem { key: "SLEEP" | "TRAINING" | "LIGHT"; title: string; description: string }

export const RECOVERY_CONTRACT: readonly ContractItem[] = [
  { key: "SLEEP", title: "Sleep first", description: "From your recovery contract: main sleep before anything else." },
  { key: "TRAINING", title: "Easy training or rest", description: "From your recovery contract: no hard session. Your programme is unchanged." },
  { key: "LIGHT", title: "Keep the day light", description: "From your recovery contract: nothing new booked." },
];

/**
 * The date the contract's items are planned for: the second calendar date the recovery lived day covers, which for a
 * 16:30 lived day is the first full day off (review of #495: a Friday-evening item should still read as planned on
 * Saturday daytime).
 */
export const contractDate = (now: Date) => livedDayDates(now)[1]!;

/** GRAYSON-DAY-OFF-SHAPE-001: the note UNDO on Shape today? lets its items go with. */
export const SHAPE_UNDONE_NOTE = "Undone from Shape today";

/**
 * Read only: whether any contract item is already planned in this lived day, in any status (done or let go counts
 * too), so it isn't offered twice. One that Shape today?'s UNDO let go doesn't count: UNDO takes the keep back, so the
 * contract is offered again (review note #1078).
 */
export async function hasRecoveryContract(now: Date): Promise<boolean> {
  return (await plannedContractTitles(now)).length > 0;
}

/** The contract items planned for this lived day, by title, in the contract's order (same rule as above). */
export async function plannedContractTitles(now: Date): Promise<string[]> {
  const dates = livedDayDates(now);
  const rows = (await db.obligations.toArray()).filter((o) => !!o.plannedAt && dates.includes(o.plannedAt)
    && !(o.status === "RELEASED" && o.resolutionNote === SHAPE_UNDONE_NOTE));
  return RECOVERY_CONTRACT.filter((i) => rows.some((o) => o.title === i.title)).map((i) => i.title);
}
