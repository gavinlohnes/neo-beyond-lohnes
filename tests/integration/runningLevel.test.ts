import "dexie-export-import";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startDay } from "../../src/application/commands";
import {
  editRunningPlanEntry,
  endRunningSession,
  setRunningPosition,
  startRunningAtLevel,
  startRunningSession,
  stepBackRunningWeek,
  undoRunningJump,
} from "../../src/application/runningCommands";
import { getRunningHome, runningGarminHint } from "../../src/application/runningQueries";
import { RUNNING_PLAN_FOUNDATION, startWeekForMinutes } from "../../src/domain/workout/runningPlan";
import { db } from "../../src/persistence/db";
import {
  describeRunLengths,
  describeRunningGarminHint,
  describeRunningLevelStart,
  RUNNING_LEVEL_ANSWERS,
  RUNNING_LEVEL_QUESTION,
} from "../../src/ui/screens/train/RunningLevel";

/** GRAYSON-RUN-LEVEL-001: start the run plan at his level, and step back a week. */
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

async function stopEarly(dayId: string, reason: "STOPPED" | "PAIN" = "STOPPED") {
  const session = await startRunningSession(dayId);
  advance(600);
  return endRunningSession(session.id, reason);
}

describe("GRAYSON-RUN-LEVEL-001 startWeekForMinutes", () => {
  it("lands each answer on the brief's week, from the plan data", () => {
    const week = (minutes: number) => startWeekForMinutes(RUNNING_PLAN_FOUNDATION, minutes);
    expect(RUNNING_LEVEL_ANSWERS.map((a) => [a.label, a.minutes === null ? 1 : week(a.minutes)])).toEqual([
      ["NOT YET", 1], ["ABOUT 3 MINUTES", 3], ["ABOUT 5 MINUTES", 4], ["ABOUT 20 MINUTES", 5],
      ["ABOUT 25 MINUTES", 7], ["30 MINUTES", 9], ["NOT SURE", 1],
    ]);
    expect(week(2)).toBe(2);
    expect(week(10)).toBe(4);
    expect(week(60)).toBe(9);
  });

  it("reads his edited plan, not the NHS pattern", () => {
    const plan = structuredClone(RUNNING_PLAN_FOUNDATION);
    // He made Week 4's first run a single 4-minute run: Week 4 now fits an answer of 4 minutes.
    plan.weeks[3] = plan.weeks[3]!.map(() => [{ kind: "WARMUP", seconds: 300 }, { kind: "RUN", seconds: 240 }, { kind: "COOLDOWN", seconds: 300 }]);
    expect(startWeekForMinutes(plan, 4)).toBe(4);
    expect(startWeekForMinutes(RUNNING_PLAN_FOUNDATION, 4)).toBe(3);
  });
});

describe("GRAYSON-RUN-LEVEL-001 asking and answering", () => {
  it("asks before any run at Week 1, Run 1; ABOUT 5 MINUTES lands on Week 4, Run 1; UNDO puts it back and asks again", async () => {
    expect((await getRunningHome()).askLevel).toBe(true);
    const answer = await startRunningAtLevel(5);
    expect(answer.to).toEqual({ week: 4, run: 1 });
    let home = await getRunningHome();
    expect(home.next!.position).toEqual({ week: 4, run: 1 });
    expect(home.askLevel).toBe(false);
    expect(home.list[3]![0]!.next).toBe(true);
    expect(await undoRunningJump(answer.eventId)).toEqual({ week: 1, run: 1 });
    home = await getRunningHome();
    expect(home.next!.position).toEqual({ week: 1, run: 1 });
    expect(home.askLevel).toBe(true);
    // Only the existing event and reason: no new event type.
    const types = new Set((await db.events.toArray()).map((e) => e.type));
    expect([...types]).toEqual(["RUNNING_PLAN_POSITION_SET"]);
    const reasons = (await db.events.toArray()).map((e) => (e.payload as { reason: string }).reason);
    expect(new Set(reasons)).toEqual(new Set(["JUMP"]));
  });

  it("NOT SURE keeps Week 1 and stops asking; START AT MY LEVEL is still there", async () => {
    const answer = await startRunningAtLevel(null);
    expect(answer.to).toEqual({ week: 1, run: 1 });
    const home = await getRunningHome();
    expect(home.next!.position).toEqual({ week: 1, run: 1 });
    expect(home.askLevel).toBe(false);
    expect(home.canStartAtLevel).toBe(true);
  });

  it("isn't asked after any run, or after MAKE NEXT; START AT MY LEVEL works mid-plan and its UNDO returns there", async () => {
    const day = await startDay(at(16, 16, 30).toISOString());
    await stopEarly(day.id);
    let home = await getRunningHome();
    expect(home.askLevel).toBe(false);
    expect(home.canStartAtLevel).toBe(true);
    await setRunningPosition({ week: 2, run: 3 });
    const answer = await startRunningAtLevel(20);
    expect(answer.to).toEqual({ week: 5, run: 1 });
    expect(await undoRunningJump(answer.eventId)).toEqual({ week: 2, run: 3 });
    home = await getRunningHome();
    expect(home.next!.position).toEqual({ week: 2, run: 3 });
    expect(home.askLevel).toBe(false);
    // Asked again mid-plan, NOT SURE keeps his place.
    expect((await startRunningAtLevel(null)).to).toEqual({ week: 2, run: 3 });
    expect((await getRunningHome()).next!.position).toEqual({ week: 2, run: 3 });
  });

  it("MAKE NEXT to Week 1, Run 1 is an answer too, and a stale UNDO is refused", async () => {
    const answer = await startRunningAtLevel(3);
    await setRunningPosition({ week: 1, run: 1 });
    expect((await getRunningHome()).askLevel).toBe(false);
    await expect(undoRunningJump(answer.eventId)).rejects.toThrow("changed since");
  });

  it("follows his edited plan when he answers", async () => {
    await editRunningPlanEntry({ week: 2, run: 1 }, [{ kind: "WARMUP", seconds: 300 }, { kind: "RUN", seconds: 420 }, { kind: "COOLDOWN", seconds: 300 }]);
    // Week 2 now asks for 7 minutes, so ABOUT 5 MINUTES still lands on Week 4 (the highest week that fits).
    expect((await startRunningAtLevel(5)).to).toEqual({ week: 4, run: 1 });
  });

  it("hides START AT MY LEVEL from Week 9 on, and refuses an answer during a live run", async () => {
    await setRunningPosition({ week: 9, run: 1 });
    expect((await getRunningHome()).canStartAtLevel).toBe(false);
    await setRunningPosition({ week: 1, run: 1 });
    const day = await startDay(at(16, 16, 30).toISOString());
    await startRunningSession(day.id);
    await expect(startRunningAtLevel(5)).rejects.toThrow("End the run");
    expect((await getRunningHome()).askLevel).toBe(false);
  });
});

