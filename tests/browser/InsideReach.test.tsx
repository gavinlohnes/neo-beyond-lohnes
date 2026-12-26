import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { App } from "../../src/app/App";
import { startDay, updateSchedulePattern } from "../../src/application/commands";
import { logSet, startWorkout } from "../../src/application/trainCommands";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";

/** INSIDE-010: YOU · INSIDE from YOU, and the app icon's FEEL and MY TOOLS shortcuts. Nothing is recorded by opening. */
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 14, 17));
  await page.viewport(390, 844);
  try { localStorage.clear(); } catch { /* ignore */ }
  localStorage.setItem("beyond.orientation.v1", "seen-elsewhere");
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
});
afterEach(async () => {
  await cleanup(); vi.useRealTimers();
  const url = new URL(window.location.href); url.searchParams.delete("go"); window.history.replaceState(null, "", url.toString());
});
const arriveFrom = (go: string) => { const url = new URL(window.location.href); url.searchParams.set("go", go); window.history.replaceState(null, "", url.toString()); };

it("YOU lists Inside under CHECK-INS AND PLANS, and it opens YOU · INSIDE", async () => {
  const screen = await render(<App />);
  await screen.getByRole("button", { name: "YOU", exact: true }).click();
  await screen.getByRole("button", { name: "Inside", exact: true }).click();
  await expect.element(screen.getByRole("region", { name: "Inside", exact: true })).toBeVisible();
  await expect.element(screen.getByRole("heading", { name: "MY TOOLS", exact: true })).toBeVisible();
});

it("the MY TOOLS shortcut opens straight to his cards, with focus on MY TOOLS", async () => {
  arriveFrom("tools");
  const screen = await render(<App />);
  const heading = screen.getByRole("heading", { name: "MY TOOLS", exact: true });
  await expect.element(heading).toBeVisible();
  await expect.element(heading).toHaveFocus();
  expect(new URLSearchParams(window.location.search).get("go")).toBeNull();
  expect(document.querySelector("[role='dialog'][open]")).toBeNull();
});

it("the FEEL shortcut opens at NAME IT, with focus there", async () => {
  arriveFrom("feel");
  const screen = await render(<App />);
  const heading = screen.getByRole("heading", { name: "NAME IT", exact: true });
  await expect.element(heading).toHaveFocus();
  await expect.element(heading).toBeInViewport();
});

it("a workout under way doesn't pull the MY TOOLS shortcut over to TRAIN", async () => {
  const day = await startDay();
  const workout = await startWorkout(day.id, "A", "STANDARD");
  await logSet(day.id, workout.id, "machine-chest-press", 1, 110, 10);
  arriveFrom("tools");
  const screen = await render(<App />);
  const heading = screen.getByRole("heading", { name: "MY TOOLS", exact: true });
  await expect.element(heading).toHaveFocus();
  await new Promise((resolve) => setTimeout(resolve, 1500));
  await expect.element(heading).toBeVisible();
  expect(document.querySelector('.shell-nav [aria-current="page"]')?.textContent ?? "").not.toContain("TRAIN");
  expect(screen.getByRole("dialog", { name: "Workout", exact: true }).elements().filter((d) => (d as HTMLDialogElement).open)).toHaveLength(0);
});
