// GRAYSON-HEADS-UP-001 (DN-4): the three cases, a clean week, GOT IT and the nearest case, on fixed dates with made-up records.
import { describe, expect, it } from "vitest";
import { headsUp, longestFree, type HeadsUpDay, type HeadsUpInput } from "../src/application/headsUp";

const MIN = 60_000;
const t = (d: number, h: number, m = 0) => new Date(2027, 0, d, h, m).getTime();
const ymd = (d: number) => `2027-01-${String(d).padStart(2, "0")}`;
const dayStartOf = (date: string) => t(Number(date.slice(8)), 16, 30);
const off = (d: number): HeadsUpDay => ({ date: ymd(d), work: false, shift: null, sleep: null, travelMinutes: 30, getReadyMinutes: 20 });
const work = (d: number): HeadsUpDay => ({ date: ymd(d), work: true, shift: { start: t(d, 18), end: t(d + 1, 6) }, sleep: { start: t(d + 1, 6, 45), end: t(d + 1, 13, 45) }, travelMinutes: 30, getReadyMinutes: 20 });
// Friday Jan 1 2027, 19:00. Yesterday (Dec 31 as the 0th slot) off; off Fri, Sat; work Sun–Tue (3 nights); off after.
const now = t(1, 19);
const week = [off(0), off(1), off(2), work(3), work(4), work(5), off(6), off(7), off(8)];
const fine = [{ livedDayStart: new Date(t(0, 16, 30)).toISOString(), sleptMinutes: 420, usualMinutes: 400 }, { livedDayStart: new Date(t(-1, 16, 30)).toISOString(), sleptMinutes: 410, usualMinutes: 400 }];
const short = fine.map((s) => ({ ...s, sleptMinutes: 330 }));
const clean: HeadsUpInput = { now, sleeps: fine, days: week, items: [], workouts: [] };

