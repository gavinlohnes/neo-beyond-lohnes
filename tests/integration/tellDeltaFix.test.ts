import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { correctBodyweight, logBodyweight, logSleep, startDay } from "../../src/application/commands";
import { getBodyweightEntries, getSleepEntries } from "../../src/application/queries";
import { importSleepSnapshot } from "../../src/application/externalSleepCommands";
import { confirmFix, describeFix, describeRecentEntries, resolveFix, undoFix, type FixProposal } from "../../src/application/alfred/fixEntries";
import { runReadTool, toProposal, undoSavedLog } from "../../src/application/alfred/alfredActions";
import { setDeltaRead } from "../../src/application/deltaReadsSettings";
import { syntheticSleep } from "../helpers/syntheticSleep";

/**
 * GRAYSON-TELL-DELTA-FIX-001 part 1: Delta can fix a sleep or a weigh-in from the last 7 lived days, on a card he
 * confirms, and UNDO puts it back.
 */
beforeEach(async () => { await db.open(); localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] }); });
afterEach(async () => { vi.useRealTimers(); await db.delete(); });
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
const fix = (input: Record<string, unknown>) => toProposal("fix_entry", input) as FixProposal;
async function card(input: Record<string, unknown>, now: Date) {
  const c = await resolveFix(fix(input), now);
  if (typeof c === "string") throw new Error(c);
  return c;
}

async function seed() {
  vi.setSystemTime(at(20, 17));
  const day = await startDay();
  vi.setSystemTime(at(21, 8));
  await logSleep(day.id, 420);
  await logBodyweight(day.id, 182.4);
  vi.setSystemTime(at(21, 9));
  const [sleep] = await getSleepEntries(day.id);
  const [weight] = await getBodyweightEntries(day.id);
  return { day, sleep: sleep!, weight: weight! };
}

