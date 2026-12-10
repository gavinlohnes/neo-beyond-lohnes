import "dexie-export-import";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startDay, updateSchedulePattern } from "../../src/application/commands";
import { setHabitAnswer, setHabitArchived } from "../../src/application/habitCommands";
import { saveQuitHabit } from "../../src/application/quitCommands";
import { getQuitSummary } from "../../src/application/quitQueries";
import { getSchedulePattern } from "../../src/application/queries";
import {
  addCheck, answerCheck, clearNoAlcohol, confirmFromRecords, getDailyChecks, getDailyChecksSettings, getNightChecks, hideCheck, keepCheck,
  markNoAlcohol, moveCheck, setCheckNote, setRecordCheck, setUpDailyChecks, showCheck, takeOffCheck, undoAnswers,
  undoAddCheck, undoChecksChange, undoClearNoAlcohol, undoTakeOff,
} from "../../src/application/dailyChecks";
import { applyRestore } from "../../src/persistence/backup";
import { db } from "../../src/persistence/db";
import { parseDailyChecksSettings } from "../../src/persistence/dailyChecksValidation";
import {
  dayMark, recordFromRun, recordFromSession, recordFromWatch, recordLine, recordsByHabit, toAnswerLine, twoWeekQuestionDue,
  weekCounts, DAY_MARK_LABEL, DEFAULT_NOTES, RECORD_KIND_LABEL,
} from "../../src/domain/dailyChecks";

/**
 * GRAYSON-DAILY-CHECKS-001 (L16b): Daily checks' list preference, the record-to-check mapping, the two-week question,
 * and answers on any lived day with UNDO. December 2026; lived days start at 16:30 local.
 */
const at = (day: number, hour = 17) => new Date(2026, 11, day, hour).toISOString();
const clock = (day: number, hour = 20) => vi.setSystemTime(new Date(2026, 11, day, hour));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); clock(1);
  await db.open(); await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
});
afterEach(() => vi.useRealTimers());

describe("the record-to-check mapping (pure)", () => {
  const lift = { sessionType: "STANDARD", status: "COMPLETED", startedAt: at(3), endedAt: at(3, 18), templateId: "B" };
  it("a finished lift is Vigorous by default and reads From TRAIN: Workout B", () => {
    const r = recordFromSession(lift, "B")!;
    expect(r).toEqual({ kind: "LIFT", source: "TRAIN", label: "Workout B" });
    expect(recordLine(r)).toBe("From TRAIN: Workout B");
    expect(recordFromSession(lift, "Upper body")!.label).toBe("Upper body");
  });
  it("a run from the watch is Vigorous; a walk is Light; each with its minutes", () => {
    const run = recordFromWatch({ kind: "RUN", startTime: "2026-12-03T23:00:00Z", endTime: "2026-12-03T23:32:10Z" })!;
    expect(recordLine(run)).toBe("From your watch: Run, 32 min");
    const walk = recordFromWatch({ kind: "WALK", startTime: "2026-12-03T23:00:00Z", endTime: "2026-12-03T23:20:00Z" })!;
    const byHabit = recordsByHabit([run, walk], { RUN: "vig", LIFT: "vig", WALK: "light" });
    expect(byHabit.get("vig")!.map(recordLine)).toEqual(["From your watch: Run, 32 min"]);
    expect(byHabit.get("light")!.map(recordLine)).toEqual(["From your watch: Walk, 20 min"]);
    expect(recordFromRun({ status: "COMPLETED", startedAt: at(3), completedSeconds: 1500 })!.label).toBe("Run, 25 min");
  });
  it("his corrected kind wins: a watch 'other' he called a walk is a walk", () => {
    expect(recordFromWatch({ kind: "OTHER", startTime: "2026-12-03T23:00:00Z", endTime: "2026-12-03T23:30:00Z", edit: { kind: "WALK" } })!.kind).toBe("WALK");
  });
  it("planned only, active, hidden or unreadable is no record", () => {
    expect(recordFromSession({ ...lift, status: "PLANNED" }, "B")).toBeNull();
    expect(recordFromSession({ ...lift, status: "ACTIVE" }, "B")).toBeNull();
    expect(recordFromSession({ ...lift, startedAt: "not a time" }, "B")).toBeNull();
    expect(recordFromRun({ status: "ACTIVE", startedAt: at(3), completedSeconds: 600 })).toBeNull();
    expect(recordFromWatch({ kind: "RUN", startTime: "x", endTime: "y" })).toBeNull();
    expect(recordFromWatch({ kind: "RUN", startTime: "2026-12-03T23:30:00Z", endTime: "2026-12-03T23:00:00Z" })).toBeNull();
    expect(recordFromWatch({ kind: "RUN", startTime: "2026-12-03T23:00:00Z", endTime: "2026-12-03T23:30:00Z", edit: { hidden: true } })).toBeNull();
    expect(recordFromWatch({ kind: "SWIM", startTime: "2026-12-03T23:00:00Z", endTime: "2026-12-03T23:30:00Z" })).toBeNull();
  });
  it("a kind he mapped to nothing lights nothing", () => {
    const walk = recordFromWatch({ kind: "WALK", startTime: "2026-12-03T23:00:00Z", endTime: "2026-12-03T23:20:00Z" })!;
    expect(recordsByHabit([walk], { RUN: "vig" }).size).toBe(0);
  });
});