describe("headsUp", () => {
  it("shows nothing in a clean week", () => {
    expect(headsUp(clean, new Set(), dayStartOf)).toBeNull();
  });

  it("two short sleeps before a 3-night run within 2 days", () => {
    const h = headsUp({ ...clean, sleeps: short }, new Set(), dayStartOf)!;
    expect(h.kind).toBe("SHORT_SLEEP");
    expect(h.line).toBe("Two short sleeps before Sunday's 3-night run.");
    expect(h.records).toHaveLength(3);
    expect(h.records[0]).toContain("slept 5h30; your usual is 6h40");
    // One short sleep is not two; a run further than 2 days out is not close.
    expect(headsUp({ ...clean, sleeps: [short[0]!, fine[1]!] }, new Set(), dayStartOf)).toBeNull();
    expect(headsUp({ ...clean, now: t(0, 17), sleeps: short }, new Set(), dayStartOf)).toBeNull();
    // A 2-night run isn't a run for this.
    expect(headsUp({ ...clean, sleeps: short, days: [off(0), off(1), off(2), work(3), work(4), off(5)] }, new Set(), dayStartOf)).toBeNull();
    // Still learning his usual: nothing.
    expect(headsUp({ ...clean, sleeps: short.map((s) => ({ ...s, usualMinutes: undefined })) }, new Set(), dayStartOf)).toBeNull();
  });

  it("a dated item due inside a shift or its sleep", () => {
    // 02:00 on Monday the 4th sits inside Sunday night's shift (18:00 Sunday to 06:00 Monday).
    const inShift = headsUp({ ...clean, items: [{ id: "o1", title: "Call the bank", dueAt: ymd(4), remindAt: "02:00" }] }, new Set(), dayStartOf)!;
    expect(inShift.line).toBe('"Call the bank" is due during Sunday\'s shift.');
  });

  it("a dated item due inside a shift or its sleep (cases)", () => {
    const during = headsUp({ ...clean, items: [{ id: "o1", title: "Call the bank", dueAt: ymd(5), remindAt: "02:00" }] }, new Set(), dayStartOf)!;
    expect(during.kind).toBe("DUE_ON_WORK");
    expect(during.line).toBe('"Call the bank" is due during Monday\'s shift.');
    expect(during.records).toEqual(["Due Tue, Jan 5 at 02:00.", "Shift 18:00–06:00."]);
    const sleeping = headsUp({ ...clean, items: [{ id: "o2", title: "Renew the tags", dueAt: ymd(5) }] }, new Set(), dayStartOf)!;
    expect(sleeping.line).toBe('"Renew the tags" is due in your sleep after Monday\'s shift.');
    // Due on a day off, or past: nothing.
    expect(headsUp({ ...clean, items: [{ id: "o3", title: "Off day", dueAt: ymd(8) }] }, new Set(), dayStartOf)).toBeNull();
    expect(headsUp({ ...clean, items: [{ id: "o4", title: "Old", dueAt: "2026-12-20" }] }, new Set(), dayStartOf)).toBeNull();
  });

  it("a planned workout with no room on a work day", () => {
    const h = headsUp({ ...clean, workouts: [{ date: ymd(4), name: "Workout B", minutes: 300 }] }, new Set(), dayStartOf)!;
    expect(h.kind).toBe("NO_ROOM");
    expect(h.line).toBe("Workout B on Monday has no 300-minute gap outside your shift and sleep.");
    expect(h.records.at(-1)).toBe("Longest free stretch: 165 minutes.");
    // A 90-minute workout fits the 165 minutes after his sleep.
    expect(headsUp({ ...clean, workouts: [{ date: ymd(4), name: "Workout B", minutes: 90 }] }, new Set(), dayStartOf)).toBeNull();
    // A day off isn't checked.
    expect(headsUp({ ...clean, workouts: [{ date: ymd(7), name: "Workout C", minutes: 600 }] }, new Set(), dayStartOf)).toBeNull();
  });

  it("GOT IT hides that item only; the nearest case wins", () => {
    const input: HeadsUpInput = { ...clean, sleeps: short, items: [{ id: "o1", title: "Call the bank", dueAt: ymd(5), remindAt: "02:00" }], workouts: [{ date: ymd(4), name: "Workout B", minutes: 300 }] };
    const first = headsUp(input, new Set(), dayStartOf)!;
    expect(first.kind).toBe("SHORT_SLEEP");
    const second = headsUp(input, new Set([first.key]), dayStartOf)!;
    expect(second.kind).toBe("NO_ROOM");
    const third = headsUp(input, new Set([first.key, second.key]), dayStartOf)!;
    expect(third.kind).toBe("DUE_ON_WORK");
    expect(headsUp(input, new Set([first.key, second.key, third.key]), dayStartOf)).toBeNull();
  });

  it("review of #1119: GOT IT on one item of a kind still shows the next of that kind", () => {
    const items = [{ id: "a", title: "Call the bank", dueAt: ymd(4), remindAt: "02:00" }, { id: "b", title: "Renew the tags", dueAt: ymd(5), remindAt: "02:00" }];
    const firstDue = headsUp({ ...clean, items }, new Set(), dayStartOf)!;
    expect(firstDue.line).toContain("Call the bank");
    expect(headsUp({ ...clean, items }, new Set([firstDue.key]), dayStartOf)!.line).toContain("Renew the tags");
    const workouts = [{ date: ymd(3), name: "Workout A", minutes: 300 }, { date: ymd(4), name: "Workout B", minutes: 300 }];
    const firstRoom = headsUp({ ...clean, workouts }, new Set(), dayStartOf)!;
    expect(firstRoom.line).toContain("Workout A");
    expect(headsUp({ ...clean, workouts }, new Set([firstRoom.key]), dayStartOf)!.line).toContain("Workout B");
    // Two 3-night runs: closing the first run's line doesn't stop the loop; the second is over 2 days out, so nothing yet.
    const twoRuns = [off(0), off(1), work(2), work(3), work(4), off(5), work(6), work(7), work(8), off(9)];
    const firstRun = headsUp({ ...clean, sleeps: short, days: twoRuns }, new Set(), dayStartOf)!;
    expect(firstRun.key).toBe(`sleep:${ymd(2)}`);
    expect(headsUp({ ...clean, sleeps: short, days: twoRuns }, new Set([firstRun.key]), dayStartOf)).toBeNull();
  });

  it("longestFree counts get ready and travel before the shift and travel after it", () => {
    expect(longestFree(work(4), dayStartOf(ymd(4)))).toBe(165);
    expect(longestFree(off(4), dayStartOf(ymd(4)))).toBe(24 * 60);
    expect(MIN).toBe(60_000);
  });
});
