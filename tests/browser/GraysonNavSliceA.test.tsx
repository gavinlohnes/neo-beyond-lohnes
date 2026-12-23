import { captureDesignSurface } from "./helpers/designAudit";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { App } from "../../src/app/App";
import { startDay } from "../../src/application/commands";
import { logManualMeal } from "../../src/application/nutritionCommands";
import { getFoodDiary } from "../../src/application/foodDiaryQueries";
import { holdToConfirm } from "./helpers/hold";
import { settleVisuals } from "./helpers/settleVisuals";

const shots = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 4, 20));
  window.history.replaceState(null, "", window.location.pathname);
  await page.viewport(360, 800);
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

it("shows the five tabs, places food in FUEL and preserves the shared meal correction with Undo", async () => {
  const day = await startDay();
  await logManualMeal(day.id, { name: "Chicken and rice", calories: 640, proteinG: 48, carbsG: 70, fatG: 14 });
  const screen = await render(<App />);
  const primary = screen.getByRole("navigation", { name: "Primary" });
  await expect.element(primary).toBeVisible();
  expect([...primary.element().querySelectorAll("button")].map((button) => button.textContent)).toEqual(["TODAY", "FUEL", "LOG", "TRAIN", "YOU"]);
  if (shots) { await settleVisuals(primary.element()); await page.screenshot({ path: `${shots}/360-tab-bar.png`, element: primary.element() }); }
  await primary.getByRole("button", { name: "FUEL", exact: true }).click();
  const fuel = screen.getByRole("heading", { name: "FUEL", exact: true });
  await expect.element(fuel).toBeVisible();
  await expect.element(screen.getByRole("region", { name: "Nutrition today" })).toHaveTextContent("640");
  if (shots) { await settleVisuals(fuel.element()); await page.screenshot({ path: `${shots}/360-fuel.png` }); }
  // GRAYSON-SAVED-MEALS-001 L18a: FUEL's Today's meals is open under the totals, so the meal is one tap away.
  await screen.getByRole("button", { name: "Edit Chicken and rice", exact: true }).click();
  const meal = screen.getByRole("dialog", { name: "CHICKEN AND RICE" });
  await captureDesignSurface("FUEL · meal correction");
  await meal.getByRole("button", { name: "EDIT AMOUNT" }).click();
  await meal.getByRole("spinbutton", { name: "Calories (kcal)", exact: true }).fill("700");
  await meal.getByRole("button", { name: "SAVE AMOUNT" }).click();
  await expect.poll(async () => (await getFoodDiary(day.id)).calories).toBe(700);
  await meal.getByRole("button", { name: "Undo the amount fix" }).click();
  await expect.poll(async () => (await getFoodDiary(day.id)).calories).toBe(640);
  const remove = meal.getByRole("button", { name: "REMOVE", exact: true });
  await remove.click();
  expect((await getFoodDiary(day.id)).calories).toBe(640);
  await holdToConfirm(remove);
  await expect.poll(async () => (await getFoodDiary(day.id)).calories).toBe(0);
  await meal.getByRole("button", { name: "Undo the removal" }).click();
  await expect.poll(async () => (await getFoodDiary(day.id)).calories).toBe(640);
  await meal.getByRole("button", { name: "CLOSE", exact: true }).click();
  await screen.getByText("EATING WINDOW · OFF", { exact: true }).click();
  await screen.getByRole("button", { name: "TURN ON", exact: true }).click();
  const safety = screen.getByRole("group", { name: "Before you start" });
  await safety.getByRole("button", { name: "NO", exact: true }).first().click();
  await primary.getByRole("button", { name: "TODAY", exact: true }).click();
  await primary.getByRole("button", { name: "FUEL", exact: true }).click();
  await expect.element(safety.getByRole("button", { name: "NO", exact: true }).first()).toHaveAttribute("aria-pressed", "true");
  await screen.getByRole("button", { name: "Change targets in YOU", exact: true }).click();
  await expect.element(primary.getByRole("button", { name: "YOU", exact: true })).toHaveAttribute("aria-current", "page");
  await expect.poll(() => document.activeElement?.id).toBe("command-nutrition-targets");
  // Y4 (polish audit): Targets is the first setting, above A place to start and Hidden features.
  const targets = document.getElementById("command-nutrition-targets")!;
  for (const id of ["command-guide", "command-hidden-features"]) {
    expect(targets.compareDocumentPosition(document.getElementById(id)!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
});

it("puts DATA and the directory in YOU and retains named destinations and historical back", async () => {
  await startDay();
  const screen = await render(<App />);
  const primary = screen.getByRole("navigation", { name: "Primary" });
  await primary.getByRole("button", { name: "YOU", exact: true }).click();
  const you = screen.getByRole("heading", { name: "YOU", exact: true });
  await expect.element(you).toBeVisible();
  await expect.element(screen.getByRole("button", { name: "Training records", exact: true })).toBeVisible();
  // YOU Layout A (spec item 12): the header's search is the one search on YOU.
  await expect.element(screen.getByRole("button", { name: "Search everything", exact: true })).toBeVisible();
  if (shots) { await settleVisuals(you.element()); await page.screenshot({ path: `${shots}/360-you.png` }); }
  const settings = document.querySelector<HTMLDetailsElement>("#command-settings-panel")!;
  const backup = document.querySelector<HTMLDetailsElement>("#command-backup-panel")!;
  expect(settings.compareDocumentPosition(backup) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  await screen.getByRole("group", { name: "Quick links" }).getByRole("button", { name: "Settings", exact: true }).click();
  expect(settings.open).toBe(true);
  expect(settings.querySelector("button")?.textContent?.trim()).toBe("Back up my data");
  await screen.getByRole("button", { name: "Search everything", exact: true }).click();
  await screen.getByRole("textbox", { name: "Search everything", exact: true }).fill("targets");
  await screen.getByRole("button", { name: /^Go: TARGETS Nutrition and personal/ }).click();
  await expect.poll(() => document.activeElement?.id).toBe("command-nutrition-targets");
  await screen.getByRole("button", { name: "Search everything", exact: true }).click();
  await screen.getByRole("textbox", { name: "Search everything", exact: true }).fill("weekly check-in");
  await screen.getByRole("button", { name: /^Go: WEEKLY CHECK-IN Weekly interview/ }).click();
  await expect.element(screen.getByRole("heading", { name: /WEEKLY CHECK-IN/ })).toBeVisible();
  await expect.element(primary.getByRole("button", { name: "YOU" })).toHaveAttribute("aria-current", "page");
  // The search opened WEEKLY CHECK-IN, so the phone's back lands on the search with the words kept.
  window.history.back();
  await expect.element(screen.getByRole("heading", { name: "YOU // SEARCH", exact: true })).toBeVisible();
  await expect.element(screen.getByRole("textbox", { name: "Search everything", exact: true })).toHaveValue("weekly check-in");
});

it.each([
  ["EXERCISE_LIBRARY", "Exercise library"],
  ["CUSTOM_TEMPLATES", "Routines"],
])("forwards a legacy %s history entry into TRAIN", async (view, target) => {
  await startDay();
  const screen = await render(<App />);
  const primary = screen.getByRole("navigation", { name: "Primary" });
  await expect.element(primary).toBeVisible();
  window.history.pushState({ beyondNavigation: true, tab: "COMMAND", moreView: view }, "");
  window.history.pushState({ beyondNavigation: true, tab: "TODAY", moreView: "MENU" }, "");
  window.history.back();
  await expect.element(primary.getByRole("button", { name: "TRAIN" })).toHaveAttribute("aria-current", "page");
  if (view === "EXERCISE_LIBRARY") await expect.element(screen.getByRole("region", { name: target })).toBeVisible();
  else await expect.element(screen.getByRole("heading", { name: target, exact: true })).toBeVisible();
  window.history.forward();
  await expect.element(primary.getByRole("button", { name: "TODAY" })).toHaveAttribute("aria-current", "page");
});