describe("marks, counts and the two-week rule (pure)", () => {
  const day = (i: number, answer: "DONE" | "NOT_DONE" | "UNRECORDED" = "UNRECORDED", applies = true) => ({ date: `2026-11-${String(i).padStart(2, "0")}`, answer, applies });
  it("marks are neutral and unknown reads Not recorded", () => {
    expect(dayMark("UNRECORDED", true, false)).toBe("UNKNOWN");
    expect(DAY_MARK_LABEL.UNKNOWN).toBe("Not recorded");
    expect(dayMark("UNRECORDED", true, true)).toBe("RECORDS");
    expect(dayMark("UNRECORDED", false, false)).toBe("NOT_TODAY");
    expect(dayMark("NOT_DONE", false, true)).toBe("NO");
  });
  it("4w counts yes, no and unknown per block of 7, oldest first", () => {
    const days = Array.from({ length: 28 }, (_, i) => day(i + 1, i === 27 ? "DONE" : i === 0 ? "NOT_DONE" : "UNRECORDED", i % 2 === 0));
    const weeks = weekCounts(days, 4);
    expect(weeks).toHaveLength(4);
    expect(weeks[0]).toEqual({ from: "2026-11-01", yes: 0, no: 1, unknown: 3 });
    expect(weeks[3]!.yes).toBe(1);
  });
  it("asks after 14 unanswered days that applied, not 13, not once answered, not after KEEP", () => {
    const fourteen = Array.from({ length: 14 }, (_, i) => day(i + 1));
    expect(twoWeekQuestionDue({ habitId: "h", createdDate: "2026-11-01", days: fourteen, asked: [] })).toBe(true);
    expect(twoWeekQuestionDue({ habitId: "h", createdDate: "2026-11-01", days: fourteen.slice(1), asked: [] })).toBe(false);
    expect(twoWeekQuestionDue({ habitId: "h", createdDate: "2026-11-02", days: fourteen, asked: [] })).toBe(false);
    expect(twoWeekQuestionDue({ habitId: "h", createdDate: "2026-11-01", days: fourteen.map((d, i) => i === 5 ? { ...d, answer: "NOT_DONE" as const } : d), asked: [] })).toBe(false);
    expect(twoWeekQuestionDue({ habitId: "h", createdDate: "2026-11-01", days: fourteen.map((d, i) => i === 5 ? { ...d, applies: false } : d), asked: [] })).toBe(false);
    expect(twoWeekQuestionDue({ habitId: "h", createdDate: "2026-11-01", days: fourteen, asked: ["h"] })).toBe(false);
  });
  it("the top line, and no streak words anywhere in the copy", () => {
    expect(toAnswerLine(2)).toBe("2 to answer today");
    expect(toAnswerLine(0)).toBeNull();
    const copy = [...Object.values(DAY_MARK_LABEL), ...Object.values(DEFAULT_NOTES), ...Object.values(RECORD_KIND_LABEL)].join(" ").toLowerCase();
    for (const word of ["streak", "missed", "failed", "perfect", "great job"]) expect(copy).not.toContain(word);
  });
});

