import { captureDesignSurface } from "./helpers/designAudit";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { logBodyweight, logProtein, logWater, startDay } from "../../src/application/commands";
import { logManualMeal } from "../../src/application/nutritionCommands";
import { getWeeklySummary } from "../../src/application/weeklyQueries";
import { getFoodDiary } from "../../src/application/foodDiaryQueries";
import { correctLogEntry, getDayLogEntry, moveLogEntry } from "../../src/application/logEntries";
import { putBackLogEntry } from "../../src/application/logVoidCommands";
import { setFoodDayPartial } from "../../src/application/foodDayMark";
import { getLoggableDays } from "../../src/application/loggableDays";
import { applyRestore, exportNativeBackup } from "../../src/persistence/backup";
import { holdToConfirm } from "./helpers/hold";
import { settleVisuals } from "./helpers/settleVisuals";
import "../../src/ui/styles/global.css";

const clock = (day: number, hour = 19) => vi.setSystemTime(new Date(2026, 11, day, hour, 0, 37));
const shots = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
let past: string, active: string, supper: string, water: string, protein: string;
beforeEach(async () => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  await page.viewport(360, 800);
  for (let n = 3; n <= 20; n++) {
    clock(n);
    if (n === 10) clock(n, 15);
    const day = await startDay(n === 10 ? new Date(2026, 11, n, 16, 30).toISOString() : undefined);
    if (n === 10) clock(n);
    await logBodyweight(day.id, 201 - n * 0.1);
    if (n < 20) {
      const meal = await logManualMeal(day.id, { name: n === 10 ? "Oat bowl" : "Dinner", calories: 2000, proteinG: 150, carbsG: 180, fatG: 65 });
      if (n === 10) {
        past = day.id; supper = meal.eventId;
        water = await logWater(day.id, 20); protein = await logProtein(day.id, 25);
      }
    } else active = day.id;
  }
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); localStorage.clear(); });

async function openPast() {
  const screen = await render(<App />);
  await screen.getByRole("button", { name: "YOU", exact: true }).click();
  await screen.getByText("Health history", { exact: true }).click();
  await screen.getByText("Choose another day", { exact: true }).click();
  await screen.getByLabelText("Health record date", { exact: true }).fill("2026-12-10");
  const old = screen.getByRole("region", { name: "Selected health day" });
  await expect.element(old.getByRole("button", { name: "calories history" })).toHaveTextContent("2000 kcal");
  return { screen, old };
}
async function capture(name: string, element: HTMLElement) {
  await settleVisuals(element);
  expect((await axe.run(element, { runOnly: ["wcag2a", "wcag2aa"] })).violations).toEqual([]);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  if (shots) {
    element.scrollIntoView({ block: "center", behavior: "instant" });
    await page.screenshot({ path: `${shots}/360-${name}.png`, element });
  }
}
async function estimate() { return (await getWeeklySummary()).expenditure; }

it("fixes a ten-day-old meal, updates the burn intake, and undoes corrections and removal", async () => {
  const before = await estimate();
  expect(before).toMatchObject({ kind: "ESTIMATE", avgIntakeKcal: 2000 });
  const { screen, old } = await openPast();
  await old.getByText(/Recorded entries/).click();
  await capture("past-entries", old.getByRole("list").element() as HTMLElement);
  await old.getByRole("button", { name: "Fix Oat bowl" }).click();
  const sheet = screen.getByRole("dialog", { name: "OAT BOWL" });
  await sheet.getByRole("button", { name: "EDIT AMOUNT" }).click();
  await sheet.getByRole("spinbutton", { name: "Calories (kcal)", exact: true }).fill("2340");
  await capture("fix-meal", sheet.element() as HTMLElement);
  await captureDesignSurface("Health history · fix past meal");
  await sheet.getByRole("button", { name: "SAVE AMOUNT" }).click();
  await expect.element(sheet.getByText(/2,340 kcal/)).toBeVisible();
  expect((await getFoodDiary(past)).calories).toBe(2340);
  expect(await estimate()).toMatchObject({ kind: "ESTIMATE", avgIntakeKcal: 2020 });
  await sheet.getByRole("button", { name: "Undo the amount fix" }).click();
  await expect.element(sheet.getByText(/Back to the amount/)).toBeVisible();
  expect(await estimate()).toEqual(before);
  const remove = sheet.getByRole("button", { name: "REMOVE", exact: true });
  await remove.click();
  expect((await getFoodDiary(past)).calories).toBe(2000);
  await holdToConfirm(remove);
  await expect.element(sheet.getByText(/Removed. It stays/)).toBeVisible();
  expect((await getFoodDiary(past)).calories).toBe(0);
  await sheet.getByRole("button", { name: "Undo the removal" }).click();
  await expect.element(sheet.getByText(/Put back/)).toBeVisible();
  expect((await getFoodDiary(past)).calories).toBe(2000);
  await sheet.getByRole("button", { name: "CLOSE" }).click();
  await expect.poll(() => document.activeElement?.getAttribute("aria-label")).toBe("Fix Oat bowl");
});