describe("GRAYSON-RUN-LEVEL-001 step back", () => {
  it("offers a step back after two stopped runs in the same week; UNDO returns", async () => {
    await setRunningPosition({ week: 3, run: 2 });
    const day = await startDay(at(16, 16, 30).toISOString());
    await stopEarly(day.id);
    expect((await getRunningHome()).stepBack).toBeNull();
    const second = await stopEarly(day.id);
    const offer = (await getRunningHome()).stepBack;
    expect(offer).toEqual({ runningSessionId: second.id, to: { week: 2, run: 1 } });
    const stepped = await stepBackRunningWeek(second.id);
    expect(stepped.to).toEqual({ week: 2, run: 1 });
    expect((await getRunningHome()).next!.position).toEqual({ week: 2, run: 1 });
    expect((await getRunningHome()).stepBack).toBeNull();
    expect(await undoRunningJump(stepped.eventId)).toEqual({ week: 3, run: 2 });
    expect((await getRunningHome()).next!.position).toEqual({ week: 3, run: 2 });
  });

  it("never in Week 1, never after pain, and not when the stops were in different weeks", async () => {
    const day = await startDay(at(16, 16, 30).toISOString());
    await stopEarly(day.id);
    await stopEarly(day.id);
    expect((await getRunningHome()).stepBack).toBeNull(); // Week 1
    await setRunningPosition({ week: 2, run: 1 });
    await stopEarly(day.id);
    expect((await getRunningHome()).stepBack).toBeNull(); // the two newest stops were in different weeks
    await stopEarly(day.id, "PAIN");
    expect((await getRunningHome()).stepBack).toBeNull(); // pain
    await stopEarly(day.id);
    const offer = (await getRunningHome()).stepBack!;
    expect(offer.to).toEqual({ week: 1, run: 1 });
    await setRunningPosition({ week: 4, run: 1 });
    expect((await getRunningHome()).stepBack).toBeNull(); // he moved on: the offer is gone
    await expect(stepBackRunningWeek(offer.runningSessionId)).rejects.toThrow("changed since");
  });
});

describe("GRAYSON-RUN-LEVEL-001 Garmin hint and copy", () => {
  const row = (start: string, minutes: number, extra: object = {}) =>
    ({ kind: "RUN", startTime: start, endTime: new Date(Date.parse(start) + minutes * 60_000).toISOString(), ...extra });

  it("names his longest Garmin run in the last 60 days only, and never moves him", async () => {
    const now = at(30, 12);
    expect(runningGarminHint([], now)).toBeNull();
    expect(runningGarminHint([row(at(1, 9).toISOString(), 40)], at(30, 12, 0 + 60 * 24 * 60))).toBeNull();
    const hint = runningGarminHint([
      row(at(28, 9).toISOString(), 24),
      row(at(20, 9).toISOString(), 30, { edit: { hidden: true } }),
      row(at(21, 9).toISOString(), 50, { kind: "STRENGTH" }),
      row(at(22, 9).toISOString(), 12),
    ], now)!;
    expect(hint.seconds).toBe(24 * 60);
    expect(describeRunningGarminHint(hint)).toBe("Your Garmin runs: longest 24 min (Nov 28).");
    expect((await getRunningHome()).next!.position).toEqual({ week: 1, run: 1 });
  });

  it("says the week's run lengths, and holds none of the words the brief keeps out", () => {
    const week = (w: number) => RUNNING_PLAN_FOUNDATION.weeks[w - 1]![0]!;
    expect(describeRunningLevelStart({ week: 4, run: 1 }, week(4))).toBe(
      "Starting at Week 4, run 1: runs of 3 and 5 minutes. Too easy or too hard? Change it any time in the plan.");
    expect(describeRunLengths(week(1))).toBe("runs of 1 minute");
    expect(describeRunLengths(week(2))).toBe("runs of 1.5 minutes");
    expect(describeRunLengths(week(9))).toBe("one 30-minute run");
    const copy = [RUNNING_LEVEL_QUESTION, ...RUNNING_LEVEL_ANSWERS.map((a) => a.label),
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((w) => describeRunningLevelStart({ week: w, run: 1 }, week(w)))].join(" ").toLowerCase();
    for (const word of ["failed", "fail", "behind", "missed"]) expect(copy).not.toContain(word);
  });
});
