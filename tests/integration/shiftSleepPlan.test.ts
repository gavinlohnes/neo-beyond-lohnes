import { describe, expect, it } from "vitest";
import { deriveShiftSleepPlan, saveShiftPlanCard, SOURCES, CAFFEINE_CUTOFF_HOURS, WAKE_MARGIN_MINUTES } from "../../src/application/shiftSleepPlan";
import { getCurrentlyEligibleUnresolvedObligations } from "../../src/application/intentQueries";
import { classifyObligation, hasObligationRequiringArbitration } from "../../src/engine/obligationRelevance";
import type { SleepRhythm } from "../../src/engine/sleepRhythm";
import type { PictureRow } from "../../src/application/wholePictureProjection";
import type { SchedulePattern } from "../../src/domain/common/types";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";

/** CIRCADIAN-SPIKE-001's first slice. Invented rhythms and runs only. */
// Gavin's rotation from Mon Oct 26 (Week A): Mon, Tue work; Wed, Thu off; Fri–Sun work. Sun Oct 25 is off.
const nights: SchedulePattern = { id: "current", anchorMonday: "2026-08-17", weeks: [{ workdays: [1, 2, 5, 6, 0] }, { workdays: [3, 4] }], shiftStartHour: 18, shiftEndHour: 6, postWorkTailHours: 6, createdAt: "2026-08-17T00:00:00.000Z", updatedAt: "2026-10-05T00:00:00.000Z" };
const group = (kind: "WORK" | "OFF", start: number, end: number) => ({ kind, nights: 5, start, end, midpoint: 0, spread: 0 });
const rhythm: SleepRhythm = { nights: [], groups: [group("WORK", 7 * 60 + 30, 14 * 60 + 15), group("OFF", 23 * 60, 8 * 60)], offMinusWork: null, axisStart: 0 };
const row = (context: "WORK" | "OFF", sleepWindow?: { start: number; end: number }) => ({ context, sleepWindow, start: "x", dayIds: ["d"], sessions: 0 }) as unknown as PictureRow;
// Three past runs whose last shift was followed by a 07:30–14:15 main sleep (minutes after the 16:30 lived-day start).
const run = () => [row("WORK"), row("WORK", { start: 900, end: 1305 }), row("OFF"), row("OFF")];
const rows = [row("OFF"), ...run(), ...run(), ...run()];
const plan = (now: Date, extra: Partial<Parameters<typeof deriveShiftSleepPlan>[0]> = {}) => deriveShiftSleepPlan({ now, pattern: nights, rhythm, rows, ...extra });

