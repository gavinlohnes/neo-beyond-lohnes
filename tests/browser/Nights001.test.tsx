import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { db } from "../../src/persistence/db";
import { MoreScreen } from "../../src/ui/screens/more/MoreScreen";
import { WeekInReview } from "../../src/ui/screens/review/WeekInReview";
import { seedNights } from "../helpers/nightsSeed";

/**
 * GRAYSON-SHIFT-TIMELINE-001 slice C: YOU › NIGHTS on made-up work nights (Oct 1–26 2026, default rotation), and the
 * 8-week line on WEEK IN REVIEW. Facts only; nothing is written; no sideways scroll at 360.
 * VITE_NIGHTS_SHOTS=<dir> (inside the repo) saves screenshots.
 */
const SHOTS = import.meta.env.VITE_NIGHTS_SHOTS as string | undefined;
const NEVER = /score|grade|streak|should|great|good job|bad|poor|failed|missed/i;

beforeEach(async () => {
  await seedNights((n) => (n % 3 === 0 ? 20 : n % 4 === 1 ? null : 0), (n) => (n % 3 === 0 ? "BUSY" : n % 3 === 1 ? "CALM" : null));
}, 120_000);
afterEach(async () => { await cleanup(); vi.useRealTimers(); localStorage.clear(); await page.viewport(1280, 800); });

it("lists each night by week with in, out, its name and OPEN DAY, under one pattern line", async () => {
  await page.viewport(360, 900);
  const before = await db.events.count();
  const screen = await render(<MoreScreen initialView="NIGHTS" />);
  const nights = screen.getByRole("region", { name: "Your nights" });
  await expect.element(nights.getByText(/^Out on time \d+ of \d+ nights you marked · usually out 06:00 · \d+ of the \d+ late ones you called busy\.$/)).toBeVisible();
  await expect.element(nights.getByRole("heading", { name: "WEEK OF OCT 26" })).toBeVisible();
  await expect.element(nights.getByText("In 18:02 · out 06:20 (+20 min)").first()).toBeVisible();
  await expect.element(nights.getByText("Busy", { exact: true }).first()).toBeVisible();
  await expect.element(nights.getByText("Mon, Oct 26 · 1st night")).toBeVisible();
  await expect.element(nights.getByText("Thu, Oct 22 · 2nd night")).toBeVisible();
  expect(nights.element().textContent).not.toMatch(NEVER);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  expect((await axe.run(nights.element(), { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/nights-360.png` });
  // OPEN DAY goes to that day, and BACK TO NIGHTS comes back.
  await nights.getByRole("button", { name: "Open Thu, Oct 22" }).click();
  await screen.getByRole("button", { name: "BACK TO NIGHTS" }).click();
  await expect.element(screen.getByRole("region", { name: "Your nights" })).toBeVisible();
  expect(await db.events.count()).toBe(before);
});

it("review of #1120: a day opened some other way after Nights never says BACK TO NIGHTS", async () => {
  await page.viewport(360, 900);
  const screen = await render(<MoreScreen initialView="NIGHTS" navigationRequest={0} />);
  await screen.getByRole("region", { name: "Your nights" }).getByRole("button", { name: "Open Thu, Oct 22" }).click();
  await expect.element(screen.getByRole("button", { name: "BACK TO NIGHTS" })).toBeVisible();
  // He leaves by tapping YOU again (a new navigation request), then opens a day from the weekly review.
  await screen.rerender(<MoreScreen initialView="REVIEW" navigationRequest={1} />);
  const week = screen.getByRole("list", { name: "The week, night by night" });
  await expect.element(week).toBeVisible();
  week.element().querySelector<HTMLButtonElement>("button")!.click();
  await expect.element(screen.getByRole("button", { name: "BACK TO REVIEW" })).toBeVisible();
  expect(screen.container.textContent).not.toContain("BACK TO NIGHTS");
});

it("WEEK IN REVIEW says the 8-week line and opens NIGHTS", async () => {
  await page.viewport(360, 1400);
  let opened = 0;
  const screen = await render(<WeekInReview onOpenNights={() => opened++} onOpenInside={() => {}} onOpenMore={() => {}} />);
  const line = screen.getByText(/^Last 8 weeks\. Out on time \d+ of \d+ nights you marked/);
  await expect.element(line).toBeVisible();
  await screen.getByRole("button", { name: "NIGHTS ›" }).click();
  expect(opened).toBe(1);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  if (SHOTS) await page.screenshot({ element: screen.getByRole("group", { name: "NIGHTS" }).element() as HTMLElement, path: `${SHOTS}/week-in-review-nights-360.png` });
});
