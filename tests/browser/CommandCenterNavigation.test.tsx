import { commandResult } from "./helpers/command";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { App } from "../../src/app/App";
import { startDay, updateSchedulePattern } from "../../src/application/commands";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { getActiveDay } from "../../src/application/queries";
import { setModePin } from "../../src/application/modePinQueries";
import { db } from "../../src/persistence/db";
import { openCaptureFromLog, searchCommand } from "./helpers/todayTools";
import axe from "axe-core";
import { MoreScreen } from "../../src/ui/screens/more/MoreScreen";
import { openLogTarget } from "./helpers/logSheet";

/**
 * COMMAND-CENTER-001 slice 4 — the emblem goes to TODAY's root; re-tapping an
 * active tab returns to its root; back keeps position, focus, query and drafts.
 */
type Screen = Awaited<ReturnType<typeof render>>;
beforeEach(async () => {
  localStorage.removeItem("beyond.more.favorites.v1");
  localStorage.removeItem("beyond.more.recents.v1");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 14, 17));
  await page.viewport(360, 800);
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
  await startDay();
});
afterEach(() => { cleanup(); vi.useRealTimers(); window.scrollTo(0, 0); });

const current = () => document.querySelector('.shell-nav [aria-current="page"]')?.textContent ?? "";
const emblem = (screen: Screen, tab: string) => screen.getByRole("button", { name: "BEYOND emblem: go to TODAY" }).elements()
  .find((element) => element.closest(`#workspace-${tab === "YOU" ? "BODY" : tab === "DIRECTORY" ? "COMMAND" : tab}`) && element.getClientRects().length) as HTMLElement;

describe("direct shortcut suit", () => {
  it.each(["workout", "water"])("applies the stored pin before TODAY mounts for %s", async (shortcut) => {
    const day = await getActiveDay();
    setModePin(day!.id, "SCHEDULED_SHIFT");
    window.history.replaceState(null, "", `${window.location.pathname}?go=${shortcut}`);
    const screen = await render(<App />);
    await expect.poll(current).toContain(shortcut === "workout" ? "TRAIN" : "TODAY");
    if (shortcut === "workout") expect(document.getElementById("workspace-TODAY")).toBeNull();
    else await screen.getByRole("dialog").getByRole("button", { name: "CLOSE", exact: true }).click();
    await expect.poll(() => document.documentElement.dataset.suitMode).toBe("SCHEDULED_SHIFT");
    expect(getComputedStyle(document.documentElement).getPropertyValue("--red").trim()).toBe("#9f1117");
    await screen.getByRole("button", { name: "TODAY", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: /Mode ON SHIFT, pinned/ })).toBeVisible();
    expect(document.documentElement.dataset.suitMode).toBe("SCHEDULED_SHIFT");
  });
});

describe("emblem", () => {
  it("goes to TODAY's root from every tab, at the top with its heading focused", async () => {
    const screen = await render(<App />);
    for (const tab of ["TRAIN", "FUEL", "YOU", "TODAY"]) {
      await screen.getByRole("button", { name: tab, exact: true }).click();
      await expect.poll(current).toContain(tab);
      await expect.poll(() => !!emblem(screen, tab)).toBe(true);
      window.scrollTo(0, 400);
      emblem(screen, tab).click();
      await expect.poll(current).toContain("TODAY");
      await expect.poll(() => window.scrollY).toBe(0);
      await expect.poll(() => document.activeElement?.textContent).toBe("BEYOND // TODAY");
    }
    // A 44px target that doesn't grow the header.
    const box = emblem(screen, "TODAY").getBoundingClientRect();
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    // POLISH-002: the prototype's one-row header (52 px row + padding), never a second row.
    expect(emblem(screen, "TODAY").closest(".field-header")!.getBoundingClientRect().height).toBeLessThan(70);
    expect(await db.events.where("type").equals("WATER_LOGGED").count()).toBe(0);
  });
});

