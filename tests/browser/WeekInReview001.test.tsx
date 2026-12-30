import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { db } from "../../src/persistence/db";
import { logEvent, newId } from "../../src/application/commands";
import { WeekInReview } from "../../src/ui/screens/review/WeekInReview";
import { seedRotation } from "./helpers/rotation";
import { DEFAULT_NUTRITION_TARGETS } from "../../src/engine/nutritionTargets";

/**
 * GRAYSON-WEEKLY-REVIEW-V2-001 (Gavin, 2026-12-28 "Build v2"): WEEK IN REVIEW on eight weeks of invented rotation data.
 * The header, the seven cells, GOAL, NIGHTS, the tiles, DELTA NOTICED, WEEK AHEAD and the one red button; plain facts;
 * no sideways scroll at 412/360/320; tapping a night opens it; nothing is written.
 * VITE_WEEK_IN_REVIEW_SHOTS=<dir> (inside the repo) saves screenshots.
 */
const SHOTS = import.meta.env.VITE_WEEK_IN_REVIEW_SHOTS as string | undefined;

beforeEach(async () => {
  await seedRotation();
  await db.nutritionTargets.put({ ...DEFAULT_NUTRITION_TARGETS, id: "current", goalWeightLbs: 180 });
  const from = new Date(2026, 9, 19).getTime(), to = new Date(2026, 9, 26).getTime();
  const nights = (await db.beyondDays.toArray()).filter((d) => d.workContext === "WORK" && Date.parse(d.startedAt) >= from && Date.parse(d.startedAt) < to);
  for (const d of nights) { const commandId = newId(); await logEvent(d.id, "NIGHT_TAG_SET", { commandId, tag: "BUSY" }, "USER", commandId); }
  vi.setSystemTime(new Date(2026, 9, 27, 17));
}, 120_000);
afterEach(() => { cleanup(); vi.useRealTimers(); });

it("shows the week on one screen, facts only, at 412/360/320", async () => {
  await page.viewport(412, 1400);
  const before = await db.events.count();
  const opened: string[] = [];
  let interview = 0;
  const screen = await render(<WeekInReview onOpenDay={(id) => opened.push(id)} onOpenInterview={() => interview++} onOpenInside={() => {}} onOpenMore={() => {}} />);
  await expect.element(screen.getByRole("heading", { name: /^WEEK IN REVIEW · \d NIGHTS?, \d OFF$/ })).toBeVisible();
  const strip = screen.getByRole("list", { name: "The week, night by night" }).element();
  expect(strip.querySelectorAll("li")).toHaveLength(7);
  await expect.element(screen.getByRole("heading", { name: "GOAL · 180 LB" })).toBeVisible();
  expect(screen.container.textContent).toMatch(/Week average 1\d\d\.\d lb · \d of \d weigh-ins? above 180/);
  expect(screen.container.textContent).toMatch(/your pace range \d\.\d–\d\.\d lb a week/);
  await expect.element(screen.getByRole("heading", { name: "NIGHTS" })).toBeVisible();
  await expect.element(screen.getByRole("heading", { name: /WEEK AHEAD/ })).toBeVisible();
  // One red button: the interview.
  const reds = [...screen.container.querySelectorAll(".btn-primary")];
  expect(reds.map((b) => b.textContent)).toEqual(["START WEEKLY INTERVIEW · 3 QUESTIONS"]);
  expect(screen.container.textContent).not.toMatch(/on track|score|grade|streak|should/i);
  // A night opens.
  const first = strip.querySelector<HTMLButtonElement>("button");
  expect(first).not.toBeNull();
  first!.click();
  expect(opened).toHaveLength(1);
  await screen.getByRole("button", { name: /START WEEKLY INTERVIEW/ }).click();
  expect(interview).toBe(1);
  for (const width of [412, 360, 320]) {
    await page.viewport(width, 1400);
    expect(document.documentElement.scrollWidth, `${width}`).toBeLessThanOrEqual(width);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/week-in-review-${width}.png`, element: screen.container.querySelector("section")! });
  }
  expect((await axe.run(screen.container, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
  // Earlier week, then back.
  await screen.getByRole("button", { name: "Earlier week" }).click();
  await expect.element(screen.getByRole("button", { name: "Later week" })).toBeEnabled();
  expect(await db.events.count()).toBe(before);
}, 120_000);

it("GRAYSON-GOAL-RANGE-001: with a low end set, GOAL shows his range and how many weigh-ins sat inside it", async () => {
  await db.nutritionTargets.put({ ...DEFAULT_NUTRITION_TARGETS, id: "current", goalWeightLbs: 180, goalWeightLowLbs: 175 });
  await page.viewport(360, 1400);
  const screen = await render(<WeekInReview onOpenDay={() => {}} onOpenInterview={() => {}} onOpenInside={() => {}} onOpenMore={() => {}} />);
  await expect.element(screen.getByRole("heading", { name: "GOAL · 175–180 LB" })).toBeVisible();
  expect(screen.container.textContent).toMatch(/above 180 · \d+ in your range/);
  expect(screen.container.querySelector(".wir-band__range")).not.toBeNull();
  expect(screen.getByRole("img", { name: /^Goal 175–180 lb; now/ }).element()).toBeTruthy();
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/week-in-review-range-360.png`, element: screen.container.querySelector<HTMLElement>("[aria-labelledby='wir-goal']")! });
}, 120_000);
