/**
 * YOU Layout A (Gavin, 2026-12-13, spec item 12): one search on YOU, the header's. The "Find a screen or action" box
 * is gone from YOU; the header search finds what it found (screens, saved meals) and BACK from a screen opened there
 * returns to the search with the words kept and the row he used in focus.
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, cleanup } from "vitest-browser-react";
import { page } from "vitest/browser";
import { App } from "../../src/app/App";
import { startDay } from "../../src/application/commands";
import { createSavedMeal } from "../../src/application/nutritionCommands";

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 9, 12, 18)); window.history.replaceState(null, "", location.pathname); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

it("YOU has one search: no box on the page, the header search finds screens and saved meals", async () => {
  await page.viewport(360, 800);
  await startDay();
  await createSavedMeal({ name: "Night sandwich", calories: 400, proteinG: 30, carbsG: 40, fatG: 12 });
  const screen = await render(<App />);
  await screen.getByRole("button", { name: "YOU", exact: true }).click();
  await expect.element(screen.getByRole("heading", { name: "YOU // SYSTEMS", exact: true })).toBeVisible();
  expect(screen.getByRole("searchbox", { name: "Find a screen or action" }).elements()).toHaveLength(0);
  expect(screen.getByRole("button", { name: /Find anything/ }).elements()).toHaveLength(0);
  await screen.getByRole("button", { name: "Search everything", exact: true }).click();
  const search = screen.getByRole("textbox", { name: "Search everything", exact: true });
  await search.fill("Night sandwich");
  await expect.element(screen.getByRole("button", { name: "Go: Night sandwich Saved meal · choose servings", exact: true })).toBeVisible();
  await search.fill("schedule");
  await screen.getByRole("button", { name: /^Go: WORK SCHEDULE / }).click();
  await expect.element(screen.getByRole("heading", { name: "YOU // WORK SCHEDULE" })).toBeVisible();
  await screen.getByRole("button", { name: "BACK TO YOU", exact: true }).click();
  await expect.element(screen.getByRole("heading", { name: "YOU // SEARCH", exact: true })).toBeVisible();
  await expect.element(search).toHaveValue("schedule");
  await expect.poll(() => document.activeElement?.getAttribute("aria-label") ?? "").toMatch(/^Go: WORK SCHEDULE /);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
});
