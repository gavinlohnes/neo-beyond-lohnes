import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { db } from "../../src/persistence/db";
import { exportNativeBackup, applyRestore } from "../../src/persistence/backup";
import { updateSchedulePattern } from "../../src/application/commands";
import { setKeyMomentAlerts } from "../../src/application/keyMomentAlerts";
import { applyAlertContract, buildBridgePlan, KIND_PRIORITY, MAX_PER_DAY, type BridgeMoment } from "../../src/application/bridgePlan";
import { getRecordsExport, toCsv, exportAreas } from "../../src/application/recordsExport";
import { correctShot, logShot, rateSymptoms, removeShot, restoreShot, saveShotPlan, setFoodNoise } from "../../src/application/shotLogCommands";
import { getShotLogView, getShotPlan, getShots, isShotLogEvent, livedDayStartOf, SHOT_EVENT_TYPES } from "../../src/application/shotLogQueries";
import { logUnscopedEvent } from "../../src/application/unscopedEvents";
import { searchRecords } from "../../src/application/alfred/alfredSearch";
import { parseKeyMomentAlerts } from "../../src/persistence/keyMomentAlertsValidation";
import { parseShotPlan, shotPlanSchema } from "../../src/persistence/shotLogValidation";
import { describeEvent } from "../../src/ui/screens/history/historyCopy";
import {
  defaultShotPlan, HIGH_RATING, nextShotDay, nextSiteId, sideEffectsTable, SHOT_DAY_ALERT_TEXT, type ShotPlan,
} from "../../src/domain/body/shotLog";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import type { DomainEvent } from "../../src/domain/common/types";

/**
 * GRAYSON-SHOT-LOG-001 L15a: the shot log, side-effect ratings, food noise, the SHOT_DAY alert, export and backup.
 * Made-up values only ("Shot", 2.5 and 5 mg, invented dates). Run in TZ=UTC and TZ=America/Chicago.
 */
const { id: _id, createdAt: _c, updatedAt: _u, ...ROTATION } = DEFAULT_SCHEDULE_PATTERN;
const at = (d: number, h: number, m = 0, month = 10) => new Date(2026, month, d, h, m);
const iso = (d: number, h: number, m = 0, month = 10) => at(d, h, m, month).toISOString();
/** Fri Nov 13 2026, 10:00: the lived day of Thu Nov 12. Nov 8, 15, 22 and 29 are Sundays. */
const NOW = at(13, 10);
const HOME = "https://example.test/grayson/";
const on = (over: Partial<ShotPlan> = {}): ShotPlan => ({ ...defaultShotPlan(), on: true, ...over });
const shot = (takenAt: string, dose = 5, siteId = "belly-left", note?: string) => ({ takenAt, dose, unit: "mg" as const, siteId, ...(note ? { note } : {}) });
const shotMoments = (plan: { moments: BridgeMoment[] }) => plan.moments.filter((m) => m.kind === "SHOT_DAY");

beforeEach(async () => {
  await db.open();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  await updateSchedulePattern(ROTATION);
});
afterEach(() => { vi.useRealTimers(); db.close(); });

describe("setup", () => {
  it("is off by default with the brief's defaults; a malformed plan reads as the defaults", async () => {
    const plan = await getShotPlan();
    expect(plan).toEqual(defaultShotPlan());
    expect(plan).toMatchObject({ on: false, name: "Shot", unit: "mg", time: "17:00", reminderOn: true, foodNoiseOn: false, shortestGapHours: 72, deltaReads: null, tableShots: 4 });
    expect(plan.sites.map((s) => s.name)).toEqual(["belly left", "belly right", "thigh left", "thigh right", "arm left", "arm right"]);
    expect(plan.symptoms.map((s) => s.name)).toEqual(["nausea", "heartburn", "constipation", "diarrhoea", "tiredness", "headache", "injection site"]);
    expect(parseShotPlan({ on: true })).toEqual(defaultShotPlan());
    expect(shotPlanSchema.safeParse({ ...on(), tableShots: 13 }).success).toBe(false);
    expect(shotPlanSchema.safeParse({ ...on(), tableShots: 1 }).success).toBe(false);
  });

  it("saves the whole plan; UNDO puts the one before back; turning it off deletes nothing", async () => {
    const first = await saveShotPlan(on());
    await logShot(shot(iso(8, 17, 10)));
    const second = await saveShotPlan(on({ on: false }));
    expect((await getShotPlan()).on).toBe(false);
    expect(await getShots()).toHaveLength(1);
    expect(await second.undo()).toBe(true);
    expect((await getShotPlan()).on).toBe(true);
    // A newer save stands: the older UNDO does nothing.
    expect(await first.undo()).toBe(false);
  });
});

