import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildDayLine, dayLineCalendarEvents, getDayLineCalendarEvents, type DayLineInput } from "../src/application/dayLine";
import { buildCaveRoute, getCaveRoute } from "../src/application/caveRoute";
import { getEatingWindowView, markEatingWindow, saveEatingWindowSettings, skipEatingWindowToday } from "../src/application/eatingWindow";
import { readGoogleCalendarConnection, removeDayLineEvents, saveGoogleCalendarConnection, syncGoogleCalendar } from "../src/application/googleCalendar";
import { ensureActiveDay, updateSchedulePattern } from "../src/application/commands";
import { logShot, saveShotPlan } from "../src/application/shotLogCommands";
import { defaultShotPlan } from "../src/domain/body/shotLog";
import { DEFAULT_SCHEDULE_PATTERN } from "../src/engine/scheduledContext";
import type { TimedRecord } from "../src/application/dailyChecks";
import { db } from "../src/persistence/db";

/**
 * GRAYSON-DAILY-CHECKS-001 L16g · one day line on ROUTE, and Google Calendar's eating windows and workouts on his yes.
 * Run in TZ=UTC and TZ=America/Chicago. Invented settings, times and records.
 */
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
const iso = (d: number, h: number, m = 0) => at(d, h, m).toISOString();
const H = 3_600_000;
// The lived day from Nov 14 16:30 to Nov 15 16:30.
const DAY = { dayStart: at(14, 16, 30), dayEnd: at(15, 16, 30) };
const base = (over: Partial<DayLineInput> = {}): DayLineInput => ({
  ...DAY, now: at(14, 20), caffeine: null, window: null, plannedWorkout: null, done: [], shots: { logged: [], planned: [] }, ...over,
});
const lift = (start: string, end: string | null, label = "Workout B"): TimedRecord => ({ record: { kind: "LIFT", source: "TRAIN", label }, at: start, end });
const run = (start: string, end: string): TimedRecord => ({ record: { kind: "RUN", source: "WATCH", label: "Run, 32 min" }, at: start, end });
const kinds = (input: DayLineInput) => buildDayLine(input).points.map((p) => `${p.kind}:${p.recorded ? "R" : "P"}`);

