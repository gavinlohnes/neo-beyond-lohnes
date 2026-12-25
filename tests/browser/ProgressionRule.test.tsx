import { afterEach, beforeEach, expect, it } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import { getProgressionRule } from "../../src/application/progressionRule";
import { openExerciseSheet } from "./helpers/trainLayout";
import "../../src/ui/styles/global.css";

/**
 * GRAYSON-PROGRESSION-RULE-001 at 360 px: TRAIN › START › the exercise's ⋯ › Progression. His step and "two in a row"
 * save on a tap; RESET TO DEFAULT shows UNDO. Synthetic data only.
 */
const settle = (ms = 300) => new Promise((r) => setTimeout(r, ms));

beforeEach(async () => { localStorage.clear(); await page.viewport(360, 800); });
afterEach(async () => { await cleanup(); });

async function noClipping(label: string) {
  await settle();
  expect(document.documentElement.scrollWidth, `${label}: no sideways scroll`).toBeLessThanOrEqual(window.innerWidth);
  const row = document.querySelector<HTMLElement>(".train-progression-rule")!;
  for (const el of row.querySelectorAll<HTMLElement>("button, p, input")) {
    expect(el.getBoundingClientRect().right, `${label}: ${el.textContent} fits`).toBeLessThanOrEqual(window.innerWidth + 0.5);
  }
  for (const el of row.querySelectorAll<HTMLElement>("button")) {
    expect(el.getBoundingClientRect().height, `${label}: ${el.textContent} is 44 px tall`).toBeGreaterThanOrEqual(44);
  }
  const r = await axe.run(row, { runOnly: ["wcag2a", "wcag2aa"] });
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), label).toEqual([]);
}

it("the ⋯ sheet's Progression row sets his step and 'two in a row'; reset brings back the default with UNDO", async () => {
  const day = await startDay();
  await submitCheckIn(day.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  const screen = await render(<TrainScreen />);
  await screen.getByRole("button", { name: "START WORKOUT" }).click();
  await expect.element(screen.getByRole("spinbutton", { name: /^Set \d+ weight in pounds$/ })).toBeVisible();
  const sheet = await openExerciseSheet(screen, "Machine Chest Press");

  // TRAIN's folds keep the 16 px floor (the shared disclosure row is 15 px elsewhere).
  for (const el of document.querySelectorAll<HTMLElement>(".train-operator .disclosure-row")) {
    expect(parseFloat(getComputedStyle(el).fontSize), `${el.textContent} is 16 px`).toBeGreaterThanOrEqual(16);
  }
  expect(document.querySelectorAll(".train-operator .disclosure-row").length).toBeGreaterThan(0);
  const row = sheet.getByRole("button", { name: /^PROGRESSION/ });
  await expect.element(row).toHaveTextContent("Up 10 lb after one session at the top of 8-12");
  await row.click();
  await sheet.getByRole("button", { name: "2.5 LB" }).click();
  await sheet.getByRole("button", { name: "After two sessions in a row at the top" }).click();
  await expect.element(row).toHaveTextContent("Up 2.5 lb after two sessions in a row at the top of 8-12");
  expect(getProgressionRule("machine-chest-press")).toEqual({ stepLbs: 2.5, sessionsAtTop: 2 });
  await noClipping("Progression open");

  // His own number.
  await sheet.getByRole("button", { name: "OTHER" }).click();
  await sheet.getByRole("spinbutton", { name: "Your step, in pounds" }).fill("7.5");
  await sheet.getByRole("button", { name: "SAVE STEP" }).click();
  await expect.element(row).toHaveTextContent("Up 7.5 lb after two sessions in a row at the top of 8-12");

  await sheet.getByRole("button", { name: "RESET TO DEFAULT" }).click();
  await expect.element(row).toHaveTextContent("Up 10 lb after one session at the top of 8-12");
  expect(getProgressionRule("machine-chest-press")).toBeNull();
  await sheet.getByRole("button", { name: "UNDO" }).click();
  await expect.element(row).toHaveTextContent("Up 7.5 lb after two sessions in a row at the top of 8-12");
});