describe("the list preference", () => {
  it("parses defensively: malformed reads as not set up; unknown keys are dropped one by one", () => {
    expect(parseDailyChecksSettings(undefined)).toBeNull();
    expect(parseDailyChecksSettings({ checks: "quit" })).toBeNull();
    const parsed = parseDailyChecksSettings({ checks: ["quit", "nonsense", "habit:a", "habit:a"], records: { WALK: "a" }, notes: { quit: " Mine ", bad: "x" }, asked: [], setAt: at(1) })!;
    expect(parsed.checks).toEqual(["quit", "habit:a"]);
    expect(parsed.notes).toEqual({ quit: "Mine" });
  });

  it("SET UP makes Light and Vigorous exercise, keeps his habits and the quit tracker, and round-trips through backup", async () => {
    await saveQuitHabit({ name: "Alcohol" });
    const { createHabit } = await import("../../src/application/habitCommands");
    const stretch = await createHabit({ name: "Stretch", kind: "ANY_DAY" });
    const settings = (await setUpDailyChecks())!;
    expect(await setUpDailyChecks()).toBeNull();
    const view = await getDailyChecks();
    expect(view.rows.map((r) => r.name)).toEqual(["Alcohol", "Light exercise", "Vigorous exercise", "Stretch"]);
    expect(settings.records.WALK).toBe((view.rows[1] as { habitId: string }).habitId);
    expect(settings.records.LIFT).toBe((view.rows[2] as { habitId: string }).habitId);

    await moveCheck(`habit:${stretch.id}`, -1);
    await setCheckNote("quit", "No drinks after shift");
    const backup = new File([await db.export()], "checks.json");
    await db.schedulePatterns.clear();
    expect(await getDailyChecksSettings()).toBeNull();
    await applyRestore(backup);
    const restored = (await getDailyChecksSettings())!;
    expect(restored.checks.at(-2)).toBe(`habit:${stretch.id}`);
    expect(restored.notes.quit).toBe("No drinks after shift");
  });

  it("a schedule save keeps the list; reorder, hide, show, note and mapping each UNDO, and a stale UNDO does nothing", async () => {
    await setUpDailyChecks();
    const before = (await getDailyChecksSettings())!;
    await updateSchedulePattern({ ...(await getSchedulePattern()) });
    expect((await getDailyChecksSettings())!.checks).toEqual(before.checks);

    const [light] = before.checks;
    const hidden = await hideCheck(light!);
    expect((await getDailyChecksSettings())!.checks).not.toContain(light);
    expect((await getDailyChecks()).available.map((a) => a.name)).toContain("Light exercise");
    const shown = await showCheck(light!);
    expect(await undoChecksChange(hidden)).toBe(false); // changed since
    expect(await undoChecksChange(shown)).toBe(true);
    expect((await getDailyChecksSettings())!.checks).not.toContain(light);

    const mapped = await setRecordCheck("WALK", null);
    expect((await getDailyChecksSettings())!.records.WALK).toBeUndefined();
    await undoChecksChange(mapped);
    expect((await getDailyChecksSettings())!.records.WALK).toBeDefined();
    await expect(setCheckNote("quit", "x".repeat(121))).rejects.toThrow();
  });

  it("ADD A CHECK creates a habit and puts it last; its UNDO takes it off the list", async () => {
    await setUpDailyChecks();
    const { habit, undo } = await addCheck({ name: "Read", kind: "DAYS_OFF" });
    expect((await getDailyChecksSettings())!.checks.at(-1)).toBe(`habit:${habit.id}`);
    await undoChecksChange(undo);
    expect((await getDailyChecksSettings())!.checks).not.toContain(`habit:${habit.id}`);
  });

  it("the screen's UNDO of ADD A CHECK takes the new habit away too; once answered, it is put away with its answers", async () => {
    clock(5); const five = await startDay(at(5));
    await setUpDailyChecks();
    const added = await addCheck({ name: "Read", kind: "ANY_DAY" });
    expect(await undoAddCheck(added)).toBe(true);
    expect(await db.habits.get(added.habit.id)).toBeUndefined();
    expect((await getDailyChecks()).available.map((a) => a.name)).not.toContain("Read");

    const again = await addCheck({ name: "Stretch", kind: "ANY_DAY" });
    await setHabitAnswer(again.habit.id, "DONE", five.id);
    expect(await undoAddCheck(again)).toBe(true);
    expect((await db.habits.get(again.habit.id))!.status).toBe("ARCHIVED");

    const third = await addCheck({ name: "Walk the dog", kind: "ANY_DAY" });
    await moveCheck(`habit:${third.habit.id}`, -1);
    expect(await undoAddCheck(third)).toBe(false); // the list changed since: left alone
    expect(await db.habits.get(third.habit.id)).toBeDefined();
  });

  it("UP and DOWN move past a put-away habit, so every move changes what he sees", async () => {
    await setUpDailyChecks();
    const a = await addCheck({ name: "A", kind: "ANY_DAY" });
    const hidden = await addCheck({ name: "Hidden", kind: "ANY_DAY" });
    const b = await addCheck({ name: "B", kind: "ANY_DAY" });
    await setHabitArchived(hidden.habit.id, true);
    await moveCheck(`habit:${b.habit.id}`, -1);
    const order = (await getDailyChecks()).rows.map((r) => r.name);
    expect(order.slice(-2)).toEqual(["B", "A"]);
    await expect(moveCheck(`habit:${b.habit.id}`, 1)).resolves.toBeDefined();
    const first = (await getDailyChecksSettings())!.checks[0]!;
    await expect(moveCheck(first, -1)).rejects.toThrow("Already at the top.");
    // B is last now; the put-away habit stored after it doesn't count.
    await expect(moveCheck(`habit:${b.habit.id}`, 1)).rejects.toThrow("Already at the bottom.");
    expect((await getDailyChecks()).rows.map((r) => r.name).slice(-2)).toEqual(["A", "B"]);
  });
});