describe("fix_entry for sleep and weight", () => {
  it("lists sleep and weight with ids, corrects each through the existing correction, and UNDO corrects it back", async () => {
    const { day, sleep, weight } = await seed();
    const list = await runReadTool("day_entries", {});
    expect(list).toContain(`id=${sleep.rootEventId} · SLEEP · Sleep · 08:00`);
    expect(list).toContain("7 h 00 min");
    expect(list).toContain(`id=${weight.rootEventId} · WEIGHT · Weight`);
    expect(list).toContain("182.4 lb");

    const s = await card({ entry_id: sleep.rootEventId, action: "correct", minutes: 390 }, at(21, 9));
    expect(describeFix(s)).toMatch(/^Sleep on .+: 7 h 00 min → 6 h 30 min$/);
    const sUndo = await confirmFix(s);
    expect((await getSleepEntries(day.id))[0]!.effectiveDurationMinutes).toBe(390);
    expect(await undoSavedLog(sUndo)).toBeTruthy();
    expect((await getSleepEntries(day.id))[0]!.effectiveDurationMinutes).toBe(420);

    const w = await card({ entry_id: weight.rootEventId, action: "correct", lbs: 181.6 }, at(21, 9));
    const wUndo = await confirmFix(w);
    expect((await getBodyweightEntries(day.id))[0]!.effectiveWeightLbs).toBe(181.6);
    expect(await undoFix(wUndo)).toBe(true);
    expect((await getBodyweightEntries(day.id))[0]!.effectiveWeightLbs).toBe(182.4);
    // HISTORY keeps every step: the log, the fix and the fix back.
    expect((await db.events.where("type").equals("SLEEP_LOG_CORRECTED").count())).toBe(2);
  });

  it("review of #1125: UNDO leaves an entry he changed again after the fix", async () => {
    const { day, weight } = await seed();
    const u = await confirmFix(await card({ entry_id: weight.rootEventId, action: "correct", lbs: 181.6 }, at(21, 9)));
    const [now] = await getBodyweightEntries(day.id);
    await correctBodyweight(day.id, now!.headEventId, 180.2);
    expect(await undoFix(u)).toBe(false);
    expect((await getBodyweightEntries(day.id))[0]!.effectiveWeightLbs).toBe(180.2);
  });

  it("removes a sleep or a weigh-in, and UNDO puts it back", async () => {
    const { day, sleep, weight } = await seed();
    for (const e of [sleep, weight]) {
      const c = await card({ entry_id: e.rootEventId, action: "remove" }, at(21, 9));
      expect(describeFix(c)).toMatch(/^Remove (sleep|weight) on /);
      const u = await confirmFix(c);
      expect(await undoFix(u)).toBe(true);
    }
    expect(await getSleepEntries(day.id)).toHaveLength(1);
    expect(await getBodyweightEntries(day.id)).toHaveLength(1);
    const c = await card({ entry_id: sleep.rootEventId, action: "remove" }, at(21, 9));
    await confirmFix(c);
    expect(await getSleepEntries(day.id)).toHaveLength(0);
  });

  it("refuses a move, an out-of-range value, and a card whose entry changed since", async () => {
    const { sleep, weight } = await seed();
    expect(await resolveFix(fix({ entry_id: sleep.rootEventId, action: "move", time: "07:00" }), at(21, 9))).toMatch(/not moved/);
    expect(await resolveFix(fix({ entry_id: sleep.rootEventId, action: "correct", minutes: 1500 }), at(21, 9))).toMatch(/out of range/);
    expect(await resolveFix(fix({ entry_id: sleep.rootEventId, action: "correct", minutes: 0 }), at(21, 9))).toMatch(/out of range/);
    expect(await resolveFix(fix({ entry_id: weight.rootEventId, action: "correct", lbs: 20 }), at(21, 9))).toMatch(/out of range/);
    expect(await resolveFix(fix({ entry_id: weight.rootEventId, action: "correct", lbs: 182.4 }), at(21, 9))).toMatch(/Nothing to change/);
    const first = await card({ entry_id: weight.rootEventId, action: "correct", lbs: 181 }, at(21, 9));
    const second = await card({ entry_id: weight.rootEventId, action: "correct", lbs: 183 }, at(21, 9));
    await confirmFix(first);
    await expect(confirmFix(second)).rejects.toThrow(/CHANGED_SINCE_CARD/);
  });

  it("reaches back 7 lived days and no further", async () => {
    vi.setSystemTime(at(10, 17));
    const old = await startDay();
    await logBodyweight(old.id, 190);
    vi.setSystemTime(at(14, 17));
    const mid = await startDay();
    await logBodyweight(mid.id, 186);
    const [oldW] = await getBodyweightEntries(old.id);
    const [midW] = await getBodyweightEntries(mid.id);
    // Nov 20 18:00: the lived day began Nov 20 16:30; the window starts Nov 14 16:30.
    vi.setSystemTime(at(20, 18));
    const list = await describeRecentEntries(at(20, 18));
    expect(list).toContain(midW!.rootEventId);
    expect(list).not.toContain(oldW!.rootEventId);
    expect(await resolveFix(fix({ entry_id: oldW!.rootEventId, action: "remove" }), at(20, 18))).toMatch(/^No entry with that id in the last 7 lived days/);
  });

  it("What Delta reads keeps sleep and weight out on their own rows", async () => {
    const { sleep, weight } = await seed();
    setDeltaRead("sleep_comparison", "NEVER");
    const list = await runReadTool("day_entries", {}, true);
    expect(list).not.toContain(sleep.rootEventId);
    expect(list).toContain(weight.rootEventId);
    expect(list).toContain("keeps sleep out of Delta");
  });
});

describe("a Garmin sleep Delta fixed", () => {
  it("stays fixed: the next Garmin import does not write over it", async () => {
    const day = { id: "day-1", startedAt: "2026-10-17T21:30:00Z", timezoneId: "America/Chicago", workContext: "OFF" as const, status: "ACTIVE" as const, createdAt: "2026-10-17T21:30:00Z", updatedAt: "2026-10-17T21:30:00Z" };
    await db.beyondDays.add(day);
    const s = syntheticSleep();
    s.records = [{ ...s.records[0]!, id: "night", startTime: "2026-10-18T07:00:00Z", endTime: "2026-10-18T13:00:00Z", lastModifiedTime: "2026-10-18T12:00:00Z", stages: [] }];
    s.window.endTime = s.exportedAt = "2026-10-20T00:00:00Z";
    await importSleepSnapshot(s);
    const now = new Date("2026-10-18T15:00:00Z");
    vi.setSystemTime(now);
    const [g] = await getSleepEntries(day.id);
    expect(await describeRecentEntries(now)).toContain("from Garmin");
    await confirmFix(await card({ entry_id: g!.rootEventId, action: "correct", minutes: 330 }, now));
    const later = { ...s, records: [{ ...s.records[0]!, endTime: "2026-10-18T13:30:00Z", lastModifiedTime: "2026-10-18T14:00:00Z" }] };
    await importSleepSnapshot(later);
    const after = await getSleepEntries(day.id);
    expect(after.map((e) => e.effectiveDurationMinutes)).toEqual([330]);
    expect(await describeRecentEntries(now)).not.toContain("from Garmin");
  });
});
