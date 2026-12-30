import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { db } from "../../src/persistence/db";
import { markWorkStarted, startDay, submitCheckIn } from "../../src/application/commands";
import { commitNightPlan, draftNightPlan } from "../../src/application/nightPlan";
import { getNightTag } from "../../src/application/nightDebrief";
import { seedRotation } from "./helpers/rotation";

/**
 * GRAYSON-NIGHT-DEBRIEF-001 (Night Loop piece 2; Gavin, 2026-12-28 "Build the Night Loop"). On eight weeks of invented
 * rotation data: tonight's plan added at 16:40, in at 18:00; at 05:58 WORK ENDED opens THE NIGHT with the shift, the plan
 * against the night, CALM / NORMAL / BUSY (nothing preselected, UNDO), then START SHIFT DOWN and the sleep.
 * VITE_NIGHT_DEBRIEF_SHOTS=<dir> (inside the repo) saves screenshots.
 */
const SHOTS = import.meta.env.VITE_NIGHT_DEBRIEF_SHOTS as string | undefined;
const t = (day: number, h: number, m = 0) => new Date(2026, 9, day, h, m);
let dayId = "";

beforeEach(async () => {
  await seedRotation();
  vi.setSystemTime(t(27, 16, 31));
  const day = await startDay();
  dayId = day.id;
  vi.setSystemTime(t(27, 16, 35)); await submitCheckIn(day.id, { energy: 3, stress: 3, mood: 3, soreness: 1, alcoholUrge: 0 });
  vi.setSystemTime(t(27, 16, 40));
  const { plan } = (await draftNightPlan())!;
  await commitNightPlan(plan);
  vi.setSystemTime(t(27, 18, 0)); await markWorkStarted(day.id);
}, 120_000);
afterEach(() => { cleanup(); vi.useRealTimers(); });

async function open(at: Date, width: number) {
  await cleanup();
  await page.viewport(width, 900);
  vi.setSystemTime(at);
  const screen = await render(<App />);
  if (document.querySelector(".shift-change")) await screen.getByRole("button", { name: "CONTINUE", exact: true }).click();
  return screen;
}

it("WORK ENDED opens THE NIGHT: the shift, the plan against the night, his word for it with UNDO, then shift-down", async () => {
  const screen = await open(t(28, 5, 58), 412);
  await screen.getByRole("button", { name: "WORK ENDED" }).first().click();
  const sheet = screen.getByRole("dialog", { name: "THE NIGHT" });
  await expect.element(sheet.getByText(/^In 18:00 · out 05:58, 2 min before 06:00$/)).toBeVisible();
  await expect.element(sheet.getByRole("list", { name: "Tonight's plan against the night" })).toBeVisible();
  await expect.element(sheet.getByText("No meal logged near it")).toBeVisible();
  // Nothing preselected; no score anywhere.
  for (const word of ["CALM", "NORMAL", "BUSY"]) await expect.element(sheet.getByRole("button", { name: word })).toHaveAttribute("aria-pressed", "false");
  expect(sheet.element().textContent).not.toMatch(/score|streak|missed|failed/i);
  await expect.element(sheet.getByRole("button", { name: "START SHIFT DOWN" })).toBeVisible();
  await expect.element(sheet.getByText(/^Sleep 06:45–13:45/)).toBeVisible();
  // Review of #1105 (5): focus starts on the shift fact, not on a choice.
  await expect.poll(() => document.activeElement?.textContent).toMatch(/^In 18:00/);
  // Review of #1105 (6): measure the sheet itself too; a dialog in the top layer can overflow without the page doing so.
  const dialog = sheet.element().closest("dialog") ?? sheet.element();
  for (const width of [412, 360, 320]) {
    await page.viewport(width, 900);
    expect(document.documentElement.scrollWidth, `${width} overflows`).toBeLessThanOrEqual(width);
    expect(dialog.scrollWidth, `${width}: the sheet overflows`).toBeLessThanOrEqual(dialog.clientWidth);
    expect(dialog.getBoundingClientRect().right, `${width}: the sheet runs off screen`).toBeLessThanOrEqual(width);
  }
  await page.viewport(360, 900);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/the-night-0558-360.png` });
  expect((await axe.run(sheet.element(), { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);

  await sheet.getByRole("button", { name: "BUSY" }).click();
  await expect.element(sheet.getByRole("button", { name: "BUSY" })).toHaveAttribute("aria-pressed", "true");
  await expect.element(sheet.getByText("Tagged busy.")).toBeVisible();
  expect((await getNightTag(dayId)).tag).toBe("BUSY");
  await sheet.getByRole("button", { name: "UNDO" }).click();
  await expect.element(sheet.getByRole("button", { name: "BUSY" })).toHaveAttribute("aria-pressed", "false");
  expect((await getNightTag(dayId)).tag).toBeNull();
  await sheet.getByRole("button", { name: "CALM" }).click();
  await expect.element(sheet.getByRole("button", { name: "CALM" })).toHaveAttribute("aria-pressed", "true");
  await sheet.getByRole("button", { name: "CLOSE", exact: true }).first().click();

  // TODAY keeps one quiet line to reopen it, with his word; no red added.
  const line = screen.getByRole("button", { name: "THE NIGHT · CALM ›" });
  await expect.element(line).toBeVisible();
  expect(document.querySelector("[data-night-debrief-line] > .btn-primary")).toBeNull();
  await line.click();
  await expect.element(screen.getByRole("dialog", { name: "THE NIGHT" }).getByRole("button", { name: "CALM" })).toHaveAttribute("aria-pressed", "true");
  await screen.getByRole("dialog", { name: "THE NIGHT" }).getByRole("button", { name: "START SHIFT DOWN" }).click();
  await expect.poll(async () => (await db.events.filter((e) => e.type === "SHIFT_DOWN_STARTED").count())).toBe(1);
}, 180_000);

it("on a night his schedule ended, KEEP opens THE NIGHT the same way", async () => {
  const screen = await open(t(28, 6, 20), 412);
  await screen.getByRole("button", { name: "KEEP", exact: true }).click();
  const sheet = screen.getByRole("dialog", { name: "THE NIGHT" });
  await expect.element(sheet.getByText(/^In 18:00 · out 06:00, as scheduled$/)).toBeVisible();
  for (const word of ["CALM", "NORMAL", "BUSY"]) await expect.element(sheet.getByRole("button", { name: word })).toHaveAttribute("aria-pressed", "false");
  if (SHOTS) { await page.viewport(320, 900); await page.screenshot({ path: `${SHOTS}/the-night-kept-320.png` }); }
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(412);
}, 180_000);
