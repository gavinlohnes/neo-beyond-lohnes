import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BeyondDay, DomainEvent, Recommendation, WorkoutSession } from "../../src/domain/common/types";
import { YOUR_NUMBER_DEFAULTS, type YourNumbersStore } from "../../src/domain/yourNumbers";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import {
  findTeachOffers, getTeachOffers, neverTeachOffer, askAgainTeachOffer, notNowTeachOffer, setTeachDefaultsOn, takeTeachOffer, type TeachInput,
} from "../../src/application/teachDefaults";
import { getYourNumbersView, readYourNumbers, readYourNumbersSnapshot, setYourNumber, yourNumberAt } from "../../src/application/yourNumbers";
import { DEFAULT_TEACH_DEFAULTS, parseTeachDefaults, readTeachDefaults, TEACH_DEFAULTS_KEY } from "../../src/persistence/teachDefaultsSettings";
import { parseYourNumbersStore } from "../../src/persistence/yourNumbersValidation";
import { TRAVELLING_SETTINGS } from "../../src/persistence/settingsTransfer";
import { db } from "../../src/persistence/db";
import { logWater, retimeLog, startDay, updateSchedulePattern, endDay } from "../../src/application/commands";

/**
 * GRAYSON-TEACH-DEFAULTS-001 part 1: three of the same fix, one offer, changed only on his tap. Invented data. Week A
 * of the default rotation (anchor Aug 17) works Mon, Tue, Fri, Sat and Sun, 18:00 to 06:00: Mon Oct 26 2026 is a work
 * night whose shift ends Tue 06:00, so AFTER SHIFT (60 min) is 07:00.
 */
const at = (d: number, h: number, m = 0) => new Date(2026, 9, d, h, m).toISOString();
const NOW = new Date(2026, 10, 3, 12);
const WORK_NIGHTS = [26, 27, 30, 31];
const day = (d: number, work: BeyondDay["workContext"] = "WORK"): BeyondDay => ({ id: `day-${d}`, startedAt: at(d, 16, 30), timezoneId: "America/Chicago", workContext: work, status: "ENDED", createdAt: at(d, 16, 30), updatedAt: at(d, 16, 30) });
let n = 0;
const event = (type: string, dayId: string, occurredAt: string, payload: unknown, recordedAt = occurredAt): DomainEvent =>
  ({ id: `e${++n}`, type, beyondDayId: dayId, occurredAt, recordedAt, payload, source: "USER" } as unknown as DomainEvent);
/** A water log at AFTER SHIFT on that night, moved to `minutes` after the shift end on the next day at noon. */
function moved(d: number, minutes: number, afterMinutes = 60, movedOn = d + 1): DomainEvent[] {
  const end = new Date(2026, 9, d + 1, 6).getTime();
  const root = event("WATER_LOGGED", `day-${d}`, new Date(end + afterMinutes * 60_000).toISOString(), { oz: 16 }, at(d + 1, 7, 5));
  return [root, event("LOG_RETIMED", `day-${d}`, at(movedOn, 12), { rootEventId: root.id, loggedType: "WATER_LOGGED", occurredAt: new Date(end + minutes * 60_000).toISOString() })];
}
const base = (over: Partial<TeachInput> = {}): TeachInput => ({
  now: NOW, values: { ...YOUR_NUMBER_DEFAULTS }, numbersStore: { values: {}, changes: [] }, settings: parseTeachDefaults(null),
  pattern: { ...DEFAULT_SCHEDULE_PATTERN, updatedAt: "2026-10-01T00:00:00.000Z" }, days: [...WORK_NIGHTS.map((d) => day(d)), day(28, "OFF")], events: [], recommendations: [], sessions: [],
  restMemory: {}, exerciseNames: {}, ...over,
});

