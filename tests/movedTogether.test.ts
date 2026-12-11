import { describe, expect, it } from "vitest";
import {
  MOVED_MAX_LINES, MOVED_MIN_DAYS, MOVED_MIN_SHOTS, MOVED_SHOT_MIN_GAP_G, checksFromRows, movedTogetherLines, shotProteinLine,
  type MovedCheck, type MovedDay,
} from "../src/application/movedTogether";
import type { CheckRow } from "../src/application/dailyChecks";

/** GRAYSON-DAILY-CHECKS-001 (L16i): patterns, not streaks. Pure. Invented data. */
const date = (i: number) => { const d = new Date(2026, 9, 1 + i, 12); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const jitter = (i: number) => ((i * 7) % 5) - 2; // small, deterministic spread

/** `nWith` DONE days and `nWithout` NOT_DONE days of one kind, sleep 480 vs 450 minutes. */
function sample(nWith: number, nWithout: number, kind: MovedDay["kind"] = "WORK", offset = 0) {
  const days: MovedDay[] = [], answers: Record<string, "DONE" | "NOT_DONE"> = {};
  for (let i = 0; i < nWith + nWithout; i++) {
    const d = date(offset + i), done = i < nWith;
    days.push({ date: d, kind, sleepMinutes: (done ? 480 : 450) + jitter(i) });
    answers[d] = done ? "DONE" : "NOT_DONE";
  }
  return { days, answers };
}
const habit = (answers: MovedCheck["answers"], name = "Vigorous exercise", key = "habit:vig"): MovedCheck => ({ key, name, kind: "HABIT", answers });
const all = (days: readonly MovedDay[]) => new Set(days.map((d) => d.date));
const NO_CLAIM = /streak|score|success|fail|because|caus|should|helps|improv|appetite|dose|medic|timing|best|great|good job/i;

describe("L16i · moved together (pure)", () => {
  it("needs 8 days on each side: 7 gives no line, 8 does, with the counts and 'could be chance'", () => {
    expect(MOVED_MIN_DAYS).toBe(8);
    const seven = sample(7, 12);
    expect(movedTogetherLines([habit(seven.answers)], seven.days, all(seven.days))).toEqual([]);
    const sevenOther = sample(12, 7);
    expect(movedTogetherLines([habit(sevenOther.answers)], sevenOther.days, all(sevenOther.days))).toEqual([]);
    const eight = sample(8, 12);
    const lines = movedTogetherLines([habit(eight.answers)], eight.days, all(eight.days));
    expect(lines.map((l) => l.text)).toEqual(["On 8 work days with Vigorous exercise, your sleep that day ran 30 minutes longer than on 12 work days without (could be chance)."]);
    expect(lines[0]!.text).not.toMatch(NO_CLAIM);
  });

  it("compares like with like: work days with work days, days off with days off, never across", () => {
    // Every DONE day is a work day and every NOT_DONE day a day off: nothing to compare within a kind.
    const work = sample(10, 0, "WORK"), off = sample(0, 10, "OFF", 20);
    const days = [...work.days, ...off.days];
    expect(movedTogetherLines([habit({ ...work.answers, ...off.answers })], days, all(days))).toEqual([]);
    // Within days off alone it reads "days off".
    const offOnly = sample(9, 9, "OFF");
    expect(movedTogetherLines([habit(offOnly.answers)], offOnly.days, all(offOnly.days))[0]!.text).toMatch(/^On 9 days off with Vigorous exercise, .* than on 9 days off without/);
  });

  it("unknown is never 'no', and unreadable numbers leave a day out", () => {
    const s = sample(8, 8);
    // Take one answer away from each side, so each falls to 7: no line.
    const answers = { ...s.answers };
    delete answers[date(0)]; delete answers[date(8)];
    expect(movedTogetherLines([habit(answers)], s.days, all(s.days))).toEqual([]);
    // NaN or missing sleep isn't a value.
    const broken = s.days.map((d, i) => i === 0 ? { ...d, sleepMinutes: Number.NaN } : i === 8 ? { ...d, sleepMinutes: undefined } : d);
    expect(movedTogetherLines([habit(s.answers)], broken, all(s.days))).toEqual([]);
    // Days outside the range don't count.
    const range = new Set([...all(s.days)].slice(1));
    expect(movedTogetherLines([habit(s.answers)], s.days, range)).toEqual([]);
  });

  it("no line when the two sides are about the same, however many days", () => {
    const days: MovedDay[] = [], answers: Record<string, "DONE" | "NOT_DONE"> = {};
    for (let i = 0; i < 40; i++) { days.push({ date: date(i), kind: "WORK", sleepMinutes: 450 + jitter(i) }); answers[date(i)] = i % 2 ? "DONE" : "NOT_DONE"; }
    expect(movedTogetherLines([habit(answers)], days, all(days))).toEqual([]);
  });

  it("at most three lines, one per check and number; the quit row reads 'with a drink'; each number in plain words", () => {
    const days: MovedDay[] = [], answers: Record<string, "DONE" | "NOT_DONE"> = {};
    for (let i = 0; i < 20; i++) {
      const done = i < 10;
      days.push({ date: date(i), kind: "WORK", sleepMinutes: (done ? 480 : 440) + jitter(i), proteinG: (done ? 150 : 120) + jitter(i),
        resting: (done ? 58 : 63) + jitter(i) / 2, weightLb: (done ? 200 : 203) + jitter(i) / 10, trained: done ? i % 5 !== 0 : i % 5 === 0 });
      answers[date(i)] = done ? "DONE" : "NOT_DONE";
    }
    const quit: MovedCheck = { key: "quit", name: "No alcohol", kind: "QUIT", answers };
    const texts = movedTogetherLines([habit(answers), quit], days, all(days)).map((l) => l.text);
    expect(texts).toHaveLength(MOVED_MAX_LINES);
    expect(new Set(texts).size).toBe(3);
    for (const t of texts) { expect(t).toMatch(/\(could be chance\)\.$/); expect(t).not.toMatch(NO_CLAIM); }
    const quitOnly = movedTogetherLines([quit], days, all(days)).map((l) => l.text);
    expect(quitOnly.every((t) => t.includes("with a drink"))).toBe(true);
    const every = [habit(answers, "Read", "habit:a"), habit(answers, "Walk", "habit:b"), habit(answers, "Stretch", "habit:c")];
    const words = [
      ...movedTogetherLines([every[0]!], days.map((d) => ({ date: d.date, kind: d.kind, proteinG: d.proteinG })), all(days)),
      ...movedTogetherLines([every[1]!], days.map((d) => ({ date: d.date, kind: d.kind, resting: d.resting })), all(days)),
      ...movedTogetherLines([every[2]!], days.map((d) => ({ date: d.date, kind: d.kind, weightLb: d.weightLb })), all(days)),
      ...movedTogetherLines([habit(answers)], days.map((d) => ({ date: d.date, kind: d.kind, trained: d.trained })), all(days)),
    ].map((l) => l.text);
    expect(words[0]).toBe("On 10 work days with Read, you ate 30 g more protein than on 10 work days without (could be chance).");
    expect(words[1]).toBe("On 10 work days with Walk, your resting heart rate ran 5 bpm lower than on 10 work days without (could be chance).");
    expect(words[2]).toBe("On 10 work days with Stretch, your weight read 3 lb lower than on 10 work days without (could be chance).");
    expect(words[3]).toBe("On 10 work days with Vigorous exercise, you logged a TRAIN session on 80% of them, against 20% on 10 work days without (could be chance).");
  });

  it("a check his TRAIN sessions answer isn't paired with TRAIN sessions", () => {
    const days: MovedDay[] = [], answers: Record<string, "DONE" | "NOT_DONE"> = {};
    for (let i = 0; i < 20; i++) { days.push({ date: date(i), kind: "WORK", trained: i < 10 }); answers[date(i)] = i < 10 ? "DONE" : "NOT_DONE"; }
    expect(movedTogetherLines([habit(answers)], days, all(days))).toHaveLength(1);
    expect(movedTogetherLines([{ ...habit(answers), skipTrained: true }], days, all(days))).toEqual([]);
  });

  it("checksFromRows: answers only (records and unanswered left out), the Eating Window row skipped, the lift check marked", () => {
    const rows = [
      { key: "habit:vig", kind: "HABIT", habitId: "vig", name: "Vigorous exercise", note: null, schedule: { kind: "ANY_DAY" },
        days: [{ date: "2026-10-01", dayId: "d1", answer: "DONE", applies: true, records: [] }, { date: "2026-10-02", dayId: "d2", answer: "UNRECORDED", applies: true, records: [{ kind: "LIFT", source: "TRAIN", label: "B" }] }] },
      { key: "quit", kind: "QUIT", name: "No alcohol", note: "", days: [{ date: "2026-10-01", dayId: "d1", answer: "NOT_DONE", applies: true, records: [] }] },
      { key: "eating", kind: "EATING", name: "Eating Window", note: "", view: null, marks: {} },
    ] as unknown as CheckRow[];
    expect(checksFromRows(rows, "vig")).toEqual([
      { key: "habit:vig", name: "Vigorous exercise", kind: "HABIT", answers: { "2026-10-01": "DONE" }, skipTrained: true },
      { key: "quit", name: "No alcohol", kind: "QUIT", answers: { "2026-10-01": "NOT_DONE" } },
    ]);
  });
});

describe("L16i · after a shot (pure)", () => {
  // 40 days with protein; shots on days 0, 7, 14, 21 (and 28): days 1 to 3 after each run lower.
  const days: MovedDay[] = Array.from({ length: 40 }, (_, i) => ({ date: date(i), kind: "WORK" as const, proteinG: [1, 2, 3].includes(i % 7) ? 100 : 140 }));
  it(`needs ${MOVED_MIN_SHOTS} shots in the range: 3 give no line, 4 do`, () => {
    expect(MOVED_MIN_SHOTS).toBe(4);
    expect(shotProteinLine(days, [date(0), date(7), date(14)], all(days))).toBeNull();
    const line = shotProteinLine(days, [date(0), date(7), date(14), date(21)], all(days))!;
    expect(line.text).toBe("On 12 days 1 to 3 after a shot, you logged 100 g of protein on average, against 131 g on 28 other days. From the shot log and your food logs (could be chance).");
    expect(line.text).not.toMatch(NO_CLAIM);
    // A shot outside the range doesn't count toward the four.
    expect(shotProteinLine(days, [date(0), date(7), date(14), "2025-01-01"], all(days))).toBeNull();
  });
  it("needs 8 days with protein on each side", () => {
    const few = days.map((d, i) => i > 22 || [1, 2, 3, 8, 9].includes(i) ? d : { ...d, proteinG: undefined });
    expect(shotProteinLine(few, [date(0), date(7), date(14), date(21)], all(days))).toBeNull();
  });
  it(`hides the line when the two averages are under ${MOVED_SHOT_MIN_GAP_G} g apart`, () => {
    expect(MOVED_SHOT_MIN_GAP_G).toBe(10);
    // Every lower run follows a shot here, so the two sides are exactly the two amounts.
    const shots = [0, 7, 14, 21, 28, 35].map(date);
    // After-shot days 100 g; other days 109 g (9 g apart): hidden.
    const close = days.map((d) => (d.proteinG === 140 ? { ...d, proteinG: 109 } : d));
    expect(shotProteinLine(close, shots, all(days))).toBeNull();
    // Other days 110 g (10 g apart): shown.
    const apart = days.map((d) => (d.proteinG === 140 ? { ...d, proteinG: 110 } : d));
    expect(shotProteinLine(apart, shots, all(days))?.diff).toBe(-10);
    // The same gap the other way: after-shot days higher.
    const higher = days.map((d) => (d.proteinG === 100 ? { ...d, proteinG: 120 } : { ...d, proteinG: 110 }));
    expect(shotProteinLine(higher, shots, all(days))?.diff).toBe(10);
  });
});
