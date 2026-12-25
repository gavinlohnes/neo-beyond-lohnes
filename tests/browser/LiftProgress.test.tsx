import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { startDay } from "../../src/application/commands";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { RecordsList } from "../../src/ui/screens/train/RecordsList";
import "../../src/ui/styles/global.css";

/**
 * GRAYSON-LIFT-PROGRESS-001 at 360 px: RECORDS › a lift › EST. MAX shows his estimated max per session, the first and
 * last dates, his best ever beside LiftHistory's recent estimate, and the view's own words. TOP SET is unchanged.
 * Synthetic data only.
 */
const settle = (ms = 300) => new Promise((r) => setTimeout(r, ms));

async function finished(weight: number, reps: number) {
  const day = await startDay();
  const s = await startWorkout(day.id, "A", "STANDARD", { overrideConfirmed: true });
  await logSet(day.id, s.id, "machine-chest-press", 1, weight, reps);
  await completeWorkout(day.id, s.id, "STANDARD", "COMPLETED", 45);
}

async function noClipping(label: string) {
  await settle();
  expect(document.documentElement.scrollWidth, `${label}: no sideways scroll`).toBeLessThanOrEqual(window.innerWidth);
  for (const el of document.querySelectorAll<HTMLElement>(".strength-curve__views .chip, .strength-curve__dates, [data-best-estimate], [data-curve-summary]")) {
    const r = el.getBoundingClientRect();
    expect(r.right, `${label}: ${el.textContent} fits`).toBeLessThanOrEqual(window.innerWidth + 0.5);
    expect(el.scrollWidth, `${label}: ${el.textContent} not cut`).toBeLessThanOrEqual(el.clientWidth + 1);
  }
  const r = await axe.run(document.querySelector(".train-lift-history")!, { runOnly: ["wcag2a", "wcag2aa"] });
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), label).toEqual([]);
}

beforeEach(async () => { await page.viewport(360, 800); });
afterEach(async () => { await cleanup(); });

describe("GRAYSON-LIFT-PROGRESS-001", () => {
  it("EST. MAX shows the estimate per session, both dates and his best ever next to the recent estimate; TOP SET is unchanged", async () => {
    await finished(160, 6);   // est. 192: his best, older than the last three sessions
    await finished(100, 10);  // 133
    await finished(105, 10);  // 140
    await finished(100, 10);  // 133
    const screen = await render(<RecordsList onClose={() => {}} />);
    await screen.getByRole("button", { name: /^Machine Chest Press: .*Show its strength curve$/ }).first().click();

    // TOP SET first, as today.
    await expect.element(screen.getByRole("button", { name: "TOP SET" })).toHaveAttribute("aria-pressed", "true");
    await expect.element(screen.getByText(/^160 lb \(.+\) → 100 lb \(.+\) over 4 sessions · \d PR sessions?$/)).toBeVisible();
    expect(document.querySelectorAll(".strength-curve__dates span")).toHaveLength(2);
    await expect.element(screen.getByText(/^Best estimated max ever: 192 lb \(160 × 6, .+\)$/)).toBeVisible();
    // The recent line keeps its words and its last three sessions.
    await expect.element(screen.getByText(/^Estimated 1-rep max from recent sessions: about 140 lb, from 105 lb × 10/)).toBeVisible();
    await noClipping("TOP SET");
    console.log(`LIFTSHOT top-set-360 ${await page.screenshot({ save: false } as never)}`);

    await screen.getByRole("button", { name: "EST. MAX" }).click();
    await expect.element(screen.getByRole("button", { name: "EST. MAX" })).toHaveAttribute("aria-pressed", "true");
    await expect.element(screen.getByText(/^Estimated max 192 lb \(.+\) → 133 lb \(.+\) over 4 sessions · \d PR sessions?$/)).toBeVisible();
    await expect.element(screen.getByRole("img", { name: /Strength curve/ })).toBeVisible();
    await expect.element(screen.getByText(/^Best estimated max ever: 192 lb/)).toBeVisible();
    await noClipping("EST. MAX");
    console.log(`LIFTSHOT est-max-360 ${await page.screenshot({ save: false } as never)}`);

    await screen.getByRole("button", { name: "TOP SET" }).click();
    await expect.element(screen.getByText(/^160 lb \(.+\) → 100 lb/)).toBeVisible();
  });

  it("with one session there are no chips and no chart, and the best line still shows", async () => {
    await finished(100, 10);
    const screen = await render(<RecordsList onClose={() => {}} />);
    await screen.getByRole("button", { name: /^Machine Chest Press: .*Show its strength curve$/ }).first().click();
    await expect.element(screen.getByText(/^One session so far: 100 lb/)).toBeVisible();
    expect(document.querySelector(".strength-curve__views")).toBeNull();
    expect(document.querySelector(".strength-curve__dates")).toBeNull();
    await expect.element(screen.getByText(/^Best estimated max ever: 133 lb \(100 × 10, .+\)$/)).toBeVisible();
  });
});
