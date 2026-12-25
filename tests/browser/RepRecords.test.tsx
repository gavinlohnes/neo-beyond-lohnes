import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { endDay, startDay } from "../../src/application/commands";
import { completeWorkout, logSet, startWorkout } from "../../src/application/trainCommands";
import { RecordsList } from "../../src/ui/screens/train/RecordsList";
import "../../src/ui/styles/global.css";

/** GRAYSON-REP-RECORDS-001 at 360 px: a lift's "Best at each rep count" fold. Synthetic data only. */
const settle = (ms = 300) => new Promise((r) => setTimeout(r, ms));
const at = (day: number, hour: number, minute = 0) => new Date(2026, 10, day, hour, minute);

async function finished(dayOfMonth: number, sets: [number, number][]) {
  vi.setSystemTime(at(dayOfMonth, 17));
  const day = await startDay(at(dayOfMonth, 17).toISOString());
  vi.setSystemTime(at(dayOfMonth, 18));
  const s = await startWorkout(day.id, "A", "STANDARD", { overrideConfirmed: true });
  for (const [i, [weight, reps]] of sets.entries()) {
    vi.setSystemTime(at(dayOfMonth, 18, i + 1));
    await logSet(day.id, s.id, "machine-chest-press", i + 1, weight, reps);
  }
  vi.setSystemTime(at(dayOfMonth, 18, 40));
  await completeWorkout(day.id, s.id, "STANDARD", "COMPLETED", 45);
  vi.setSystemTime(at(dayOfMonth + 1, 16, 59));
  await endDay(day.id);
}

beforeEach(async () => { vi.useFakeTimers({ toFake: ["Date"] }); await page.viewport(360, 800); });
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

describe("GRAYSON-REP-RECORDS-001", () => {
  it("RECORDS › a lift shows the fold with its count; opened, each row reads its best for that many reps or more", async () => {
    await finished(3, [[130, 8], [145, 10]]);
    await finished(10, [[160, 5], [100, 12]]);
    const screen = await render(<RecordsList onClose={() => {}} />);
    await screen.getByRole("button", { name: /^Machine Chest Press: .*Show its strength curve$/ }).first().click();
    const summary = screen.getByText("Best at each rep count · 4", { exact: true });
    await expect.element(summary).toBeVisible();
    expect(document.querySelectorAll(".train-rep-records li")).toHaveLength(0); // closed: no rows in the page
    await summary.click();
    await expect.element(screen.getByText("5 reps: 160 lb (Nov 10)", { exact: true })).toBeVisible();
    await expect.element(screen.getByText("8 reps: 145 lb (10 reps, Nov 3)", { exact: true })).toBeVisible();
    await expect.element(screen.getByText("10 reps: 145 lb (Nov 3)", { exact: true })).toBeVisible();
    await expect.element(screen.getByText("12 reps: 100 lb (Nov 10)", { exact: true })).toBeVisible();

    await settle();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
    // The summary uses TRAIN's shared disclosure row as RECORDS does; the rows he reads keep the 16 px floor.
    for (const el of document.querySelectorAll<HTMLElement>(".train-rep-records li")) {
      expect(el.getBoundingClientRect().right, `${el.textContent} fits`).toBeLessThanOrEqual(window.innerWidth + 0.5);
      expect(parseFloat(getComputedStyle(el).fontSize), `${el.textContent} is 16 px or more`).toBeGreaterThanOrEqual(16);
    }
    const r = await axe.run(document.querySelector(".train-lift-history")!, { runOnly: ["wcag2a", "wcag2aa"] });
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    console.log(`REPSHOT rep-records-360 ${await page.screenshot({ save: false } as never)}`);
  });
});