describe("L16g · the day line (pure)", () => {
  it("work night: caffeine cut-off after midnight, a planned window across midnight, a planned lift; all planned, in time order", () => {
    const line = buildDayLine(base({
      caffeine: { at: iso(15, 1), hours: 6 },
      window: { plannedOpen: iso(14, 17), plannedClose: iso(15, 3), hours: 10, marks: [], off: null },
      plannedWorkout: { at: iso(15, 14), name: "Workout B" },
    }));
    expect(line.points.map((p) => [p.kind, p.at, p.recorded, p.label])).toEqual([
      ["WINDOW_OPENS", iso(14, 17), false, "WINDOW OPENS"],
      ["CAFFEINE", iso(15, 1), false, "CAFFEINE CUT-OFF"],
      ["WINDOW_CLOSES", iso(15, 3), false, "WINDOW CLOSES"],
      ["WORKOUT", iso(15, 14), false, "WORKOUT B"],
    ]);
    expect(line.points.every((p) => /^Planned/.test(p.why))).toBe(true);
    // Before 20:00 the 17:00 opening has passed; the rest haven't.
    expect(line.points.map((p) => p.passed)).toEqual([true, false, false, false]);
  });

  it("recovery day: his marks replace the plan and say recorded; a close follows his opening when he hasn't closed yet", () => {
    const window = { plannedOpen: iso(15, 12), plannedClose: iso(15, 22), hours: 10, off: null } as const;
    const opened = buildDayLine(base({ now: at(15, 12), window: { ...window, plannedClose: iso(15, 16, 0), marks: [{ boundary: "OPENED", at: at(15, 6).getTime() }] } }));
    expect(opened.points.map((p) => [p.kind, p.at, p.recorded])).toEqual([["WINDOW_OPENS", iso(15, 6), true], ["WINDOW_CLOSES", iso(15, 16), false]]);
    expect(opened.points[0]!.why).toMatch(/^Recorded: you marked it open at \d\d:\d\d\.$/);
    expect(opened.points[1]!.why).toBe("Planned: 10 h after you opened it.");
    const closed = buildDayLine(base({ window: { ...window, marks: [{ boundary: "OPENED", at: at(15, 6).getTime() }, { boundary: "CLOSED", at: at(15, 14).getTime() }] } }));
    expect(kinds(base({ window: { ...window, marks: [{ boundary: "OPENED", at: at(15, 6).getTime() }, { boundary: "CLOSED", at: at(15, 14).getTime() }] } }))).toEqual(["WINDOW_OPENS:R", "WINDOW_CLOSES:R"]);
    expect(closed.points[1]!.at).toBe(iso(15, 14));
  });

  it("day off: a finished run and lift are recorded; the planned lift goes once a lift is done; a 16:00 close stays inside the day", () => {
    const input = base({
      window: { plannedOpen: iso(15, 6), plannedClose: iso(15, 16), hours: 10, marks: [], off: null },
      plannedWorkout: { at: iso(15, 10), name: "Workout B" },
      done: [run(iso(15, 8), iso(15, 8, 32)), lift(iso(15, 11), iso(15, 12))],
    });
    expect(kinds(input)).toEqual(["WINDOW_OPENS:P", "WORKOUT:R", "WORKOUT:R", "WINDOW_CLOSES:P"]);
    const labels = buildDayLine(input).points.filter((p) => p.kind === "WORKOUT").map((p) => [p.label, p.why]);
    expect(labels).toEqual([["RUN", "Recorded: from your watch, Run, 32 min."], ["WORKOUT B", "Recorded: from TRAIN, Workout B."]]);
    // A run alone leaves the planned lift on the line.
    expect(kinds({ ...input, done: [run(iso(15, 8), iso(15, 8, 32))] })).toContain("WORKOUT:P");
  });

  it("across 16:30: a point at the day's start is in, one at its end or a mark from yesterday is out", () => {
    const line = buildDayLine(base({
      caffeine: { at: iso(15, 16, 30), hours: 6 },
      window: { plannedOpen: iso(14, 16, 30), plannedClose: iso(15, 2, 30), hours: 10, marks: [{ boundary: "OPENED", at: at(14, 15).getTime() }], off: null },
      done: [lift(iso(14, 16, 0), iso(14, 16, 45))],
    }));
    expect(line.points.map((p) => [p.kind, p.at, p.recorded])).toEqual([["WINDOW_OPENS", iso(14, 16, 30), false], ["WINDOW_CLOSES", iso(15, 2, 30), false]]);
  });

  it("shot day: a logged shot wins over the plan and says recorded; only 'Shot day', never a dose", () => {
    const planned = buildDayLine(base({ shots: { logged: [], planned: [at(15, 9).getTime(), at(22, 9).getTime()] } })).points;
    expect(planned.map((p) => [p.kind, p.label, p.why, p.at])).toEqual([["SHOT_DAY", "SHOT DAY", "Planned in the shot log.", iso(15, 9)]]);
    const logged = buildDayLine(base({ shots: { logged: [iso(8, 9), iso(15, 8)], planned: [at(15, 9).getTime()] } })).points;
    expect(logged.map((p) => [p.kind, p.why, p.at])).toEqual([["SHOT_DAY", "Recorded in the shot log.", iso(15, 8)]]);
  });

  it("a skipped or paused window: no window points, one plain note", () => {
    const window = { plannedOpen: iso(15, 6), plannedClose: iso(15, 16), hours: 10, marks: [] };
    expect(buildDayLine(base({ window: { ...window, off: "SKIPPED" } }))).toEqual({ points: [], notes: ["Eating window skipped today, so the line has no window."] });
    expect(buildDayLine(base({ window: { ...window, off: "PAUSED" } })).notes).toEqual(["Eating window paused, so the line has no window."]);
  });

  it("ROUTE keeps its own points apart, so TODAY's next three points don't change", () => {
    const route = buildCaveRoute({ day: { startedAt: iso(14, 17), workContext: "OFF" }, pattern: { ...DEFAULT_SCHEDULE_PATTERN }, rows: [], workEndedAt: null, prep: null, now: at(14, 20) });
    expect(route.dayLine).toEqual([]);
    expect(route.waypoints.map((w) => w.kind)).toEqual(["DAY_END"]);
  });
});

