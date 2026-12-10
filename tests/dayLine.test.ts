import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildDayLine, calendarWindows, dayLineCalendarEvents, dayLineManaged, getDayLineCalendarEvents, livedDayAround, type DayLineInput } from "../src/application/dayLine";
import { buildCaveRoute, getCaveRoute } from "../src/application/caveRoute";
import { getEatingWindowView, markEatingWindow, saveEatingWindowSettings, skipEatingWindowToday, widenToday } from "../src/application/eatingWindow";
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
const pad2 = (n: number) => String(n).padStart(2, "0");
/** The local wall time a calendar event carries for this instant. */
const localWall = (isoString: string) => { const d = new Date(isoString); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}:00`; };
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

  it("with it off, the next sync removes day line events left behind; with it on, what it manages and no longer wants goes", async () => {
    await saveEatingWindowSettings(WINDOW, NOW);
    const google = fakeGoogle();
    vi.stubGlobal("fetch", google.fetch);
    saveGoogleCalendarConnection({ ...readGoogleCalendarConnection(), accessToken: "synthetic", expiresAt: Date.now() + 3_600_000, calendarId: "beyond", calendarName: "BEYOND", dayLine: true });
    const put = (id: string, beyondId: string, summary = "Eating window") => google.calendars.beyond!.set(id, { id, summary, extendedProperties: { private: { beyondOwner: "BEYOND", beyondId } } });
    put("future", "dayline-window-202611201100"); // ahead, no longer planned at that time: goes
    put("plan", "dayline-plan-20261118", "Workout B"); // ahead, not planned any more: goes
    put("pastWindow", "dayline-window-202601010900"); // an earlier day: stays as the record of it
    put("oldRun", "dayline-done-202601010900-run", "Run"); // finished long ago: stays
    put("gone", "dayline-done-202611130900-run", "Run"); // L16h (N2): inside the last week, no longer recorded: goes
    await syncGoogleCalendar(NOW);
    const ids = [...google.calendars.beyond!.keys()];
    expect(ids).not.toContain("future");
    expect(ids).not.toContain("plan");
    expect(ids).not.toContain("gone");
    expect(ids).toContain("pastWindow");
    expect(ids).toContain("oldRun");

    saveGoogleCalendarConnection({ ...readGoogleCalendarConnection(), dayLine: false });
    await syncGoogleCalendar(NOW);
    expect([...google.calendars.beyond!.values()].some((e) => e.extendedProperties?.private?.beyondId?.startsWith("dayline-"))).toBe(false);
  });

  it("L16h (N3): today's window on the calendar is the one TODAY shows: a skip removes it, WIDEN moves it, and it stays after it closes", async () => {
    await saveEatingWindowSettings(WINDOW, NOW);
    await ensureActiveDay();
    const view = (await getEatingWindowView(NOW))!;
    const windowIds = async (now: Date) => (await getDayLineCalendarEvents(now)).filter((e) => e.id.startsWith("dayline-window-"));
    const planned = await windowIds(NOW);
    const todays = planned.find((e) => e.start.dateTime === localWall(view.plan.opensAtIso));
    expect(todays).toBeDefined();
    expect(todays!.end.dateTime).toBe(localWall(view.plan.closesAtIso));

    // WIDEN by an hour: today's event follows TODAY's window.
    vi.setSystemTime(at(14, 18));
    await widenToday(1, at(14, 18));
    const widened = (await getEatingWindowView(at(14, 18)))!;
    const afterWiden = (await windowIds(at(14, 18))).find((e) => e.start.dateTime === localWall(widened.plan.opensAtIso));
    expect(afterWiden).toBeDefined();
    expect(afterWiden!.end.dateTime).toBe(localWall(widened.plan.closesAtIso));

    // After it closes, today's window stays on the calendar.
    const afterClose = new Date(Date.parse(widened.plan.closesAtIso) + 60_000);
    if (afterClose.getTime() < Date.parse(livedDayAround(at(14, 18)).end.toISOString())) {
      vi.setSystemTime(afterClose);
      expect((await windowIds(afterClose)).some((e) => e.start.dateTime === localWall(widened.plan.opensAtIso))).toBe(true);
      vi.setSystemTime(at(14, 18));
    }

    // A skip: today has no window on the calendar; later days keep theirs.
    await skipEatingWindowToday();
    const skipped = await windowIds(at(14, 18));
    expect(skipped.some((e) => e.start.dateTime === localWall(widened.plan.opensAtIso))).toBe(false);
    expect(skipped.length).toBeGreaterThan(5);
  });

  it("L16h (N1): with the shot log off, ROUTE shows no shot day, even with a shot logged today", async () => {
    await ensureActiveDay();
    await saveShotPlan({ ...defaultShotPlan(), on: true });
    await logShot({ takenAt: iso(14, 17), dose: 5, unit: "mg", siteId: "belly-left", note: "" }, at(14, 17));
    vi.setSystemTime(at(14, 18));
    expect((await getCaveRoute(at(14, 18)))!.dayLine.some((p) => p.kind === "SHOT_DAY")).toBe(true);
    await saveShotPlan({ ...defaultShotPlan(), on: false });
    expect((await getCaveRoute(at(14, 18)))!.dayLine.some((p) => p.kind === "SHOT_DAY")).toBe(false);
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

describe("L16h · what the calendar sync manages (pure)", () => {
  const now = at(14, 18); // lived day Nov 14 16:30 → Nov 15 16:30
  it("windows and planned workouts from today's lived day on; finished workouts inside the last week; older ones stay", () => {
    expect(dayLineManaged("dayline-window-202611150900", now)).toBe(true);
    expect(dayLineManaged("dayline-window-202611141700", now)).toBe(true);
    expect(dayLineManaged("dayline-window-202611141300", now)).toBe(false); // the lived day before
    expect(dayLineManaged("dayline-plan-20261114", now)).toBe(true);
    expect(dayLineManaged("dayline-plan-20261113", now)).toBe(false);
    expect(dayLineManaged("dayline-done-202611080900-run", now)).toBe(true); // Nov 7 16:30 is the oldest day carried
    expect(dayLineManaged("dayline-done-202611071600-lift", now)).toBe(false);
  });
  it("L16i (L16h review N3): a malformed day line id never rolls into another day; it is managed, so it goes once unwanted", () => {
    const now = at(15, 10);
    // Month 13 and Feb 30 would roll over into a real (old, kept) day; they don't parse instead.
    expect(dayLineManaged("dayline-done-202613010900-run", now)).toBe(true);
    expect(dayLineManaged("dayline-done-202602300900-run", now)).toBe(true);
    expect(dayLineManaged("dayline-window-202611142560", now)).toBe(true);
    expect(dayLineManaged("dayline-done-run", now)).toBe(true);
    // A well-formed old one is still his record and stays.
    expect(dayLineManaged("dayline-done-202601010900-run", now)).toBe(false);
  });
  it("today's window is TODAY's: moved, gone when skipped or paused; earlier days only while still open", () => {
    const todayStart = at(14, 16, 30);
    const days = [
      { livedStart: at(13, 16, 30), opens: at(14, 13), closes: at(14, 19) }, // yesterday's, still open at 18:00
      { livedStart: at(12, 16, 30), opens: at(13, 13), closes: at(13, 23) }, // closed: gone
      { livedStart: todayStart, opens: at(15, 13), closes: at(15, 23) },
      { livedStart: at(15, 16, 30), opens: at(16, 13), closes: at(16, 23) },
    ];
    const moved = { state: { kind: "PLANNED" }, plan: { opensAtIso: iso(15, 11), closesAtIso: iso(15, 21) } };
    expect(calendarWindows(days, moved, todayStart, now)).toEqual([
      { opens: at(14, 13), closes: at(14, 19) }, { opens: at(15, 11), closes: at(15, 21) }, { opens: at(16, 13), closes: at(16, 23) },
    ]);
    expect(calendarWindows(days, { ...moved, state: { kind: "SKIPPED" } }, todayStart, now).map((w) => w.opens)).toEqual([at(14, 13), at(16, 13)]);
    expect(calendarWindows(days, { ...moved, state: { kind: "PAUSED" } }, todayStart, now).map((w) => w.opens)).toEqual([at(14, 13), at(16, 13)]);
    // Without today's view, the plan stands.
    expect(calendarWindows(days, null, todayStart, now).map((w) => w.opens)).toEqual([at(14, 13), at(15, 13), at(16, 13)]);
  });
});
