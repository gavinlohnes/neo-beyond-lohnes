import "dexie-export-import";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startDay } from "../../src/application/commands";
import {
  advanceRunningPlan, editRunningPlanEntry, endRunningSession, resetRunningPlan, resetRunningPlanEntry, setRunningPosition,
  setRunningWeekSettings, startRunningAtLevel, startRunningPhaseTwo, startRunningSession, undoRunningPlanEdit,
} from "../../src/application/runningCommands";
import { getRunningHome } from "../../src/application/runningQueries";
import { RUNNING_PLAN_PHASE_TWO } from "../../src/domain/workout/runningPlan";
import { applyRestore, exportNativeBackup } from "../../src/persistence/backup";
import { db } from "../../src/persistence/db";

/** TDP-1: phase two follows the foundation he ran. Both zones. */
const at = (day: number, hour: number, minute = 0) => new Date(2026, 10, day, hour, minute);
const advance = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(16, 17));
  localStorage.clear();
  await db.open();
  await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
});
afterEach(() => vi.useRealTimers());

async function finish(dayId: string, position?: { week: number; run: number }) {
  const s = await startRunningSession(dayId, position);
  advance(s.segments.reduce((t, x) => t + x.seconds, 0) + 1);
  return endRunningSession(s.id, "FINISHED");
}

async function foundationDone(): Promise<string> {
  const day = await startDay(at(16, 16, 30).toISOString());
  await setRunningPosition({ week: 9, run: 3 });
  await advanceRunningPlan((await finish(day.id)).id);
  return day.id;
}

describe("TDP-1 phase two", () => {
  it("starts only after the foundation, at week 10, run 1; UNDO gives the finished foundation back; old runs are unchanged", async () => {
    await expect(startRunningPhaseTwo()).rejects.toThrow("Finish the foundation first.");
    await foundationDone();
    const before = await db.runningSessions.toArray();
    expect((await getRunningHome()).canStartPhaseTwo).toBe(true);
    const started = await startRunningPhaseTwo();
    let home = await getRunningHome();
    expect(home).toMatchObject({ done: false, canStartPhaseTwo: false, next: { position: { week: 10, run: 1 } } });
    expect(home.list).toHaveLength(17);
    expect(home.plan.edited).toBe(false);
    expect(home.list.flat().some((r) => r.added)).toBe(false);
    expect(home.list[8]![2]!.done).toBe(true);
    await expect(startRunningPhaseTwo()).rejects.toThrow("Finish the foundation first.");
    await undoRunningPlanEdit(started.eventId);
    home = await getRunningHome();
    expect(home).toMatchObject({ done: true, canStartPhaseTwo: true, next: null });
    expect(home.list).toHaveLength(9);
    expect(await db.runningSessions.toArray()).toEqual(before);
  });

  it("starts at week 10 again after an UNDO from a later week, and keeps his own foundation edits", async () => {
    await foundationDone();
    const mine = [{ kind: "RUN" as const, seconds: 600 }];
    await editRunningPlanEntry({ week: 2, run: 1 }, mine);
    const started = await startRunningPhaseTwo();
    await setRunningPosition({ week: 12, run: 1 });
    await undoRunningPlanEdit(started.eventId);
    await startRunningPhaseTwo();
    const home = await getRunningHome();
    expect(home.next?.position).toEqual({ week: 10, run: 1 });
    expect(home.list[1]![0]!.segments).toEqual(mine);
    expect(home.plan.edited).toBe(true);
  });

  it("asks his level inside phase two, and never moves him back into the foundation", async () => {
    await foundationDone();
    await startRunningPhaseTwo();
    expect((await getRunningHome()).canStartAtLevel).toBe(true);
    expect((await startRunningAtLevel(35)).to).toEqual({ week: 11, run: 1 });
    expect((await startRunningAtLevel(null)).to).toEqual({ week: 11, run: 1 });
    await setRunningPosition({ week: 17, run: 1 });
    expect((await getRunningHome()).canStartAtLevel).toBe(false);
  });

  it("every phase-two run is editable with its pace, resets to the plan's own, and the whole plan resets with phase two kept", async () => {
    await foundationDone();
    await startRunningPhaseTwo();
    const mine = [{ kind: "RUN" as const, seconds: 90, effort: "FAST" as const }, { kind: "WALK" as const, seconds: 60 }];
    await editRunningPlanEntry({ week: 10, run: 2 }, mine);
    expect((await getRunningHome()).list[9]![1]!.segments).toEqual(mine);
    await resetRunningPlanEntry({ week: 10, run: 2 });
    expect((await getRunningHome()).list[9]![1]!.segments).toEqual(RUNNING_PLAN_PHASE_TWO.weeks[0]![1]);
    await editRunningPlanEntry({ week: 1, run: 1 }, mine);
    await resetRunningPlan();
    const home = await getRunningHome();
    expect(home.plan.edited).toBe(false);
    expect(home.list).toHaveLength(17);
  });

  it("MOVE ON goes past the steady run at two runs a week and stops there at three; sessions carry the phase", async () => {
    const dayId = await foundationDone();
    await startRunningPhaseTwo();
    const fast = await finish(dayId, { week: 10, run: 2 });
    expect(fast).toMatchObject({ phase: "SPECIFIC", planId: "beyond-1-5-mile", week: 10, run: 2 });
    expect((await advanceRunningPlan(fast.id)).to).toEqual({ week: 11, run: 1 });
    await setRunningWeekSettings({ runsPerWeek: 3, showOptional: true, weekStartsOn: 1 });
    expect((await advanceRunningPlan(fast.id)).to).toEqual({ week: 10, run: 3 });
  });

  it("the 1.5-mile check completes on his tap, not before five minutes, and never saves a result by itself", async () => {
    const dayId = await foundationDone();
    await startRunningPhaseTwo();
    const early = await startRunningSession(dayId, { week: 17, run: 2 });
    advance(600 + 299);
    expect((await endRunningSession(early.id, "FINISHED")).status).toBe("PARTIAL");
    const check = await startRunningSession(dayId, { week: 17, run: 2 });
    advance(600 + 750);
    expect(await endRunningSession(check.id, "FINISHED")).toMatchObject({ status: "COMPLETED", endReason: "FINISHED", completedSeconds: 1350 });
    expect(await db.events.where("type").equals("STANDARD_TEST_RECORDED").count()).toBe(0);
    expect(await advanceRunningPlan(check.id)).toMatchObject({ done: true });
    const home = await getRunningHome();
    expect(home).toMatchObject({ done: true, canStartPhaseTwo: false });
    await expect(startRunningSession(dayId)).rejects.toThrow("Phase two is done.");
    // An ordinary run still needs its whole length.
    const easy = await startRunningSession(dayId, { week: 10, run: 1 });
    advance(900);
    expect((await endRunningSession(easy.id, "FINISHED")).status).toBe("PARTIAL");
  });

  it("travels in a native backup", async () => {
    await foundationDone();
    await startRunningPhaseTwo();
    const plan = (await getRunningHome()).plan.plan;
    const backup = await exportNativeBackup(false);
    await db.events.clear();
    await applyRestore(new File([backup], "beyond.json"));
    expect((await getRunningHome()).plan.plan).toEqual(plan);
  });
});