describe("L16g · Google Calendar events (pure): titles only", () => {
  it("windows, planned and finished workouts; plain titles and times, nothing else", () => {
    const events = dayLineCalendarEvents({
      windows: [{ opens: at(15, 13), closes: at(15, 23) }],
      planned: [{ date: "2026-11-16", name: "Workout B" }],
      done: [run(iso(14, 8), iso(14, 8, 32)), lift(iso(13, 10), null, "Upper body")],
      timeZone: "America/Chicago",
    });
    expect(events).toEqual([
      { id: "dayline-window-202611151300", summary: "Eating window", start: { dateTime: "2026-11-15T13:00:00", timeZone: "America/Chicago" }, end: { dateTime: "2026-11-15T23:00:00", timeZone: "America/Chicago" } },
      { id: "dayline-plan-20261116", summary: "Workout B", start: { date: "2026-11-16" }, end: { date: "2026-11-17" } },
      { id: "dayline-done-202611140800-run", summary: "Run", start: { dateTime: "2026-11-14T08:00:00", timeZone: "America/Chicago" }, end: { dateTime: "2026-11-14T08:32:00", timeZone: "America/Chicago" } },
      { id: "dayline-done-202611131000-lift", summary: "Upper body", start: { dateTime: "2026-11-13T10:00:00", timeZone: "America/Chicago" }, end: { dateTime: "2026-11-13T10:30:00", timeZone: "America/Chicago" } },
    ]);
    for (const e of events) expect(Object.keys(e).sort()).toEqual(["end", "id", "start", "summary"]);
  });
});

// ---- With the database --------------------------------------------------------------------------------------------

const { id: _id, createdAt: _c, updatedAt: _u, ...ROTATION } = DEFAULT_SCHEDULE_PATTERN;
const NOW = at(14, 16, 31);
const WINDOW = { enabled: true, eatingHours: 10, opensAt: { WORK: "13:00", RECOVERY: "12:00", OFF: "14:00" }, safetyCheckedAt: at(14, 15).toISOString() };

/** A small fake of Google Calendar's events API: one BEYOND calendar and the primary, kept in memory. */
function fakeGoogle() {
  const calendars: Record<string, Map<string, { id: string; summary: string; extendedProperties?: { private?: Record<string, string> } }>> = { beyond: new Map(), primary: new Map() };
  let next = 1;
  const calls: string[] = [];
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const u = new URL(url);
    const parts = u.pathname.split("/").map(decodeURIComponent);
    const cal = calendars[parts[4]!] ?? (calendars[parts[4]!] = new Map());
    const method = init?.method ?? "GET";
    calls.push(`${method} ${parts[4]}${parts[6] ? ` ${parts[6]}` : ""}`);
    const json = (body: unknown, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status });
    if (method === "GET") return json({ items: [...cal.values()] });
    if (method === "DELETE") { if (!cal.delete(parts[6]!)) return json({}, 410); return json(null, 204); }
    const body = JSON.parse(String(init!.body));
    const id = parts[6] ?? `g${next++}`;
    cal.set(id, { id, ...body });
    return json({ id, ...body });
  });
  return { calendars, calls, fetch };
}

