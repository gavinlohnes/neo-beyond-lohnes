import { supersetGroups } from "../../../domain/workout/workoutChanges";

/**
 * GRAYSON-SUPERSETS-001 (PR A): supersets come up by themselves. After a set of one exercise in a superset, the next
 * exercise in the group that still has a set left this round comes up, with a short rest to get to it. After the
 * round, the exercise's own rest runs and the group's first exercise with sets left comes back. Pure: TRAIN gives it
 * today's plan and the sets logged.
 */

/** Gavin's pick, 2026-12-13: 30 seconds between the exercises of a round, to get between stations. Not a setting. */
export const SUPERSET_ROUND_REST_SECONDS = 30;

export interface RoundExercise {
  exerciseId: string;
  sets: number;
  supersetWithNext?: boolean | undefined;
}

/**
 * Today's superset groups, as lists of exercise ids in today's order (two or more each). A pair counts only where the
 * routine as the workout started has the same two slots next to each other, linked: so a REDUCED cut, an ADD after a
 * flagged exercise, or a removed partner never makes one. `slotOf` maps a swapped-in exercise to the routine slot it
 * took. A swap that kept the old exercise's done sets leaves both in today's plan next to each other: one slot.
 */
export function todaySupersetGroups(today: readonly RoundExercise[], routineBase: readonly RoundExercise[], slotOf: Readonly<Record<string, string>> = {}): string[][] {
  const slot = (id: string) => slotOf[id] ?? id;
  // Units: runs of today's exercises in the same routine slot.
  const units: { slot: string; ids: string[] }[] = [];
  for (const ex of today) {
    const last = units.at(-1);
    if (last && last.slot === slot(ex.exerciseId)) last.ids.push(ex.exerciseId);
    else units.push({ slot: slot(ex.exerciseId), ids: [ex.exerciseId] });
  }
  const linked = (from: string, to: string) => {
    const at = routineBase.findIndex((ex) => ex.exerciseId === from);
    return at >= 0 && !!routineBase[at]!.supersetWithNext && routineBase[at + 1]?.exerciseId === to;
  };
  const chained = units.map((unit, i) => ({ ...unit, supersetWithNext: i < units.length - 1 && linked(unit.slot, units[i + 1]!.slot) }));
  return supersetGroups(chained).filter((group) => group.length > 1).map((group) => group.flatMap((unit) => unit.ids));
}

/** The first working set number not logged yet, or null when the exercise is done. */
export function nextSetDue(ex: RoundExercise, logged: ReadonlySet<number>): number | null {
  for (let n = 1; n <= ex.sets; n++) if (!logged.has(n)) return n;
  return null;
}

/**
 * What comes up after set `setNumber` of `exerciseId`:
 * - PARTNER: the next exercise in the group with a set left this round (its next set due is this round or earlier,
 *   looking past the group's end back to its start), after a SUPERSET_ROUND_REST_SECONDS rest.
 * - ROUND_END: the round is over; the exercise's own rest runs, then the group's first exercise with sets left.
 * - null: not in a group, the group is done, or only this exercise has sets left (it carries on alone, as any
 *   exercise does).
 */
export type RoundNext = { kind: "PARTNER" | "ROUND_END"; exerciseId: string; setNumber: number };

export function afterSupersetSet(group: readonly RoundExercise[], loggedFor: (exerciseId: string) => ReadonlySet<number>, exerciseId: string, setNumber: number): RoundNext | null {
  const at = group.findIndex((ex) => ex.exerciseId === exerciseId);
  if (at < 0) return null;
  const due = group.map((ex) => ({ ex, n: nextSetDue(ex, loggedFor(ex.exerciseId)) }));
  const left = due.filter((d) => d.n !== null);
  if (left.length === 0 || (left.length === 1 && left[0]!.ex.exerciseId === exerciseId)) return null;
  // The next in the group that still owes this round's set; one behind (after a jump) counts too, from the top.
  const partner = [...due.slice(at + 1), ...due.slice(0, at)].find((d) => d.n !== null && d.n <= setNumber);
  if (partner) return { kind: "PARTNER", exerciseId: partner.ex.exerciseId, setNumber: partner.n! };
  return { kind: "ROUND_END", exerciseId: left[0]!.ex.exerciseId, setNumber: left[0]!.n! };
}

/**
 * The cue under the exercise's name while two or more in its group have sets left: "then" the next one in the group,
 * or "back to" the group's first with sets left on the group's last. Null otherwise.
 */
export function supersetCue(group: readonly RoundExercise[], loggedFor: (exerciseId: string) => ReadonlySet<number>, exerciseId: string): { kind: "THEN" | "BACK_TO"; exerciseId: string } | null {
  const at = group.findIndex((ex) => ex.exerciseId === exerciseId);
  if (at < 0) return null;
  const left = group.filter((ex) => nextSetDue(ex, loggedFor(ex.exerciseId)) !== null);
  if (left.length < 2 || !left.some((ex) => ex.exerciseId === exerciseId)) return null;
  const then = group.slice(at + 1).find((ex) => nextSetDue(ex, loggedFor(ex.exerciseId)) !== null);
  return then ? { kind: "THEN", exerciseId: then.exerciseId } : { kind: "BACK_TO", exerciseId: left[0]!.exerciseId };
}