describe("shot log", () => {
  beforeEach(async () => { await saveShotPlan(on()); });

  it("logs, fixes and removes, each with UNDO; a stale fix is refused", async () => {
    const logged = await logShot(shot(iso(8, 17, 10), 2.5, "belly-left", "  right after dinner "));
    let [s] = await getShots();
    expect(s).toMatchObject({ dose: 2.5, siteId: "belly-left", note: "right after dinner", corrected: false });

    const fix = await correctShot(s!.rootEventId, s!.headEventId, shot(iso(8, 17, 30), 5, "belly-right"));
    [s] = await getShots();
    expect(s).toMatchObject({ dose: 5, siteId: "belly-right", takenAt: iso(8, 17, 30), corrected: true });
    expect(s!.note).toBeUndefined();
    await expect(correctShot(s!.rootEventId, s!.rootEventId, shot(iso(8, 17), 2.5))).rejects.toThrow(/STALE_CORRECTION_TARGET/);

    expect(await fix.undo()).toBe(true);
    [s] = await getShots();
    expect(s).toMatchObject({ dose: 2.5, siteId: "belly-left", note: "right after dinner", takenAt: iso(8, 17, 10) });
    expect(await fix.undo()).toBe(false);

    const removed = await removeShot(s!.rootEventId);
    expect(await getShots()).toEqual([]);
    expect(await removed.undo()).toBe(true);
    expect(await getShots()).toHaveLength(1);
    expect(await removed.undo()).toBe(false);

    // The log's own UNDO stands down once a fix replaced it; on an unfixed shot it removes it, and that can be put back.
    expect(await logged.undo()).toBe(false);
    await removed.undo();
    expect((await removeShot(s!.rootEventId)).eventId).toBeTruthy();
    const fresh = await logShot(shot(iso(9, 9), 5));
    expect(await getShots()).toHaveLength(1);
    expect(await fresh.undo()).toBe(true);
    expect(await getShots()).toEqual([]);
    const voidEvent = (await db.events.where("type").equals("SHOT_LOG_VOIDED").toArray()).sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0)).at(-1)!;
    expect(await restoreShot(voidEvent.id)).toBe(true);
    expect(await getShots()).toHaveLength(1);
  });

  it("refuses a future time and an impossible dose", async () => {
    await expect(logShot(shot(new Date(NOW.getTime() + 60_000).toISOString()))).rejects.toThrow(/SHOT_IN_FUTURE/);
    await expect(logShot(shot(iso(8, 17), 0))).rejects.toThrow();
    await expect(logShot(shot(iso(8, 17), 1001))).rejects.toThrow();
    await expect(logShot(shot(iso(8, 17), Number.NaN))).rejects.toThrow();
    expect(await getShots()).toEqual([]);
  });

  it("prefills the dose from the last logged shot only (blank the first time) and offers the next site with its reason", async () => {
    expect((await getShotLogView()).prefillDose).toBeNull();
    await logShot(shot(iso(8, 17), 5, "belly-left"));
    await logShot(shot(iso(1, 17), 2.5, "arm-right")); // logged later, taken earlier
    const view = await getShotLogView();
    expect(view.prefillDose).toBe(5);
    expect(view.lastSiteId).toBe("belly-left");
    expect(view.nextSiteId).toBe("belly-right");
    expect(view.daysSince).toBe(4);
    expect(view.nextOn).toBe("2026-11-15");
  });

  it("skips over-written, removed and malformed events when reading", async () => {
    await logUnscopedEvent("SHOT_LOGGED", { commandId: "x", takenAt: "not a time", dose: 5, unit: "mg", siteId: "belly-left" }, "x");
    await logUnscopedEvent("SHOT_LOGGED", { commandId: "y", takenAt: iso(8, 17), dose: -1, unit: "mg", siteId: "belly-left" }, "y");
    await logUnscopedEvent("SHOT_PLAN_SET", { commandId: "z", plan: { on: "yes" } }, "z");
    expect(await getShots()).toEqual([]);
    expect((await getShotPlan()).on).toBe(true);
  });
});

