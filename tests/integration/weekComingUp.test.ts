import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "../../src/persistence/db";
import { archiveMission, createMission, createObligation, satisfyObligation } from "../../src/application/intentCommands";
import { deriveWeekComingUp, getWeekComingUp, getWeekTasks } from "../../src/application/weekAheadQueries";
import type { Obligation } from "../../src/domain/intent/types";

/**
 * GRAYSON-COMING-UP-001, Week Ahead's part: items inside their own lead time and due after the seven days shown, soonest
 * first. One due inside the week is on its day already, so the list leaves it out. Invented tasks only.
 */
beforeEach(async () => { await db.open(); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 11, 1, 17)); });
afterEach(() => { vi.useRealTimers(); db.close(); });

it("lists only items showing early that are due after this week, soonest first", async () => {
  await createObligation({ title: "Placeholder renewal", dueAt: "2026-12-20", leadDays: 30 });
  await createObligation({ title: "Placeholder gift", dueAt: "2026-12-10", leadDays: 14 });
  await createObligation({ title: "Inside the week", dueAt: "2026-12-05", leadDays: 7 });
  await createObligation({ title: "Not yet early", dueAt: "2026-12-25", leadDays: 7 });
  await createObligation({ title: "No lead time", dueAt: "2026-12-09" });
  await createObligation({ title: "Undated" });
  const list = await getWeekComingUp();
  expect(list.map((o) => o.title)).toEqual(["Placeholder gift", "Placeholder renewal"]);
  // The one due inside the week stays on its own day only.
  const week = await getWeekTasks();
  expect(week.find((d) => d.date === "2026-12-05")!.due.map((o) => o.title)).toEqual(["Inside the week"]);
});

it("the first day after the week opens the list; the seventh day shown doesn't", () => {
  const o = (id: string, dueAt: string): Obligation => ({ id, title: id, status: "OPEN", source: "USER", createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-01T00:00:00Z", dueAt, leadDays: 14 });
  const list = deriveWeekComingUp("2026-12-01", "2026-12-07", [o("seventh", "2026-12-07"), o("eighth", "2026-12-08"), o("fifteenth", "2026-12-15"), o("sixteenth", "2026-12-16")]);
  expect(list.map((x) => x.id)).toEqual(["eighth", "fifteenth"]);
});

it("leaves out finished items and items under an archived mission, as PLANS does", async () => {
  const mission = await createMission({ title: "Placeholder mission" });
  await createObligation({ title: "Under archived", dueAt: "2026-12-12", leadDays: 14, missionId: mission.id });
  const done = await createObligation({ title: "Done already", dueAt: "2026-12-12", leadDays: 14 });
  await satisfyObligation(done.id);
  await archiveMission(mission.id);
  expect(await getWeekComingUp()).toEqual([]);
});
