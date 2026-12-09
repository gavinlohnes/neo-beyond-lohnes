import "dexie-export-import";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHabit, setHabitAnswer, setHabitArchived, undoHabitEdit, updateHabit } from "../../src/application/habitCommands";
import { getArchivedHabits, getHabitWorkspace } from "../../src/application/habitQueries";
import { startDay } from "../../src/application/commands";
import { logCleanDay, removeCleanDay, saveQuitHabit, undoCleanDayRemove } from "../../src/application/quitCommands";
import { getQuitSummary } from "../../src/application/quitQueries";
import { getWeeklySummary } from "../../src/application/weeklyQueries";
import { getTimeline } from "../../src/application/timelineQueries";
import { putBackLogEntry } from "../../src/application/logVoidCommands";
import { applyRestore } from "../../src/persistence/backup";
import { db } from "../../src/persistence/db";
import { habitScheduleOn, rescheduleHistory, type Habit } from "../../src/domain/habits";
import { describeEvent } from "../../src/ui/screens/history/historyCopy";

/**
 * GRAYSON-HABIT-EDIT-001 (L16a of GRAYSON-DAILY-CHECKS-001): rename a habit, change its schedule without rewriting old
 * days, bring a put-away habit back, and remove a wrong clean day, each with UNDO.
 * December 2026: Monday the 7th to Sunday the 13th is one week; lived days start at 16:30 local.
 */
const at = (day: number, hour = 17) => new Date(2026, 11, day, hour).toISOString();
const clock = (day: number, hour = 20) => vi.setSystemTime(new Date(2026, 11, day, hour));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); clock(1);
  await db.open(); await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
});
afterEach(() => vi.useRealTimers());

async function live(day: number, habitId?: string, answer?: "DONE" | "NOT_DONE") {
  clock(day);
  const d = await startDay(at(day));
  if (habitId && answer) await setHabitAnswer(habitId, answer, d.id);
  return d;
}
const row = async (id: string) => (await getHabitWorkspace()).habits.find((r) => r.habit.id === id)!;

describe("schedule history (pure)", () => {
  const base: Habit = { id: "h", name: "Lift", schedule: { kind: "TIMES_A_WEEK", perWeek: 3 }, status: "ACTIVE", createdAt: at(1), updatedAt: at(1) };
  it("a habit never rescheduled reads its one schedule for every day", () => {
    expect(habitScheduleOn(base, "2020-01-01")).toEqual(base.schedule);
  });
  it("the first change keeps the old schedule for every earlier day; a second change the same day replaces it", () => {
    const once = rescheduleHistory(base, { kind: "TIMES_A_WEEK", perWeek: 4 }, "2026-12-09");
    expect(once).toEqual([{ from: "0000-01-01", schedule: { kind: "TIMES_A_WEEK", perWeek: 3 } }, { from: "2026-12-09", schedule: { kind: "TIMES_A_WEEK", perWeek: 4 } }]);
    const h = { ...base, schedule: { kind: "TIMES_A_WEEK" as const, perWeek: 4 }, scheduleHistory: once };
    expect(habitScheduleOn(h, "2026-12-08")).toEqual({ kind: "TIMES_A_WEEK", perWeek: 3 });
    expect(habitScheduleOn(h, "2026-12-09")).toEqual({ kind: "TIMES_A_WEEK", perWeek: 4 });
    const twice = rescheduleHistory(h, { kind: "ANY_DAY" }, "2026-12-09");
    expect(twice.map((e) => e.from)).toEqual(["0000-01-01", "2026-12-09"]);
    expect(twice[1]!.schedule).toEqual({ kind: "ANY_DAY" });
    // Back to what it was the same day: the day's entry goes.
    expect(rescheduleHistory(h, { kind: "TIMES_A_WEEK", perWeek: 3 }, "2026-12-09")).toEqual([once[0]]);
  });
});