describe("rotation and the next shot day (pure)", () => {
  it("follows the rotation, wraps, and skips hidden sites", () => {
    const plan = on();
    expect(nextSiteId(plan, null)).toBe("belly-left");
    expect(nextSiteId(plan, "belly-left")).toBe("belly-right");
    expect(nextSiteId(plan, "arm-right")).toBe("belly-left");
    const hidden = on({ sites: plan.sites.map((s) => (s.id === "belly-right" || s.id === "thigh-left" ? { ...s, hidden: true } : s)) });
    expect(nextSiteId(hidden, "belly-left")).toBe("thigh-right");
    expect(nextSiteId(hidden, "removed-site")).toBe("belly-left");
    expect(nextSiteId(on({ sites: plan.sites.map((s) => ({ ...s, hidden: true })) }), "belly-left")).toBeNull();
  });

  it("follows the usual day, the shortest gap, a moved day and a late shot, and moves on with nothing missed", () => {
    const plan = on();
    expect(nextShotDay(plan, null, "2026-11-13")).toBe("2026-11-15");
    expect(nextShotDay(plan, iso(8, 17, 10), "2026-11-13")).toBe("2026-11-15");
    // A day early: the very next Sunday is under 72 hours away, so the one after.
    expect(nextShotDay(plan, iso(14, 17), "2026-11-14")).toBe("2026-11-22");
    // Late: Tuesday → Sunday is 5 days. Thursday 20:00 → Sunday 17:00 is 69 hours, so the next.
    expect(nextShotDay(plan, iso(10, 9), "2026-11-12")).toBe("2026-11-15");
    expect(nextShotDay(plan, iso(12, 20), "2026-11-12")).toBe("2026-11-22");
    expect(nextShotDay(on({ shortestGapHours: 48 }), iso(12, 20), "2026-11-12")).toBe("2026-11-15");
    // A moved day wins when it falls after the last shot.
    expect(nextShotDay(on({ nextShotOn: "2026-11-17" }), iso(8, 17), "2026-11-13")).toBe("2026-11-17");
    expect(nextShotDay(on({ nextShotOn: "2026-11-05" }), iso(8, 17), "2026-11-13")).toBe("2026-11-15");
    // Nothing logged since Oct 25: the Sunday it was due has passed; the line simply moves on.
    expect(nextShotDay(plan, iso(25, 17, 0, 9), "2026-11-13")).toBe("2026-11-15");
    // 02:00 after Sunday: the lived day is still Sunday's, so the shot is still today's.
    expect(nextShotDay(plan, iso(8, 17), "2026-11-15")).toBe("2026-11-15");
  });
});

