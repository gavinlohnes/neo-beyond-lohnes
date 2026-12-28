import "dexie-export-import";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startDay } from "../../src/application/commands";
import { readTimedRecords } from "../../src/application/dailyChecks";
import { getGarminTraining } from "../../src/application/garminTrainingQueries";
import { runCuePayload } from "../../src/application/runCueBridge";
import { DEFAULT_RUN_CUE_PREFS } from "../../src/application/runCuePrefs";
import {
  correctRunningSession, editCardioPlan, editRunningPlanEntry, endRunningSession, pauseRunningSession, resetCardioPlan, resetRunningPlan,
  resumeRunningSession, startCardioSession, startRunningSession, undoRunningPlanEdit, voidRunningSession,
} from "../../src/application/runningCommands";
import { getActiveRunningSession, getRunningHome } from "../../src/application/runningQueries";
import { getTodayBesideLift, getTrainingWeekView, setTrainingWeekDay } from "../../src/application/trainingWeek";
import { startWeekPlan } from "../../src/application/weekPlan";
import { getWorkoutCardsData } from "../../src/application/workoutCardsQueries";
import { CARDIO_STARTERS, cardioPlanProblem, cardioStarter, type CardioId } from "../../src/domain/workout/cardioSessions";
import { runningCueTimeline } from "../../src/domain/workout/runningCues";
import { runningTotalSeconds } from "../../src/domain/workout/runningPlan";
import { applyAnyRestore, previewAnyRestore } from "../../src/persistence/restore";
import { db } from "../../src/persistence/db";

/** TDP-3: planned cardio on the run engine. Now is Wednesday 2 Dec 2026, 20:00. */
const NOW = new Date(2026, 11, 2, 20, 0);
let dayId = "";
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  localStorage.clear();
  await db.open();
  await db.transaction("rw", db.tables, async () => { for (const table of db.tables) await table.clear(); });
  dayId = (await startDay(new Date(2026, 11, 2, 16, 30).toISOString())).id;
});
afterEach(() => vi.useRealTimers());

async function finish(id: CardioId, reason: "FINISHED" | "STOPPED" = "FINISHED", seconds?: number) {
  const s = await startCardioSession(dayId, id);
  vi.setSystemTime(Date.now() + (seconds ?? runningTotalSeconds(s.segments)) * 1000);
  return endRunningSession(s.id, reason);
}

describe("TDP-3 the starters", () => {
  it("are five valid sessions of 20 to 40 minutes, every part with its own words", () => {
    expect(CARDIO_STARTERS.map((c) => c.name)).toEqual(["Incline walk", "Bike, steady", "Bike intervals", "Stair climber", "Rower intervals"]);
    for (const c of CARDIO_STARTERS) {
      expect(cardioPlanProblem(c), c.name).toBeNull();
      const minutes = runningTotalSeconds(c.segments) / 60;
      expect(minutes >= 20 && minutes <= 40, `${c.name} ${minutes}`).toBe(true);
    }
  });
  it("speak each part's words, with his own cue words winning, on kinds Health Bridge knows", async () => {
    const s = await startCardioSession(dayId, "incline-walk");
    const timeline = runningCueTimeline(s.segments);
    const said = runCuePayload(s, timeline, DEFAULT_RUN_CUE_PREFS);
    expect(said.title).toBe("Incline walk");
    expect(said.cues.map((c) => c.text).join(" ")).toContain("Incline walk for 20 minutes");
    expect(said.cues.at(-1)!.text).toBe("Finished. That's the session done.");
    for (const c of said.cues) expect(["WARMUP", "RUN", "WALK", "COOLDOWN", "HALFWAY", "FINISH"]).toContain(c.kind);
    const mine = runCuePayload(s, timeline, { ...DEFAULT_RUN_CUE_PREFS, words: { WALK: "Up you go" } });
    expect(mine.cues.find((c) => c.kind === "WALK")!.text).toBe("Up you go");
  });
  it("buzz at every change of part with the phone locked, in every starter, on kinds Health Bridge has a vibration for", async () => {
    const kotlin = readFileSync("android/health-bridge/app/src/main/java/app/beyond/healthbridge/RunCues.kt", "utf8");
    const table = kotlin.slice(kotlin.indexOf("fun runCueBuzzPattern"), kotlin.indexOf("else -> null"));
    const felt = new Set([...table.matchAll(/"([A-Z]+)" -> longArrayOf/g)].map((m) => m[1]));
    expect(felt.has("WALK")).toBe(true);
    const s = await startCardioSession(dayId, "incline-walk");
    for (const starter of CARDIO_STARTERS) {
      const timeline = runningCueTimeline(starter.segments);
      const { cues } = runCuePayload({ ...s, segments: starter.segments }, timeline, { ...DEFAULT_RUN_CUE_PREFS, voice: false, buzz: true });
      let at = 0;
      const changes = starter.segments.slice(0, -1).map((part) => (at += part.seconds));
      expect(cues.filter((c) => c.buzz && felt.has(c.kind)).map((c) => c.at), starter.name).toEqual(changes);
      // The cool-down keeps its own words.
      expect(cues.map((c) => c.text)).toEqual(timeline.map((c) => c.text));
    }
  });
});