const rec = (d: number, shortSleep: boolean, capacity = "GREEN"): Recommendation => ({
  id: `r${d}`, beyondDayId: `day-${d}`, issuedAt: at(d, 17), kind: "EXECUTE", priority: 1, title: "", rationale: "", suggestedCommand: null, statusAtIssue: "ACTION", seq: d,
  trace: { engineVersion: "t", evaluatedAt: at(d, 17), inputs: [{ key: "shortSleepStreak", value: shortSleep }], derived: [{ key: "capacity", value: capacity }], matchedRules: [], selectedRecommendation: "EXECUTE", selectionReason: "" },
} as unknown as Recommendation);
const workout = (d: number, type = "STANDARD"): WorkoutSession => ({ id: `w${d}`, schemaVersion: 1, beyondDayId: `day-${d}`, templateId: "A", sessionType: type, status: "COMPLETED", startedAt: at(d, 19), endedAt: at(d, 20) });

describe("AFTER SHIFT moved three times", () => {
  it("offers the median, rounded to 15, on exactly three different lived days, not two", () => {
    const two = base({ events: [...moved(26, 90), ...moved(27, 95)] });
    expect(findTeachOffers(two)).toEqual([]);
    const three = base({ events: [...moved(26, 90), ...moved(27, 95), ...moved(30, 80)] });
    const [offer] = findTeachOffers(three);
    expect(offer).toMatchObject({ kind: "AFTER_SHIFT", numberId: "afterShiftLogMinutes", from: 60, to: 90 });
    expect(offer!.fixes.map((f) => f.dayLabel)).toEqual(["Oct 26", "Oct 27", "Oct 30"]);
    expect(offer!.sentence).toBe("You moved AFTER SHIFT later on Oct 26, Oct 27 and Oct 30, to about 1 h 30 min after your shift. Change AFTER SHIFT from 1 h to 1 h 30 min?");
  });

  it("counts two moves on one lived day once, ignores a log that wasn't placed by AFTER SHIFT, and keeps inside the range", () => {
    const sameDay = base({ events: [...moved(26, 90), ...moved(26, 100), ...moved(27, 95)] });
    expect(findTeachOffers(sameDay)).toEqual([]);
    const notAfter = moved(30, 80); (notAfter[0] as { occurredAt: string }).occurredAt = at(31, 6, 30);
    expect(findTeachOffers(base({ events: [...moved(26, 90), ...moved(27, 95), ...notAfter] }))).toEqual([]);
    const far = findTeachOffers(base({ events: [...moved(26, 400), ...moved(27, 420), ...moved(30, 500)] }))[0]!;
    expect(far.to).toBe(180);
  });

  it("matches the number in force when he logged, and drops fixes older than 30 days", () => {
    // He had AFTER SHIFT at 45 until Oct 28; logs before that were placed at +45.
    const store: YourNumbersStore = { values: {}, changes: [{ id: "afterShiftLogMinutes", from: 45, to: 60, at: at(28, 12) }] };
    expect(yourNumberAt("afterShiftLogMinutes", at(27, 7), store)).toBe(45);
    const events = [...moved(26, 90, 45), ...moved(27, 90, 45), ...moved(30, 90)];
    expect(findTeachOffers(base({ numbersStore: store, events }))[0]!.to).toBe(90);
    expect(findTeachOffers(base({ events }))).toEqual([]); // at +60 the first two don't match
    expect(findTeachOffers(base({ now: new Date(2026, 10, 27, 12), events: [...moved(26, 90), ...moved(27, 95), ...moved(30, 80)] }))).toEqual([]);
  });
});

describe("the full workout after TRAIN offered the shorter one", () => {
  it("offers one more night after three, never on YELLOW, a REDUCED workout, or at the top of the range", () => {
    const three = base({ recommendations: [rec(26, true), rec(27, true), rec(30, true)], sessions: [workout(26), workout(27), workout(30)] });
    expect(findTeachOffers(three)[0]).toMatchObject({ kind: "FULL_WORKOUT", numberId: "shortSleepNights", from: 2, to: 3 });
    expect(findTeachOffers(three)[0]!.sentence).toBe("You did the full workout after TRAIN offered the shorter one for short sleep on Oct 26, Oct 27 and Oct 30. Change short nights in a row from 2 nights to 3 nights?");
    expect(findTeachOffers(base({ recommendations: [rec(26, true), rec(27, true, "YELLOW"), rec(30, true)], sessions: [workout(26), workout(27), workout(30)] }))).toEqual([]);
    expect(findTeachOffers(base({ recommendations: [rec(26, true), rec(27, true), rec(30, true)], sessions: [workout(26), workout(27, "REDUCED"), workout(30)] }))).toEqual([]);
    expect(findTeachOffers({ ...three, values: { ...YOUR_NUMBER_DEFAULTS, shortSleepNights: 4 } })).toEqual([]);
  });
});

