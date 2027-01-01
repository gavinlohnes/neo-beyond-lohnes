import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { MemoryPanel } from "../../src/ui/components/MemoryPanel";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { getMemoryFacts, recordMemory } from "../../src/application/memory";
import { seedRotation } from "./helpers/rotation";

/**
 * GRAYSON-STANDING-ORDERS-001 (DN-3): his standing orders on tonight's plan and in memory, with made-up orders. At 16:40
 * on a work day (18:00–06:00), "No meals before 06:00" on work nights moves the pre-shift meal to 06:00, marked "per your
 * order"; an order that ended yesterday is said once; his own edit drops the mark. VITE_STANDING_ORDER_SHOTS=<dir>
 * (inside the repo) saves 360 px screenshots.
 */
const SHOTS = import.meta.env.VITE_STANDING_ORDER_SHOTS as string | undefined;
const t = (day: number, h: number, m = 0) => new Date(2026, 9, day, h, m);
let dayId = "";

beforeEach(async () => {
  await seedRotation();
  vi.setSystemTime(t(27, 16, 31));
  const day = await startDay(); dayId = day.id;
  vi.setSystemTime(t(27, 16, 35)); await submitCheckIn(day.id, { energy: 3, stress: 3, mood: 3, soreness: 1, alcoholUrge: 0 });
}, 120_000);
afterEach(() => { cleanup(); vi.useRealTimers(); localStorage.clear(); });

const order = (statement: string, extra: { scope?: "WORK_NIGHTS" | "NIGHTS_OFF"; until?: string } = {}) =>
  recordMemory({ dayId, factId: crypto.randomUUID(), expectedPreviousId: null, action: "CREATED", kind: "CONSTRAINT", statement, ...extra });

async function openPlan() {
  await cleanup();
  await page.viewport(360, 900);
  vi.setSystemTime(t(27, 16, 40));
  const screen = await render(<App />);
  await screen.getByRole("button", { name: "PLAN TONIGHT ›" }).click();
  const sheet = screen.getByRole("dialog", { name: "TONIGHT'S PLAN" });
  await expect.element(sheet.getByRole("button", { name: "ADD TO MY NIGHT" })).toBeVisible();
  return { screen, sheet };
}

it("an order moves the meal and marks it; an ended order is said once; his edit drops the mark", async () => {
  await order("No meals before 06:00", { scope: "WORK_NIGHTS" });
  await order("No naps after 02:00", { until: "2026-10-26" });
  const { sheet } = await openPlan();
  const meal = sheet.getByRole("listitem").filter({ hasText: "Meal ·" });
  await expect.element(meal.getByText("per your order: No meals before 06:00", { exact: false })).toBeVisible();
  await expect.element(meal.getByText(/^06:00–06:30$/)).toBeVisible();
  await expect.element(sheet.getByText('Your order "No naps after 02:00" ended Oct 26.')).toBeVisible();
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  expect((await axe.run(sheet.element(), { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
  if (SHOTS) {
    meal.element().scrollIntoView({ block: "center" });
    await page.screenshot({ path: `${SHOTS}/standing-order-marked-block-360.png` });
    (sheet.getByText(/ended Oct 26/).element()).scrollIntoView({ block: "center" });
    await page.screenshot({ path: `${SHOTS}/standing-order-ended-line-360.png` });
  }
  // His own edit beats the order for tonight: the block loses its mark.
  await userEvent.fill(sheet.getByLabelText(/^Start: Meal/), "06:10");
  await expect.element(meal.getByText(/your edit/)).toBeVisible();
  await expect.element(meal.getByText(/per your order/)).not.toBeInTheDocument();

  // Opening again: the ended order isn't said a second time; the order still applies.
  const again = await openPlan();
  await expect.element(again.sheet.getByText(/per your order: No meals before 06:00/)).toBeVisible();
  expect(again.sheet.getByText(/ended Oct 26/).elements()).toHaveLength(0);
});

it("MEMORY: a constraint takes its nights and last day, and says whether the draft can apply it", async () => {
  await page.viewport(360, 900);
  const screen = await render(<MemoryPanel scope="PERSONAL" />);
  await screen.getByRole("button", { name: "ADD MEMORY", exact: true }).click();
  const form = screen.getByRole("form", { name: "Memory editor" });
  await form.getByRole("combobox", { name: "Applies to" }).selectOptions("CONSTRAINT");
  await form.getByRole("combobox", { name: "Nights" }).selectOptions("WORK_NIGHTS");
  await userEvent.fill(form.getByLabelText("Last day (optional)"), "2027-01-10");
  await userEvent.fill(form.getByRole("textbox", { name: "What should BEYOND remember?" }), "No lifting after 04:00");
  await expect.element(form.getByText(/tonight's plan draft follows it on the nights you chose/)).toBeVisible();
  await form.getByRole("button", { name: "SAVE & CONFIRM MEMORY" }).click();
  await expect.element(screen.getByText("Standing order · Work nights · until Jan 10 · tonight's plan draft follows it")).toBeVisible();
  expect((await getMemoryFacts())[0]).toMatchObject({ kind: "CONSTRAINT", scope: "WORK_NIGHTS", until: "2027-01-10" });
  await order("Keep my first morning after nights quiet.", { scope: "WORK_NIGHTS" });
  await order("Placeholder plain constraint");
  await cleanup();
  const again = await render(<MemoryPanel scope="PERSONAL" />);
  await expect.element(again.getByText("Standing order · Work nights · Delta reads this; the draft can't apply it")).toBeVisible();
  // A plain constraint (no nights, no last day, no time rule) shows no order line.
  await expect.element(again.getByText("Placeholder plain constraint").first()).toBeVisible();
  expect(document.querySelectorAll("[data-memory-order]")).toHaveLength(2);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
});