describe("answers on any lived day", () => {
  it("X, check and clear on a past day, each with UNDO; a day with no record has no day id", async () => {
    clock(5); const five = await startDay(at(5));
    clock(7); await startDay(at(7));
    await setUpDailyChecks();
    const view = await getDailyChecks();
    const light = view.rows.find((r) => r.name === "Light exercise") as { habitId: string; days: { date: string; dayId: string | null }[] };
    expect(light.days.find((d) => d.date === "2026-12-06")!.dayId).toBeNull();
    expect(light.days.find((d) => d.date === "2026-12-05")!.dayId).toBe(five.id);

    const done = (await answerCheck(light.habitId, "DONE", five.id))!;
    const cleared = (await answerCheck(light.habitId, "UNRECORDED", five.id))!;
    expect(await answerCheck(light.habitId, "UNRECORDED", five.id)).toBeNull();
    expect(await undoAnswers([cleared])).toBe(true);
    const after = (await getDailyChecks()).rows.find((r) => r.name === "Light exercise") as { days: { date: string; answer: string }[] };
    expect(after.days.find((d) => d.date === "2026-12-05")!.answer).toBe("DONE");
    await setHabitAnswer(light.habitId, "NOT_DONE", five.id);
    expect(await undoAnswers([done])).toBe(false); // changed since: left alone
  });

  it("UNDO of several answers is all or nothing: if one changed since, none is undone", async () => {
    clock(5); const five = await startDay(at(5));
    await setUpDailyChecks();
    const rows = (await getDailyChecks()).rows as { name: string; habitId: string }[];
    const light = rows.find((r) => r.name === "Light exercise")!.habitId, vig = rows.find((r) => r.name === "Vigorous exercise")!.habitId;
    const saved = await confirmFromRecords([light, vig], five.id);
    await setHabitAnswer(vig, "NOT_DONE", five.id);
    expect(await undoAnswers(saved)).toBe(false);
    const { getHabitAnswer } = await import("../../src/application/habitCommands");
    expect(await getHabitAnswer(light, five.id)).toBe("DONE");
    expect(await getHabitAnswer(vig, five.id)).toBe("NOT_DONE");
  });

  it("CONFIRM ALL saves only unanswered checks, and UNDO puts them back", async () => {
    clock(5); const five = await startDay(at(5));
    await setUpDailyChecks();
    const rows = (await getDailyChecks()).rows as { name: string; habitId: string }[];
    const light = rows.find((r) => r.name === "Light exercise")!.habitId, vig = rows.find((r) => r.name === "Vigorous exercise")!.habitId;
    await setHabitAnswer(vig, "NOT_DONE", five.id);
    const saved = await confirmFromRecords([light, vig], five.id);
    expect(saved.map((s) => s.habitId)).toEqual([light]);
    await undoAnswers(saved);
    const { getHabitAnswer } = await import("../../src/application/habitCommands");
    expect(await getHabitAnswer(light, five.id)).toBe("UNRECORDED");
    expect(await getHabitAnswer(vig, five.id)).toBe("NOT_DONE");
  });

  it("the quit row's X is a clean day (once per day), clearing it removes it, and UNDO puts it back", async () => {
    await saveQuitHabit({ name: "Alcohol" });
    clock(5); const five = await startDay(at(5));
    await setUpDailyChecks();
    const id = (await markNoAlcohol(five.id)).addedCleanId!;
    // Once per day: a second tap adds nothing, so its UNDO has nothing to take out.
    expect(await markNoAlcohol(five.id)).toEqual({ dayId: five.id, voidIds: [] });
    let quit = (await getDailyChecks()).rows.find((r) => r.kind === "QUIT") as { days: { date: string; answer: string; cleanEventId?: string }[] };
    expect(quit.days.at(-1)).toMatchObject({ date: "2026-12-05", answer: "NOT_DONE", cleanEventId: id });
    const voidId = await clearNoAlcohol(id);
    expect((await getQuitSummary(five.id))!.cleanToday).toBe(false);
    await undoClearNoAlcohol(voidId);
    quit = (await getDailyChecks()).rows.find((r) => r.kind === "QUIT") as typeof quit;
    expect(quit.days.at(-1)!.cleanEventId).toBe(id);
  });
});