describe("rest settled away from the starting rest", () => {
  it("offers their median when three or more sit 30 s or more away on the same side", () => {
    const names = { a: "Bench press", b: "Squat", c: "Row", d: "Curl" };
    const offer = findTeachOffers(base({ restMemory: { a: 120, b: 150, c: 120, d: 95 }, exerciseNames: names }))[0]!;
    expect(offer).toMatchObject({ kind: "REST", from: 90, to: 120 });
    expect(offer.sentence).toBe("Your rest settled longer on Bench press, Squat and Row, at about 120 s. Change the starting rest from 90 s to 120 s?");
    expect(findTeachOffers(base({ restMemory: { a: 120, b: 150, c: 45 }, exerciseNames: names }))).toEqual([]);
    expect(findTeachOffers(base({ restMemory: { x: 120, y: 150, z: 120 } }))[0]!.sentence).toMatch(/^Your rest settled longer on 3 exercises, at about 120 s\./);
    expect(findTeachOffers(base({ restMemory: { a: 120, b: 150, c: 120, d: 130, x: 125 }, exerciseNames: names }))[0]!.sentence).toMatch(/^Your rest settled longer on Bench press, Squat, Row and 2 more,/);
    expect(findTeachOffers(base({ restMemory: { a: 120, b: 150 }, exerciseNames: names }))).toEqual([]);
  });
});

