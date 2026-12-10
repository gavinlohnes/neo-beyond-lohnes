import "dexie-export-import";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AFTER_SHOT_DAYS, checksFromRows, getPatternsBetween, liftsByDate, MAX_PATTERN_LINES, MIN_PATTERN_DAYS, MIN_SHOTS, patternLines,
  patternText, shotProteinLine, type PatternCheck, type PatternDay,
} from "../src/application/checkPatterns";
import { answerCheck, setUpDailyChecks, type CheckRow } from "../src/application/dailyChecks";
import { logSleep, setWorkContext, startDay } from "../src/application/commands";
import { db } from "../src/persistence/db";
import { formatLocalDate } from "../src/engine/scheduledContext";
import type { PerformedSet } from "../src/domain/workout/types";

/**
 * GRAYSON-DAILY-CHECKS-001 L16i · patterns, not streaks. Thresholds (7 against 8 days a side), like-day pairing, no
 * line from unreadable or unanswered data, at most three lines, the shot line's 4-shot floor and its no-claim words,
 * and lifts against his usual. Invented days and numbers.
 */
afterEach(() => { vi.useRealTimers(); });

const date = (i: number) => formatLocalDate(new Date(2026, 9, 1 + i, 12));
/** n "with" days and n "without" days of one kind; the with side sleeps `gap` minutes longer, with a little spread. */
function planted(n: number, gap: number, context: PatternDay["context"] = "WORK", start = 0) {
  const days: PatternDay[] = [], answers = new Map<string, boolean>();
  for (let i = 0; i < n * 2; i++) {
    const did = i % 2 === 0, d = date(start + i);
    days.push({ date: d, context, sleepMinutes: 420 + (did ? gap : 0) + ((Math.floor(i / 2) * 3) % 5 - 2) * 2 });
    answers.set(d, did);
  }
  return { days, answers };
}
const check = (answers: ReadonlyMap<string, boolean>, over: Partial<PatternCheck> = {}): PatternCheck =>
  ({ key: "habit:h1", kind: "HABIT", name: "Vigorous exercise", answers, ...over });

const BANNED = /streak|missed|fail|perfect|great job|because|caus|proves|should|dose|medic|meal timing|appetite/i;

describe("L16i · the moved-together lines (pure)", () => {
  it("needs 8 days on each side: 7 shows nothing, 8 shows one line with its counts", () => {
    const seven = planted(MIN_PATTERN_DAYS - 1, 30);
    expect(patternLines(seven.days, [check(seven.answers)])).toEqual([]);
    const eight = planted(MIN_PATTERN_DAYS, 30);
    const lines = patternLines(eight.days, [check(eight.answers)]);
    expect(lines).toHaveLength(1);
    expect(lines[0]!.text).toBe("On 8 work days with Vigorous exercise, your sleep that day ran 30 minutes longer than on 8 work days without (could be chance).");
  });

  it("compares like with like: with on work days and without on days off is no pattern, and an unknown day is on neither side", () => {
    const work = planted(MIN_PATTERN_DAYS, 30, "WORK");
    const split = work.days.map((d) => ({ ...d, context: work.answers.get(d.date) ? "WORK" as const : "OFF" as const }));
    expect(patternLines(split, [check(work.answers)])).toEqual([]);
    const unknown = work.days.map((d) => ({ ...d, context: "UNKNOWN" as const }));
    expect(patternLines(unknown, [check(work.answers)])).toEqual([]);
    const off = planted(MIN_PATTERN_DAYS, -30, "OFF");
    expect(patternLines(off.days, [check(off.answers)])[0]!.text).toMatch(/^On 8 days off with Vigorous exercise, your sleep that day ran 30 minutes shorter than on 8 days off without/);
  });

  it("no line from unreadable or unanswered days, and none when the sides read the same", () => {
    const { days, answers } = planted(MIN_PATTERN_DAYS, 30);
    const broken = days.map((d, i) => i < 2 ? { ...d, sleepMinutes: Number.NaN } : d);
    expect(patternLines(broken, [check(answers)])).toEqual([]);
    const unanswered = new Map([...answers].slice(1));
    expect(patternLines(days, [check(unanswered)])).toEqual([]);
    const same = planted(MIN_PATTERN_DAYS, 0);
    expect(patternLines(same.days, [check(same.answers)])).toEqual([]);
  });

  it("at most three lines, most certain first; the quit row reads as a drink against no alcohol", () => {
    const { days, answers } = planted(12, 40);
    const all = days.map((d, i) => ({ ...d, protein: 150 + (answers.get(d.date) ? 30 : 0) + (i % 3), resting: 55 + (answers.get(d.date) ? 5 : 0) + (i % 2) }));
    const checks = [check(answers), check(answers, { key: "quit", kind: "QUIT", name: "Alcohol" })];
    const lines = patternLines(all, checks);
    expect(lines).toHaveLength(MAX_PATTERN_LINES);
    expect(new Set(lines.map((l) => l.id)).size).toBe(3);
    const quit = patternText({ kind: "QUIT", name: "Alcohol" }, "WORK", "RESTING", 9, 20, 4);
    expect(quit).toBe("On 9 work days when you had a drink, your resting heart rate that day ran 4 bpm higher than on 20 work days with no alcohol (could be chance).");
    for (const l of lines) expect(l.text).not.toMatch(BANNED);
  });

  it("Daily checks' rows give saved answers only: not recorded, paused and pre-lit days stay out; the Eating Window isn't a check", () => {
    const rows = [
      { key: "habit:h1", kind: "HABIT", habitId: "h1", name: "Stretch", note: null, schedule: { kind: "ANY_DAY" }, days: [
        { date: "2026-10-01", dayId: "a", answer: "DONE", applies: true, records: [] },
        { date: "2026-10-02", dayId: "b", answer: "NOT_DONE", applies: true, records: [] },
        { date: "2026-10-03", dayId: "c", answer: "UNRECORDED", applies: true, records: [{ kind: "LIFT", source: "TRAIN", label: "Workout A" }] },
        { date: "2026-10-04", dayId: "d", answer: "DONE", applies: false, records: [], paused: true },
        { date: "2026-10-09", dayId: "e", answer: "DONE", applies: true, records: [] },
      ] },
      { key: "eating", kind: "EATING", name: "Eating Window", note: "", view: null, marks: {} },
    ] as unknown as CheckRow[];
    const [c, ...rest] = checksFromRows(rows, "2026-10-01", "2026-10-08");
    expect(rest).toEqual([]);
    expect([...c!.answers]).toEqual([["2026-10-01", true], ["2026-10-02", false]]);
  });
});

