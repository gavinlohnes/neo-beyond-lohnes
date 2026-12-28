import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { db } from "../../src/persistence/db";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { getNightPlan } from "../../src/application/nightPlan";
import { seedRotation } from "./helpers/rotation";

/**
 * GRAYSON-NIGHTPLAN-001 L7a, the 16:30 briefing (Night Loop piece 1; Gavin, 2026-12-28 "Build the Night Loop"). At
 * 16:40 on a work day, on eight weeks of invented rotation data: PLAN TONIGHT › opens a draft with the shift, travel,
 * get ready and the locked sleep already in place; he moves the meal, adds a block, and ADD TO MY NIGHT stores it;
 * UNDO takes it back. VITE_NIGHT_PLAN_SHOTS=<dir> (inside the repo) saves screenshots.
 */
const SHOTS = import.meta.env.VITE_NIGHT_PLAN_SHOTS as string | undefined;
const t = (day: number, h: number, m = 0) => new Date(2026, 9, day, h, m);

beforeEach(async () => {
  await seedRotation();
  vi.setSystemTime(t(27, 16, 31));
  const day = await startDay();
  vi.setSystemTime(t(27, 16, 35)); await submitCheckIn(day.id, { energy: 3, stress: 3, mood: 3, soreness: 1, alcoholUrge: 0 });
}, 120_000);
afterEach(() => { cleanup(); vi.useRealTimers(); });

async function open(at: Date, width: number) {
  await cleanup();
  await page.viewport(width, 900);
  vi.setSystemTime(at);
  const screen = await render(<App />);
  await expect.element(screen.getByRole("button", { name: /^(PLAN|EDIT) TONIGHT ›$/ })).toBeVisible();
  return screen;
}
const dayId = async () => (await db.beyondDays.orderBy("startedAt").last())!.id;
const blockKinds = () => [...document.querySelectorAll("[data-night-plan] [data-block]")].map((b) => b.getAttribute("data-block"));

it("PLAN TONIGHT drafts the night; he moves the meal, adds the dogs, and ADD TO MY NIGHT stores it (then UNDO)", async () => {
  const screen = await open(t(27, 16, 40), 412);
  // No red on TODAY for this: the line is quiet.
  expect(document.querySelector("[data-tonight-plan] .btn-primary")).toBeNull();
  await screen.getByRole("button", { name: "PLAN TONIGHT ›" }).click();
  const sheet = screen.getByRole("dialog", { name: "TONIGHT'S PLAN" });
  await expect.element(sheet.getByRole("button", { name: "ADD TO MY NIGHT" })).toBeVisible();
  await expect.poll(blockKinds).toEqual(expect.arrayContaining(["MEAL", "GET_READY", "TRAVEL", "SHIFT", "SLEEP"]));
  expect(blockKinds().slice(-4)).toEqual(["GET_READY", "TRAVEL", "SHIFT", "SLEEP"]);
  await expect.element(sheet.getByText(/locked: nothing is planned inside it/)).toBeVisible();
  // Nothing is stored by opening the draft.
  expect(await db.events.filter((e) => e.type === "NIGHT_PLAN_SET").count()).toBe(0);
  for (const width of [412, 360, 320]) {
    await page.viewport(width, 900);
    expect(document.documentElement.scrollWidth, `${width} overflows`).toBeLessThanOrEqual(width);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/night-plan-draft-1640-${width}.png` });
  }
  await page.viewport(412, 900);
  expect((await axe.run(sheet.element(), { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);

  // Move the meal to 16:45 and add the dogs at 17:00 for 10 minutes.
  const mealTime = sheet.getByRole("textbox", { name: /^Start: Pre-shift meal/ }).or(sheet.getByLabelText(/^Start: Pre-shift meal/));
  await userEvent.fill(mealTime, "16:45");
  await sheet.getByRole("button", { name: "+ ADD A BLOCK" }).click();
  const add = sheet.getByRole("group", { name: "Add a block" });
  await userEvent.fill(add.getByLabelText("Name"), "Dogs");
  await userEvent.fill(add.getByLabelText("Starts"), "17:00");
  await userEvent.fill(add.getByLabelText("Minutes"), "10");
  await add.getByRole("button", { name: "ADD BLOCK" }).click();
  await expect.poll(blockKinds).toContain("TASK");
  await sheet.getByRole("button", { name: "ADD TO MY NIGHT" }).click();

  // TODAY: tonight's blocks with the next one named, and UNDO for 10 s.
  await expect.element(screen.getByText("Added to your night.")).toBeVisible();
  await expect.element(screen.getByRole("list", { name: "Tonight's plan" })).toBeVisible();
  expect(document.querySelector(".tonight-plan__next")?.textContent).toBe("Next: Pre-shift meal at 16:45");
  const saved = (await getNightPlan(await dayId())).plan!;
  expect(saved.blocks.map((b) => [b.name, new Date(b.start).toTimeString().slice(0, 5), b.minutes]).filter(([n]) => n === "Pre-shift meal" || n === "Dogs"))
    .toEqual([["Pre-shift meal", "16:45", 30], ["Dogs", "17:00", 10]]);
  if (SHOTS) { await page.viewport(360, 900); await page.screenshot({ path: `${SHOTS}/night-plan-today-1640-360.png`, element: document.querySelector<HTMLElement>("[data-tonight-plan]")! }); await page.viewport(412, 900); }
  await screen.getByRole("button", { name: "UNDO" }).click();
  await expect.element(screen.getByRole("button", { name: "PLAN TONIGHT ›" })).toBeVisible();
  expect((await getNightPlan(await dayId())).plan).toBeNull();
}, 180_000);

it("a block inside his sleep can't be added: the sheet says so and ADD TO MY NIGHT waits", async () => {
  const screen = await open(t(27, 16, 40), 412);
  await screen.getByRole("button", { name: "PLAN TONIGHT ›" }).click();
  const sheet = screen.getByRole("dialog", { name: "TONIGHT'S PLAN" });
  await sheet.getByRole("button", { name: "+ ADD A BLOCK" }).click();
  const add = sheet.getByRole("group", { name: "Add a block" });
  await userEvent.fill(add.getByLabelText("Name"), "Errand");
  await userEvent.fill(add.getByLabelText("Starts"), "09:00");
  await add.getByRole("button", { name: "ADD BLOCK" }).click();
  await expect.element(sheet.getByText("“Errand” is inside your sleep. Nothing is planned there.")).toBeVisible();
  await expect.element(sheet.getByRole("button", { name: "ADD TO MY NIGHT" })).toBeDisabled();
  await sheet.getByRole("button", { name: "Remove Errand" }).click();
  await expect.element(sheet.getByRole("button", { name: "ADD TO MY NIGHT" })).toBeEnabled();
  expect(await db.events.filter((e) => e.type === "NIGHT_PLAN_SET").count()).toBe(0);
  // Review N3: a longer travel moves travel and get ready back from the shift on the card, as the save places them.
  await userEvent.fill(sheet.getByLabelText("Minutes: Travel to work, travel"), "45");
  await expect.poll(() => document.querySelector("[data-block=TRAVEL] .night-plan__when")?.textContent).toBe("17:15–18:00");
  expect(document.querySelector("[data-block=GET_READY] .night-plan__when")?.textContent).toBe("16:55–17:15");
}, 120_000);