describe("ratings and food noise", () => {
  beforeEach(async () => { await saveShotPlan(on({ foodNoiseOn: true })); });

  it("newest per lived day wins; UNDO restores the prior value; a later rating keeps the earlier symptoms", async () => {
    const day = at(13, 9); // lived day of Thu Nov 12
    await rateSymptoms(day, { nausea: 3 });
    const second = await rateSymptoms(at(12, 20), { nausea: 6, headache: 2 }); // same lived day
    expect((await getShotLogView()).todayRatings).toEqual({ nausea: 6, headache: 2 });
    expect(await second.undo()).toBe(true);
    expect((await getShotLogView()).todayRatings).toEqual({ nausea: 3 });
    const cleared = await rateSymptoms(day, { nausea: null });
    expect((await getShotLogView()).todayRatings).toEqual({ nausea: null });
    await cleared.undo();
    await expect(rateSymptoms(day, { nausea: 11 })).rejects.toThrow();
    await expect(rateSymptoms(day, { nausea: 2.5 })).rejects.toThrow();

    const noise = await setFoodNoise(day, 7);
    await setFoodNoise(day, 4);
    expect((await getShotLogView()).todayFoodNoise).toBe(4);
    expect(await noise.undo()).toBe(false);
    expect(livedDayStartOf(day)).toBe(livedDayStartOf(at(12, 17)));
  });

  it("the table: days since shot, his shot count, counts per cell, blanks never 0, cut at the next shot, hidden rows keep history", async () => {
    // Shots on Sun Nov 1, 8 and 15 at 17:00 (each in its own Sunday lived day).
    vi.setSystemTime(at(20, 10));
    for (const d of [1, 8, 15]) await logShot(shot(iso(d, 17)));
    await rateSymptoms(at(1, 20), { nausea: 2 });  // day 0 after Nov 1
    await rateSymptoms(at(2, 20), { nausea: 6 });  // day 1 after Nov 1
    await rateSymptoms(at(9, 20), { nausea: 8 });  // day 1 after Nov 8
    await rateSymptoms(at(14, 20), { nausea: 1 }); // day 6 after Nov 8
    await rateSymptoms(at(16, 20), { nausea: null, headache: 4 }); // day 1 after Nov 15; nausea left blank
    await setFoodNoise(at(16, 20), 5);
    let table = (await getShotLogView()).table;
    const nausea = table.find((r) => r.id === "nausea")!;
    expect(nausea.cells[0]).toEqual({ average: 2, count: 1 });
    expect(nausea.cells[1]).toEqual({ average: 7, count: 2 });
    expect(nausea.cells[6]).toEqual({ average: 1, count: 1 });
    expect(nausea.cells[2]).toEqual({ average: null, count: 0 });
    expect(table.find((r) => r.id === "headache")!.cells[1]).toEqual({ average: 4, count: 1 });
    expect(table.find((r) => r.id === "food-noise")!.cells[1]).toEqual({ average: 5, count: 1 });

    // Two shots: only Nov 8 and 15 count.
    await saveShotPlan(on({ foodNoiseOn: true, tableShots: 2 }));
    table = (await getShotLogView()).table;
    expect(table.find((r) => r.id === "nausea")!.cells[1]).toEqual({ average: 8, count: 1 });
    expect(table.find((r) => r.id === "nausea")!.cells[0]).toEqual({ average: null, count: 0 });

    // Hiding a symptom drops its row, keeps its ratings, and showing it again brings them back.
    const plan = on({ foodNoiseOn: true, tableShots: 4 });
    await saveShotPlan({ ...plan, symptoms: plan.symptoms.map((s) => (s.id === "nausea" ? { ...s, hidden: true } : s)) });
    expect((await getShotLogView()).table.some((r) => r.id === "nausea")).toBe(false);
    await saveShotPlan(plan);
    expect((await getShotLogView()).table.find((r) => r.id === "nausea")!.cells[1]).toEqual({ average: 7, count: 2 });

    // Food noise off: its row goes, its ratings stay.
    await saveShotPlan(on());
    expect((await getShotLogView()).table.some((r) => r.id === "food-noise")).toBe(false);
  });

  it("a shot on the same lived day as the next one ends the earlier shot's days (pure)", () => {
    const d0 = livedDayStartOf(at(1, 20)), d1 = livedDayStartOf(at(2, 20)), d2 = livedDayStartOf(at(3, 20));
    const rows = sideEffectsTable(on(), [d0, d2], new Map([[d1, { nausea: 4 }], [d2, { nausea: 9 }]]), new Map());
    const nausea = rows.find((r) => r.id === "nausea")!;
    expect(nausea.cells[1]).toEqual({ average: 4, count: 1 });
    expect(nausea.cells[0]).toEqual({ average: 9, count: 1 });
    expect(nausea.cells[2]).toEqual({ average: null, count: 0 });
    expect(HIGH_RATING).toBe(8);
  });
});