describe("TDP-3 a session", () => {
  it("runs, pauses, ends and shows in cardio history and the week, and never touches the running plan", async () => {
    const before = await getRunningHome();
    const s = await startCardioSession(dayId, "bike-steady");
    expect(await getActiveRunningSession()).toMatchObject({ kind: "CARDIO", name: "Bike, steady" });
    // One at a time: starting a run returns the session already going.
    expect((await startRunningSession(dayId)).id).toBe(s.id);
    vi.setSystemTime(Date.now() + 600_000);
    await pauseRunningSession(s.id);
    vi.setSystemTime(Date.now() + 300_000);
    await resumeRunningSession(s.id);
    vi.setSystemTime(Date.now() + 300_000);
    expect(await endRunningSession(s.id, "STOPPED")).toMatchObject({ kind: "CARDIO", status: "PARTIAL", completedSeconds: 900 });
    const home = await getRunningHome();
    expect(home.history).toEqual([]);
    expect(home.next).toEqual(before.next);
    expect(home.week.done).toBe(0);
    expect(home.cardio.history).toMatchObject([{ name: "Bike, steady", cardioId: "bike-steady", completedSeconds: 900, dayDate: "2026-12-02" }]);
    expect(home.cardio.week).toEqual({ sessions: 1, seconds: 900 });
  });

  it("is corrected and removed like a run; a day outside this week leaves the week's line", async () => {
    const s = await finish("stair-climber");
    await correctRunningSession(s.id, { completedSeconds: 600 });
    expect((await getRunningHome()).cardio.week).toEqual({ sessions: 1, seconds: 600 });
    await correctRunningSession(s.id, { dayDate: "2026-11-29" });
    expect((await getRunningHome()).cardio.week.sessions).toBe(0);
    await voidRunningSession(s.id);
    expect((await getRunningHome()).cardio.history).toEqual([]);
  });

  it("links Garmin's bike or walk at the same time, and each shows once in the day's records", async () => {
    const s = await finish("incline-walk");
    const at = { startTime: s.startedAt, endTime: s.endedAt!, distanceMeters: null };
    await db.externalWorkouts.bulkPut([{ id: "w", kind: "WALK", ...at }, { id: "r", kind: "RUN", ...at }] as never);
    const { matches } = await getGarminTraining();
    expect([...matches]).toEqual([["w", s.id]]);
    const records = (await readTimedRecords(new Set(["2026-12-02"]))).get("2026-12-02")!.map((t) => t.record);
    expect(records.map((r) => [r.kind, r.source, r.label])).toEqual(expect.arrayContaining([["WALK", "TRAIN", "Incline walk, 30 min"], ["RUN", "WATCH", "Run, 30 min"]]));
    expect(records).toHaveLength(2);
  });
});