it("retimes an overnight water entry and edits protein, with Undo and backup persistence", async () => {
  const { screen, old } = await openPast();
  await old.getByText(/Recorded entries/).click();
  await old.getByRole("button", { name: "Fix Water · 20 oz" }).click();
  const waterSheet = screen.getByRole("dialog", { name: "WATER", exact: true });
  const original = (await getDayLogEntry(past, water))!.at;
  await captureDesignSurface("Health history · fix past water");
  await waterSheet.getByRole("button", { name: /Change the time of Water/ }).click();
  await waterSheet.getByLabelText("New time for Water").fill("02:05");
  await waterSheet.getByRole("button", { name: "SAVE TIME" }).click();
  await expect.element(waterSheet.getByText(/Time changed/)).toBeVisible();
  const moved = new Date(2026, 11, 11, 2, 5).toISOString();
  expect((await getDayLogEntry(past, water))?.at).toBe(moved);
  await waterSheet.getByRole("button", { name: "Undo the time change" }).click();
  await expect.element(waterSheet.getByText(/Back to the time/)).toBeVisible();
  expect((await getDayLogEntry(past, water))?.at).toBe(original);
  // Move it again and leave it in place for the round trip.
  await waterSheet.getByRole("button", { name: /Change the time of Water/ }).click();
  await waterSheet.getByLabelText("New time for Water").fill("02:05");
  await waterSheet.getByRole("button", { name: "SAVE TIME" }).click();
  await expect.element(waterSheet.getByText(/Time changed/)).toBeVisible();
  await waterSheet.getByRole("button", { name: "CLOSE" }).click();
  await old.getByRole("button", { name: "Fix Protein · 25 g" }).click();
  const proteinSheet = screen.getByRole("dialog", { name: "PROTEIN", exact: true });
  await proteinSheet.getByRole("button", { name: "EDIT AMOUNT" }).click();
  await captureDesignSurface("Health history · fix past protein");
  await proteinSheet.getByRole("spinbutton", { name: "Protein (g)" }).fill("31");
  await proteinSheet.getByRole("button", { name: "SAVE AMOUNT" }).click();
  await expect.element(proteinSheet.getByText(/31 g protein/)).toBeVisible();
  await proteinSheet.getByRole("button", { name: "CLOSE" }).click();
  await old.getByRole("button", { name: "Fix Oat bowl" }).click();
  const meal = screen.getByRole("dialog", { name: "OAT BOWL" });
  await holdToConfirm(meal.getByRole("button", { name: "REMOVE" }));
  await expect.element(meal.getByText(/Removed. It stays/)).toBeVisible();
  await cleanup();
  const file = new File([await exportNativeBackup(false)], "beyond.json");
  await moveLogEntry((await getDayLogEntry(past, water))!, original);
  await correctLogEntry((await getDayLogEntry(past, protein))!, { grams: 25 });
  await putBackLogEntry(supper);
  expect(await getDayLogEntry(past, supper)).not.toBeNull();
  await applyRestore(file);
  expect((await getDayLogEntry(past, water))?.at).toBe(moved);
  expect((await getDayLogEntry(past, protein))?.grams).toBe(31);
  expect(await getDayLogEntry(past, supper)).toBeNull();
});