describe("SHOT_DAY reminder", () => {
  it("is on the due day at his time, weekly in the horizon, with its text; none while off or with the reminder off", async () => {
    expect(shotMoments(await buildBridgePlan(HOME, "", NOW))).toEqual([]);
    await saveShotPlan(on({ reminderOn: false }));
    expect(shotMoments(await buildBridgePlan(HOME, "", NOW))).toEqual([]);
    await saveShotPlan(on());
    const moments = shotMoments(await buildBridgePlan(HOME, "", NOW));
    expect(moments.map((m) => m.at)).toEqual([at(15, 17), at(22, 17), at(29, 17), at(6, 17, 0, 11)].map((d) => d.getTime()));
    expect(moments[0]).toMatchObject({ title: "Shot day", text: SHOT_DAY_ALERT_TEXT, go: "" });
    expect(SHOT_DAY_ALERT_TEXT).toBe("Shot day. Log it in GRAYSON when it's done.");
  });

  it("goes for that week once the shot is logged", async () => {
    await saveShotPlan(on());
    vi.setSystemTime(at(15, 12));
    expect(shotMoments(await buildBridgePlan(HOME, "", new Date()))[0]!.at).toBe(at(15, 17).getTime());
    await logShot(shot(iso(15, 11)));
    expect(shotMoments(await buildBridgePlan(HOME, "", new Date()))[0]!.at).toBe(at(22, 17).getTime());
  });

  it("dropped by its switch, quiet hours and on the clock", async () => {
    await saveShotPlan(on());
    await setKeyMomentAlerts({ off: ["SHOT_DAY"], quietFrom: null, quietTo: null });
    expect(shotMoments(await buildBridgePlan(HOME, "", NOW))).toEqual([]);
    await setKeyMomentAlerts({ off: [], quietFrom: "16:00", quietTo: "18:00" });
    expect(shotMoments(await buildBridgePlan(HOME, "", NOW))).toEqual([]);
    await setKeyMomentAlerts({ off: [], quietFrom: null, quietTo: null });
    // 20:00 falls inside an 18:00–06:00 shift on a work Sunday, so those Sundays are quiet; off Sundays still alert.
    // #800 review: pinned. In the default rotation Nov 15 and Nov 29 are work Sundays, Nov 22 and Dec 6 are off; Dec 13
    // is past the 28-day horizon.
    await saveShotPlan(on({ time: "20:00" }));
    expect(shotMoments(await buildBridgePlan(HOME, "", NOW)).map((m) => m.at)).toEqual([at(22, 20).getTime(), at(6, 20, 0, 11).getTime()]);
  });

  it("sits after SHIFT_DONE (and the caffeine cutoff) and before TASK_DUE; with four higher-priority moments it's dropped; the cap is 4", () => {
    // GRAYSON-SHIFT-PLAN-001: CAFFEINE_CUTOFF right after SHIFT_DONE, and the cap raised to 4.
    expect(KIND_PRIORITY).toEqual(["BEFORE_SHIFT", "SHIFT_DONE", "CAFFEINE_CUTOFF", "SHOT_DAY", "TASK_DUE", "SHIFT_ENDING", "WAKE", "COMING_UP", "WINDOW_OPEN", "WINDOW_CLOSE"]); // ALERT-KINDS-001: Coming up after the wake prompt. L16f: the window closing, last
    expect(MAX_PER_DAY).toBe(4);
    const m = (h: number, kind: BridgeMoment["kind"]) => ({ at: at(15, h).getTime(), kind, title: "", text: "", go: "" });
    const settings = { off: [], quietFrom: null, quietTo: null };
    expect(applyAlertContract([m(17, "SHOT_DAY"), m(18, "BEFORE_SHIFT"), m(19, "SHIFT_DONE"), m(20, "SHIFT_DONE"), m(21, "CAFFEINE_CUTOFF")], settings).map((x) => x.kind)).not.toContain("SHOT_DAY");
    expect(applyAlertContract([m(17, "SHOT_DAY"), m(18, "BEFORE_SHIFT"), m(19, "TASK_DUE"), m(20, "WAKE"), m(21, "WINDOW_OPEN")], settings).map((x) => x.kind)).toEqual(["SHOT_DAY", "BEFORE_SHIFT", "TASK_DUE", "WAKE"]);
  });

  it("older alert settings without the kind parse unchanged; SHOT_DAY can be switched off", () => {
    const old = { off: ["WAKE", "WINDOW_OPEN"], quietFrom: "08:00", quietTo: "14:00" };
    expect(parseKeyMomentAlerts(old)).toEqual(old);
    expect(parseKeyMomentAlerts({ ...old, off: ["SHOT_DAY"] }).off).toEqual(["SHOT_DAY"]);
  });
});

