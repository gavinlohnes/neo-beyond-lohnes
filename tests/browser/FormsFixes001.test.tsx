import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import "../../src/ui/styles/global.css";
import "../../src/ui/screens/more/operator.css";
import { RecordSheets } from "../../src/ui/components/RecordSheets";
import { LogEntrySheet } from "../../src/ui/components/LogEntrySheet";
import { DailyChecksScreen } from "../../src/ui/screens/more/DailyChecksScreen";
import { startDay, updateSchedulePattern } from "../../src/application/commands";
import { archiveSavedMeal, createSavedMeal, logMeal } from "../../src/application/nutritionCommands";
import { endSentence } from "../../src/ui/sentence";
import { updateNutritionTargets } from "../../src/application/nutritionTargetCommands";
import { getDayLogEntry } from "../../src/application/logEntries";
import { saveEatingWindowSettings } from "../../src/application/eatingWindow";
import { writePlanSent } from "../../src/application/bridgePlan";
import { bridgeLinks, currentBridgePlan } from "../../src/ui/bridgeHandoff";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { db } from "../../src/persistence/db";
import { holdToConfirm } from "./helpers/hold";

/**
 * GRAYSON-POLISH-001 Forms fixes, ahead of the Dec 28 dry run. FP-M3: an emptied amount box is an error, never 0.
 * FP-M5: FITS NOW's LOG uses the WHEN chip above it. G1: START FAST and END FAST in Daily checks hand the timer to the
 * phone, as TODAY's Eating Window card does (Android, after the phone has had a plan once). Synthetic data only.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel) Chrome/141 Mobile";

afterEach(async () => { await cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); localStorage.clear(); });

describe("FP-M3 · an emptied amount box", () => {
  let dayId = ""; let rootEventId = "";
  beforeEach(async () => {
    await page.viewport(360, 900);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 14, 19));
    dayId = (await startDay()).id;
    const bowl = await createSavedMeal({ name: "Chicken rice bowl", calories: 520, proteinG: 45, carbsG: 50, fatG: 12 });
    rootEventId = (await logMeal(dayId, bowl.id, 1)).eventId;
  });

  it("says to fill in every box and saves nothing; 0 typed on purpose still saves", async () => {
    const screen = await render(<LogEntrySheet target={{ beyondDayId: dayId, rootEventId }} onClose={() => {}} onChanged={() => {}} />);
    await screen.getByRole("button", { name: "EDIT AMOUNT", exact: true }).click();
    const fat = screen.getByRole("spinbutton", { name: /^Fat/ });
    await fat.fill("");
    const events = await db.events.count();
    await screen.getByRole("button", { name: "SAVE AMOUNT", exact: true }).click();
    await expect.element(screen.getByText("Fill in every box. Use 0 for none.")).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/forms-fp-m3-blank-box-360.png` });
    expect(await db.events.count()).toBe(events);
    expect((await getDayLogEntry(dayId, rootEventId))?.fatG).toBe(12);

    await fat.fill("0");
    await screen.getByRole("button", { name: "SAVE AMOUNT", exact: true }).click();
    await expect.poll(async () => (await getDayLogEntry(dayId, rootEventId))?.fatG).toBe(0);
    expect((await getDayLogEntry(dayId, rootEventId))?.calories).toBe(520);
  });

  it("a box of only spaces counts as blank too", async () => {
    const screen = await render(<LogEntrySheet target={{ beyondDayId: dayId, rootEventId }} onClose={() => {}} onChanged={() => {}} />);
    await screen.getByRole("button", { name: "EDIT AMOUNT", exact: true }).click();
    await screen.getByRole("spinbutton", { name: /^Calories/ }).fill("   ");
    await screen.getByRole("button", { name: "SAVE AMOUNT", exact: true }).click();
    await expect.element(screen.getByText("Fill in every box. Use 0 for none.")).toBeVisible();
    expect((await getDayLogEntry(dayId, rootEventId))?.calories).toBe(520);
  });
});

describe("FP-M5 · FITS NOW follows the WHEN chip", () => {
  let dayId = "";
  beforeEach(async () => {
    await page.viewport(360, 900);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 14, 12));
    dayId = (await startDay()).id;
    await updateNutritionTargets({ calorieTargetKcal: 2000 });
    await createSavedMeal({ name: "Chicken rice bowl", calories: 520, proteinG: 45, carbsG: 50, fatG: 12 });
  });
  const sheet = () => render(<RecordSheets target="meal" open={() => {}} close={() => {}} onSaved={() => {}} onBusy={() => {}} onHistory={() => {}} onWorkout={() => {}} onNotes={() => {}} />);
  const lastMeal = async () => (await db.events.where("type").equals("MEAL_LOGGED").toArray()).sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0)).at(-1)!;

  it("1 H AGO, then FITS NOW's LOG: the meal is logged an hour ago, and WHEN goes back to NOW", async () => {
    const screen = await sheet();
    const when = screen.getByRole("group", { name: "When" });
    await when.getByRole("button", { name: "EARLIER", exact: true }).click(); // P-LOG-2 FP-M9: times sit behind EARLIER
    await when.getByRole("button", { name: "1 H AGO", exact: true }).click();
    // #895 review note 2: at 1 H AGO its name doesn't say "now".
    const fits = screen.getByRole("region", { name: "Fits now" });
    await expect.element(fits.getByRole("button", { name: "Log Chicken rice bowl", exact: true })).toBeVisible();
    expect(fits.getByRole("button", { name: "Log Chicken rice bowl now", exact: true }).elements()).toHaveLength(0);
    await fits.getByRole("button", { name: "Log Chicken rice bowl", exact: true }).click();
    await expect.element(screen.getByText(/Chicken rice bowl logged/)).toBeVisible();
    const meal = await lastMeal();
    expect(meal.beyondDayId).toBe(dayId);
    expect(meal.occurredAt).toBe(new Date(2026, 11, 14, 11).toISOString());
    await expect.element(when.getByRole("button", { name: "NOW", exact: true })).toHaveAttribute("aria-pressed", "true");
  });

  it("at NOW it still logs at now, as before", async () => {
    const screen = await sheet();
    await screen.getByRole("region", { name: "Fits now" }).getByRole("button", { name: "Log Chicken rice bowl now" }).click();
    await expect.element(screen.getByText(/Chicken rice bowl logged/)).toBeVisible();
    expect(Date.parse((await lastMeal()).occurredAt)).toBe(new Date(2026, 11, 14, 12).getTime());
  });
});

describe("G1 · Daily checks' fast reaches the lock screen", () => {
  const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
  const on = { enabled: true, eatingHours: 10, opensAt: { WORK: "14:00", RECOVERY: "14:00", OFF: "10:00" }, safetyCheckedAt: at(14, 16).toISOString() };
  let opened: string[] = [];
  beforeEach(async () => {
    await page.viewport(360, 900);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(at(14, 16, 31));
    const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
    await updateSchedulePattern(schedule);
    await saveEatingWindowSettings(on);
    await startDay(at(14, 16, 30).toISOString());
    vi.setSystemTime(at(14, 20));
    opened = [];
    vi.spyOn(bridgeLinks, "open").mockImplementation((url: string) => { opened.push(url); });
  });

  async function openRow() {
    const screen = await render(<DailyChecksScreen active />);
    await screen.getByRole("button", { name: "SET UP DAILY CHECKS" }).click();
    return { screen, row: screen.getByRole("listitem", { name: "Eating Window" }) };
  }

  it("START FAST, UNDO and END FAST each hand the new timer to the phone once it has had a plan (Android)", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ANDROID);
    writePlanSent(await currentBridgePlan());
    const { screen, row } = await openRow();
    await row.getByRole("button", { name: "START FAST" }).click();
    await expect.element(screen.getByText("Fast started.")).toBeVisible();
    await expect.poll(() => opened.length).toBe(1);
    expect(opened[0]).toMatch(/^intent:\/\/plan\?plan=/);

    await screen.getByRole("button", { name: "UNDO" }).click();
    await expect.element(row.getByRole("button", { name: "START FAST" })).toBeVisible();
    await expect.poll(() => opened.length).toBe(2);

    await row.getByRole("button", { name: "START FAST" }).click();
    await expect.poll(() => opened.length).toBe(3);
    vi.setSystemTime(at(15, 8));
    await row.getByRole("button", { name: "END FAST" }).click();
    await expect.element(screen.getByText("Fast ended.")).toBeVisible();
    await expect.poll(() => opened.length).toBe(4);
  });

  it("#895 review note 3: a fast time added in Daily checks, and its UNDO, hand off too (Android)", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ANDROID);
    writePlanSent(await currentBridgePlan());
    const { screen, row } = await openRow();
    await row.getByRole("button", { name: "ADD A FAST TIME" }).click();
    const form = row.getByRole("group", { name: "Add a fast time" });
    await form.getByRole("button", { name: "FAST STARTED", exact: true }).click();
    await form.getByLabelText("Time").fill("19:00");
    await form.getByRole("button", { name: "SAVE TIME" }).click();
    await expect.element(screen.getByText(/^Fast started at 19:00/)).toBeVisible();
    await expect.poll(() => opened.length).toBe(1);
    await screen.getByRole("button", { name: "UNDO" }).click();
    await expect.element(screen.getByText("Undone.")).toBeVisible();
    await expect.poll(() => opened.length).toBe(2);
  });

  it("a phone that never had a plan, or a desktop, is never sent off", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ANDROID);
    const { screen, row } = await openRow();
    await row.getByRole("button", { name: "START FAST" }).click();
    await expect.element(screen.getByText("Fast started.")).toBeVisible();
    await new Promise((r) => setTimeout(r, 100));
    expect(opened).toEqual([]);
  });
});

describe("L18c review leftovers", () => {
  let dayId = "";
  beforeEach(async () => {
    await page.viewport(360, 900);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 14, 12));
    dayId = (await startDay()).id;
  });
  const sheet = () => render(<RecordSheets target="myMeals" open={() => {}} close={() => {}} onSaved={() => {}} onBusy={() => {}} onHistory={() => {}} onWorkout={() => {}} onNotes={() => {}} />);

  it("logging a put-away meal names the meal and the way back, not its id", async () => {
    const wrap = await createSavedMeal({ name: "Turkey wrap", calories: 400, proteinG: 30, carbsG: 40, fatG: 10 });
    await archiveSavedMeal(wrap.id);
    const message = await logMeal(dayId, wrap.id, 1).then(() => "", (e: Error) => e.message);
    expect(message).toBe("SAVED_MEAL_ARCHIVED: Turkey wrap is put away. Bring it back under MY MEALS › Put away to log it.");
    expect(message).not.toContain(wrap.id);
  });

  it("a name that ends in a period gets one period, not two", async () => {
    expect(endSentence("Saved Mom's soup.")).toBe("Saved Mom's soup.");
    expect(endSentence("Saved Turkey wrap")).toBe("Saved Turkey wrap.");
    expect(endSentence("Saved Really?")).toBe("Saved Really?");
    await createSavedMeal({ name: "Mom's soup.", calories: 300, proteinG: 20, carbsG: 30, fatG: 8 });
    const screen = await sheet();
    await screen.getByRole("button", { name: "Servings for Mom's soup.", exact: true }).click();
    await screen.getByRole("button", { name: "EDIT SAVED MEAL" }).click();
    await screen.getByRole("spinbutton", { name: /calories/i }).fill("310");
    await screen.getByRole("button", { name: "SAVE CHANGES" }).click();
    await expect.element(screen.getByRole("button", { name: "UNDO Saved Mom's soup.", exact: true })).toBeVisible();
    expect(document.body.textContent).not.toContain("soup..");
  });

  it("#895 review note 6: logging a meal another screen put away gives the way back, without \"Try again.\"", async () => {
    await updateNutritionTargets({ calorieTargetKcal: 2000 });
    const wrap = await createSavedMeal({ name: "Turkey wrap", calories: 400, proteinG: 30, carbsG: 40, fatG: 10 });
    const screen = await render(<RecordSheets target="meal" open={() => {}} close={() => {}} onSaved={() => {}} onBusy={() => {}} onHistory={() => {}} onWorkout={() => {}} onNotes={() => {}} />);
    const log = screen.getByRole("region", { name: "Fits now" }).getByRole("button", { name: "Log Turkey wrap now" });
    await expect.element(log).toBeVisible();
    await archiveSavedMeal(wrap.id);
    await log.click();
    const alert = screen.getByRole("alert");
    await expect.element(alert).toHaveTextContent("Turkey wrap is put away. Bring it back under MY MEALS › Put away to log it.");
    expect(alert.element().textContent).not.toContain("Try again");
  });

  it("PUT AWAY on a meal another screen already put away says so", async () => {
    const wrap = await createSavedMeal({ name: "Turkey wrap", calories: 400, proteinG: 30, carbsG: 40, fatG: 10 });
    const screen = await sheet();
    await screen.getByRole("button", { name: "Servings for Turkey wrap", exact: true }).click();
    await screen.getByRole("button", { name: "EDIT SAVED MEAL" }).click();
    await archiveSavedMeal(wrap.id);
    await holdToConfirm(screen.getByRole("button", { name: "PUT AWAY", exact: true }));
    await expect.element(screen.getByText("Turkey wrap was already put away.", { exact: true })).toBeVisible();
    expect(document.querySelectorAll("[data-saved-meal-undo]").length).toBe(0);
  });
});
