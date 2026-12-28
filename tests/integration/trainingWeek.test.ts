import "dexie-export-import";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startDay, updateSchedulePattern } from "../../src/application/commands";
import { advanceRunningPlan, endRunningSession, setRunningPosition, startRunningPhaseTwo, startRunningSession } from "../../src/application/runningCommands";
import { getTrainingProgramme, saveTrainingProgramme } from "../../src/application/trainingProgramme";
import { getProgrammeView } from "../../src/application/trainingProgrammeQueries";
import {
  getTodayBesideLift, getTrainingWeekView, keepRunBesideLegs, leaveRunsOffWeek, moveTrainingWeekAlso, setTrainingWeekDay,
} from "../../src/application/trainingWeek";
import { getWeekPlanView, moveWeekPlanDay, setWeekPlanDay, startWeekPlan, undoWeekPlanChange } from "../../src/application/weekPlan";
import type { WeekPlanTrainingProgramme } from "../../src/domain/workout/trainingProgramme";
import { applyAnyRestore, previewAnyRestore } from "../../src/persistence/restore";
import { db } from "../../src/persistence/db";

/** TDP-2: runs on the training week. Now is Wednesday 2 Dec 2026, 20:00, Week A (works Mon, Tue; Week B Wed, Thu). */
const NOW = new Date(2026, 11, 2, 20, 0);
const rest = () => Object.fromEntries(["0", "1", "2", "3", "4", "5", "6"].map((d) => [d, "REST"]));
/** Week A: A (legs) Thursday, C (no legs) Saturday. Week B: the same. */
const LIFTS: WeekPlanTrainingProgramme = { mode: "WEEK_PLAN", weeks: [{ ...rest(), "4": "A", "6": "C" }, { ...rest(), "4": "A", "6": "C" }] };

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  localStorage.clear();
  await db.open();
  await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
  await updateSchedulePattern({ anchorMonday: "2026-11-30", weeks: [{ workdays: [1, 2] }, { workdays: [3, 4] }], shiftStartHour: 18, shiftEndHour: 6, postWorkTailHours: 6 });
});
afterEach(() => vi.useRealTimers());

const programme = async () => (await getTrainingProgramme()).programme as WeekPlanTrainingProgramme;
const view = () => getTrainingWeekView(new Date());
const dayOf = async (date: string) => (await view()).weeks.flatMap((w) => w.days).find((d) => d.date === date)!;
const runDays = (v: { weeks: { days: { date: string; also: string }[] }[] }) => v.weeks.flatMap((w) => w.days).filter((d) => d.also === "RUN").map((d) => d.date);

async function lifts() { return startWeekPlan(LIFTS, null); }
async function phaseTwo() {
  const day = await startDay(new Date(2026, 11, 2, 16, 30).toISOString());
  vi.setSystemTime(new Date(2026, 11, 2, 17));
  await setRunningPosition({ week: 9, run: 3 });
  const s = await startRunningSession(day.id);
  vi.setSystemTime(Date.now() + s.segments.reduce((t, x) => t + x.seconds, 0) * 1000 + 1000);
  await advanceRunningPlan((await endRunningSession(s.id, "FINISHED")).id);
  await startRunningPhaseTwo();
  vi.setSystemTime(NOW);
}

describe("TDP-2 the first look", () => {
  it("offers his runs on a week of lifts: days off from lifting, never the night before shifts start, today untouched; saving is his tap", async () => {
    await lifts();
    const before = await programme();
    const v = await view();
    expect(runDays(v)).toEqual([]);
    // Week B's shifts start Wednesday 9 Dec: Tuesday 8 is never used, nor Sunday 13 before Week A's Monday shift.
    const offered = runDays(v.withRuns!);
    expect(offered).toHaveLength(3);
    for (const date of offered) expect(["2026-12-02", "2026-12-03", "2026-12-05", "2026-12-08", "2026-12-10", "2026-12-12", "2026-12-13"]).not.toContain(date);
    expect(await programme()).toEqual(before);

    const used = await startWeekPlan(v.withRuns!.plan, v.revisionId);
    expect(runDays(await view())).toEqual(offered);
    expect((await view()).withRuns).toBeNull();
    expect((await programme()).weeks).toEqual(before.weeks);
    await undoWeekPlanChange(used);
    expect(await programme()).toEqual(before);
    expect((await view()).withRuns).not.toBeNull();
  });

  it("LEAVE THEM OFF doesn't ask again; a finished plan with no next run offers nothing", async () => {
    await lifts();
    await leaveRunsOffWeek();
    expect((await view()).withRuns).toBeNull();
    // A lift change keeps that choice.
    await setWeekPlanDay("2026-12-04", "B", "DAY", NOW);
    expect((await programme()).also).toEqual([{}, {}]);
  });

  it("before a week is started, his current setup and his runs are laid out together", async () => {
    const first = await saveTrainingProgramme({ mode: "WEEKDAYS", slots: { "4": "A", "6": "C" } }, null);
    const v = await view();
    expect(v.plan).toBeNull();
    expect(runDays(v)).toEqual([]);
    expect(runDays(v.withRuns!).length).toBeGreaterThan(0);
    await startWeekPlan(v.withRuns!.plan, first.id);
    expect((await dayOf("2026-12-02")).also).toBe("NONE");
    expect((await getProgrammeView(new Date(2026, 11, 3, 20))).planned.templateId).toBe("A");
  });
});

