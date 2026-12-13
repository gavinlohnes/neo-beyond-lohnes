import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { App } from "../../src/app/App";
import { logBodyweight, startDay, updateSchedulePattern } from "../../src/application/commands";
import { getEffectiveHydrationTotal } from "../../src/application/queries";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { db } from "../../src/persistence/db";
import { openMealInBody } from "./helpers/mealSheet";
import { openLogTarget } from "./helpers/logSheet";
import { openReadings } from "./helpers/dataReadings";

/**
 * DAILY-EXPERIENCE-001 review B1: a TODAY shortcut's focused BODY view and its
 * RETURN belong to that visit only. Primary navigation to BODY, and a BODY
 * re-tap, show the Daily Record while every unsaved BODY input survives.
 */

type Screen = Awaited<ReturnType<typeof render>>;
let dayId: string;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 12, 22));
  await page.viewport(360, 800);
  const { id: _id, createdAt: _c, updatedAt: _u, ...fields } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(fields);
  dayId = (await startDay()).id;
});
afterEach(async () => { await cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); window.scrollTo({ top: 0, left: 0, behavior: "instant" }); });

async function expectDailyRecord(screen: Screen) {
  await expect.element(screen.getByRole("heading", { name: "YOU", exact: true })).toBeVisible();
  await expect.element(screen.getByRole("article", { name: /^WEIGHT/ }).getByRole("button", { name: "Trend", exact: true })).toBeVisible();
  expect(screen.getByRole("button", { name: "CLOSE" }).elements()).toHaveLength(0);
  expect(screen.getByRole("heading", { name: "DATA // WATER" }).elements()).toHaveLength(0);
  expect(screen.getByRole("dialog", { name: "MEAL TOOLS", exact: true }).elements()).toHaveLength(0);
}

async function tapBody(screen: Screen) {
  await screen.getByRole("button", { name: "YOU", exact: true }).click(); await openReadings();
  await expect.element(screen.getByRole("button", { name: "YOU", exact: true })).toHaveAttribute("aria-current", "page");
}

describe("BODY primary navigation after a TODAY shortcut", () => {
  it("shows the Daily Record after water and meal round trips, keeping the meal draft", async () => {
    const screen = await render(<App />);

    await openLogTarget(screen, "WATER");
    await expect.element(screen.getByRole("dialog", { name: "WATER", exact: true })).toBeVisible();
    await screen.getByRole("button", { name: "+8 oz", exact: true }).click();
    await expect.poll(() => getEffectiveHydrationTotal(dayId)).toBe(8);
    await expect.element(screen.getByRole("button", { name: "TODAY", exact: true })).toHaveAttribute("aria-current", "page");

    await tapBody(screen);
    await expectDailyRecord(screen);
    await tapBody(screen);
    await expectDailyRecord(screen);

    await screen.getByRole("button", { name: "TODAY", exact: true }).click();
    await openMealInBody(screen);
    await expect.element(screen.getByRole("dialog", { name: "MEAL TOOLS", exact: true })).toBeVisible();
    await screen.getByRole("textbox", { name: "New meal name" }).fill("Unfinished shift meal");
    await screen.getByRole("spinbutton", { name: "New meal calories" }).fill("640");
    await screen.getByRole("button", { name: "CLOSE" }).click();
    await expect.element(screen.getByRole("button", { name: "TODAY", exact: true })).toHaveAttribute("aria-current", "page");

    await tapBody(screen);
    await expectDailyRecord(screen);
    await expect.poll(() => document.activeElement?.tagName).toBe("H1");
    await tapBody(screen);
    await expectDailyRecord(screen);

    await screen.getByRole("button", { name: "TODAY", exact: true }).click();
    await openMealInBody(screen);
    await expect.element(screen.getByRole("textbox", { name: "New meal name" })).toHaveValue("Unfinished shift meal");
    await expect.element(screen.getByRole("spinbutton", { name: "New meal calories" })).toHaveValue(640);
    await expect.element(screen.getByRole("dialog").getByRole("button", { name: "CLOSE", exact: true })).toBeVisible();
    expect(await db.savedMeals.count()).toBe(0);
    expect(await db.events.where("type").equals("MEAL_LOGGED").count()).toBe(0);
  });

  it("keeps a chosen progress range through a tab detour while BODY returns to its overview", async () => {
    const screen = await render(<App />);
    await tapBody(screen); await screen.getByRole("article", { name: /^WEIGHT/ }).getByRole("button", { name: "Trend", exact: true }).click();
    await screen.getByRole("button", { name: "7 DAYS", exact: true }).click();
    const before = await db.events.toArray();
    await screen.getByRole("button", { name: "TODAY", exact: true }).click(); await tapBody(screen);
    await tapBody(screen); await expectDailyRecord(screen);
    await screen.getByRole("article", { name: /^WEIGHT/ }).getByRole("button", { name: "Trend", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "7 DAYS", exact: true })).toHaveAttribute("aria-pressed", "true");
    await tapBody(screen); await expectDailyRecord(screen);
    expect(await db.events.toArray()).toEqual(before);
  });

  it("leaves a shortcut visit to BODY by primary navigation without a stale return", async () => {
    const screen = await render(<App />);
    await openMealInBody(screen);
    await screen.getByRole("textbox", { name: "New meal name" }).fill("Draft");
    await screen.getByRole("dialog").getByRole("button", { name: "CLOSE", exact: true }).click();
    await screen.getByRole("button", { name: "YOU", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "YOU", exact: true })).toHaveAttribute("aria-current", "page");
    await tapBody(screen);
    await expectDailyRecord(screen);

    // A deliberate shortcut still opens its focused view with its return.
    await screen.getByRole("button", { name: "TODAY", exact: true }).click();
    await openMealInBody(screen);
    await expect.element(screen.getByRole("dialog", { name: "MEAL TOOLS", exact: true })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "CLOSE" })).toBeVisible();
    await expect.element(screen.getByRole("textbox", { name: "New meal name" })).toHaveValue("Draft");
  });
});

