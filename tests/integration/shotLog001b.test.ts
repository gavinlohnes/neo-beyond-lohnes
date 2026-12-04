import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { exportNativeBackup, applyRestore } from "../../src/persistence/backup";
import { updateSchedulePattern } from "../../src/application/commands";
import { buildBridgePlan, type BridgeMoment } from "../../src/application/bridgePlan";
import { logShot, moveShot, rateSymptoms, saveShotPlan, setFoodNoise } from "../../src/application/shotLogCommands";
import { getShotLogView, getShotPlan, getShotPlanState } from "../../src/application/shotLogQueries";
import {
  buildDoctorPage, doctorPageDefaultPeriod, doctorPageText, doseLine, doseMarks, forgetDoctorPage, getMoverDays,
  getShotLogDeltaFact, getWeeklyShots, keepDoctorPage, markDoctorPageShared, readDoctorPage, DOCTOR_PAGE_FOOTER,
} from "../../src/application/shotLogInsights";
import { getBodyweightHistory } from "../../src/application/bodyTrendQueries";
import { readOperatorContext } from "../../src/application/operatorContext";
import { PERSONA } from "../../src/application/alfred/alfredClient";
import { describeEvent } from "../../src/ui/screens/history/historyCopy";
import { currentDose, defaultShotPlan, doseChanges, gapCheck, gapWords, ratingSummaries, type ShotPlan } from "../../src/domain/body/shotLog";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";

/**
 * GRAYSON-SHOT-LOG-001 L15b: the dose on the weight trend, the shot-day mover, the doctor page, the weekly SHOTS
 * section and Delta's SHOT LOG fact, plus the #800 review nits. Made-up values only ("Shot", 2.5 and 5 mg, invented
 * dates). Run in TZ=UTC and TZ=America/Chicago.
 */
const { id: _id, createdAt: _c, updatedAt: _u, ...ROTATION } = DEFAULT_SCHEDULE_PATTERN;
const at = (d: number, h: number, m = 0, month = 10) => new Date(2026, month, d, h, m);
const iso = (d: number, h: number, m = 0, month = 10) => at(d, h, m, month).toISOString();
/** Fri Nov 13 2026, 10:00. Nov 1, 8, 15, 22 and 29 are Sundays. */
const NOW = at(13, 10);
const HOME = "https://example.test/grayson/";
const on = (over: Partial<ShotPlan> = {}): ShotPlan => ({ ...defaultShotPlan(), on: true, ...over });
const shot = (takenAt: string, dose = 5, siteId = "belly-left") => ({ takenAt, dose, unit: "mg" as const, siteId });
const shotMoments = (plan: { moments: BridgeMoment[] }) => plan.moments.filter((m) => m.kind === "SHOT_DAY");
const ADVICE = /\b(should|raise|raising|lower|increase|decrease|skip|hold|stop|try|recommend|safe|working|stalled)\b/i;

let seq = 0;
async function weighIn(d: number, lbs: number, month = 10, id = `w-${month}-${d}`) {
  await db.events.add({ id, type: "BODYWEIGHT_LOGGED", beyondDayId: "day-w", occurredAt: iso(d, 8, 0, month), recordedAt: iso(d, 8, 0, month),
    payload: { commandId: id, weightLbs: lbs }, source: "USER", correlationId: id, seq: ++seq } as never);
}

beforeEach(async () => {
  await db.open();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  await updateSchedulePattern(ROTATION);
  try { localStorage.clear(); } catch { /* node: no storage */ }
});
afterEach(async () => {
  vi.useRealTimers();
  await db.delete();
});

