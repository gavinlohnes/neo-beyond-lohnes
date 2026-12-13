import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { logBodyweight, logWater, startDay } from "../../src/application/commands";
import { saveQuitHabit } from "../../src/application/quitCommands";
import { db } from "../../src/persistence/db";

/**
 * NUMBERS-CLEANUP-001 (Gavin, 2026-11-14): the cave's NUMBERS tab keeps its copy of today's numbers and the weight
 * card, folded into one closed "Today's readings" disclosure, since the dashboard above now leads. Every tile, way
 * in and LOG WEIGHT is one tap away. Also the dashboard's Lifestyle links, clicked (review of #512).
 */
beforeEach(async () => { await page.viewport(360, 800); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 18, 20)); try { localStorage.clear(); } catch { /* ignore */ } });
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

const openData = async (screen: Awaited<ReturnType<typeof render>>) => {
  await screen.getByRole("navigation").getByRole("button", { name: "YOU", exact: true }).click();
  await expect.element(screen.getByRole("region", { name: "Your numbers" })).toBeVisible();
};

it("folds NUMBERS' copy of today's numbers and weight into a closed disclosure that keeps every control", async () => {
  const day = await startDay(); await logWater(day.id, 12); await logBodyweight(day.id, 204.6);
  const before = await db.events.count();
  const screen = await render(<App />);
  await openData(screen);
  const summary = [...document.querySelectorAll("summary")].find((s) => s.textContent === "Today's readings")!;
  expect((summary.parentElement as HTMLDetailsElement).open).toBe(false);
  // Closed: the cave's copies aren't on screen; History still is.
  expect(screen.getByRole("button", { name: "water history", exact: true }).elements().every((e) => (e as HTMLElement).offsetParent === null)).toBe(true);
  await expect.element(screen.getByRole("region", { name: /^ON RECORD/ })).toBeVisible();
  await summary.click();
  // Open: the same tiles and ways in. YOU Layout A (2026-12-13): weight's way in and its one log button now lead the
  // page in the weight card, so the disclosure holds tonight's totals only.
  await expect.element(screen.getByRole("button", { name: "water history", exact: true })).toBeVisible();
  const weight = screen.getByRole("article", { name: /^WEIGHT/ });
  await expect.element(weight.getByRole("button", { name: "Trend", exact: true })).toBeVisible();
  await expect.element(weight.getByRole("button", { name: "LOG WEIGH-IN", exact: true })).toBeVisible();
  expect((await axe.run(document.body, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
  await screen.getByRole("button", { name: "water history", exact: true }).click();
  await expect.element(screen.getByRole("button", { name: "BACK TO YOU", exact: true })).toBeVisible();
  expect(await db.events.count()).toBe(before);
});

it("Lifestyle: HABITS opens YOUR LIFE and QUIT TRACKER opens the quit tracker in LOG, writing nothing", async () => {
  await startDay(); await saveQuitHabit({ name: "Alcohol" });
  const before = await db.events.count();
  const screen = await render(<App />);
  await openData(screen);
  await screen.getByRole("button", { name: "Quit tracker", exact: true }).click();
  const sheet = screen.getByRole("dialog");
  await expect.element(sheet).toBeVisible();
  await expect.element(sheet.getByText("URGE", { exact: true }).first()).toBeVisible();
  await sheet.getByRole("button", { name: "CLOSE", exact: true }).click();
  await screen.getByRole("button", { name: "Habits", exact: true }).click();
  await expect.poll(() => document.querySelector("#workspace-COMMAND")?.hasAttribute("hidden")).toBe(false);
  await expect.poll(() => document.querySelector("#workspace-COMMAND")?.textContent ?? "").toMatch(/LIFE/);
  expect(await db.events.count()).toBe(before);
});

it("review of #513: a failed read shows its alert and retry with Today's readings still closed", async () => {
  await startDay();
  const read = vi.spyOn(db.savedMeals, "toArray").mockRejectedValue(new Error("Read failed"));
  const screen = await render(<App />);
  await openData(screen);
  const summary = [...document.querySelectorAll("summary")].find((s) => s.textContent === "Today's readings")!;
  expect((summary.parentElement as HTMLDetailsElement).open).toBe(false);
  const alert = screen.getByRole("alert").filter({ hasText: "Could not refresh DATA." });
  await expect.element(alert).toBeVisible();
  await expect.element(alert.getByRole("button", { name: "RETRY READINGS" })).toBeVisible();
  read.mockRestore();
  await alert.getByRole("button", { name: "RETRY READINGS" }).click();
  await expect.poll(() => screen.getByText("Could not refresh DATA.").elements().length).toBe(0);
});