describe("FRICTION-001 slice 2 — BODY home", () => {
  it("shows weight once, logs a weigh-in from the WEIGHT card in one tap, can undo it, and labels it by night", async () => {
    const screen = await render(<App />);
    await tapBody(screen);
    await expectDailyRecord(screen);
    // The WEIGHT card is the one weight surface on YOU; the readout grid no longer repeats it.
    expect([...document.querySelectorAll(".body-home .health-overview .tool-label")].map((el) => el.textContent)).not.toContain("LAST WEIGHT");
    const card = screen.getByRole("article", { name: /^WEIGHT/ });
    await card.getByRole("button", { name: "LOG WEIGH-IN", exact: true }).click();
    const weight = screen.getByRole("dialog", { name: "BODYWEIGHT", exact: true });
    await weight.getByRole("spinbutton", { name: "Weight (lbs)", exact: true }).fill("181");
    await weight.getByRole("button", { name: "Add 0.1 lb", exact: true }).click();
    await expect.element(weight.getByRole("spinbutton", { name: "Weight (lbs)", exact: true })).toHaveValue(181.1);
    await weight.getByRole("button", { name: "LOG BODYWEIGHT", exact: true }).click();
    await expect.poll(() => db.events.where("type").equals("BODYWEIGHT_LOGGED").count()).toBe(1);
    // YOU Layout A: an UNDO follows the save, and it takes the weigh-in back off the card.
    await weight.getByRole("button", { name: "UNDO", exact: true }).click();
    await weight.getByRole("button", { name: "CLOSE", exact: true }).click();
    await expect.element(card.getByText("Weigh in to start a trend.", { exact: true })).toBeVisible();
    await card.getByRole("button", { name: "LOG WEIGH-IN", exact: true }).click();
    await weight.getByRole("spinbutton", { name: "Weight (lbs)", exact: true }).fill("181");
    await weight.getByRole("button", { name: "LOG BODYWEIGHT", exact: true }).click();
    await weight.getByRole("button", { name: "CLOSE", exact: true }).click();
    // The card names the weigh-in by his night, with the clock time.
    await expect.element(card.getByText(/^Last weigh-in: .*Mon, Oct 12 · 22:00$/)).toBeVisible();
  });

  it("dates a weigh-in from an earlier year with its year, and returns focus to LOG WEIGH-IN", async () => {
    vi.setSystemTime(new Date(2025, 5, 3, 9)); await logBodyweight(dayId, 200);
    vi.setSystemTime(new Date(2026, 9, 12, 22));
    const screen = await render(<App />);
    await tapBody(screen);
    const card = screen.getByRole("article", { name: /^WEIGHT/ });
    // 09:00 belongs to the lived day that began at 16:30 the day before.
    await expect.element(card.getByText(/^Last weigh-in: .*Mon, Jun 2, 2025 · 09:00$/)).toBeVisible();
    const log = card.getByRole("button", { name: "LOG WEIGH-IN", exact: true });
    await log.click();
    // The sheet starts at the last weigh-in.
    await expect.element(screen.getByRole("dialog", { name: "BODYWEIGHT", exact: true }).getByRole("spinbutton", { name: "Weight (lbs)", exact: true })).toHaveValue(200);
    await screen.getByRole("dialog", { name: "BODYWEIGHT", exact: true }).getByRole("button", { name: "CLOSE", exact: true }).click();
    await expect.poll(() => document.activeElement).toBe(log.element());
  });
});
