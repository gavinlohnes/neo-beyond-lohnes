import { openExerciseList, openExerciseSheet } from "./helpers/trainLayout";
/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { resolveTemplateExercises } from "../../src/application/customTemplateQueries";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import { WORKOUT_TEMPLATES } from "../../src/domain/workout/types";
import { holdToConfirm } from "./helpers/hold";

/**
 * GRAYSON-SWAP-SCOPE-001 (L11), the brief's phone check: in Workout A, SWAP the leg press, tap FROM NOW ON, pick a
 * suggestion. "Saved to Workout A." shows with UNDO. Finish: the end card doesn't ask. "Also in Workout C." shows for
 * the triceps pressdown, with JUST A and A AND C. VITE_WALKTHROUGH_SHOTS=<dir> saves the PR screenshots.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const GREEN = { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 } as const;
const settle = (ms = 120) => new Promise<void>((r) => setTimeout(r, ms));
const ids = (list: readonly { exerciseId: string }[]) => list.map((ex) => ex.exerciseId);
const sheet = () => document.querySelector<HTMLElement>("[data-swap-sheet]")!;

async function fits(label: string, root: HTMLElement, name: string) {
  for (const width of [320, 360, 412]) {
    await page.viewport(width, SHOTS ? 2000 : 900);
    await settle();
    expect(document.documentElement.scrollWidth, `${label} at ${width}`).toBeLessThanOrEqual(width);
    for (const b of root.querySelectorAll<HTMLElement>("button")) {
      if (b.offsetParent !== null) expect(b.getBoundingClientRect().height, `${label} ${width} ${b.textContent}`).toBeGreaterThanOrEqual(44);
    }
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}.png`, element: root });
  }
  await page.viewport(360, 900);
  const r = await axe.run(root, { runOnly: ["wcag2a", "wcag2aa"] });
  expect(r.violations.map((v) => v.id), label).toEqual([]);
}

async function liveA() {
  const day = await startDay();
  await submitCheckIn(day.id, GREEN);
  const screen = await render(<TrainScreen />);
  await screen.getByRole("button", { name: "START WORKOUT" }).click();
  await expect.element(screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" })).toBeVisible();
  return screen;
}

async function openSwap(screen: Awaited<ReturnType<typeof liveA>>, name: string) {
  await (await openExerciseList(screen)).getByRole("button", { name: new RegExp(`^${name} — `) }).click();
  await openExerciseSheet(screen, name);
  await screen.getByRole("button", { name: `Swap ${name}` }).click();
  await expect.poll(() => sheet()?.querySelectorAll(".routine-picker__choice").length ?? 0).toBeGreaterThan(0);
  await expect.poll(() => sheet().querySelector("[data-swap-scope]") !== null).toBe(true);
}

beforeEach(async () => { await page.viewport(360, 900); localStorage.clear(); });
afterEach(async () => { await cleanup(); });

describe("GRAYSON-SWAP-SCOPE-001 swap for today only, or from now on", () => {
  it("FROM NOW ON saves into Workout A at once with UNDO, and the end card doesn't ask", async () => {
    const screen = await liveA();
    await openSwap(screen, "Leg Press");
    const keep = screen.getByRole("radiogroup", { name: "Keep this swap" });
    await expect.element(keep.getByRole("radio", { name: "TODAY ONLY" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radiogroup", { name: /^Also in / }).elements()).toHaveLength(0);
    await keep.getByRole("radio", { name: "FROM NOW ON" }).click();
    await expect.element(screen.getByText(/goes into Workout A in this slot/)).toBeVisible();
    await fits("swap sheet, from now on", sheet(), "swap-from-now-on");

    const picked = sheet().querySelector(".routine-picker__choice span")!.textContent!;
    await screen.getByRole("button", { name: new RegExp(`^${picked}`) }).first().click();
    const receipt = screen.getByRole("status").filter({ hasText: "Saved to Workout A." });
    await expect.element(receipt).toBeVisible();
    await expect.poll(async () => (await resolveTemplateExercises("A", "STANDARD"))[2]!.name).toBe(picked);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/swap-saved-360.png`, element: receipt.element() as HTMLElement });

    // UNDO puts A back; today's swap stays.
    await receipt.getByRole("button", { name: "UNDO" }).click();
    await expect.element(screen.getByText(/Workout A is back as it was\. The swap is for today only\./)).toBeVisible();
    await expect.poll(async () => JSON.stringify(await resolveTemplateExercises("A", "STANDARD"))).toBe(JSON.stringify(WORKOUT_TEMPLATES.A!.exercises));
    await expect.element(screen.getByRole("heading", { name: picked, exact: true })).toBeVisible();

    // Log a set on the first exercise (so the order done matches the routine) and finish: the swap was decided at the
    // swap, so nothing is asked.
    await (await openExerciseList(screen)).getByRole("button", { name: /^Machine Chest Press — / }).click();
    await screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" }).fill("90");
    await screen.getByRole("spinbutton", { name: "Set 1 repetitions" }).fill("10");
    await screen.getByRole("button", { name: "DONE SET", exact: true }).click();
    await holdToConfirm((await openExerciseList(screen)).getByRole("button", { name: "PARTIAL" }));
    await settle(400);
    expect(screen.getByRole("group", { name: "Changes to this workout" }).elements()).toHaveLength(0);
  });

  it("shows \"Also in Workout C.\" for the triceps pressdown; A AND C saves both", async () => {
    const screen = await liveA();
    await openSwap(screen, "Triceps Pressdown");
    await screen.getByRole("radiogroup", { name: "Keep this swap" }).getByRole("radio", { name: "FROM NOW ON" }).click();
    const also = screen.getByRole("radiogroup", { name: "Also in Workout C" });
    await expect.element(also.getByRole("radio", { name: "JUST A" })).toHaveAttribute("aria-checked", "true");
    await also.getByRole("radio", { name: "A AND C" }).click();
    await fits("swap sheet, also in C", sheet(), "swap-also-in");
    const picked = sheet().querySelector(".routine-picker__choice span")!.textContent!;
    await screen.getByRole("button", { name: new RegExp(`^${picked}`) }).first().click();
    await expect.element(screen.getByRole("status").filter({ hasText: "Saved to Workout A and Workout C." })).toBeVisible();
    await expect.poll(async () => (await resolveTemplateExercises("C", "STANDARD")).map((ex) => ex.name)).toContain(picked);
    expect(ids(await resolveTemplateExercises("A", "STANDARD"))).not.toContain("triceps-pressdown");
  });

  it("TODAY ONLY is two taps and leaves the routine as it was", async () => {
    const screen = await liveA();
    await openSwap(screen, "Leg Press");
    const picked = sheet().querySelector(".routine-picker__choice span")!.textContent!;
    await screen.getByRole("button", { name: new RegExp(`^${picked}`) }).first().click();
    await expect.element(screen.getByRole("heading", { name: picked, exact: true })).toBeVisible();
    expect(screen.getByText(/^Saved to /).elements()).toHaveLength(0);
    expect(await resolveTemplateExercises("A", "STANDARD")).toEqual(WORKOUT_TEMPLATES.A!.exercises);
  });
});