describe("CIRCADIAN PLAN: the next shift transition's cards", () => {
  it("first night of a run: caffeine, a nap in the gap after your day-off wake, light; each with its rule and source", () => {
    const p = plan(new Date(2026, 9, 26, 9))!;
    expect(p.shift).toMatchObject({ date: "2026-10-26", overnight: true, firstOfRun: true, lastOfRun: false });
    expect(p.cards.map((c) => c.kind)).toEqual(["CAFFEINE", "NAP", "LIGHT"]);
    const [caffeine, nap, light] = p.cards;
    expect(caffeine!.detail).toBe("No substantial caffeine after Tue 01:30.");
    expect(caffeine!.basis).toBe("6 h before your usual post-shift sleep at 07:30 (Garmin, 5 work days).");
    expect(caffeine!.plan).toEqual({ title: "No caffeine after 01:30", plannedAt: "2026-10-27" });
    expect(nap!.title).toBe("Pre-shift nap · first night of the run");
    expect(nap!.detail).toBe("A planned nap between 08:00 and 17:00, before your 18:00 shift.");
    expect(nap!.basis).toMatch(/^From your usual wake time on days off \(Garmin, 5 days\) to 60 minutes before the shift, because grogginess/);
    expect(light!.detail).toBe("After the shift ends at 06:00, if you're going straight to sleep, keep light low on the way home (dark sunglasses).");
    expect(p.cards.map((c) => c.source)).toEqual([SOURCES.CAFFEINE, SOURCES.NAP, SOURCES.LIGHT]);
    // Cited constants, each with its quoted source sentence.
    expect([CAFFEINE_CUTOFF_HOURS, WAKE_MARGIN_MINUTES]).toEqual([6, 60]);
    expect(SOURCES.CAFFEINE.quote).toContain("for a minimum of 6 hours prior to bedtime");
    expect(SOURCES.WAKE_MARGIN.quote).toContain("at least an hour after awakening");
  });

  it("last shift of a run adds your own first sleep from past runs, and the nap follows your work-day wake", () => {
    const p = plan(new Date(2026, 9, 27, 9))!;
    expect(p.shift).toMatchObject({ firstOfRun: false, lastOfRun: true });
    expect(p.cards.map((c) => c.kind)).toEqual(["CAFFEINE", "NAP", "FIRST_SLEEP", "LIGHT"]);
    expect(p.cards[1]!.detail).toBe("A planned nap between 14:15 and 17:00, before your 18:00 shift.");
    const first = p.cards[2]!;
    expect(first.detail).toBe("Sleep soon after this shift. After your last shift in past runs, your main sleep usually ran 07:30–14:15.");
    expect(first.basis).toMatch(/^Your shift's end, and your records: 3 past runs/);
    // Gavin, 2026-11-11: cite Kalkanis 2023 as search-confirmed, and say so on the card.
    expect(first.source).toEqual(SOURCES.FIRST_SLEEP);
    expect(SOURCES.FIRST_SLEEP.quote).toContain("as early as possible after the shift");
    expect(SOURCES.FIRST_SLEEP.checked).toMatch(/search results/);
    // Too few runs on file: it says so, and still prescribes nothing.
    expect(plan(new Date(2026, 9, 27, 9), { rows: [row("OFF"), ...run()] })!.cards[2]!.detail).toMatch(/once 3 runs have Garmin-timed sleep \(1 runs on file\)/);
  });

  it("with too little sleep history, counts from the shift's end and says so; a shift under way gets no nap", () => {
    const thin = plan(new Date(2026, 9, 26, 9), { rhythm: null })!;
    expect(thin.cards[0]!.detail).toBe("No substantial caffeine after Tue 00:00.");
    expect(thin.cards[0]!.basis).toMatch(/^6 h before the shift ends at 06:00, the earliest you'd sleep\. Your own sleep time is used after 3/);
    expect(thin.cards[1]!.detail).toBe("A planned nap that ends by 17:00, before your 18:00 shift.");
    const during = plan(new Date(2026, 9, 26, 23))!;
    expect(during.shift.date).toBe("2026-10-26");
    expect(during.cards.map((c) => c.kind)).toEqual(["CAFFEINE", "LIGHT"]);
  });

  it("covers only the next 24 h, follows the saved schedule, and gives a day shift only the caffeine card", () => {
    expect(plan(new Date(2026, 9, 28, 9))).toBeNull(); // Wed off; the next shift is Fri 18:00, over 24 h away
    expect(plan(new Date(2026, 9, 29, 19))!.shift.date).toBe("2026-10-30");
    const days: SchedulePattern = { ...nights, anchorMonday: "2026-10-26", weeks: [{ workdays: [1, 2, 3, 4, 5] }], shiftStartHour: 7, shiftEndHour: 19 };
    const d = deriveShiftSleepPlan({ now: new Date(2026, 9, 25, 8), pattern: days, rhythm: null, rows: [] })!;
    expect(d.shift.overnight).toBe(false);
    expect(d.cards.map((c) => c.kind)).toEqual(["CAFFEINE"]);
    // Review of #481: a day shift that ends a run gets your own record only, never the night-shift guidance.
    const lastDay = deriveShiftSleepPlan({ now: new Date(2026, 9, 30, 8), pattern: days, rhythm: null, rows: [] })!;
    expect(lastDay.shift).toMatchObject({ overnight: false, lastOfRun: true });
    const first = lastDay.cards.find((c) => c.kind === "FIRST_SLEEP")!;
    expect(first.detail).not.toMatch(/Sleep soon/);
    expect(first.detail).toMatch(/^BEYOND shows your own first sleep after a run once 3 runs/);
    expect(first.source).toBeNull();
    expect(deriveShiftSleepPlan({ now: new Date(2026, 9, 26, 9), pattern: DEFAULT_SCHEDULE_PATTERN, rhythm, rows })).toBeNull();
  });

  it("SAVE adds a plan item with plannedAt only, so it is PLANNED_TODAY at most and never reaches the Engine's arbitration", async () => {
    for (const card of plan(new Date(2026, 9, 27, 9))!.cards) {
      const saved = await saveShiftPlanCard(card);
      expect(saved.dueAt).toBeUndefined();
      expect(saved.plannedAt).toBe(card.plan.plannedAt);
      expect(classifyObligation(saved, card.plan.plannedAt)).toBe("PLANNED_TODAY");
      expect(hasObligationRequiringArbitration(await getCurrentlyEligibleUnresolvedObligations(), card.plan.plannedAt)).toBe(false);
    }
  });
});

describe("DAY-MAP-001 slice 2: the plan's windows as times, for TODAY's bar", () => {
  it("gives the nap window and your usual post-shift sleep as the cards' own times; none without a rhythm", () => {
    const p = plan(new Date(2026, 9, 26, 9))!;
    expect(p.windows).toEqual([
      { kind: "SLEEP", start: new Date(2026, 9, 27, 7, 30).toISOString(), end: new Date(2026, 9, 27, 14, 15).toISOString(), basis: "RHYTHM" },
      { kind: "NAP", start: new Date(2026, 9, 26, 8).toISOString(), end: new Date(2026, 9, 26, 17).toISOString(), basis: "RHYTHM" },
    ]);
    expect(plan(new Date(2026, 9, 26, 9), { rhythm: null })!.windows).toEqual([]);
  });

  it("review of #507: on the last shift of a run the sleep window is the FIRST SLEEP card's own past-runs times, or none", () => {
    const p = plan(new Date(2026, 9, 27, 9))!;
    const first = p.cards.find((c) => c.kind === "FIRST_SLEEP")!;
    const sleep = p.windows.filter((w) => w.kind === "SLEEP");
    expect(sleep).toEqual([{ kind: "SLEEP", start: new Date(2026, 9, 28, 7, 30).toISOString(), end: new Date(2026, 9, 28, 14, 15).toISOString(), basis: "PAST_RUNS" }]);
    expect(first.detail).toContain("usually ran 07:30–14:15");
    // Without enough past runs the card shows no times, and the bar shows no sleep window.
    expect(plan(new Date(2026, 9, 27, 9), { rows: [] })!.windows.filter((w) => w.kind === "SLEEP")).toEqual([]);
  });
});

describe("C4.4: training feeds the night, and a train window", () => {
  const iso = (d: number, h: number, m = 0) => new Date(2026, 9, d, h, m).toISOString();
  const history = (lastEnded: string, lastVolume: number) => [
    ...[2000, 2500, 3000, 3500, 4000, 4500, 5000].map((volumeLbs, i) => ({ endedAt: iso(10 + i, 17), volumeLbs })), { endedAt: lastEnded, volumeLbs: lastVolume },
  ];

  it("a train window from an hour after your usual wake to two hours before the shift; none when too short or unknown", () => {
    // Mon Oct 26, first night of the run: day-off wake 08:00, shift 18:00.
    expect(plan(new Date(2026, 9, 26, 7))!.trainWindow).toEqual({ start: iso(26, 9), end: iso(26, 16), wake: iso(26, 8) });
    expect(plan(new Date(2026, 9, 26, 12))!.trainWindow).toMatchObject({ start: iso(26, 12), end: iso(26, 16) });
    expect(plan(new Date(2026, 9, 26, 15, 30))!.trainWindow).toBeNull(); // 30 minutes left: not offered
    expect(plan(new Date(2026, 9, 26, 7), { rhythm: null })!.trainWindow).toBeNull(); // no Garmin wake time
    expect(plan(new Date(2026, 9, 26, 19))!.trainWindow).toBeNull(); // the shift is under way
    expect(deriveShiftSleepPlan({ now: new Date(2026, 9, 26, 7), pattern: DEFAULT_SCHEDULE_PATTERN, rhythm, rows })).toBeNull(); // no saved schedule
  });

  it("a hard session (your own top third by volume) adds Protect sleep tonight, from your records only", () => {
    const p = plan(new Date(2026, 9, 26, 15), { training: history(iso(26, 13), 6000) })!;
    const card = p.cards.find((c) => c.kind === "TRAINING")!;
    expect(card.title).toBe("Protect sleep tonight");
    expect(card.detail).toBe("Your 13:00 session was one of your hardest: 6,000 lb, in the top third of your last 8. Keep your sleep window, 07:30–14:15.");
    expect(card.source).toBeNull();
    expect(card.basis).toContain("your workout advice is unchanged");
  });

  it("a session ending within 3 h of your usual sleep is late, even when it isn't hard", () => {
    // After Monday night's shift: a 06:40 session, usual work-day sleep at 07:30.
    const card = plan(new Date(2026, 9, 27, 7), { training: history(iso(27, 6, 40), 1000) })!.cards.find((c) => c.kind === "TRAINING")!;
    expect(card.detail).toBe("It ended 0 h 50 min before your usual sleep at 07:30. Keep your sleep window, 07:30–14:15.");
  });

  it("GRAYSON-YOUR-NUMBERS-001: his shortest train window and his late-training hours", () => {
    // 15:30: 30 minutes left before the 16:00 prep time. Not offered at 45 min; offered at his 30.
    expect(plan(new Date(2026, 9, 26, 15, 30), { numbers: { trainWindowMinMinutes: 30 } })!.trainWindow).toMatchObject({ start: iso(26, 15, 30), end: iso(26, 16) });
    // A light 04:00 session, 3 h 30 min before the 07:30 sleep: not late at 3 h; late, said so, at his 4 h.
    const light = { training: history(iso(27, 4), 1000) };
    expect(plan(new Date(2026, 9, 27, 5), light)!.cards.some((c) => c.kind === "TRAINING")).toBe(false);
    const card = plan(new Date(2026, 9, 27, 5), { ...light, numbers: { lateTrainingHours: 4 } })!.cards.find((c) => c.kind === "TRAINING")!;
    expect(card.detail).toContain("It ended 3 h 30 min before your usual sleep at 07:30.");
    expect(card.basis).toContain('"late" is within 4 h of sleep.');
    expect(plan(new Date(2026, 9, 27, 7), { training: history(iso(27, 6, 40), 1000) })!.cards.find((c) => c.kind === "TRAINING")!.basis).toContain('"late" is within 3 h of sleep.');
  });

  it("stays out when the session was ordinary and early, too old, too few to compare, or its sleep is behind you", () => {
    expect(plan(new Date(2026, 9, 26, 15), { training: history(iso(26, 13), 1000) })!.cards.some((c) => c.kind === "TRAINING")).toBe(false);
    expect(plan(new Date(2026, 9, 26, 15), { training: history(iso(25, 13), 6000) })!.cards.some((c) => c.kind === "TRAINING")).toBe(false);
    expect(plan(new Date(2026, 9, 26, 15), { training: [{ endedAt: iso(26, 13), volumeLbs: 6000 }] })!.cards.some((c) => c.kind === "TRAINING")).toBe(false);
    expect(plan(new Date(2026, 9, 27, 15), { training: history(iso(27, 6, 40), 1000) })!.cards.some((c) => c.kind === "TRAINING")).toBe(false);
  });

  it("a session ending after the usual sleep start points at that sleep, never tomorrow's (review on #627)", () => {
    // After Monday night's shift, a light session ending 08:30 (usual work-day sleep 07:30–14:15).
    const card = plan(new Date(2026, 9, 27, 8, 40), { training: history(iso(27, 8, 30), 1000) })!.cards.find((c) => c.kind === "TRAINING")!;
    expect(card.detail).toBe("It ended at 08:30, after your usual sleep start at 07:30. Keep your sleep window, 07:30–14:15.");
    expect(card.plan.plannedAt).toBe("2026-10-27");
    // Hard and inside the window: same sleep, today.
    const hard = plan(new Date(2026, 9, 27, 8, 40), { training: history(iso(27, 8, 30), 6000) })!.cards.find((c) => c.kind === "TRAINING")!;
    expect(hard.detail).toContain("after your usual sleep start at 07:30");
    expect(hard.plan.plannedAt).toBe("2026-10-27");
  });
});