describe("EDIT a habit", () => {
  it("a rename keeps every past answer; UNDO puts the name back", async () => {
    const habit = await createHabit({ name: "Evening wlak", kind: "ANY_DAY" });
    await live(7, habit.id, "DONE");
    await live(8, habit.id, "NOT_DONE");
    const undo = await updateHabit(habit.id, { name: "Evening walk", kind: "ANY_DAY" });
    const r = await row(habit.id);
    expect(r.habit.name).toBe("Evening walk");
    expect(r.history.filter((d) => d.answer !== "UNRECORDED").map((d) => [d.date, d.answer])).toEqual([["2026-12-07", "DONE"], ["2026-12-08", "NOT_DONE"]]);
    expect(r.habit.scheduleHistory).toBeUndefined();
    expect(await undoHabitEdit(undo!)).toBe(true);
    expect((await row(habit.id)).habit.name).toBe("Evening wlak");
  });

  it("3 a week to 4 mid-week: this week reads of 4, last week stays of 3, and old days keep their 'Not scheduled'", async () => {
    const habit = await createHabit({ name: "Lift", kind: "TIMES_A_WEEK", perWeek: 3 });
    // Last week (Nov 30 to Dec 6): done 3 times by Thursday, so Friday to Sunday weren't scheduled.
    for (const d of [1, 2, 3]) await live(d, habit.id, "DONE");
    await live(4); await live(5); await live(6);
    await live(7, habit.id, "DONE");
    await live(8, habit.id, "DONE");
    await live(9);
    const before = await row(habit.id);
    const lastWeek = (r: typeof before) => r.history.filter((d) => d.date >= "2026-12-04" && d.date <= "2026-12-06").map((d) => d.applies);
    expect(lastWeek(before)).toEqual([false, false, false]);
    expect(before).toMatchObject({ thisWeek: 2, perWeek: 3, applies: true });

    const undo = await updateHabit(habit.id, { name: "Lift", kind: "TIMES_A_WEEK", perWeek: 4 });
    const after = await row(habit.id);
    expect(after).toMatchObject({ thisWeek: 2, perWeek: 4, applies: true });
    expect(lastWeek(after)).toEqual([false, false, false]);
    expect(after.history.map((d) => [d.date, d.answer, d.applies])).toEqual(before.history.map((d) => [d.date, d.answer, d.applies]));
    expect(habitScheduleOn(after.habit, "2026-12-08")).toEqual({ kind: "TIMES_A_WEEK", perWeek: 3 });
    expect(habitScheduleOn(after.habit, "2026-12-09")).toEqual({ kind: "TIMES_A_WEEK", perWeek: 4 });

    expect(await undoHabitEdit(undo!)).toBe(true);
    const back = await row(habit.id);
    expect(back.habit.schedule).toEqual({ kind: "TIMES_A_WEEK", perWeek: 3 });
    expect(back.habit.scheduleHistory).toBeUndefined();
  });

  it("chosen days changed today: earlier days read the old days, today on the new", async () => {
    const habit = await createHabit({ name: "Stretch", kind: "WEEKDAYS", weekdays: [1] }); // Mondays
    await live(7); await live(8); await live(9);
    await updateHabit(habit.id, { name: "Stretch", kind: "WEEKDAYS", weekdays: [3] }); // Wednesdays, from today (Wed 9)
    const r = await row(habit.id);
    expect(r.history.find((d) => d.date === "2026-12-07")!.applies).toBe(true); // Monday, old schedule
    expect(r.history.find((d) => d.date === "2026-12-09")!.applies).toBe(true); // Wednesday, new schedule
    expect(r.history.find((d) => d.date === "2026-12-02")!.applies).toBe(false); // an old Wednesday stays "Not scheduled"
  });

  it("validation is the same as Add a habit; nothing changed returns null; a stale UNDO is refused", async () => {
    const habit = await createHabit({ name: "Read", kind: "ANY_DAY" });
    await expect(updateHabit(habit.id, { name: " ", kind: "ANY_DAY" })).rejects.toThrow("Name the habit");
    await expect(updateHabit(habit.id, { name: "Read", kind: "WEEKDAYS", weekdays: [] })).rejects.toThrow("Choose at least one day");
    await expect(updateHabit(habit.id, { name: "Read", kind: "TIMES_A_WEEK", perWeek: 7 })).rejects.toThrow("times a week");
    expect(await updateHabit(habit.id, { name: "  Read ", kind: "ANY_DAY" })).toBeNull();
    const first = await updateHabit(habit.id, { name: "Read more", kind: "ANY_DAY" });
    await updateHabit(habit.id, { name: "Read daily", kind: "ANY_DAY" });
    expect(await undoHabitEdit(first!)).toBe(false);
    expect((await row(habit.id)).habit.name).toBe("Read daily");
  });

  it("put away, then BRING BACK: the history is there", async () => {
    const habit = await createHabit({ name: "Walk", kind: "ANY_DAY" });
    await live(8, habit.id, "DONE");
    await live(9);
    await setHabitArchived(habit.id, true);
    expect((await getHabitWorkspace()).habits).toEqual([]);
    expect((await getArchivedHabits()).map((h) => h.name)).toEqual(["Walk"]);
    await setHabitArchived(habit.id, false);
    expect((await row(habit.id)).history.find((d) => d.date === "2026-12-08")!.answer).toBe("DONE");
    expect(await getArchivedHabits()).toEqual([]);
  });

  it("schedule history round-trips through backup; an older backup without it imports and reads as before", async () => {
    const changed = await createHabit({ name: "Lift", kind: "TIMES_A_WEEK", perWeek: 3 });
    await live(9);
    await updateHabit(changed.id, { name: "Lift", kind: "TIMES_A_WEEK", perWeek: 4 });
    await createHabit({ name: "Old", kind: "WORK_DAYS" });
    const backup = new File([await db.export()], "habits.json");
    await db.habits.clear();
    await applyRestore(backup);
    const restored = (await db.habits.toArray()).sort((a, b) => a.name.localeCompare(b.name));
    expect(restored[0]!.scheduleHistory).toEqual([
      { from: "0000-01-01", schedule: { kind: "TIMES_A_WEEK", perWeek: 3 } },
      { from: "2026-12-09", schedule: { kind: "TIMES_A_WEEK", perWeek: 4 } },
    ]);
    expect(restored[1]!.scheduleHistory).toBeUndefined();
    expect(habitScheduleOn(restored[1]!, "2026-12-09")).toEqual({ kind: "WORK_DAYS" });
  });
});

