import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { byWeek, getNights, nightsPattern, outBy, type NightRow } from "../../src/application/nightsQueries";
import { seedNights } from "../helpers/nightsSeed";

/** GRAYSON-SHIFT-TIMELINE-001 slice C: YOU › NIGHTS and its one pattern line, facts only. */
const NEVER = /score|grade|streak|should|great|good|bad|poor|failed|missed/i;
const row = (o: Partial<NightRow>): NightRow => ({ dayId: "d", start: new Date(2026, 9, 20, 16, 30).toISOString(), position: 1, scheduledStart: null, scheduledEnd: null,
  inAt: null, outAt: null, inBySchedule: false, outBySchedule: false, tag: null, sleepHours: undefined, ...o });
const end = (d: number) => new Date(2026, 9, d, 6).toISOString();
const out = (d: number, m: number) => new Date(2026, 9, d, 6, m).toISOString();

describe("nightsPattern (pure)", () => {
  it("counts on time of the nights he marked, his usual time out, and how many late ones he called busy", () => {
    const nights = [
      row({ scheduledEnd: end(2), outAt: out(2, 0) }), row({ scheduledEnd: end(3), outAt: out(3, 4) }),
      row({ scheduledEnd: end(8), outAt: out(8, 25), tag: "BUSY" }), row({ scheduledEnd: end(9), outAt: out(9, 40), tag: "BUSY" }),
      row({ scheduledEnd: end(12), outAt: out(12, 15) }),
      // The schedule wrote this end itself: not counted.
      row({ scheduledEnd: end(13), outAt: out(13, 0), outBySchedule: true }),
    ];
    const line = nightsPattern(nights)!;
    expect(line).toBe("Out on time 2 of 5 nights you marked · usually out 06:15 · 2 of the 3 late ones you called busy.");
    expect(line).not.toMatch(NEVER);
  });
  it("says nothing under 4 marked nights", () => {
    expect(nightsPattern([row({ scheduledEnd: end(2), outAt: out(2, 0) }), row({ scheduledEnd: end(3), outAt: out(3, 0) }), row({ scheduledEnd: end(4), outAt: out(4, 0) })])).toBeNull();
  });
  it("outBy is null for a schedule mark and without a scheduled end; byWeek groups newest first by Monday", () => {
    expect(outBy(row({ scheduledEnd: end(2), outAt: out(2, 12) }))).toBe(12);
    expect(outBy(row({ scheduledEnd: end(2), outAt: out(2, 0), outBySchedule: true }))).toBeNull();
    expect(outBy(row({ outAt: out(2, 0) }))).toBeNull();
    const weeks = byWeek([row({ start: new Date(2026, 9, 20, 16, 30).toISOString() }), row({ start: new Date(2026, 9, 26, 16, 30).toISOString() }), row({ start: new Date(2026, 9, 14, 16, 30).toISOString() })]);
    expect(weeks.map((w) => [w.monday, w.nights.length])).toEqual([["2026-10-26", 1], ["2026-10-19", 1], ["2026-10-12", 1]]);
  });
});

describe("getNights (real records)", () => {
  beforeEach(async () => { await db.open(); localStorage.clear(); });
  afterEach(async () => { vi.useRealTimers(); await db.delete(); });

  it("lists every finished work night newest first with its marks, place in the run and tag, and the pattern line", async () => {
    const worked = await seedNights((n) => (n % 3 === 0 ? 20 : 0), (n) => (n % 3 === 0 ? "BUSY" : n % 3 === 1 ? "CALM" : null));
    const view = await getNights();
    expect(view.nights).toHaveLength(worked);
    expect(view.nights.every((n, i, all) => i === 0 || all[i - 1]!.start > n.start)).toBe(true);
    const first = view.nights.at(-1)!;
    expect(first.position).toBe(1);
    expect(new Date(first.inAt!).toTimeString().slice(0, 5)).toBe("18:02");
    expect(first.tag).toBe("BUSY");
    expect(outBy(first)).toBe(20);
    expect(view.nights.some((n) => n.position >= 2)).toBe(true);
    const late = Math.ceil(worked / 3);
    expect(view.line).toBe(`Out on time ${worked - late} of ${worked} nights you marked · usually out 06:00 · ${late} of the ${late} late ones you called busy.`);
    expect(view.summary).toEqual({ worked, busy: late, tagged: view.nights.filter((n) => n.tag).length });
  });
});
