import { afterEach, beforeEach, expect, it } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { MuscleHistory } from "../../src/ui/screens/train/MuscleHistory";
import type { MuscleGroup } from "../../src/domain/workout/exerciseLibrary";
import "../../src/ui/styles/global.css";

/** GRAYSON-WEEKLY-SETS-001 at 360 px: each muscle's days line and its sets line, in words. Synthetic data only. */
const settle = (ms = 300) => new Promise((r) => setTimeout(r, ms));

beforeEach(async () => { await page.viewport(360, 800); });
afterEach(async () => { await cleanup(); });

it("each group shows its days line and its sets this week and last; a group with none says so; nothing is clipped", async () => {
  const muscles = new Map<MuscleGroup, number>([["Chest", 1], ["Back", 3], ["Legs", 0], ["Shoulders", 8]]);
  const muscleSets = new Map<MuscleGroup, { thisWeek: number; lastWeek: number }>([
    ["Chest", { thisWeek: 9, lastWeek: 12 }],
    ["Back", { thisWeek: 6, lastWeek: 0 }],
    ["Legs", { thisWeek: 10, lastWeek: 10 }],
    ["Shoulders", { thisWeek: 0, lastWeek: 4 }],
  ]);
  const screen = await render(<MuscleHistory muscles={muscles} muscleSets={muscleSets} />);
  await expect.element(screen.getByText("9 sets · last week 12", { exact: true })).toBeVisible();
  await expect.element(screen.getByText("6 sets · none last week", { exact: true })).toBeVisible();
  await expect.element(screen.getByText("No sets yet · last week 4", { exact: true })).toBeVisible();
  expect(screen.getByText("No sets this week or last", { exact: true }).elements().length).toBe(4); // Arms, Core, Glutes, Full Body
  await expect.element(screen.getByText(/Sets: working sets this week \(Monday to Sunday\) and last week\.$/)).toBeVisible();

  await settle();
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  for (const el of document.querySelectorAll<HTMLElement>("[data-week-sets]")) {
    expect(el.getBoundingClientRect().right, `${el.textContent} fits`).toBeLessThanOrEqual(window.innerWidth + 0.5);
    expect(el.scrollWidth, `${el.textContent} not cut`).toBeLessThanOrEqual(el.clientWidth + 1);
  }
  for (const el of document.querySelectorAll<HTMLElement>("[data-week-sets]")) {
    expect(parseFloat(getComputedStyle(el).fontSize), `${el.textContent} is 16 px or more (TRAIN's floor)`).toBeGreaterThanOrEqual(16);
  }
  const r = await axe.run(document.querySelector(".muscle-history")!, { runOnly: ["wcag2a", "wcag2aa"] });
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
});

it("without the sets read it looks as before: no sets lines, no extra footnote", async () => {
  const screen = await render(<MuscleHistory muscles={new Map<MuscleGroup, number>([["Chest", 1]])} />);
  await expect.element(screen.getByText("1 day ago", { exact: true })).toBeVisible();
  expect(document.querySelector("[data-week-sets]")).toBeNull();
});

it("Arms and Legs show this week's sets by part, in words, at TRAIN's 16 px, and fit at 360 px", async () => {
  const muscles = new Map<MuscleGroup, number>([["Arms", 0], ["Legs", 2]]);
  const muscleSets = new Map<MuscleGroup, { thisWeek: number; lastWeek: number }>([["Arms", { thisWeek: 7, lastWeek: 6 }], ["Legs", { thisWeek: 9, lastWeek: 8 }]]);
  const muscleParts = new Map<MuscleGroup, { part: string; sets: number }[]>([
    ["Arms", [{ part: "Biceps", sets: 3 }, { part: "Triceps", sets: 4 }]],
    ["Legs", [{ part: "Quads", sets: 5 }, { part: "Hamstrings", sets: 3 }, { part: "Calves", sets: 1 }]],
  ]);
  const screen = await render(<MuscleHistory muscles={muscles} muscleSets={muscleSets} muscleParts={muscleParts} />);
  await expect.element(screen.getByText("Biceps 3 · Triceps 4", { exact: true })).toBeVisible();
  await expect.element(screen.getByText("Quads 5 · Hamstrings 3 · Calves 1", { exact: true })).toBeVisible();
  await expect.element(screen.getByText(/Arms and Legs also show this week's sets by part\.$/)).toBeVisible();
  await settle();
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  for (const el of document.querySelectorAll<HTMLElement>("[data-week-parts]")) {
    expect(el.getBoundingClientRect().right, `${el.textContent} fits`).toBeLessThanOrEqual(window.innerWidth + 0.5);
    expect(parseFloat(getComputedStyle(el).fontSize), `${el.textContent} is 16 px or more`).toBeGreaterThanOrEqual(16);
  }
  const parts = document.querySelectorAll<HTMLElement>("[data-week-parts] .muscle-history__keep");
  expect(parts.length).toBe(5);
  for (const el of parts) {
    // One line box: its height is under one and a half lines.
    const line = parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.2;
    expect(el.getBoundingClientRect().height, `"${el.textContent}" stays on one line`).toBeLessThan(line * 1.5);
  }
  const r = await axe.run(document.querySelector(".muscle-history")!, { runOnly: ["wcag2a", "wcag2aa"] });
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  console.log(`PARTSHOT fine-parts-360 ${await page.screenshot({ save: false } as never)}`);
});