describe("export", () => {
  it("one row per shot and per rated day, empty cells for blanks, formula-safe; listed only while on", async () => {
    expect(exportAreas(false).map(([id]) => id)).not.toContain("shots");
    expect(exportAreas(true).map(([id]) => id)).toContain("shots");
    await saveShotPlan(on({ foodNoiseOn: true }));
    await logShot(shot(iso(8, 17, 10), 5, "belly-left", "=SUM(A1)"));
    await logShot(shot(iso(1, 17), 2.5, "arm-right"));
    await rateSymptoms(at(9, 20), { nausea: 4, headache: null });
    await setFoodNoise(at(10, 20), 6);
    const removed = await logShot(shot(iso(11, 9), 5));
    await removed.undo();
    const out = await getRecordsExport("shots");
    expect(out.header.slice(0, 8)).toEqual(["lived_day", "record", "time", "dose", "unit", "site", "note", "nausea"]);
    expect(out.header.at(-1)).toBe("food_noise");
    expect(out.rows).toHaveLength(4);
    expect(out.rows[0]!.slice(0, 7)).toEqual(["2026-11-01", "shot", "17:00", 2.5, "mg", "arm right", null]);
    expect(out.rows[1]!.slice(0, 7)).toEqual(["2026-11-08", "shot", "17:10", 5, "mg", "belly left", "=SUM(A1)"]);
    const rated = out.rows[2]!;
    expect(rated.slice(0, 2)).toEqual(["2026-11-09", "ratings"]);
    expect(rated[out.header.indexOf("nausea")]).toBe(4);
    expect(rated[out.header.indexOf("headache")]).toBeNull();
    expect(out.rows[3]![out.header.indexOf("food_noise")]).toBe(6);
    const csv = toCsv(out.header, out.rows);
    expect(csv).toContain("'=SUM(A1)");
    expect(csv.split("\r\n")[3]).toMatch(/^2026-11-09,ratings,,,,,,4,/);
  });
});

describe("backup", () => {
  it("a native backup round-trips every shot-log event; an older backup restores with Shot log off", async () => {
    const before = await exportNativeBackup(false);
    await saveShotPlan(on({ foodNoiseOn: true }));
    const logged = await logShot(shot(iso(8, 17), 5));
    const [s] = await getShots();
    const fix = await correctShot(s!.rootEventId, s!.headEventId, shot(iso(8, 17, 5), 2.5));
    await fix.undo();
    const removed = await removeShot(s!.rootEventId);
    await removed.undo();
    await rateSymptoms(at(9, 20), { nausea: 3 });
    await setFoodNoise(at(9, 20), 2);
    void logged;
    const view = await getShotLogView();
    const backup = await exportNativeBackup(false);
    await logShot(shot(iso(12, 9), 5));
    await applyRestore(new File([backup], "native.json"));
    const types = new Set((await db.events.toArray()).map((e) => e.type));
    for (const t of SHOT_EVENT_TYPES) expect(types.has(t), t).toBe(true);
    expect(await getShotLogView()).toEqual(view);
    await applyRestore(new File([before], "older.json"));
    expect((await getShotPlan()).on).toBe(false);
    expect(await getShots()).toEqual([]);
  });
});

describe("privacy and history", () => {
  it("Delta's search never sees a shot-log event; History names each one", async () => {
    await saveShotPlan(on({ name: "Zqxshot" }));
    await logShot(shot(iso(8, 17), 5, "belly-left", "zqxnote"));
    await rateSymptoms(at(9, 20), { nausea: 3 });
    expect(await searchRecords("zqxnote", 30, true)).toBe('No records match "zqxnote".');
    expect(await searchRecords("Zqxshot", 30, true)).toBe('No records match "Zqxshot".');
    expect(await searchRecords("belly", 30, true)).not.toMatch(/SHOT_/);
    for (const t of SHOT_EVENT_TYPES) {
      expect(isShotLogEvent(t)).toBe(true);
      const text = describeEvent({ id: "e", type: t, occurredAt: NOW.toISOString(), recordedAt: NOW.toISOString(), payload: {}, source: "USER", correlationId: "c" } as DomainEvent);
      expect(text).not.toBe(t);
    }
  });

  it("no test, fixture or source file names a real medication brand (names stored reversed here)", () => {
    const reversed = ["cipmezo", "yvogew", "orajnuom", "dnuobpez", "editulgames", "editaprizrit", "adnexas", "editulgaril", "yticilurt", "editulgalud", "azotciv", "susleybr"];
    const brands = reversed.map((r) => [...r].reverse().join(""));
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.(ts|tsx|json|md)$/.test(name)) files.push(path);
      }
    };
    for (const dir of ["src", "tests", "test-fixtures"]) walk(dir);
    const hits = files.filter((f) => brands.some((b) => readFileSync(f, "utf8").toLowerCase().includes(b)));
    expect(hits).toEqual([]);
  });
});
