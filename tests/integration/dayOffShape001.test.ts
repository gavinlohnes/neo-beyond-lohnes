import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { addHomeItem } from "../../src/application/homeCommands";
import { createObligation, satisfyObligation } from "../../src/application/intentCommands";
import { hasObligationRequiringArbitration, hasObligationRequiringAttention } from "../../src/engine/obligationRelevance";
import { hasRecoveryContract, plannedContractTitles } from "../../src/application/recoveryContract";
import { getObligations } from "../../src/application/intentQueries";
import {
  DEFAULT_WAKING_MINUTES, SHAPE_MINUTES, deriveDayOffShape, describeOpenTime, getDayOffShape, keepDayOffShape, openMinutesOf,
  undoDayOffShape, type ShapeInput,
} from "../../src/application/dayOffShape";

/**
 * GRAYSON-DAY-OFF-SHAPE-001: Shape today? on a day off: rows from his own records, open time shown and never filled,
 * nothing written until KEEP THIS, which writes plannedAt-only plan items (a home job he has is planned, not copied),
 * and UNDO takes exactly that back. Invented names and dates.
 */
const NOW = new Date(2026, 11, 5, 10, 0); // a Saturday morning; the lived day began Fri 16:30
const BASE: ShapeInput = { firstDayOffAfterRun: false, lastEnergy: null, house: null, training: null, person: null, sleep: null };

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(NOW); });
afterEach(() => { vi.useRealTimers(); });

describe("DAY-OFF-SHAPE-001: the rows", () => {
  it("the first day off after a run carries the recovery contract and no workout row", () => {
    const shape = deriveDayOffShape({ ...BASE, firstDayOffAfterRun: true, training: { name: "Workout B" }, house: { id: "h", title: "Home: Gutters" } });
    expect(shape.rows.map((r) => r.title)).toEqual(["Sleep first", "Easy training or rest", "Keep the day light", "Gutters"]);
  });
  it("later days off: Easy day or rest only after a low-energy check-in", () => {
    expect(deriveDayOffShape({ ...BASE, lastEnergy: 2 }).rows.map((r) => r.key)).toEqual(["EASY"]);
    expect(deriveDayOffShape({ ...BASE, lastEnergy: 3 }).rows).toEqual([]);
    expect(deriveDayOffShape({ ...BASE, lastEnergy: null }).rows).toEqual([]);
  });
  it("the house thing, the next workout and, when he turned it on, a person, in that order", () => {
    const shape = deriveDayOffShape({ ...BASE, house: { id: "h", title: "Home: Furnace filter" }, training: { name: "Workout B" }, person: "Sam" });
    expect(shape.rows.map((r) => r.title)).toEqual(["Furnace filter", "Train: Workout B", "Time with Sam"]);
    expect(shape.rows[0]!.obligationId).toBe("h");
  });
  it("open time: his waking day off minus each row's estimate; 08:00 to 22:00 without a sleep reading", () => {
    const noSleep = deriveDayOffShape({ ...BASE, house: { id: "h", title: "Home: Gutters" }, training: { name: "Workout B" } });
    expect(noSleep.wakingMinutes).toBe(DEFAULT_WAKING_MINUTES);
    expect(noSleep.openMinutes).toBe(14 * 60 - SHAPE_MINUTES.HOUSE - SHAPE_MINUTES.TRAIN);
    const slept = deriveDayOffShape({ ...BASE, sleep: { start: 400, end: 880, basis: "" } }); // 8 hours asleep
    expect(slept.wakingMinutes).toBe(16 * 60);
    expect(slept.fromSleep).toBe(true);
    expect(openMinutesOf(noSleep.rows.slice(1), noSleep.wakingMinutes)).toBe(14 * 60 - SHAPE_MINUTES.TRAIN);
    expect(describeOpenTime(380)).toBe("About 6 hours open after this.");
    expect(describeOpenTime(60)).toBe("About 1 hour open after this.");
    expect(describeOpenTime(0)).toBe("Not much open time after this.");
  });
});

describe("DAY-OFF-SHAPE-001: from his records", () => {
  it("the house thing is the soonest home job that's due or inside its show-early time; one far off isn't offered", async () => {
    await addHomeItem({ item: "Gutters", repeat: { every: 6, unit: "MONTHS", firstDue: "2026-12-30" } });
    expect((await getDayOffShape(NOW, false, null)).rows).toEqual([]);
    await addHomeItem({ item: "Furnace filter", repeat: { every: 3, unit: "MONTHS", firstDue: "2026-12-12" }, leadDays: 7 });
    expect((await getDayOffShape(NOW, false, null)).rows.map((r) => r.title)).toEqual(["Furnace filter"]);
    await addHomeItem({ item: "Smoke alarms", repeat: { every: 6, unit: "MONTHS", firstDue: "2026-12-06" } });
    expect((await getDayOffShape(NOW, false, "Sam")).rows.map((r) => r.title)).toEqual(["Smoke alarms", "Time with Sam"]);
  });
});