describe("re-tap, back and retention", () => {
  it("makes the library learnable with browse icons, favorites and recent destinations", async () => {
    const screen = await render(<App />);
    await screen.getByRole("button", { name: "YOU", exact: true }).click();
    await commandResult(screen, "PLAN TODAY");
    await screen.getByRole("button", { name: "Add PLAN TODAY to favorites", exact: true }).click();
    await screen.getByRole("button", { name: "PLAN TODAY Your chosen tasks and recorded deadlines", exact: true }).first().click();
    await screen.getByRole("button", { name: "BACK TO YOU", exact: true }).click();
    await expect.element(screen.getByRole("heading", { name: "FAVORITES", exact: true })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Open favorite PLAN TODAY", exact: true })).toBeVisible();
    expect(document.querySelectorAll(".command-result svg").length).toBeGreaterThan(0);

    await searchCommand(screen, "history");
    await screen.getByRole("button", { name: /^Go: RECORD HISTORY Every record/ }).click();
    await screen.getByRole("button", { name: "BACK TO YOU", exact: true }).click();
    // BACK goes to the search he used (YOU Layout A, spec item 12); YOU's tab goes to its index.
    await expect.element(screen.getByRole("heading", { name: "YOU // SEARCH", exact: true })).toBeVisible();
    await screen.getByRole("button", { name: "YOU", exact: true }).click();
    await expect.element(screen.getByRole("heading", { name: "RECENT", exact: true })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Open recent RECORD HISTORY", exact: true })).toBeVisible();
    expect((await axe.run(document.querySelector("#workspace-COMMAND")!)).violations).toEqual([]);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(document.documentElement.clientWidth);
  });

  it("keeps all favorites and recent places through a real remount", async () => {
    // GRAYSON-TRAIN-HOME-001: "ROUTINES" was pinned under its old name; it shows as SHIFT ROUTINES.
    const stored = ["PLAN TODAY", "ROUTINES", "HABITS", "DAILY NOTE", "COLLECTIONS", "HIGHLIGHTS"];
    const favorites = ["PLAN TODAY", "SHIFT ROUTINES", "HABITS", "DAILY NOTE", "COLLECTIONS", "HIGHLIGHTS"];
    localStorage.setItem("beyond.more.favorites.v1", JSON.stringify(stored));
    localStorage.setItem("beyond.more.recents.v1", JSON.stringify(["HISTORY"]));
    const first = await render(<App />);
    await first.getByRole("button", { name: "YOU", exact: true }).click();
    for (const label of favorites) await expect.element(first.getByRole("button", { name: `Open favorite ${label}`, exact: true })).toBeVisible();
    await expect.element(first.getByRole("button", { name: "Open recent RECORD HISTORY", exact: true })).toBeVisible();
    await first.unmount();

    const resumed = await render(<App />);
    await resumed.getByRole("button", { name: "YOU", exact: true }).click();
    for (const label of favorites) await expect.element(resumed.getByRole("button", { name: `Open favorite ${label}`, exact: true })).toBeVisible();
    await expect.element(resumed.getByRole("button", { name: "Open recent RECORD HISTORY", exact: true })).toBeVisible();
  });

  it("does not claim a recent destination when shell navigation refuses it", async () => {
    const screen = await render(<MoreScreen onOpenDestination={() => false} />);
    await screen.getByRole("searchbox", { name: "Find a screen or action" }).fill("train");
    await screen.getByRole("button", { name: "TRAIN Workouts, your programme, recovery and records", exact: true }).click();
    expect(JSON.parse(localStorage.getItem("beyond.more.recents.v1") ?? "[]")).not.toContain("TRAIN");
  });

  it("re-tapping COMMAND inside a destination returns to its index with the query kept", async () => {
    const screen = await render(<App />);
    await searchCommand(screen, "history");
    await screen.getByRole("button", { name: /^Go: RECORD HISTORY Every record/ }).click();
    await expect.element(screen.getByRole("heading", { name: "YOU // RECORD HISTORY" })).toBeVisible();
    await screen.getByRole("button", { name: "YOU", exact: true }).click();
    await expect.element(screen.getByRole("heading", { name: "YOU", exact: true })).toBeVisible();
    // YOU Layout A (spec item 12): the words wait in the header's search, the one search.
    await screen.getByRole("button", { name: "Search everything", exact: true }).click();
    await expect.element(screen.getByRole("textbox", { name: "Search everything" })).toHaveValue("history");
  });

  it("keeps a Capture draft and COMMAND's query across the emblem, tabs and back", async () => {
    const screen = await render(<App />);
    await openCaptureFromLog(screen);
    await screen.getByRole("textbox", { name: "Capture a thought", exact: true }).fill("Half a thought");
    await screen.getByRole("dialog").getByRole("button", { name: "CLOSE", exact: true }).click();
    await searchCommand(screen, "schedule");
    await screen.getByRole("button", { name: /^Go: WORK SCHEDULE / }).click();
    await expect.element(screen.getByRole("heading", { name: "YOU // WORK SCHEDULE" })).toBeVisible();
    emblem(screen, "DIRECTORY").click();
    await expect.poll(current).toContain("TODAY");
    await openCaptureFromLog(screen);
    await expect.element(screen.getByRole("textbox", { name: "Capture a thought", exact: true })).toHaveValue("Half a thought");
    await screen.getByRole("dialog").getByRole("button", { name: "CLOSE", exact: true }).click();
    await screen.getByRole("button", { name: "YOU", exact: true }).click();
    await expect.element(screen.getByRole("heading", { name: "YOU", exact: true })).toBeVisible();
    await screen.getByRole("button", { name: "Search everything", exact: true }).click();
    await expect.element(screen.getByRole("textbox", { name: "Search everything" })).toHaveValue("schedule");
    await screen.getByRole("button", { name: /^Go: WORK SCHEDULE / }).click();
    await expect.element(screen.getByRole("heading", { name: "YOU // WORK SCHEDULE" })).toBeVisible();
    await screen.getByRole("button", { name: "BACK TO YOU" }).click();
    await expect.poll(() => document.activeElement?.textContent ?? "").toContain("WORK SCHEDULE");
    expect(await db.captureItems.count()).toBe(0);
  });

  it("keeps an unsaved settings draft through COMMAND search", async () => {
    const screen = await render(<App />);
    await screen.getByRole("button", { name: "YOU", exact: true }).click();
    await (await commandResult(screen, "TARGETS")).click();
    await screen.getByRole("spinbutton", { name: "Calorie target (kcal/day)" }).fill("1875");
    await searchCommand(screen, "history");
    await screen.getByRole("button", { name: "YOU", exact: true }).click();
    await expect.element(screen.getByRole("spinbutton", { name: "Calorie target (kcal/day)" })).toHaveValue(1875);
  });

  it("returns to TODAY's place and focus after a LOG trip to BODY", async () => {
    const screen = await render(<App />);
    await openLogTarget(screen, "WATER");
    await expect.element(screen.getByRole("dialog", { name: "WATER", exact: true })).toBeVisible();
    await expect.poll(current).toContain("TODAY");
    await screen.getByRole("dialog").getByRole("button", { name: "CLOSE", exact: true }).click();
    await expect.poll(current).toContain("TODAY");
    await expect.poll(() => document.activeElement?.getAttribute("aria-label")).toBe("Open LOG");
  });
});