it("adds a meal directly to the old day, with a time required, and keeps the current sheet unchanged", async () => {
  expect((await getLoggableDays()).some((day) => day.id === past)).toBe(false);
  await setFoodDayPartial(past, true);
  const { screen, old } = await openPast();
  await expect.element(old.getByRole("switch", { name: "Not fully logged" })).toBeChecked();
  await old.getByRole("button", { name: "ADD A MEAL TO THIS DAY", exact: true }).click();
  const sheet = screen.getByRole("dialog", { name: "MEAL", exact: true });
  await expect.element(sheet.getByRole("combobox", { name: "Earlier day" })).toHaveValue(past);
  expect(sheet.getByRole("button", { name: "NOW", exact: true }).elements()).toHaveLength(0);
  await capture("meal-day", sheet.element() as HTMLElement);
  await sheet.getByRole("button", { name: "NEW MEAL", exact: true }).click();
  const add = screen.getByRole("dialog", { name: "NEW MEAL", exact: true });
  await expect.element(add).toBeVisible();
  await captureDesignSurface("Health history · new meal on a past day");
  await add.getByLabelText("New meal name", { exact: true }).fill("Overnight snack");
  await add.getByLabelText("New meal Calories", { exact: true }).fill("250");
  await add.getByLabelText("New meal Protein (g)", { exact: true }).fill("18");
  // P-LOG-2 FP-M8: an earlier day has no "now", so LOG stays grey until a time is picked and says so beside it.
  await expect.element(add.getByRole("button", { name: "LOG", exact: true })).toBeDisabled();
  await expect.element(add.getByText(/^Pick when on .+ first, above\.$/)).toBeVisible();
  expect((await getFoodDiary(active)).calories).toBe(0);
  expect((await getFoodDiary(past)).calories).toBe(2000);
  await add.getByLabelText("Pick a time").fill("15:40");
  const later = new Date(2026, 11, 11, 15, 40).toISOString();
  await add.getByRole("combobox", { name: "Date for this time" }).selectOptions(later);
  await add.getByRole("button", { name: "LOG", exact: true }).click();
  await expect.element(old.getByRole("button", { name: "calories history" })).toHaveTextContent("2250 kcal");
  expect((await getFoodDiary(active)).calories).toBe(0);
  expect((await getFoodDiary(past)).entries.find((entry) => entry.name === "Overnight snack")?.at).toBe(later);
  await screen.getByRole("button", { name: "Open LOG", exact: true }).click();
  await screen.getByRole("dialog", { name: "LOG", exact: true }).getByRole("button", { name: "MEAL", exact: true }).click();
  await expect.element(screen.getByRole("dialog", { name: "MEAL", exact: true }).getByRole("button", { name: "NOW", exact: true })).toHaveAttribute("aria-pressed", "true");
});

it("keeps an out-of-day legacy timestamp unchanged when the existing command could not undo a move", async () => {
  clock(19);
  const legacy = await logWater(past, 12);
  const before = (await getDayLogEntry(past, legacy))!.at;
  clock(20);
  const { screen, old } = await openPast();
  await old.getByText(/Recorded entries/).click();
  await old.getByRole("button", { name: "Fix Water · 12 oz" }).click();
  const sheet = screen.getByRole("dialog", { name: "WATER", exact: true });
  await sheet.getByRole("button", { name: /Change the time of Water/ }).click();
  await sheet.getByLabelText("New time for Water").fill("20:00");
  await sheet.getByRole("button", { name: "SAVE TIME" }).click();
  await expect.element(sheet.getByText(/outside its recorded day/)).toBeVisible();
  expect((await getDayLogEntry(past, legacy))?.at).toBe(before);
  await expect.element(sheet.getByRole("button", { name: "EDIT AMOUNT" })).toBeEnabled();
  await expect.element(sheet.getByRole("button", { name: "REMOVE", exact: true })).toBeEnabled();
});

it("distinguishes the same clock time on both dates of an early-start day", async () => {
  const early = new Date(2026, 11, 10, 15, 30).toISOString();
  const late = new Date(2026, 11, 11, 15, 30).toISOString();
  await moveLogEntry((await getDayLogEntry(past, water))!, early);
  const { screen, old } = await openPast();
  await old.getByText(/Recorded entries/).click();
  await old.getByRole("button", { name: "Fix Water · 20 oz" }).click();
  const sheet = screen.getByRole("dialog", { name: "WATER", exact: true });
  await sheet.getByRole("button", { name: /Change the time of Water/ }).click();
  const date = sheet.getByRole("combobox", { name: "Date for this time" });
  await expect.element(date).toHaveValue(early);
  await date.selectOptions(late);
  await sheet.getByRole("button", { name: "SAVE TIME" }).click();
  await expect.element(sheet.getByText(/Time changed/)).toBeVisible();
  expect((await getDayLogEntry(past, water))?.at).toBe(late);
  await sheet.getByRole("button", { name: "Undo the time change" }).click();
  await expect.element(sheet.getByText(/Back to the time/)).toBeVisible();
  expect((await getDayLogEntry(past, water))?.at).toBe(early);
});