describe("L16i · the shot line (pure)", () => {
  const span = (n: number, protein: (i: number) => number | undefined) =>
    Array.from({ length: n }, (_, i): PatternDay => ({ date: date(i), context: "WORK", ...(protein(i) === undefined ? {} : { protein: protein(i)! }) }));
  const shotsEvery7 = (count: number) => Array.from({ length: count }, (_, k) => date(k * 7));
  const after = (i: number) => i % 7 >= 1 && i % 7 <= AFTER_SHOT_DAYS && i < 7 * 4;

  it("needs 4 shots in the span; 3 shows nothing", () => {
    const days = span(42, (i) => (after(i) ? 120 : 170) + (i % 3));
    expect(shotProteinLine(days, shotsEvery7(MIN_SHOTS - 1))).toBeNull();
    const line = shotProteinLine(days, shotsEvery7(MIN_SHOTS))!;
    expect(line.text).toBe("On 12 days in the three days after a shot, your protein ran 50 g lower than on 26 other days (could be chance).");
    expect(line.text).not.toMatch(BANNED);
  });

  it("shot days are on neither side, a missing protein day counts nowhere, and about the same reads so", () => {
    const days = span(42, (i) => i % 7 === 0 && i < 28 ? 999 : i === 20 ? undefined : 160 + (i % 3));
    const line = shotProteinLine(days, shotsEvery7(MIN_SHOTS))!;
    expect(line.verdict).toBe("same");
    expect(line.text).toBe("On 12 days in the three days after a shot, your protein ran about the same as on 25 other days (could be chance).");
  });
});

describe("L16i · lifts against his usual (pure)", () => {
  it("each lift against the median of its workouts; a lift done once has no usual", () => {
    const set = (id: string, sessionId: string, exerciseId: string, weight: number, reps: number): PerformedSet =>
      ({ id, sessionId, exerciseId, weight, reps }) as unknown as PerformedSet;
    const w = (sessionId: string) => ({ sessionId, status: "COMPLETED", sessionType: "STANDARD" });
    const summaries = [
      { beyondDayId: "d1", workouts: [w("s1")] }, { beyondDayId: "d2", workouts: [w("s2")] }, { beyondDayId: "d3", workouts: [w("s3")] },
    ] as never;
    const dates = new Map([["d1", "2026-10-01"], ["d2", "2026-10-02"], ["d3", "2026-10-03"]]);
    const sets = [set("a", "s1", "squat", 200, 1), set("b", "s2", "squat", 210, 1), set("c", "s3", "squat", 220, 1), set("d", "s3", "curl", 50, 1), set("x", "s3", "squat", 400, 1)];
    const byDate = liftsByDate(sets, new Set(["x"]), summaries, dates);
    expect(byDate.get("2026-10-01")).toBeCloseTo(-100 / 21, 5);
    expect(byDate.get("2026-10-02")).toBeCloseTo(0, 5);
    expect(byDate.get("2026-10-03")).toBeCloseTo(100 / 21, 5); // the curl (once) and the undone set stay out
  });
});

describe("L16i · read from his records", () => {
  it("answers on Daily checks and logged sleep make a line on work days; an empty span reads nothing", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await db.open(); await db.transaction("rw", db.tables, async () => { for (const t of db.tables) await t.clear(); });
    vi.setSystemTime(new Date(2026, 10, 1, 20));
    await startDay();
    const settings = (await setUpDailyChecks())!;
    const vigorous = settings.checks.find((k) => k.startsWith("habit:"))!.slice("habit:".length);
    const dates: string[] = [];
    for (let i = 0; i < 16; i++) {
      vi.setSystemTime(new Date(2026, 10, 2 + i, 20));
      const day = await startDay();
      await setWorkContext(day.id, "WORK", "MANUAL");
      await answerCheck(vigorous, i % 2 ? "NOT_DONE" : "DONE", day.id);
      await logSleep(day.id, i % 2 ? 400 + (i % 3) : 440 + (i % 3));
      dates.push(formatLocalDate(new Date(2026, 10, 2 + i)));
    }
    vi.setSystemTime(new Date(2026, 10, 18, 20));
    await startDay();
    const now = new Date(2026, 10, 18, 21);
    const { lines, shot } = await getPatternsBetween(dates[0]!, dates.at(-1)!, { withShot: true, now });
    expect(shot).toBeNull(); // the shot log is off
    expect(lines.map((l) => l.text)).toEqual(["On 8 work days with Light exercise, your sleep that day ran 40 minutes longer than on 8 work days without (could be chance)."]);
    expect(await getPatternsBetween("2026-09-01", "2026-09-10", { withShot: false, now })).toEqual({ lines: [], shot: null });
  });
});