describe("DAY-OFF-SHAPE-001: KEEP THIS and UNDO", () => {
  it("nothing is written before KEEP THIS; KEEP THIS writes plannedAt-only items and plans the home job he has; UNDO takes it back", async () => {
    const { reminder } = await addHomeItem({ item: "Furnace filter", repeat: { every: 3, unit: "MONTHS", firstDue: "2026-12-06" } });
    const before = (await getObligations()).length;
    const shape = await getDayOffShape(NOW, true, "Sam");
    expect((await getObligations()).length).toBe(before);
    const kept = await keepDayOffShape(shape.rows, NOW);
    expect(kept.date).toBe("2026-12-05");
    const all = await getObligations();
    expect(all.length).toBe(before + 4); // the three contract items and Time with Sam; the home job isn't copied
    for (const title of ["Sleep first", "Easy training or rest", "Keep the day light", "Time with Sam"]) {
      const item = all.find((o) => o.title === title)!;
      expect(item.plannedAt).toBe("2026-12-05");
      expect(item.dueAt).toBeUndefined();
    }
    expect(all.find((o) => o.id === reminder!.id)!.plannedAt).toBe("2026-12-05");
    await undoDayOffShape(kept);
    const after = await getObligations();
    for (const id of kept.created) expect(after.find((o) => o.id === id)!.status).toBe("RELEASED");
    expect(after.find((o) => o.id === reminder!.id)!.plannedAt).toBeUndefined();
  });
  it("UNDO puts back a home job's own earlier plan", async () => {
    const { reminder } = await addHomeItem({ item: "Gutters", repeat: { every: 6, unit: "MONTHS", firstDue: "2026-12-06" } });
    const { modifyObligation } = await import("../../src/application/intentCommands");
    await modifyObligation(reminder!.id, { plannedAt: "2026-12-04" });
    const kept = await keepDayOffShape((await getDayOffShape(NOW, false, null)).rows, NOW);
    await undoDayOffShape(kept);
    expect((await db.obligations.get(reminder!.id))!.plannedAt).toBe("2026-12-04");
  });
  it("after KEEP THIS the recovery contract counts as planned; after UNDO it's offered again (review note #1078)", async () => {
    const kept = await keepDayOffShape((await getDayOffShape(NOW, true, null)).rows, NOW);
    expect(await hasRecoveryContract(NOW)).toBe(true);
    expect(await plannedContractTitles(NOW)).toEqual(["Sleep first", "Easy training or rest", "Keep the day light"]);
    await undoDayOffShape(kept);
    expect(await hasRecoveryContract(NOW)).toBe(false);
    expect(await plannedContractTitles(NOW)).toEqual([]); // the orientation reads the same rule
    // A contract item he let go himself still counts, as before.
    const own = await createObligation({ title: "Sleep first", plannedAt: "2026-12-05" });
    const { releaseObligation } = await import("../../src/application/intentCommands");
    await releaseObligation(own.id, "Not today");
    expect(await hasRecoveryContract(NOW)).toBe(true);
  });

  it("UNDO leaves an item he already ticked done, and still puts the rest back (review note #1078)", async () => {
    const { reminder } = await addHomeItem({ item: "Furnace filter", repeat: { every: 3, unit: "MONTHS", firstDue: "2026-12-06" } });
    const kept = await keepDayOffShape((await getDayOffShape(NOW, false, "Sam")).rows, NOW);
    await satisfyObligation(kept.created[0]!);
    await undoDayOffShape(kept);
    expect((await db.obligations.get(kept.created[0]!))!.status).toBe("SATISFIED");
    expect((await db.obligations.get(reminder!.id))!.plannedAt).toBeUndefined();
  });

  it("kept plan items are plannedAt only: no due date, so the Engine's arbitration doesn't change; they read like any plan item", async () => {
    const before = await getObligations();
    const today = "2026-12-05";
    const wasArbitration = hasObligationRequiringArbitration(before, today);
    await keepDayOffShape((await getDayOffShape(NOW, true, "Sam")).rows, NOW);
    const after = await getObligations();
    expect(after.length).toBeGreaterThan(before.length);
    expect(hasObligationRequiringArbitration(after, today)).toBe(wasArbitration);
    // The same as a plan item he adds himself in PLANS (the recovery contract has always written these).
    const own = await createObligation({ title: "My own plan item", plannedAt: today });
    expect(hasObligationRequiringAttention([own], today)).toBe(hasObligationRequiringAttention(after.filter((o) => o.title === "Time with Sam"), today));
  });

  it("a task with the same title isn't touched: only what KEEP THIS made is let go", async () => {
    const mine = await createObligation({ title: "Time with Sam", plannedAt: "2026-12-05" });
    const kept = await keepDayOffShape((await getDayOffShape(NOW, false, "Sam")).rows, NOW);
    await undoDayOffShape(kept);
    expect((await db.obligations.get(mine.id))!.status).toBe("OPEN");
  });
});
