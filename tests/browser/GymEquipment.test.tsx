import { afterEach, beforeEach, expect, it } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import { getMissingEquipment, setMissingEquipment } from "../../src/application/gymEquipment";
import { ExercisePicker } from "../../src/ui/screens/train/RoutineEditor";
import { openExerciseSheet } from "./helpers/trainLayout";
import "../../src/ui/styles/global.css";

/** GRAYSON-GYM-EQUIPMENT-001 at 360 px: SWAP › CHANGE › BARBELL leaves barbell moves out of the suggestions. */
const settle = (ms = 300) => new Promise((r) => setTimeout(r, ms));
beforeEach(async () => { localStorage.clear(); await page.viewport(360, 800); });
afterEach(async () => { await cleanup(); localStorage.clear(); });

it("SWAP's 'Not at my gym' line marks Barbell and the suggestions refresh without barbell moves", async () => {
  const day = await startDay();
  await submitCheckIn(day.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  const screen = await render(<TrainScreen />);
  await screen.getByRole("button", { name: "START WORKOUT" }).click();
  await expect.element(screen.getByRole("spinbutton", { name: /^Set \d+ weight in pounds$/ })).toBeVisible();
  await openExerciseSheet(screen, "Machine Chest Press");
  await screen.getByRole("button", { name: "Swap Machine Chest Press" }).click();
  const sheet = document.querySelector<HTMLElement>("[data-swap-sheet]")!;
  const lines = () => [...sheet.querySelectorAll(".routine-picker__choice .meta")].map((e) => e.textContent ?? "");
  await expect.poll(() => lines().length).toBeGreaterThan(0);
  await expect.element(screen.getByText(/^Not at my gym: none/)).toBeVisible();
  expect(lines().some((l) => / · Barbell · /.test(l))).toBe(true);

  await screen.getByRole("button", { name: "Change not at my gym" }).click();
  await screen.getByRole("button", { name: "BARBELL" }).click();
  await expect.element(screen.getByText(/^Not at my gym: Barbell/)).toBeVisible();
  await expect.poll(() => lines().some((l) => / · Barbell · /.test(l))).toBe(false);
  expect(lines().length).toBeGreaterThan(0);
  expect(getMissingEquipment()).toEqual(["Barbell"]);

  await settle();
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  const gym = sheet.querySelector<HTMLElement>("[data-swap-gym]")!;
  for (const el of gym.querySelectorAll<HTMLElement>("p, button")) {
    expect(el.getBoundingClientRect().right, `${el.textContent} fits`).toBeLessThanOrEqual(window.innerWidth + 0.5);
    expect(parseFloat(getComputedStyle(el).fontSize), `${el.textContent} is 16 px or more`).toBeGreaterThanOrEqual(16);
  }
  const r = await axe.run(gym, { runOnly: ["wcag2a", "wcag2aa"] });
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
});

it("SEARCH and ADD EXERCISE's picker say when a library move uses equipment not at his gym, and hide nothing", async () => {
  setMissingEquipment(["Barbell"]);
  const screen = await render(<ExercisePicker title="Add an exercise" taken={new Set()} onPick={() => {}} onCancel={() => {}} />);
  const picker = document.querySelector<HTMLElement>("[data-routine-picker]")!;
  await screen.getByRole("searchbox").fill("squat");
  await expect.element(screen.getByRole("button", { name: /^Back Squat/ })).toBeVisible();
  const row = (name: RegExp) => [...picker.querySelectorAll<HTMLElement>(".routine-picker__choice")].find((b) => name.test(b.textContent ?? ""))!;
  expect(row(/^Back Squat/).textContent).toContain("Not at your gym (barbell)");
  expect(row(/^Bulgarian Split Squat/).textContent).not.toContain("Not at your gym");
  const tag = [...picker.querySelectorAll<HTMLElement>(".routine-picker__easy")].find((t) => t.textContent?.startsWith("Not at your gym"))!;
  expect(parseFloat(getComputedStyle(tag).fontSize)).toBeGreaterThanOrEqual(16);
  expect(tag.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth + 0.5);
});
