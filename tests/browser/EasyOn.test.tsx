import { afterEach, beforeEach, expect, it } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import { getEasyOnJoints, setEasyOnJoints } from "../../src/application/easyOn";
import { ExercisePicker } from "../../src/ui/screens/train/RoutineEditor";
import { createCustomExercise } from "../../src/application/exerciseLibraryCommands";
import { setMissingEquipment } from "../../src/application/gymEquipment";
import { openExerciseList, openExerciseSheet } from "./helpers/trainLayout";
import "../../src/ui/styles/global.css";

/** GRAYSON-EASY-ON-001 at 360 px: SWAP's "Go easy on" line; moves that ask a lot of a marked joint come last, tagged. */
const settle = (ms = 300) => new Promise((r) => setTimeout(r, ms));
beforeEach(async () => { localStorage.clear(); await page.viewport(360, 800); });
afterEach(async () => { await cleanup(); localStorage.clear(); });

it("marking ELBOWS puts elbow-heavy moves last with a plain tag, and fits at 360 px", async () => {
  // Synthetic setup: no dumbbells at this gym, so the arm list has elbow-heavy moves to show.
  setMissingEquipment(["Dumbbell"]);
  const day = await startDay();
  await submitCheckIn(day.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  const screen = await render(<TrainScreen />);
  await screen.getByRole("button", { name: "START WORKOUT" }).click();
  await expect.element(screen.getByRole("spinbutton", { name: /^Set \d+ weight in pounds$/ })).toBeVisible();
  await (await openExerciseList(screen)).getByRole("button", { name: /^Triceps Pressdown — / }).click();
  await openExerciseSheet(screen, "Triceps Pressdown");
  await screen.getByRole("button", { name: "Swap Triceps Pressdown" }).click();
  const sheet = document.querySelector<HTMLElement>("[data-swap-sheet]")!;
  const rows = () => [...sheet.querySelectorAll<HTMLElement>(".routine-picker__choice")];
  await expect.poll(() => rows().length).toBeGreaterThan(0);
  await expect.element(screen.getByText(/^Go easy on: none/)).toBeVisible();
  expect(sheet.querySelector(".train-swap__easy")).toBeNull();

  await screen.getByRole("button", { name: "Change go easy on" }).click();
  await screen.getByRole("button", { name: "ELBOWS" }).click();
  await expect.element(screen.getByText(/^Go easy on: Elbows/)).toBeVisible();
  expect(getEasyOnJoints()).toEqual(["Elbows"]);
  await expect.poll(() => sheet.querySelectorAll(".train-swap__easy").length).toBeGreaterThan(0);
  const tagged = rows().map((r) => r.querySelector(".train-swap__easy") !== null);
  // Once a tagged move appears, every move after it is tagged too.
  expect(tagged.slice(tagged.indexOf(true)).every(Boolean)).toBe(true);
  expect(sheet.querySelector(".train-swap__easy")!.textContent).toBe("Asks a lot of your elbows");

  await settle();
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  const gym = sheet.querySelector<HTMLElement>("[data-swap-gym]")!;
  for (const el of [...gym.querySelectorAll<HTMLElement>("p, button"), ...sheet.querySelectorAll<HTMLElement>(".train-swap__easy")]) {
    expect(el.getBoundingClientRect().right, `${el.textContent} fits`).toBeLessThanOrEqual(window.innerWidth + 0.5);
    expect(parseFloat(getComputedStyle(el).fontSize), `${el.textContent} is 16 px or more`).toBeGreaterThanOrEqual(16);
  }
  const r = await axe.run(sheet, { runOnly: ["wcag2a", "wcag2aa"] });
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
});

it("SEARCH and ADD EXERCISE's picker mark a move that asks a lot of a marked joint; his own are never marked", async () => {
  setEasyOnJoints(["Knees"]);
  // His own knee exercise: never marked, whatever it is.
  await createCustomExercise({ name: "Leg Press Machine Two", muscleGroup: "Legs", equipment: "Machine", repRangeLow: 8, repRangeHigh: 12 });
  const screen = await render(<ExercisePicker title="Add an exercise" taken={new Set()} onPick={() => {}} onCancel={() => {}} />);
  const picker = document.querySelector<HTMLElement>("[data-routine-picker]")!;
  await screen.getByRole("searchbox").fill("leg");
  await expect.element(screen.getByRole("button", { name: /^Leg Press/ }).first()).toBeVisible();
  const row = (name: RegExp) => [...picker.querySelectorAll<HTMLElement>(".routine-picker__choice")].find((b) => name.test(b.textContent ?? ""))!;
  // A/B/C's Leg Press (not his own "Leg Press Machine Two", which sorts first as his).
  expect(row(/^Leg PressIn Workout/).querySelector(".routine-picker__easy")?.textContent).toBe("Asks a lot of your knees");
  expect(row(/^Leg Curl/).querySelector(".routine-picker__easy")).toBeNull();
  await expect.poll(() => row(/^Leg Press Machine Two/) !== undefined).toBe(true);
  expect(row(/^Leg Press Machine Two/).querySelector(".routine-picker__easy")).toBeNull();
  const tag = picker.querySelector<HTMLElement>(".routine-picker__easy")!;
  expect(parseFloat(getComputedStyle(tag).fontSize)).toBeGreaterThanOrEqual(16);
  expect(tag.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth + 0.5);
});
