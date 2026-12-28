import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { logEvent, markWorkEnded, startDay, setWorkContext, updateSchedulePattern } from "../../src/application/commands";
import { setNightTag } from "../../src/application/nightDebrief";
import { getNightNotices, nightNotices, type NightFacts } from "../../src/application/nightNotices";
import { getSchedulePattern } from "../../src/application/queries";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import type { ReviewRow } from "../../src/engine/reviewOverview";

/**
 * GRAYSON-NIGHT-NOTICES-001 (Night Loop piece 3, Gavin 2026-12-28 "Build the Night Loop"): two or three plain notices
 * about the week's nights. Facts only, each with how many nights it rests on; nothing below two nights a side.
 */
const at = (d: number, h: number, m = 0) => new Date(2026, 9, d, h, m);
const night = (over: Partial<NightFacts>): NightFacts => ({ dayId: "d", scheduledEnd: null, endedAt: null, tag: null, sleepHours: undefined, protein: undefined, ...over });
const NEVER = /score|grade|streak|should|better|worse|because|good|bad|great|poor|%/i;

describe("the notices", () => {
  it("compare busy nights with the rest only with two a side, and never grade", () => {
    const week = [
      night({ tag: "BUSY", sleepHours: 5.5, protein: 120 }), night({ tag: "BUSY", sleepHours: 6.1, protein: 140 }),
      night({ tag: "CALM", sleepHours: 7.2, protein: 180 }), night({ tag: null, sleepHours: 6.8, protein: 170 }),
    ];
    const lines = nightNotices(week);
    expect(lines).toEqual([
      "Sleep after the 2 nights you called busy: 5.8 h on average; after the other 2 nights: 7.0 h.",
      "Protein on the 2 nights you called busy: 130 g on average; on the other 2 nights: 175 g.",
      "You named 3 of 4 nights: 1 calm, 2 busy.",
    ]);
    for (const l of lines) expect(l).not.toMatch(NEVER);
    // One busy night is not a pattern.
    expect(nightNotices(week.slice(1))).toEqual(["You named 2 of 3 nights: 1 calm, 1 busy."]);
  });

  it("say how the nights ended against the schedule, plainly", () => {
    const end = at(28, 6).toISOString();
    expect(nightNotices([night({ scheduledEnd: end, endedAt: at(28, 6, 4).toISOString() }), night({ scheduledEnd: end, endedAt: at(28, 5, 50).toISOString() })]))
      .toEqual(["Out by the scheduled end on all 2 nights you marked."]);
    expect(nightNotices([night({ scheduledEnd: end, endedAt: at(28, 6, 40).toISOString() }), night({ scheduledEnd: end, endedAt: at(28, 6).toISOString() }), night({ scheduledEnd: end, endedAt: at(28, 6, 20).toISOString() })]))
      .toEqual(["Out after the scheduled end on 2 of the 3 nights you marked, by 40 min at most (out at 06:40)."]);
    expect(nightNotices([night({ scheduledEnd: end, endedAt: end })])).toEqual([]);
  });

  it("are at most three, and none on a week with nothing to say", () => {
    expect(nightNotices([])).toEqual([]);
    const end = at(28, 6).toISOString();
    const busy = night({ tag: "BUSY", sleepHours: 5, protein: 100, scheduledEnd: end, endedAt: end });
    const calm = night({ tag: "CALM", sleepHours: 7, protein: 150, scheduledEnd: end, endedAt: end });
    expect(nightNotices([busy, busy, calm, calm])).toHaveLength(3);
  });
});

describe("read from his records", () => {
  beforeEach(async () => {
    await db.open(); localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(at(26, 16, 30));
    const { id: _i, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
    await updateSchedulePattern(schedule);
  });
  afterEach(async () => { vi.useRealTimers(); await db.delete(); });

  it("uses his WORK ENDED marks and tags, and writes nothing", async () => {
    const rows: ReviewRow[] = [];
    for (const [d, tag, endMin] of [[26, "BUSY", 30], [27, "BUSY", 0]] as const) {
      vi.setSystemTime(at(d, 16, 31));
      const day = await startDay(at(d, 16, 30).toISOString());
      await setWorkContext(day.id, "WORK", "MANUAL");
      await setNightTag(day.id, tag);
      vi.setSystemTime(at(d + 1, 6, endMin)); await markWorkEnded(day.id);
      await db.beyondDays.update(day.id, { status: "ENDED" });
      rows.push({ start: at(d, 16, 30).toISOString(), dayIds: [day.id], context: "WORK", weights: [], ambiguousSleep: false, sessions: 0 });
    }
    rows.push({ start: at(28, 16, 30).toISOString(), dayIds: [], context: "OFF", weights: [], ambiguousSleep: false, sessions: 0 });
    const before = await db.events.count();
    const lines = await getNightNotices(rows, await getSchedulePattern());
    expect(lines).toEqual(["Out after the scheduled end on 1 of the 2 nights you marked, by 30 min at most (out at 06:30).", "You named 2 of 2 nights: 2 busy."]);
    expect(await db.events.count()).toBe(before);
  });

  it("leaves out an end the schedule wrote by itself, and reads every recorded day of a lived day", async () => {
    const rows: ReviewRow[] = [];
    for (const d of [26, 27]) {
      vi.setSystemTime(at(d, 16, 31));
      const day = await startDay(at(d, 16, 30).toISOString());
      await setWorkContext(day.id, "WORK", "MANUAL");
      // The tag sits on the earlier recorded day; the later one (same lived day) holds only the schedule's own end.
      await setNightTag(day.id, "BUSY");
      vi.setSystemTime(at(d + 1, 6, 1));
      await db.beyondDays.update(day.id, { status: "ENDED" });
      vi.setSystemTime(at(d + 1, 9));
      const later = await startDay(at(d + 1, 9).toISOString());
      const commandId = crypto.randomUUID();
      await logEvent(later.id, "WORK_PERIOD_ENDED", { commandId, bySchedule: true }, "SYSTEM", commandId, undefined, at(d + 1, 6).toISOString());
      await db.beyondDays.update(later.id, { status: "ENDED" });
      rows.push({ start: at(d, 16, 30).toISOString(), dayIds: [day.id, later.id], context: "WORK", weights: [], ambiguousSleep: false, sessions: 0 });
    }
    expect(await getNightNotices(rows, await getSchedulePattern())).toEqual(["You named 2 of 2 nights: 2 busy."]);
  });
});