describe("dose on the weight trend", () => {
  it("a change is the first logged shot at a new dose (or unit); a repeat isn't", () => {
    const shots = [shot(iso(1, 17), 2.5), shot(iso(8, 17), 2.5), shot(iso(15, 17), 5), shot(iso(22, 17), 5), { ...shot(iso(29, 17), 5), unit: "mcg" as const }];
    expect(doseChanges(shots).map((c) => [c.at, c.from, c.to, c.unit])).toEqual([[iso(15, 17), 2.5, 5, "mg"], [iso(29, 17), 5, 5, "mcg"]]);
    const dose = currentDose(shots.slice(0, 4))!;
    expect(dose).toMatchObject({ dose: 5, unit: "mg", since: iso(15, 17) });
    expect(doseMarks(dose)).toEqual([{ at: iso(15, 17), label: "5 mg", spoken: "dose 2.5 to 5 mg on Nov 15" }]);
    expect(currentDose([])).toBeNull();
  });

  it("the pace line needs 2 weeks on the dose and the trend's minimums since then; it never advises", () => {
    const dose = currentDose([shot(iso(18, 17, 0, 9), 2.5), shot(iso(25, 17, 0, 9), 5)])!; // 5 mg since Sun Oct 25
    // A weigh-in each morning from Oct 20, 0.2 lb lighter each day.
    const history = Array.from({ length: 25 }, (_, i) => ({ recordedAt: new Date(2026, 9, 20 + i, 8).toISOString(), weightLbs: 222 - i * 0.2 }));
    const line = doseLine(dose, history, 0.1, NOW);
    expect(line).toMatch(/^On 5 mg since Oct 25 \(2 weeks\)\. Trend since then: down about \d\.\d% a week\.$/);
    expect(line).not.toMatch(ADVICE);
    // Under 2 weeks on the dose (Sat Nov 7): nothing.
    expect(doseLine(dose, history.filter((w) => Date.parse(w.recordedAt) <= at(7, 9).getTime()), 0.1, at(7, 9))).toBeNull();
    // Two weeks, but only 3 weigh-ins since the change: nothing.
    expect(doseLine(dose, history.filter((w) => Date.parse(w.recordedAt) < Date.parse(iso(25, 0, 0, 9)) || Date.parse(w.recordedAt) > at(10, 9).getTime()), 0.1, NOW)).toBeNull();
  });

  it("weigh-ins marked \"doesn't count\" are left out, as the chart leaves them out", async () => {
    for (let d = 20; d <= 31; d++) await weighIn(d, 223 - d * 0.1, 9);
    for (let d = 1; d <= 13; d++) await weighIn(d, 220 - d * 0.2);
    await weighIn(12, 240, 10, "outlier");
    const dose = currentDose([shot(iso(25, 7, 0, 9), 5)])!;
    const withOutlier = doseLine(dose, await getBodyweightHistory(), 0.3, NOW);
    await db.events.add({ id: "x1", type: "BODYWEIGHT_EXCLUDED_SET", beyondDayId: "day-w", occurredAt: iso(12, 9), recordedAt: iso(12, 9),
      payload: { commandId: "x1", loggedEventId: "outlier", excluded: true }, source: "USER", correlationId: "x1", seq: ++seq } as never);
    const counted = await getBodyweightHistory();
    expect(counted.some((w) => w.weightLbs === 240)).toBe(false);
    const without = doseLine(dose, counted, 0.3, NOW);
    expect(without).toMatch(/Trend since then: down about/);
    expect(without).not.toEqual(withOutlier);
  });
});