describe("TDP-3 his version", () => {
  it("edits name, words and times; UNDO; RESET; past sessions and the running plan keep theirs", async () => {
    const past = await finish("incline-walk");
    const own = { ...cardioStarter("incline-walk"), name: " Hill walk ", segments: [{ kind: "WALK" as const, seconds: 1500, words: "Steep walk" }] };
    const edit = await editCardioPlan(own);
    let cards = (await getWorkoutCardsData()).cards;
    expect(cards.find((c) => c.key === "cardio:incline-walk")).toMatchObject({ name: "Hill walk", cardioEdited: true, lastDate: "2026-12-02" });
    expect((await getRunningHome()).cardio.history[0]).toMatchObject({ id: past.id, name: "Incline walk" });
    // A run edit and the plan's own reset leave it alone.
    await editRunningPlanEntry({ week: 1, run: 1 }, [{ kind: "RUN", seconds: 600 }]);
    await resetRunningPlan();
    expect((await getRunningHome()).cardio.plans[0]!.name).toBe("Hill walk");
    const reset = await resetCardioPlan("incline-walk");
    expect((await getRunningHome()).cardio.plans[0]).toEqual(cardioStarter("incline-walk"));
    await undoRunningPlanEdit(reset.eventId);
    expect((await getRunningHome()).cardio.plans[0]!.segments).toEqual(own.segments);
    await expect(undoRunningPlanEdit(edit.eventId)).rejects.toThrow("changed since");
    cards = (await getWorkoutCardsData()).cards;
    expect(cards.filter((c) => c.kind === "CARDIO")).toHaveLength(5);
  });
  it("refuses an empty name, a part without words, and a part under 5 seconds", async () => {
    const plan = cardioStarter("stair-climber");
    await expect(editCardioPlan({ ...plan, name: " " })).rejects.toThrow("name");
    await expect(editCardioPlan({ ...plan, segments: [{ kind: "RUN", seconds: 60, words: " " }] })).rejects.toThrow("words");
    await expect(editCardioPlan({ ...plan, segments: [{ kind: "RUN", seconds: 4, words: "Go" }] })).rejects.toThrow("5 seconds");
  });
  it("round-trips the native backup with no new schema version", async () => {
    await editCardioPlan({ ...cardioStarter("bike-steady"), name: "Spin" });
    await finish("bike-steady");
    const version = db.verno, before = (await getRunningHome()).cardio;
    const file = new File([await db.export()], "synthetic-cardio.json", { type: "application/json" });
    await previewAnyRestore(file); await applyAnyRestore(file);
    expect((await getRunningHome()).cardio).toEqual(before);
    expect(before.history[0]!.name).toBe("Spin");
    expect(db.verno).toBe(version);
  });
});

describe("TDP-3 on the training week", () => {
  it("a day holds a cardio session by its name; it leads on a day off from lifting and goes once it's done", async () => {
    await startWeekPlan({ mode: "WEEK_PLAN", weeks: [Object.fromEntries(["0", "1", "2", "3", "4", "5", "6"].map((d) => [d, "REST"]))] }, null);
    await setTrainingWeekDay("2026-12-02", { value: "REST", also: "CARDIO:bike-steady" }, "DAY");
    const today = (await getTrainingWeekView()).weeks[0]!.days.find((d) => d.today)!;
    expect(today).toMatchObject({ also: "CARDIO:bike-steady", alsoName: "Bike, steady", run: null });
    expect(await getTodayBesideLift()).toMatchObject({ leads: true, run: null, cardio: { id: "bike-steady" } });
    await finish("bike-steady");
    expect(await getTodayBesideLift()).toMatchObject({ leads: false, cardio: null });
  });
});
