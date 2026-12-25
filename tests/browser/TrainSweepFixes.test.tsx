import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { endDay, startDay, submitCheckIn, updateSchedulePattern } from "../../src/application/commands";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import { holdToConfirm } from "./helpers/hold";
import "../../src/ui/styles/global.css";

/**
 * Dry-run sweep (Dec 25), TRAIN's four items at 360 px: the day line names the lived day, STRETCH fits, the two rest-buzz
 * settings say which is which, and the end card asks Delta. VITE_WALKTHROUGH_SHOTS=<dir> saves the PR screenshots.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const t = (day: number, h: number, m = 0) => new Date(2026, 9, day, h, m);
const settle = (ms = 300) => new Promise((r) => setTimeout(r, ms));
async function shot(name: string) { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); }

let dayId = "";
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  vi.setSystemTime(t(27, 16, 31));
  await updateSchedulePattern(schedule);
  const day = await startDay();
  dayId = day.id;
  await submitCheckIn(day.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  await page.viewport(360, 800);
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

it("after a Tue work night, TRAIN at Wed 06:15 names Tue's night, and STRETCH fits at 360 px", async () => {
  vi.setSystemTime(t(28, 6, 15));
  const screen = await render(<TrainScreen />);
  await expect.poll(() => document.querySelector("[data-train-day]")?.textContent ?? "").toContain("TUE, OCT 27");
  expect(document.querySelector("[data-train-day]")!.textContent).toContain("Night shift 18:00–06:00");
  const stretch = screen.getByRole("button", { name: /^Stretch/ });
  await expect.element(stretch).toBeVisible();
  const el = stretch.element() as HTMLElement;
  expect(el.scrollWidth, "STRETCH is cut off").toBeLessThanOrEqual(el.clientWidth);
  const row = document.querySelector(".train-start-row__acts") as HTMLElement;
  expect(row.scrollWidth, "Or start overflows").toBeLessThanOrEqual(row.clientWidth);
  await settle();
  await shot("train-home-0615-360");
});

it("the rest ring and the exercise list name the two rest buzzes apart, and the end card asks Delta", async () => {
  vi.setSystemTime(t(27, 19));
  const screen = await render(<TrainScreen />);
  await screen.getByRole("button", { name: "START WORKOUT" }).click();
  await screen.getByRole("spinbutton", { name: "Set 1 weight in pounds" }).fill("100");
  await screen.getByRole("spinbutton", { name: "Set 1 repetitions" }).fill("10");
  await screen.getByRole("button", { name: "DONE SET", exact: true }).click();
  await expect.element(screen.getByRole("button", { name: /^Buzz on this screen: (On|Off)$/ })).toBeVisible();
  await settle();
  await shot("rest-ring-360");
  await screen.getByRole("button", { name: /Exercises and finish$/ }).click();
  const alertSwitch = screen.getByRole("switch", { name: "Buzz and speak with the phone locked (Health Bridge)" });
  await expect.element(alertSwitch).toBeInTheDocument();
  expect(document.body.textContent).not.toContain("0.17");
  (alertSwitch.element() as HTMLElement).scrollIntoView({ block: "center" });
  await settle();
  await shot("exercise-list-360");
  await holdToConfirm(screen.getByRole("button", { name: "COMPLETE", exact: true }));
  await expect.element(screen.getByRole("button", { name: "ASK DELTA", exact: true })).toBeVisible();
  expect(screen.getByRole("button", { name: "ASK ALFRED" }).elements()).toHaveLength(0);
  await settle();
  await shot("end-card-360");
});

it("a day started after midnight still names the night it belongs to, like TODAY", async () => {
  vi.setSystemTime(t(28, 1, 50));
  await endDay(dayId);
  vi.setSystemTime(t(28, 2, 0));
  await startDay();
  await render(<TrainScreen />);
  await expect.poll(() => document.querySelector("[data-train-day]")?.textContent ?? "").toContain("TUE, OCT 27");
});

it("all four Or start buttons fit at 320 px", async () => {
  await page.viewport(320, 800);
  vi.setSystemTime(t(28, 6, 15));
  const screen = await render(<TrainScreen />);
  await expect.element(screen.getByRole("button", { name: /^Stretch/ })).toBeVisible();
  for (const b of document.querySelectorAll<HTMLElement>(".train-start-row__acts > button")) expect(b.scrollWidth, b.textContent ?? "").toBeLessThanOrEqual(b.clientWidth);
  const row = document.querySelector(".train-start-row__acts") as HTMLElement;
  expect(row.scrollWidth, "Or start overflows at 320 px").toBeLessThanOrEqual(row.clientWidth);
});
