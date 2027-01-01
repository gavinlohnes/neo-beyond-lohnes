import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { getPerformedSets } from "../../src/application/trainQueries";
import { correctSet } from "../../src/application/trainFixCommands";
import { confirmFixSet, describeFixSet, resolveFixSet, type FixSetProposal } from "../../src/application/alfred/fixSet";
import { runReadTool, toProposal, undoSavedLog } from "../../src/application/alfred/alfredActions";
import { db } from "../../src/persistence/db";

/**
 * GRAYSON-TELL-DELTA-FIX-001 part 3: fix one logged set by telling Delta, through TRAIN's own set fixes. Invented
 * numbers. November 2026, local times.
 */
const CHEST = "machine-chest-press";
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  localStorage.clear();
  await db.open();
  await db.transaction("rw", db.tables, async () => { for (const t of db.tables) await t.clear(); });
});
afterEach(() => vi.useRealTimers());

async function workout(finish = true) {
  vi.setSystemTime(at(23, 17));
  const day = await startDay();
  await submitCheckIn(day.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  vi.setSystemTime(at(23, 18));
  const s = await startWorkout(day.id, "A", "STANDARD");
  vi.setSystemTime(at(23, 18, 1)); await logSet(day.id, s.id, CHEST, 1, 100, 8);
  vi.setSystemTime(at(23, 18, 3)); await logSet(day.id, s.id, CHEST, 2, 100, 5);
  if (finish) { vi.setSystemTime(at(23, 18, 30)); await completeWorkout(day.id, s.id, "STANDARD", "COMPLETED"); }
  vi.setSystemTime(at(23, 21));
  const sets = await getPerformedSets(s.id);
  return { day, session: s, first: sets.find((x) => x.setNumber === 1)!, second: sets.find((x) => x.setNumber === 2)! };
}
const ask = (input: Record<string, unknown>) => toProposal("fix_set", input) as FixSetProposal;
async function card(input: Record<string, unknown>) {
  const c = await resolveFixSet(ask(input), at(23, 21));
  if (typeof c === "string") throw new Error(c);
  return c;
}
const reps = async (sessionId: string) => (await getPerformedSets(sessionId)).map((s) => `${s.setNumber}:${s.weight}x${s.reps}`).sort();

describe("fix_set", () => {
  it("day_entries lists the sets; a correct card changes only what he named; UNDO puts it back", async () => {
    const { session, second } = await workout();
    const list = await runReadTool("day_entries", {}, false);
    expect(list).toContain(`id=${second.id} · SET · `);
    expect(list).toContain("set 2 on ");
    expect(list).toContain("100 lb × 5");
    const c = await card({ set_id: second.id, action: "correct", reps: 6 });
    expect(describeFixSet(c)).toMatch(/ set 2 on .+: 100 lb × 5 → 100 lb × 6$/);
    expect(await reps(session.id)).toEqual(["1:100x8", "2:100x5"]);
    const u = await confirmFixSet(c);
    expect(await reps(session.id)).toEqual(["1:100x8", "2:100x6"]);
    expect(await undoSavedLog(u)).toBe(true);
    expect(await reps(session.id)).toEqual(["1:100x8", "2:100x5"]);
  });

  it("removes a set and adds a forgotten one; UNDO takes each back", async () => {
    const { session, first } = await workout();
    const removed = await confirmFixSet(await card({ set_id: first.id, action: "remove" }));
    expect(await reps(session.id)).toEqual(["2:100x5"]);
    expect(await undoSavedLog(removed)).toBe(true);
    const add = await card({ set_id: first.id, action: "add", weight: 90, reps: 10 });
    expect(describeFixSet(add)).toMatch(/^Add .+ set 3 on .+: 90 lb × 10$/);
    const added = await confirmFixSet(add);
    await expect(confirmFixSet(add)).rejects.toThrow(/CHANGED_SINCE_CARD/);
    expect(await reps(session.id)).toEqual(["1:100x8", "2:100x5", "3:90x10"]);
    expect(await undoSavedLog(added)).toBe(true);
    expect(await reps(session.id)).toEqual(["1:100x8", "2:100x5"]);
  });

  it("review of #1128: a correction keeps his reps-in-reserve", async () => {
    vi.setSystemTime(at(23, 17));
    const day = await startDay();
    await submitCheckIn(day.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
    const s = await startWorkout(day.id, "A", "STANDARD");
    await logSet(day.id, s.id, CHEST, 1, 100, 8, undefined, { repsInReserve: 2 });
    const [set] = await getPerformedSets(s.id);
    expect(set!.repsInReserve).toBe(2);
    await confirmFixSet(await card({ set_id: set!.id, action: "correct", reps: 9 }));
    const [now] = await getPerformedSets(s.id);
    expect([now!.reps, now!.repsInReserve]).toEqual([9, 2]);
  });

  it("refuses: no change, bad reps, add into a workout in progress, a set changed since the card, UNDO after a later fix", async () => {
    const live = await workout(false);
    expect(await resolveFixSet(ask({ set_id: live.second.id, action: "correct", reps: 5 }), at(23, 21))).toMatch(/^Nothing to change/);
    expect(await resolveFixSet(ask({ set_id: live.second.id, action: "correct", reps: 0 }), at(23, 21))).toMatch(/^Reps must be/);
    expect(await resolveFixSet(ask({ set_id: live.second.id, action: "add", weight: 90, reps: 10 }), at(23, 21))).toMatch(/still going/);
    expect(await resolveFixSet(ask({ set_id: "nope", action: "remove" }), at(23, 21))).toMatch(/^No set with that id/);
    const c = await card({ set_id: live.second.id, action: "correct", reps: 6 });
    await correctSet(live.second.id, { weight: 100, reps: 7 });
    await expect(confirmFixSet(c)).rejects.toThrow(/CHANGED_SINCE_CARD/);
    // A fix through Delta, then his own fix on screen: Delta's UNDO no longer applies.
    const newest = (await getPerformedSets(live.session.id)).find((s) => s.setNumber === 2)!;
    const u = await confirmFixSet(await card({ set_id: newest.id, action: "correct", weight: 105 }));
    const again = (await getPerformedSets(live.session.id)).find((s) => s.setNumber === 2)!;
    await correctSet(again.id, { weight: 110, reps: 7 });
    expect(await undoSavedLog(u)).toBe(false);
    expect(await reps(live.session.id)).toEqual(["1:100x8", "2:110x7"]);
  });
});