describe("TDP-2 a week plan shorter than his schedule", () => {
  // Reviewed on #1100: a plan started before the schedule was saved has one week; the schedule then has two.
  it("still never uses the night before shifts start, and keeps to his runs a week", async () => {
    await updateSchedulePattern({ anchorMonday: "2026-11-30", weeks: [{ workdays: [1, 2, 5, 6, 0] }, { workdays: [3, 4] }], shiftStartHour: 18, shiftEndHour: 6, postWorkTailHours: 6 });
    await startWeekPlan({ mode: "WEEK_PLAN", weeks: [{ ...rest(), "1": "A", "3": "B", "5": "C" }] }, null);
    const v = await view();
    const offered = runDays(v.withRuns!);
    // Before a run of shifts: Thu 3 (works Fri), Tue 8 (works Wed), Sun 13 (works Mon).
    for (const date of ["2026-12-03", "2026-12-08", "2026-12-13"]) expect(offered).not.toContain(date);
    expect(offered.length).toBeGreaterThan(0);
    for (const week of v.withRuns!.weeks) expect(week.days.filter((d) => d.also === "RUN").length).toBeLessThanOrEqual(3);
    await startWeekPlan(v.withRuns!.plan, v.revisionId);
    expect(runDays(await view())).toEqual(offered);
    // EVERY WEEK A leaves Week B alone, even though the lifts are one repeating week.
    await setTrainingWeekDay("2026-12-05", { value: "REST", also: "STRETCH" }, "EVERY_WEEK", NOW);
    expect((await dayOf("2026-12-05")).also).toBe("STRETCH");
    expect((await dayOf("2026-12-12")).also).toBe(offered.includes("2026-12-12") ? "RUN" : "NONE");
  });
});

describe("TDP-2 changing a day", () => {
  it("EVERY WEEK on the lift keeps the run he moved off for one week; changing neither half keeps the day as it shows", async () => {
    await lifts();
    await setTrainingWeekDay("2026-12-04", { value: "REST", also: "RUN" }, "EVERY_WEEK", NOW);
    await moveTrainingWeekAlso("2026-12-04", "2026-12-05", NOW);
    await setTrainingWeekDay("2026-12-04", { value: "B", also: "NONE" }, "EVERY_WEEK", NOW);
    expect(await dayOf("2026-12-04")).toMatchObject({ value: "B", source: "WEEK", also: "NONE", alsoSource: "OVERRIDE" });
    expect((await programme()).also![0]!["5"]).toBe("RUN");
    await setTrainingWeekDay("2026-12-04", { value: "B", also: "NONE" }, "EVERY_WEEK", NOW);
    expect((await programme()).also![0]!["5"]).toBe("NONE");
    expect(await dayOf("2026-12-04")).toMatchObject({ value: "B", also: "NONE", alsoSource: "WEEK" });
  });

  it("a day holds a lift and a run; JUST THIS DAY changes only the half he changed; EVERY WEEK A only Week A; UNDO", async () => {
    await lifts();
    const one = await setTrainingWeekDay("2026-12-03", { value: "A", also: "RUN" }, "DAY", NOW);
    expect(await dayOf("2026-12-03")).toMatchObject({ value: "A", also: "RUN", source: "WEEK", alsoSource: "OVERRIDE", run: { position: { week: 1, run: 1 } } });
    expect((await programme()).overrides).toBeUndefined();
    await undoWeekPlanChange(one);
    expect(await programme()).toEqual(LIFTS);

    await setTrainingWeekDay("2026-12-04", { value: "REST", also: "RUN" }, "EVERY_WEEK", NOW);
    expect((await dayOf("2026-12-04")).also).toBe("RUN");
    expect((await dayOf("2026-12-11")).also).toBe("NONE");
    // The lift readers still see a day off from lifting.
    expect((await getWeekPlanView(NOW)).weeks[0]!.days[4]!.value).toBe("REST");
  });

  it("moves the run and swaps what was there; the lift stays; moving a lift leaves its run", async () => {
    await lifts();
    await setTrainingWeekDay("2026-12-03", { value: "A", also: "RUN" }, "DAY", NOW);
    await setTrainingWeekDay("2026-12-04", { value: "REST", also: "STRETCH" }, "DAY", NOW);
    const moved = await moveTrainingWeekAlso("2026-12-03", "2026-12-04", NOW);
    expect(await dayOf("2026-12-03")).toMatchObject({ value: "A", also: "STRETCH" });
    expect(await dayOf("2026-12-04")).toMatchObject({ value: "REST", also: "RUN" });
    await undoWeekPlanChange(moved);
    expect(await dayOf("2026-12-03")).toMatchObject({ value: "A", also: "RUN" });
    await moveWeekPlanDay("2026-12-03", "2026-12-06", NOW);
    expect(await dayOf("2026-12-03")).toMatchObject({ value: "REST", also: "RUN" });
    await expect(moveTrainingWeekAlso("2026-12-05", "2026-12-06", NOW)).rejects.toThrow("nothing to move");
  });
});