describe("the two-week question", () => {
  it("shows once after 14 unanswered days; KEEP silences it for good; TAKE OFF puts it away with UNDO", async () => {
    await setUpDailyChecks();
    clock(13);
    let view = await getDailyChecks();
    expect(view.twoWeek).toBeNull(); // created on the 1st: 13 lived days so far
    clock(14);
    view = await getDailyChecks();
    expect(view.twoWeek?.name).toBe("Light exercise");
    await keepCheck(view.twoWeek!.habitId);
    view = await getDailyChecks();
    expect(view.twoWeek?.name).toBe("Vigorous exercise");
    const taken = await takeOffCheck(view.twoWeek!.habitId);
    view = await getDailyChecks();
    expect(view.twoWeek).toBeNull();
    expect(view.rows.map((r) => r.name)).not.toContain("Vigorous exercise");
    expect(await undoTakeOff(taken)).toBe(true);
    view = await getDailyChecks();
    expect(view.rows.map((r) => r.name)).toContain("Vigorous exercise");
    expect(view.twoWeek?.name).toBe("Vigorous exercise");
  });
});

describe("L16h · the night's checks land on the lived day that is ending", () => {
  it("counts the unanswered checks of his BEYOND day's lived day, across 06:00 and the 16:30 rollover", async () => {
    clock(4, 17); const night = await startDay(at(4, 17));
    expect(await getNightChecks(night.id, night.startedAt)).toBeNull(); // no checks set up: no line
    await setUpDailyChecks();
    const habitRows = () => getDailyChecks().then((v) => v.rows.filter((r): r is Extract<typeof r, { kind: "HABIT" }> => r.kind === "HABIT"));
    const total = (await habitRows()).filter((r) => r.days.at(-1)!.applies).length;
    expect(total).toBeGreaterThan(0);

    // 07:00 the next morning, after shift down: still the same lived day.
    clock(5, 7);
    const morning = (await getNightChecks(night.id, night.startedAt))!;
    expect(morning).toEqual({ date: "2026-12-04", dayId: night.id, unanswered: total });
    const first = (await habitRows())[0]!;
    await answerCheck(first.habitId, "DONE", morning.dayId);
    expect((await getNightChecks(night.id, night.startedAt))!.unanswered).toBe(total - 1);

    // 17:00, past the 16:30 rollover, his day not ended yet: the night is still Dec 4, not the new lived day.
    clock(5, 17);
    const late = (await getNightChecks(night.id, night.startedAt))!;
    expect([late.date, late.dayId, late.unanswered]).toEqual(["2026-12-04", night.id, total - 1]);
    for (const r of (await habitRows()).slice(1)) await answerCheck(r.habitId, "NOT_DONE", late.dayId);
    expect((await getNightChecks(night.id, night.startedAt))!.unanswered).toBe(0);
    // Every answer sits on Dec 4; the new lived day has none.
    const view = await getDailyChecks();
    const dec4 = view.dates.findIndex((d) => d.date === "2026-12-04");
    const dec5 = view.dates.findIndex((d) => d.date === "2026-12-05");
    for (const r of view.rows.filter((x) => x.kind === "HABIT")) {
      expect((r as Extract<typeof r, { kind: "HABIT" }>).days[dec4]!.answer).not.toBe("UNRECORDED");
      if (dec5 >= 0) expect((r as Extract<typeof r, { kind: "HABIT" }>).days[dec5]!.answer).toBe("UNRECORDED");
    }
  });
});