describe("remove a clean day", () => {
  it("REMOVE drops it from the count, this month, money saved, the weekly review and the timeline; UNDO puts it back", async () => {
    await saveQuitHabit({ name: "Drinking", dailyCostUsd: 10 });
    for (const d of [7, 8]) { const day = await live(d); await logCleanDay(day.id); }
    const today = await live(9);
    const cleanId = await logCleanDay(today.id);
    const before = await getQuitSummary(today.id);
    expect(before).toMatchObject({ cleanToday: true, cleanTodayEventId: cleanId, cleanThisMonth: 3, cleanTotal: 3, savedTotalUsd: 30 });
    expect(before!.recentCleanDays).toHaveLength(3);
    const weekBefore = (await getWeeklySummary(new Date(2026, 11, 9, 20))).quit;

    const voidId = await removeCleanDay(cleanId);
    const after = await getQuitSummary(today.id);
    expect(after).toMatchObject({ cleanToday: false, cleanThisMonth: 2, cleanTotal: 2, savedTotalUsd: 20 });
    expect(after!.cleanTodayEventId).toBeUndefined();
    expect((await getWeeklySummary(new Date(2026, 11, 9, 20))).quit!.cleanDays).toBe(weekBefore!.cleanDays - 1);
    await expect(removeCleanDay(cleanId)).rejects.toThrow("CLEAN_DAY_REMOVED");
    expect(describeEvent((await db.events.get(voidId))!)).toBe("Clean day removed.");

    await undoCleanDayRemove(voidId);
    expect(await getQuitSummary(today.id)).toMatchObject({ cleanToday: true, cleanTotal: 3, savedTotalUsd: 30 });
  });

  it("a removed clean day can be logged again as a new one; History's PUT IT BACK works too", async () => {
    await saveQuitHabit({ name: "Drinking" });
    const today = await live(9);
    const first = await logCleanDay(today.id);
    await removeCleanDay(first);
    const again = await logCleanDay(today.id);
    expect(again).not.toBe(first);
    expect((await getQuitSummary(today.id))!.cleanTotal).toBe(1);
    await removeCleanDay(again);
    expect(await putBackLogEntry(again)).toBe("PUT_BACK");
    expect((await getQuitSummary(today.id))!.cleanTotal).toBe(1);
  });

  it("milestones leave a removed clean day out", async () => {
    await saveQuitHabit({ name: "Drinking" });
    const ids: string[] = [];
    for (let d = 1; d <= 7; d++) { const day = await live(d); ids.push(await logCleanDay(day.id)); }
    const has7 = async () => (await getTimeline(new Date(2026, 11, 8))).events.some((e) => e.kind === "CLEAN_DAY_MILESTONE" && e.label === "7 clean days");
    expect(await has7()).toBe(true);
    const v = await removeCleanDay(ids[3]!);
    expect(await has7()).toBe(false);
    await undoCleanDayRemove(v);
    expect(await has7()).toBe(true);
  });

  it("REMOVE, log again, then the old UNDO: still one clean day, and REMOVE clears the day", async () => {
    await saveQuitHabit({ name: "Drinking" });
    const today = await live(9);
    const first = await logCleanDay(today.id);
    const v = await removeCleanDay(first);
    const again = await logCleanDay(today.id);
    await undoCleanDayRemove(v); // the day is clean again already: nothing to put back
    expect((await getQuitSummary(today.id))!).toMatchObject({ cleanTotal: 1, cleanTodayEventId: again });
    await removeCleanDay(again);
    expect((await getQuitSummary(today.id))!).toMatchObject({ cleanToday: false, cleanTotal: 0 });
  });

  it("removed clean days round-trip through backup; an older backup (no removals, no schedule history) imports as it was", async () => {
    await saveQuitHabit({ name: "Drinking" });
    const kept = await live(8);
    await logCleanDay(kept.id);
    const today = await live(9);
    await removeCleanDay(await logCleanDay(today.id));
    const backup = new File([await db.export()], "removed.json");
    await db.events.clear();
    await applyRestore(backup);
    expect((await getQuitSummary(today.id))!).toMatchObject({ cleanToday: false, cleanTotal: 1 });

    // An older build's backup: a habit row without scheduleHistory and clean days without any removal.
    await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
    await saveQuitHabit({ name: "Drinking" });
    const old = await live(9);
    await logCleanDay(old.id);
    await db.habits.add({ id: "old", name: "Old", schedule: { kind: "DAYS_OFF" }, status: "ACTIVE", createdAt: at(1), updatedAt: at(1) });
    const older = new File([await db.export()], "older.json");
    expect(await older.text()).not.toMatch(/scheduleHistory|CLEAN_DAY_VOIDED/);
    await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
    await applyRestore(older);
    expect((await getQuitSummary(old.id))!).toMatchObject({ cleanToday: true, cleanTotal: 1 });
    expect((await row("old")).habit).toMatchObject({ name: "Old", schedule: { kind: "DAYS_OFF" } });
  });
});