describe("TDP-2 legs and intervals", () => {
  it("shows once the interval run is next to legs, and KEEP IT puts it away for that run only", async () => {
    await phaseTwo();
    await lifts();
    // Friday and Sunday: week 10 run 1 (easy), then run 2 (fast and easy), clear of Thursday's legs.
    await setTrainingWeekDay("2026-12-04", { value: "REST", also: "RUN" }, "DAY");
    await setTrainingWeekDay("2026-12-06", { value: "REST", also: "RUN" }, "DAY");
    expect((await dayOf("2026-12-06")).run).toMatchObject({ position: { week: 10, run: 2 }, type: "fast and easy" });
    expect((await view()).backToBack).toBeNull();
    // Without Sunday's, the interval run is the one on Friday 11, the day after Week B's legs.
    await setTrainingWeekDay("2026-12-06", { value: "REST", also: "NONE" }, "DAY");
    await setTrainingWeekDay("2026-12-11", { value: "REST", also: "RUN" }, "DAY");
    expect((await view()).backToBack).toMatchObject({ run: { date: "2026-12-11" }, legs: { date: "2026-12-10" } });
    await keepRunBesideLegs("2026-12-11");
    expect((await view()).backToBack).toBeNull();
    expect((await dayOf("2026-12-11")).also).toBe("RUN");
  });
});

describe("TDP-2 across the week's edge", () => {
  it("Sunday's legs still count against Monday's interval run once that Monday comes", async () => {
    await phaseTwo();
    await setRunningPosition({ week: 10, run: 2 });
    await startWeekPlan({ mode: "WEEK_PLAN", weeks: [{ ...rest(), "0": "A" }, rest()], also: [{}, { "1": "RUN" }] }, null);
    vi.setSystemTime(new Date(2026, 11, 7, 20, 0));
    expect((await view()).weeks[0]!.days[0]!.date).toBe("2026-12-07");
    expect((await view()).backToBack).toMatchObject({ run: { date: "2026-12-07" }, legs: { date: "2026-12-06", weekday: "Sunday" } });
  });
});

describe("TDP-2 today", () => {
  it("a Garmin run he counted toward the plan is today's run", async () => {
    await lifts();
    await setTrainingWeekDay("2026-12-02", { value: "REST", also: "RUN" }, "DAY");
    const row = { id: "synthetic-run", kind: "RUN", startTime: new Date(2026, 11, 2, 17).toISOString(), endTime: new Date(2026, 11, 2, 17, 30).toISOString() };
    await db.externalWorkouts.put(row as never);
    expect(await getTodayBesideLift()).toMatchObject({ runLeads: true });
    await db.externalWorkouts.update(row.id, { counted: true });
    expect(await getTodayBesideLift()).toMatchObject({ run: null, runLeads: false });
    expect((await dayOf("2026-12-02")).run).toBeNull();
    await db.externalWorkouts.update(row.id, { counted: false });
    expect(await getTodayBesideLift()).toMatchObject({ runLeads: true });
  });

  it("the run leads when there's no lift, waits behind one, and goes once it's run", async () => {
    expect(await getTodayBesideLift()).toBeNull();
    await lifts();
    expect(await getTodayBesideLift()).toEqual({ also: "NONE", run: null, runLeads: false });
    await setTrainingWeekDay("2026-12-02", { value: "REST", also: "RUN" }, "DAY");
    expect(await getTodayBesideLift()).toMatchObject({ runLeads: true, run: { position: { week: 1, run: 1 } } });
    await setTrainingWeekDay("2026-12-02", { value: "B", also: "RUN" }, "DAY");
    expect(await getTodayBesideLift()).toMatchObject({ runLeads: false, run: { position: { week: 1, run: 1 } } });
    const day = await startDay(new Date(2026, 11, 2, 16, 30).toISOString());
    const s = await startRunningSession(day.id);
    vi.setSystemTime(Date.now() + 60_000);
    await endRunningSession(s.id, "STOPPED");
    expect(await getTodayBesideLift()).toMatchObject({ also: "RUN", run: null, runLeads: false });
  });
});

describe("TDP-2 stored weeks", () => {
  it("round-trips the native backup with no new schema version", async () => {
    await lifts();
    await setTrainingWeekDay("2026-12-04", { value: "REST", also: "RUN" }, "EVERY_WEEK", NOW);
    const version = db.verno, saved = await programme();
    const file = new File([await db.export()], "synthetic-week.json", { type: "application/json" });
    await previewAnyRestore(file); await applyAnyRestore(file);
    expect(await programme()).toEqual(saved);
    expect(db.verno).toBe(version);
  });
});