describe("his choices", () => {
  beforeEach(() => { localStorage.clear(); });
  const ready = () => base({ events: [...moved(26, 90), ...moved(27, 95), ...moved(30, 80)] });
  it("CHANGE TO writes one change marked Delta suggested, and UNDO restores it exactly", () => {
    const offer = findTeachOffers(ready())[0]!;
    const undo = takeTeachOffer(offer, NOW)!;
    expect(readYourNumbers().afterShiftLogMinutes).toBe(90);
    const view = getYourNumbersView();
    expect(view.lastChange.afterShiftLogMinutes).toMatchObject({ from: 60, to: 90, source: "DELTA" });
    expect(parseYourNumbersStore(JSON.parse(localStorage.getItem("beyond.yourNumbers.v1")!)).changes).toHaveLength(1);
    expect(undo()).toBe(true);
    expect(readYourNumbers().afterShiftLogMinutes).toBe(60);
    expect(localStorage.getItem("beyond.yourNumbers.v1")).toBeNull();
    // A number he changed since the card was read is never overwritten.
    setYourNumber("afterShiftLogMinutes", 75);
    expect(takeTeachOffer(offer, NOW)).toBeNull();
    expect(readYourNumbers().afterShiftLogMinutes).toBe(75);
  });

  it("after CHANGE TO, the same fixes make no second offer, for each kind; UNDO brings the offer back", () => {
    const live = (over: Partial<TeachInput>) => base({ ...over, values: readYourNumbers(), numbersStore: readYourNumbersSnapshot(), settings: readTeachDefaults() });
    // AFTER SHIFT
    const shift = { events: [...moved(26, 90), ...moved(27, 95), ...moved(30, 80)] };
    expect(takeTeachOffer(findTeachOffers(live(shift))[0]!, NOW)).not.toBeNull();
    expect(findTeachOffers(live(shift))).toEqual([]);
    // Full workout: the 2-night days were judged with 2, so they say nothing about 3.
    const workouts = { recommendations: [rec(26, true), rec(27, true), rec(30, true)], sessions: [workout(26), workout(27), workout(30)] };
    const undo = takeTeachOffer(findTeachOffers(live(workouts))[0]!, NOW)!;
    expect(readYourNumbers().shortSleepNights).toBe(3);
    expect(findTeachOffers(live(workouts))).toEqual([]);
    expect(undo()).toBe(true);
    expect(findTeachOffers(live(workouts))[0]).toMatchObject({ kind: "FULL_WORKOUT", from: 2, to: 3 });
    // Rest: the rests he had settled against 90 s never flip it back the other way.
    const memory = { a: 150, b: 150, c: 150, d: 105, e: 105, f: 105 };
    localStorage.setItem("beyond:restSecondsByExercise", JSON.stringify(memory));
    const rest = { restMemory: memory };
    expect(findTeachOffers(live(rest))[0]).toMatchObject({ kind: "REST", from: 90, to: 150 });
    expect(takeTeachOffer(findTeachOffers(live(rest))[0]!, NOW)).not.toBeNull();
    expect(findTeachOffers(live(rest))).toEqual([]);
  });

  it("NOT NOW waits for three new fixes; DON'T ASK holds until ASK AGAIN; the switch turns it all off; it travels in the backup", () => {
    const offer = findTeachOffers(ready())[0]!;
    notNowTeachOffer(offer);
    const settings = () => readTeachDefaults();
    expect(findTeachOffers({ ...ready(), settings: settings() })).toEqual([]);
    // Fixes on or before the one NOT NOW saw don't count again; three newer ones on three lived days do.
    const newer = { ...ready(), now: new Date(2026, 10, 6, 12), days: [...ready().days, day(32), day(35)] };
    const two = [...newer.events, ...moved(31, 90), ...moved(32, 90)];
    expect(findTeachOffers({ ...newer, events: two, settings: settings() })).toEqual([]);
    const three = [...two, ...moved(35, 90)];
    expect(findTeachOffers({ ...newer, events: three, settings: settings() }).map((o) => o.fixes.map((f) => f.dayLabel))).toEqual([["Oct 31", "Nov 1", "Nov 4"]]);
    neverTeachOffer("afterShiftLogMinutes");
    expect(findTeachOffers({ ...ready(), settings: settings() })).toEqual([]);
    expect(JSON.parse(localStorage.getItem(TEACH_DEFAULTS_KEY)!).never).toEqual(["afterShiftLogMinutes"]);
    expect(TRAVELLING_SETTINGS[TEACH_DEFAULTS_KEY]).toBe("Delta suggests your numbers");
    askAgainTeachOffer("afterShiftLogMinutes");
    setTeachDefaultsOn(false);
    expect(findTeachOffers({ ...ready(), settings: settings() })).toEqual([]);
    setTeachDefaultsOn(true);
    expect(parseTeachDefaults({ on: "yes", never: ["nope", "shortSleepNights"], notNow: { x: 1 } })).toEqual({ ...DEFAULT_TEACH_DEFAULTS, never: ["shortSleepNights"] });
  });

  it("NOT NOW on rest skips the exercises it counted", () => {
    const input = base({ restMemory: { a: 120, b: 150, c: 120 } });
    notNowTeachOffer(findTeachOffers(input)[0]!);
    expect(findTeachOffers({ ...input, settings: readTeachDefaults() })).toEqual([]);
    expect(findTeachOffers({ ...input, restMemory: { a: 120, b: 150, c: 120, d: 130, e: 135, f: 125 }, settings: readTeachDefaults() })[0]!.to).toBe(135);
  });
});

describe("through the real records", () => {
  beforeEach(async () => { await db.open(); localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] }); });
  afterEach(async () => { vi.useRealTimers(); await db.delete(); });
  it("three AFTER SHIFT water logs moved to 90 minutes make one offer; nothing changes without his tap", async () => {
    vi.setSystemTime(new Date(at(26, 16, 30)));
    const { id: _i, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
    await updateSchedulePattern(schedule);
    for (const d of [26, 27, 30]) {
      vi.setSystemTime(new Date(at(d, 16, 35)));
      const started = await startDay();
      vi.setSystemTime(new Date(at(d + 1, 9)));
      const id = await logWater(started.id, 16, at(d + 1, 7));
      await retimeLog(started.id, id, at(d + 1, 7, 30));
      await endDay(started.id);
    }
    vi.setSystemTime(new Date(at(31, 10)));
    const offers = await getTeachOffers(new Date(at(31, 10)));
    expect(offers.map((o) => [o.numberId, o.from, o.to])).toEqual([["afterShiftLogMinutes", 60, 90]]);
    expect(readYourNumbers().afterShiftLogMinutes).toBe(60);
  });
});