describe("L16g · with BEYOND's records", () => {
  beforeEach(async () => {
    await db.open();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    await updateSchedulePattern(ROTATION);
  });
  afterEach(async () => { vi.useRealTimers(); vi.unstubAllGlobals(); localStorage.clear(); await db.delete(); });

  it("ROUTE carries today's window: planned until he marks it, then recorded; a skip leaves a note", async () => {
    await saveEatingWindowSettings(WINDOW, NOW);
    await ensureActiveDay();
    const view = await getEatingWindowView(NOW);
    expect(view).not.toBeNull();
    const route = (await getCaveRoute(NOW))!;
    const opens = route.dayLine.find((p) => p.kind === "WINDOW_OPENS")!;
    expect([opens.at, opens.recorded]).toEqual([view!.plan.opensAtIso, false]);
    const closes = route.dayLine.find((p) => p.kind === "WINDOW_CLOSES");
    // A close after 16:30 belongs to the next lived day; the opening names it instead.
    if (Date.parse(view!.plan.closesAtIso) < Date.parse(route.dayEnd)) expect(closes!.at).toBe(view!.plan.closesAtIso);
    else { expect(closes).toBeUndefined(); expect(opens.why).toMatch(/Closes at \d\d:\d\d, after the day rolls\.$/); }

    vi.setSystemTime(at(14, 17));
    await markEatingWindow("OPENED", undefined, at(14, 17));
    const marked = (await getCaveRoute(at(14, 17)))!;
    expect(marked.dayLine.filter((p) => p.kind === "WINDOW_OPENS").map((p) => [p.at, p.recorded])).toEqual([[iso(14, 17), true]]);

    await skipEatingWindowToday();
    const skipped = (await getCaveRoute(at(14, 17)))!;
    expect(skipped.dayLine.filter((p) => p.kind.startsWith("WINDOW"))).toEqual([]);
    expect(skipped.notes).toContain("Eating window skipped today, so the line has no window.");
  });

  it("the calendar payload never carries a shot, protein, weight or notes, even with the shot log on and a shot logged", async () => {
    await saveEatingWindowSettings(WINDOW, NOW);
    await saveShotPlan({ ...defaultShotPlan(), on: true });
    await logShot({ takenAt: iso(14, 9), dose: 5, unit: "mg", siteId: "belly-left", note: "synthetic note" }, NOW);
    const events = await getDayLineCalendarEvents(NOW);
    expect(events.length).toBeGreaterThan(5);
    expect(new Set(events.map((e) => e.summary))).toEqual(new Set(["Eating window"]));
    expect(JSON.stringify(events)).not.toMatch(/shot|dose|mg|protein|weight|note|belly/i);
    // Every window is still ahead or open (a local wall time, read back as local).
    for (const e of events) expect(Date.parse(e.end.dateTime!)).toBeGreaterThan(NOW.getTime());
  });

  it("off by default; with it on a sync adds the day line; turning it off removes only BEYOND's day line events", async () => {
    await saveEatingWindowSettings(WINDOW, NOW);
    expect(readGoogleCalendarConnection().dayLine).toBeFalsy();
    const google = fakeGoogle();
    vi.stubGlobal("fetch", google.fetch);
    google.calendars.primary!.set("p1", { id: "p1", summary: "Synthetic appointment" });
    saveGoogleCalendarConnection({ ...readGoogleCalendarConnection(), accessToken: "synthetic", expiresAt: Date.now() + 3_600_000, calendarId: "beyond", calendarName: "BEYOND" });

    await syncGoogleCalendar(NOW);
    const shiftsOnly = [...google.calendars.beyond!.values()];
    expect(shiftsOnly.length).toBeGreaterThan(0);
    expect(shiftsOnly.some((e) => e.extendedProperties?.private?.beyondId?.startsWith("dayline-"))).toBe(false);

    saveGoogleCalendarConnection({ ...readGoogleCalendarConnection(), dayLine: true });
    await syncGoogleCalendar(NOW);
    const withLine = [...google.calendars.beyond!.values()];
    const line = withLine.filter((e) => e.extendedProperties?.private?.beyondId?.startsWith("dayline-"));
    expect(line.length).toBeGreaterThan(5);
    expect(line.every((e) => e.summary === "Eating window")).toBe(true);

    saveGoogleCalendarConnection({ ...readGoogleCalendarConnection(), dayLine: false });
    expect(await removeDayLineEvents()).toBe(line.length);
    expect([...google.calendars.beyond!.values()].map((e) => e.id).sort()).toEqual(shiftsOnly.map((e) => e.id).sort());
    expect([...google.calendars.primary!.keys()]).toEqual(["p1"]);
    expect(google.calls.filter((c) => c.startsWith("DELETE")).every((c) => c.startsWith("DELETE beyond"))).toBe(true);
  });

  it("with it off, the next sync removes day line events left behind; with it on, a window no longer planned goes", async () => {
    await saveEatingWindowSettings(WINDOW, NOW);
    const google = fakeGoogle();
    vi.stubGlobal("fetch", google.fetch);
    saveGoogleCalendarConnection({ ...readGoogleCalendarConnection(), accessToken: "synthetic", expiresAt: Date.now() + 3_600_000, calendarId: "beyond", calendarName: "BEYOND", dayLine: true });
    const stale = { id: "old1", summary: "Eating window", extendedProperties: { private: { beyondOwner: "BEYOND", beyondId: "dayline-window-202601010900" } } };
    const kept = { id: "old2", summary: "Run", extendedProperties: { private: { beyondOwner: "BEYOND", beyondId: "dayline-done-202601010900-run" } } };
    google.calendars.beyond!.set("old1", stale); google.calendars.beyond!.set("old2", kept);
    await syncGoogleCalendar(NOW);
    expect(google.calendars.beyond!.has("old1")).toBe(false);
    expect(google.calendars.beyond!.has("old2")).toBe(true);

    saveGoogleCalendarConnection({ ...readGoogleCalendarConnection(), dayLine: false });
    await syncGoogleCalendar(NOW);
    expect([...google.calendars.beyond!.values()].some((e) => e.extendedProperties?.private?.beyondId?.startsWith("dayline-"))).toBe(false);
  });

  it("the family calendar is never written or cleared by the day line", async () => {
    localStorage.setItem("beyond.googleCalendar.family", JSON.stringify({ calendarId: "family" }));
    saveGoogleCalendarConnection({ ...readGoogleCalendarConnection(), accessToken: "synthetic", expiresAt: Date.now() + 3_600_000, calendarId: "family", calendarName: "x", dayLine: true });
    const google = fakeGoogle();
    vi.stubGlobal("fetch", google.fetch);
    await expect(removeDayLineEvents()).rejects.toThrow(/family calendar/);
    expect(google.calls).toEqual([]);
  });
});