describe("the mover", () => {
  const LAST = iso(8, 17); // last shot Sun Nov 8, 17:00; usual day Sunday 17:00; next Sun Nov 15
  it("72 hours on both sides passes; 71 on either side fails and says which", () => {
    const plan = on();
    // Wed Nov 11 17:00: 72 h after; next usual is Sun Nov 15 17:00, 96 h before.
    expect(gapCheck(plan, LAST, at(11, 17))).toMatchObject({ afterHours: 72, beforeHours: 96, afterOk: true, beforeOk: true, ok: true });
    expect(gapCheck(plan, LAST, at(11, 16))).toMatchObject({ afterHours: 71, afterOk: false, beforeOk: true, ok: false });
    // Thu Nov 12 17:00 → Sun 17:00 is 72 h; 18:00 leaves 71 h before.
    expect(gapCheck(plan, LAST, at(12, 17))).toMatchObject({ beforeHours: 72, ok: true });
    expect(gapCheck(plan, LAST, at(12, 18))).toMatchObject({ beforeHours: 71, afterOk: true, beforeOk: false, ok: false });
    expect(gapWords(96)).toBe("4 days");
    expect(gapWords(71)).toBe("71 hours");
    expect(gapWords(95.6)).toBe("4 days"); // #801 review: never "3 days 24 hours"
  });

  it("his edited gap is used", () => {
    expect(gapCheck(on({ shortestGapHours: 48 }), LAST, at(10, 17)).ok).toBe(true);
    expect(gapCheck(on({ shortestGapHours: 96 }), LAST, at(11, 17)).afterOk).toBe(false);
  });

  it("MOVE IT sets only the next day and its time, moves the reminder, says \"Shot moved\" in History; UNDO puts it back", async () => {
    await saveShotPlan(on());
    await logShot(shot(LAST));
    expect((await getShotLogView()).nextOn).toBe("2026-11-15");
    // Later, to Mon Nov 16 19:00: 8 days after the last shot, 6 days before Sun Nov 22.
    const move = await moveShot(at(16, 19), false);
    const plan = await getShotPlan();
    expect(plan).toMatchObject({ nextShotOn: "2026-11-16", nextShotTime: "19:00", usualWeekday: 0, time: "17:00" });
    expect((await getShotLogView()).nextOn).toBe("2026-11-16");
    const times = shotMoments(await buildBridgePlan(HOME, "", NOW)).map((m) => m.at);
    expect(times[0]).toBe(at(16, 19).getTime());
    expect(times).not.toContain(at(15, 17).getTime());
    expect(times[1]).toBe(at(22, 17).getTime());
    const e = (await db.events.get(move.eventId))!;
    expect(describeEvent(e)).toBe("Shot moved.");
    expect(await move.undo()).toBe(true);
    const undone = (await db.events.where("type").equals("SHOT_PLAN_SET").toArray()).sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0)).at(-1)!;
    expect(describeEvent(undone)).toBe("Shot move undone.");
    const back = await getShotPlan();
    expect(back.nextShotOn).toBeUndefined();
    expect(back.nextShotTime).toBeUndefined();
    expect((await getShotLogView()).nextOn).toBe("2026-11-15");
  });

  it("#801 review: a shot logged before the moved day ends the move; no reminder follows it inside his gap", async () => {
    await saveShotPlan(on());
    await logShot(shot(LAST));
    vi.setSystemTime(at(13, 10));
    await moveShot(at(17, 19), false); // later, to Tue Nov 17 19:00
    expect((await getShotLogView()).nextOn).toBe("2026-11-17");
    // He takes it on Sunday after all.
    vi.setSystemTime(at(15, 18));
    const early = await logShot(shot(iso(15, 17)));
    expect((await getShotLogView()).nextOn).toBe("2026-11-22");
    const times = shotMoments(await buildBridgePlan(HOME, "", at(15, 18))).map((m) => m.at);
    expect(times).not.toContain(at(17, 19).getTime());
    expect(times[0]).toBe(at(22, 17).getTime());
    // UNDO of that shot brings the move back.
    await early.undo();
    expect((await getShotLogView()).nextOn).toBe("2026-11-17");
  });

  it("an older plan's moved day (no nextShotAfter) still needs his gap after the last shot", async () => {
    await saveShotPlan(on({ nextShotOn: "2026-11-10" }));
    await logShot(shot(LAST));
    expect((await getShotLogView()).nextOn).toBe("2026-11-15"); // Nov 10 17:00 is 48 h after: under 72
    await saveShotPlan(on({ nextShotOn: "2026-11-12" }));
    expect((await getShotLogView(at(9, 10))).nextOn).toBe("2026-11-12");
  });

  it("ALSO FROM NOW ON makes the moved weekday his usual day; UNDO restores both", async () => {
    await saveShotPlan(on());
    await logShot(shot(LAST));
    const move = await moveShot(at(14, 17), true);
    expect(await getShotPlan()).toMatchObject({ nextShotOn: "2026-11-14", usualWeekday: 6 });
    expect((await getShotPlan()).nextShotTime).toBeUndefined();
    expect(shotMoments(await buildBridgePlan(HOME, "", NOW)).map((m) => m.at).slice(0, 2)).toEqual([at(14, 17).getTime(), at(21, 17).getTime()]);
    await move.undo();
    expect(await getShotPlan()).toMatchObject({ usualWeekday: 0 });
    expect((await getShotPlan()).nextShotOn).toBeUndefined();
  });

  it("refuses a move under the gap on either side or one that isn't in the future: no override", async () => {
    await saveShotPlan(on());
    await logShot(shot(LAST));
    await expect(moveShot(at(13, 9), false)).rejects.toThrow(/MOVE_IN_PAST/);
    vi.setSystemTime(at(9, 10));
    await expect(moveShot(at(11, 16), false)).rejects.toThrow(/after your last shot/);
    await expect(moveShot(at(12, 18), false)).rejects.toThrow(/before your next shot/);
    expect((await getShotPlanState()).plan.nextShotOn).toBeUndefined();
  });

  it("shows his shift beside each day and never picks one", async () => {
    await saveShotPlan(on());
    await logShot(shot(LAST));
    const { days } = await getMoverDays("17:00", NOW);
    expect(days[0]!.ymd).toBe("2026-11-13");
    expect(days.find((d) => d.ymd === "2026-11-15")!.shift).toBe("WORK");
    expect(days.find((d) => d.ymd === "2026-11-22")!.shift).toBe("OFF");
    expect(days.every((d) => d.shift === "WORK" || d.shift === "OFF")).toBe(true);
    expect(Object.keys(days[0]!)).toEqual(["ymd", "shift", "once", "fromNowOn"]);
  });
});

