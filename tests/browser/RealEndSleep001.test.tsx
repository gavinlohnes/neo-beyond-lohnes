import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { markWorkEnded, markWorkStarted, startDay, submitCheckIn } from "../../src/application/commands";
import { commitNightPlan, draftNightPlan, getNightPlan } from "../../src/application/nightPlan";
import { seedRotation } from "./helpers/rotation";

/**
 * GRAYSON-SHIFT-TIMELINE-001 slice C part 2: out at 06:40 against a 06:00 end. THE NIGHT says so and offers MOVE SLEEP
 * TO 07:25; only his tap moves tonight's plan, and UNDO puts it back. VITE_REAL_END_SHOTS=<dir> (inside the repo) saves
 * a screenshot.
 */
const SHOTS = import.meta.env.VITE_REAL_END_SHOTS as string | undefined;
const t = (day: number, h: number, m = 0) => new Date(2026, 9, day, h, m);
let dayId = "";
const sleepAt = async () => new Date((await getNightPlan(dayId)).plan!.blocks.find((b) => b.kind === "SLEEP")!.start).toTimeString().slice(0, 5);

beforeEach(async () => {
  await seedRotation();
  vi.setSystemTime(t(27, 16, 31));
  const day = await startDay();
  dayId = day.id;
  vi.setSystemTime(t(27, 16, 35)); await submitCheckIn(day.id, { energy: 3, stress: 3, mood: 3, soreness: 1, alcoholUrge: 0 });
  vi.setSystemTime(t(27, 16, 40)); await commitNightPlan((await draftNightPlan())!.plan);
  vi.setSystemTime(t(27, 18, 0)); await markWorkStarted(day.id);
  vi.setSystemTime(t(28, 6, 40)); await markWorkEnded(day.id);
}, 120_000);
afterEach(() => { cleanup(); vi.useRealTimers(); });

it("THE NIGHT offers MOVE SLEEP after a late out; his tap moves it, UNDO puts it back", async () => {
  await page.viewport(360, 900);
  vi.setSystemTime(t(28, 6, 41));
  const screen = await render(<App />);
  await screen.getByRole("button", { name: "THE NIGHT ›", exact: true }).click();
  const sheet = screen.getByRole("dialog", { name: "THE NIGHT" });
  await expect.element(sheet.getByText(/^In 18:00 · out 06:40, 40 min after 06:00$/)).toBeVisible();
  await expect.element(sheet.getByText("You were out 40 min after the scheduled end.")).toBeVisible();
  const move = sheet.getByRole("button", { name: "MOVE SLEEP TO 07:25" });
  await expect.element(move).toBeVisible();
  expect(await sleepAt()).toBe("06:45");
  const dialog = sheet.element().closest("dialog") ?? sheet.element();
  expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth + 1);
  expect((await axe.run(dialog, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
  if (SHOTS) { move.element().scrollIntoView({ block: "center" }); await page.screenshot({ path: `${SHOTS}/move-sleep-360.png` }); }
  await move.click();
  await expect.element(sheet.getByText("Sleep moved to 07:25.")).toBeVisible();
  await expect.element(sheet.getByText(/^Sleep 07:25–14:25/)).toBeVisible();
  expect(await sleepAt()).toBe("07:25");
  await expect.element(sheet.getByRole("button", { name: "MOVE SLEEP TO 07:25" })).not.toBeInTheDocument();
  await sheet.getByRole("button", { name: "UNDO" }).click();
  await expect.element(sheet.getByText(/^Sleep 06:45–13:45/)).toBeVisible();
  expect(await sleepAt()).toBe("06:45");
});
