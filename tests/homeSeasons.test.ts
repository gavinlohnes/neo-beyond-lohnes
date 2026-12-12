import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addHomeItem, addHomeItems, getHomeView, HOME_PREFIX } from "../src/application/homeCommands";
import { comingSeason, nextSeasonDate, SEASON_JOBS, seasonInputs } from "../src/application/homeSeasons";
import { getMemories } from "../src/application/alfred/alfredMemory";
import { db } from "../src/persistence/db";

/** GRAYSON-SEASON-PACKS-001 (C3.5). Runs under TZ=UTC and TZ=America/Chicago. */
describe("season dates (pure)", () => {
  it("this year's start until it passes, then next year's; the list opens on the season coming up", () => {
    expect(nextSeasonDate("SPRING", "2026-12-12")).toBe("2027-04-01");
    expect(nextSeasonDate("FALL", "2026-12-12")).toBe("2027-10-01");
    expect(nextSeasonDate("FALL", "2026-10-01")).toBe("2026-10-01");
    expect(nextSeasonDate("FALL", "2026-10-02")).toBe("2027-10-01");
    expect(comingSeason("2026-12-12")).toBe("SPRING");
    expect(comingSeason("2026-04-01")).toBe("SPRING");
    expect(comingSeason("2026-04-02")).toBe("FALL");
    expect(comingSeason("2026-09-30")).toBe("FALL");
  });

  it("only ticked jobs, never one already listed, yearly from the chosen date, no HOME fact", () => {
    const fall = SEASON_JOBS.FALL;
    const ticked = new Set([fall[0]!.item, fall[3]!.item, "Not in the list"]);
    const open = new Set([`${HOME_PREFIX}${fall[3]!.item}`]);
    expect(seasonInputs("FALL", ticked, "2027-10-01", open)).toEqual([
      { item: fall[0]!.item, details: fall[0]!.details, keepFact: false, repeat: { every: 1, unit: "YEARS", firstDue: "2027-10-01" } },
    ]);
    expect(seasonInputs("SPRING", ticked, "2027-04-01", open)).toEqual([]);
  });

  it("job names are unique across both seasons and fit the 80-character name limit", () => {
    const names = [...SEASON_JOBS.SPRING, ...SEASON_JOBS.FALL].map((j) => j.item);
    expect(new Set(names).size).toBe(names.length);
    for (const n of names) expect(n.length).toBeLessThanOrEqual(80);
  });
});

describe("addHomeItems", () => {
  beforeEach(async () => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 11, 12, 10)); await db.open(); await db.transaction("rw", db.tables, async () => { for (const t of db.tables) await t.clear(); }); });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it("saves every ticked job as a yearly Home job with its words, and keeps no generic fact", async () => {
    await addHomeItem({ item: "Furnace filter", details: "16x25x1", repeat: { every: 3, unit: "MONTHS", firstDue: "2026-12-20" } });
    const inputs = seasonInputs("FALL", new Set(SEASON_JOBS.FALL.slice(0, 2).map((j) => j.item)), "2027-10-01", new Set());
    await addHomeItems(inputs);
    const view = await getHomeView(new Date(2026, 11, 12, 10));
    expect(view.due.map((d) => [d.reminder.title, d.reminder.dueAt])).toEqual([
      [`${HOME_PREFIX}Furnace filter`, "2026-12-20"],
      [`${HOME_PREFIX}${SEASON_JOBS.FALL[0]!.item}`, "2027-10-01"],
      [`${HOME_PREFIX}${SEASON_JOBS.FALL[1]!.item}`, "2027-10-01"],
    ]);
    expect(view.due[1]!.reminder.description).toBe(SEASON_JOBS.FALL[0]!.details);
    expect(view.due[1]!.reminder.recurrence?.rrule).toContain("FREQ=YEARLY");
    // Only the hand-typed job's details became something BEYOND knows about the house.
    expect((await getMemories()).filter((m) => m.topic === "HOME").map((m) => m.text)).toEqual(["Furnace filter: 16x25x1"]);
  });

  it("one bad job saves none of them; an empty list is refused", async () => {
    const good = seasonInputs("SPRING", new Set([SEASON_JOBS.SPRING[0]!.item]), "2027-04-01", new Set());
    await expect(addHomeItems([...good, { item: "AC check", keepFact: false, repeat: { every: 1, unit: "YEARS", firstDue: "2027-02-30" } }])).rejects.toThrow(/^INVALID_DATE/);
    await expect(addHomeItems([])).rejects.toThrow(/^NOTHING_TO_KEEP/);
    expect(await db.obligations.count()).toBe(0);
  });

  it("a failure on the third of three saves leaves no job and no event behind", async () => {
    const inputs = seasonInputs("FALL", new Set(SEASON_JOBS.FALL.slice(0, 3).map((j) => j.item)), "2027-10-01", new Set());
    const eventsBefore = await db.events.count();
    const add = db.obligations.add.bind(db.obligations);
    let calls = 0;
    vi.spyOn(db.obligations, "add").mockImplementation(((...args: Parameters<typeof add>) => (++calls === 3 ? Promise.reject(new Error("disk full")) : add(...args))) as typeof add);
    await expect(addHomeItems(inputs)).rejects.toThrow("disk full");
    expect(calls).toBe(3);
    expect(await db.obligations.count()).toBe(0);
    expect(await db.events.count()).toBe(eventsBefore);
  });

  it("a job with no fact and no repeat is refused instead of saving nothing", async () => {
    await expect(addHomeItem({ item: "Gutters", details: "words", keepFact: false })).rejects.toThrow(/^NOTHING_TO_KEEP/);
  });
});