describe("#800 review nits", () => {
  it("ratings and food noise refuse a lived day that hasn't started", async () => {
    await saveShotPlan(on({ foodNoiseOn: true }));
    await expect(rateSymptoms(at(23, 20), { nausea: 3 })).rejects.toThrow(/DAY_IN_FUTURE/);
    await expect(setFoodNoise(at(13, 17), 3)).rejects.toThrow(/DAY_IN_FUTURE/); // 16:30 today starts tomorrow's lived day
    await expect(rateSymptoms(at(13, 9), { nausea: 3 })).resolves.toBeTruthy(); // still today's lived day
  });
});

describe("doctor page", () => {
  it("states the facts from his logs, with no missed count and no advice", async () => {
    await saveShotPlan(on({ foodNoiseOn: true }));
    await logShot(shot(iso(25, 17, 0, 9), 2.5, "belly-left"));
    await logShot(shot(iso(1, 17), 2.5, "belly-right"));
    await logShot(shot(iso(8, 17), 5, "belly-left"));
    await rateSymptoms(at(9, 20), { nausea: 6 });
    await rateSymptoms(at(10, 20), { nausea: 2, headache: 1 });
    await setFoodNoise(at(9, 20), 4);
    await setFoodNoise(at(10, 20), 2);
    for (let d = 1; d <= 13; d++) await weighIn(d, 220 - d * 0.2);
    const page = await buildDoctorPage("2026-10-01", "2026-11-13", NOW);
    const text = (id: string) => page.sections.find((s) => s.id === id)!.lines.map((l) => l.text);
    expect(text("medication")).toEqual(["Shot: 5 mg since Nov 8.", "Changed from 2.5 mg to 5 mg on Nov 8."]);
    expect(text("shots")).toEqual(["3 shots logged in 6 weeks (Oct 1 to Nov 13).", "Sites used: belly left (2), belly right (1)."]);
    expect(text("side-effects")).toContain("nausea: rated 2 days, average 4, highest 6; highest on day 1 after the shot.");
    expect(text("side-effects")).toContain("headache: rated 1 day, average 1, highest 1; highest on day 2 after the shot.");
    expect(text("food-noise")).toEqual(["food noise: rated 2 days, average 3, highest 4; highest on day 1 after the shot."]);
    expect(text("weight")[0]).toMatch(/^Trend weight \d+\.\d lb on Nov \d+, \d+\.\d lb on Nov 13: down about/);
    expect(text("protein")).toEqual(["No protein logged in this period."]);
    expect(page.questions).toBe("");
    expect(page.footer).toBe(DOCTOR_PAGE_FOOTER);
    const all = doctorPageText(page, "Shot · doctor page");
    expect(all).not.toMatch(/miss/i);
    expect(all).not.toMatch(ADVICE);
    expect(all).toContain("Questions for my prescriber");
  });

  it("his edits are kept until START FRESH; the next page starts where the shared one ended", () => {
    const copy = { from: "2026-08-21", to: "2026-11-13", sections: [{ id: "shots", title: "Shots", lines: [{ id: "l1", text: "My own words." }] }], questions: "Ask about travel.", footer: DOCTOR_PAGE_FOOTER };
    keepDoctorPage(copy);
    expect(readDoctorPage().copy).toEqual(copy);
    forgetDoctorPage();
    expect(readDoctorPage().copy).toBeNull();
    expect(doctorPageDefaultPeriod(NOW)).toEqual({ from: "2026-08-21", to: "2026-11-13" });
    markDoctorPageShared("2026-10-30");
    expect(doctorPageDefaultPeriod(NOW)).toEqual({ from: "2026-10-30", to: "2026-11-13" });
  });
});

