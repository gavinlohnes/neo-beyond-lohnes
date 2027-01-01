import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { getCheckInChain, getLatestRecommendation } from "../../src/application/queries";
import { correctCheckIn } from "../../src/application/checkInCorrectionCommands";
import { confirmFixCheckIn, describeFixCheckIn, resolveFixCheckIn, type FixCheckInProposal } from "../../src/application/alfred/fixCheckIn";
import { runReadTool, toProposal, undoSavedLog } from "../../src/application/alfred/alfredActions";
import { setDeltaRead } from "../../src/application/deltaReadsSettings";

/**
 * GRAYSON-TELL-DELTA-FIX-001 part 2: fix one check-in by telling Delta. Only the answers he names change; CONFIRM goes
 * through correctCheckIn and UNDO through undoCheckInCorrection. Invented answers.
 */
beforeEach(async () => { await db.open(); localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] }); });
afterEach(async () => { vi.useRealTimers(); await db.delete(); });
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
const ask = (input: Record<string, unknown>) => toProposal("fix_check_in", input) as FixCheckInProposal;
async function card(input: Record<string, unknown>, now: Date) {
  const c = await resolveFixCheckIn(ask(input), now);
  if (typeof c === "string") throw new Error(c);
  return c;
}
async function seed() {
  vi.setSystemTime(at(23, 17));
  const day = await startDay();
  vi.setSystemTime(at(23, 20));
  const { checkIn } = await submitCheckIn(day.id, { energy: 3, stress: 4, mood: 3, soreness: 1, alcoholUrge: 0 });
  vi.setSystemTime(at(23, 21));
  return { day, checkIn };
}

describe("fix_check_in", () => {
  it("lists check-ins, changes only the named answer, re-works today's advice, and UNDO puts it back", async () => {
    const { day, checkIn } = await seed();
    const list = await runReadTool("day_entries", {}, true);
    expect(list).toContain(`id=${checkIn.id} · CHECK_IN · 20:00`);
    expect(list).toContain("energy 3, stress 4, mood 3, soreness 1, urge 0");
    const recBefore = await getLatestRecommendation(day.id);
    const c = await card({ check_in_id: checkIn.id, stress: 2 }, at(23, 21));
    expect(describeFixCheckIn(c)).toMatch(/^Check-in on .+ at 20:00: stress 4 → 2$/);
    const undo = await confirmFixCheckIn(c);
    const chain = (await getCheckInChain(checkIn.id))!;
    expect([chain.current.energy, chain.current.stress, chain.current.mood, chain.current.soreness]).toEqual([3, 2, 3, 1]);
    expect((await getLatestRecommendation(day.id))?.id).not.toBe(recBefore?.id);
    expect(await undoSavedLog(undo)).toBe(true);
    expect((await getCheckInChain(checkIn.id))!.current.stress).toBe(4);
  });

  it("refuses an unknown id, an out-of-range answer, nothing to change, and a card whose check-in changed since", async () => {
    const { checkIn } = await seed();
    expect(await resolveFixCheckIn(ask({ check_in_id: "nope", stress: 2 }), at(23, 21))).toMatch(/^No check-in with that id/);
    expect(await resolveFixCheckIn(ask({ check_in_id: checkIn.id, stress: 6 }), at(23, 21))).toMatch(/stress must be a whole number from 1 to 5/);
    expect(await resolveFixCheckIn(ask({ check_in_id: checkIn.id, soreness: 9 }), at(23, 21))).toMatch(/soreness must be a whole number from 0 to 5/);
    expect(await resolveFixCheckIn(ask({ check_in_id: checkIn.id, stress: 4 }), at(23, 21))).toMatch(/^Nothing to change/);
    expect(toProposal("fix_check_in", { check_in_id: checkIn.id })).toBeNull();
    const c = await card({ check_in_id: checkIn.id, energy: 2 }, at(23, 21));
    await correctCheckIn(checkIn.id, { energy: 3, stress: 1, mood: 3, soreness: 1, alcoholUrge: 0 });
    await expect(confirmFixCheckIn(c)).rejects.toThrow(/CHANGED_SINCE_CARD/);
  });

  it("reaches a check-in from earlier in the week, but not from 8 lived days back", async () => {
    vi.setSystemTime(at(14, 17));
    const old = await startDay();
    const { checkIn: oldC } = await submitCheckIn(old.id, { energy: 2, stress: 2, soreness: 0, alcoholUrge: 0 });
    vi.setSystemTime(at(18, 17));
    const mid = await startDay();
    const { checkIn: midC } = await submitCheckIn(mid.id, { energy: 4, stress: 2, soreness: 0, alcoholUrge: 0 });
    vi.setSystemTime(at(23, 18));
    const list = await runReadTool("day_entries", {}, true);
    expect(list).toContain(midC.id);
    expect(list).not.toContain(oldC.id);
    const c = await card({ check_in_id: midC.id, energy: 3 }, at(23, 18));
    await confirmFixCheckIn(c);
    expect((await getCheckInChain(midC.id))!.current.energy).toBe(3);
  });

  it("What Delta reads: check-ins are Personal by default (listed only with personal on); Never keeps them out", async () => {
    const { checkIn } = await seed();
    expect(await runReadTool("day_entries", {})).not.toContain(checkIn.id);
    setDeltaRead("check_in", "NEVER");
    const list = await runReadTool("day_entries", {}, true);
    expect(list).not.toContain(checkIn.id);
    expect(list).toContain("check-ins out of Delta");
  });
});