describe("weekly SHOTS", () => {
  it("only while Shot log is on: shots with dose, the two highest-rated symptoms, food noise's average", async () => {
    expect(await getWeeklyShots(NOW)).toBeNull();
    await saveShotPlan(on({ foodNoiseOn: true }));
    await logShot(shot(iso(8, 17), 5));
    await rateSymptoms(at(9, 20), { nausea: 6, headache: 2, tiredness: 4 });
    await rateSymptoms(at(10, 20), { nausea: 3 });
    await setFoodNoise(at(9, 20), 4);
    await setFoodNoise(at(11, 20), 1);
    const w = (await getWeeklyShots(NOW))!;
    expect(w.shots).toEqual([{ takenAt: iso(8, 17), dose: "5 mg" }]);
    expect(w.top.map((r) => [r.id, r.highest, r.highestDay])).toEqual([["nausea", 6, 1], ["tiredness", 4, 1]]);
    expect(w.foodNoiseAverage).toBe(2.5);
  });

  it("ratingSummaries never counts a blank as 0", () => {
    const plan = on();
    const r = ratingSummaries(plan, ["2026-11-08T16:30:00.000Z"], new Map([["2026-11-09T16:30:00.000Z", { nausea: null, headache: 3 }]]), new Map(), "2026-11-01", "2026-12-31");
    expect(r.find((x) => x.id === "nausea")).toMatchObject({ daysRated: 0, average: null, highest: null });
  });
});

describe("Delta", () => {
  async function setUp(deltaReads: boolean | null) {
    await saveShotPlan(on({ deltaReads, foodNoiseOn: true }));
    await logShot(shot(iso(1, 17), 2.5));
    await logShot(shot(iso(8, 17), 5));
    await rateSymptoms(at(9, 20), { nausea: 5 });
    await setFoodNoise(at(9, 20), 3);
  }
  const shotSources = async (includePersonal: boolean) => (await readOperatorContext({ purpose: "conversation", includePersonal }, NOW)).records.filter((r) => r.kind === "SHOT_LOG");

  it("sees nothing with either switch off", async () => {
    await setUp(null);
    expect(await getShotLogDeltaFact(NOW)).toBeNull();
    expect(await shotSources(true)).toEqual([]);
    await saveShotPlan(on({ deltaReads: false }));
    expect(await shotSources(true)).toEqual([]);
    await saveShotPlan(on({ deltaReads: true }));
    expect(await shotSources(false)).toEqual([]);
    await saveShotPlan({ ...on({ deltaReads: true }), on: false });
    expect(await shotSources(true)).toEqual([]);
  });

  it("with both on, one SHOT LOG fact: dose and since, last and next, the table in words, food noise; no advice words", async () => {
    await setUp(true);
    const [source, ...rest] = await shotSources(true);
    expect(rest).toEqual([]);
    expect(source!.text).toContain("current dose 5 mg since Nov 8");
    expect(source!.text).toContain("last shot Nov 8");
    expect(source!.text).toContain("next due Nov 15");
    expect(source!.text).toContain("nausea: day 1 after the shot 5");
    expect(source!.text).toContain("food noise average 3 of 10");
    expect(source!.text).not.toMatch(ADVICE);
  });

  it("PERSONA carries the rule", () => {
    expect(PERSONA).toContain("never suggest, change or comment on a dose or which day to take a shot");
    expect(PERSONA).toContain("Never call a symptom safe, or a side effect of anything");
    expect(PERSONA).toContain("worth raising with his prescriber");
    expect(PERSONA).toContain("never acting without his yes");
  });
});

describe("backup", () => {
  it("a move (its day, time and History name) round-trips; an older plan without them still reads", async () => {
    await saveShotPlan(on());
    await logShot(shot(iso(8, 17)));
    await moveShot(at(16, 19), false);
    const view = await getShotLogView();
    const backup = await exportNativeBackup(false);
    await saveShotPlan(on());
    await applyRestore(new File([backup], "native.json"));
    expect(await getShotLogView()).toEqual(view);
    const moved = (await db.events.where("type").equals("SHOT_PLAN_SET").toArray()).find((e) => (e.payload as { via?: string }).via === "MOVE")!;
    expect(describeEvent(moved)).toBe("Shot moved.");
    expect((await getShotPlan()).nextShotTime).toBe("19:00");
  });
});
