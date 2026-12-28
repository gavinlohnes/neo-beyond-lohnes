import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { db } from "../../src/persistence/db";
import { logWater, retimeWorkMark, startDay, submitCheckIn } from "../../src/application/commands";
import { getWorkMarks } from "../../src/application/queries";
import { seedRotation } from "./helpers/rotation";

/**
 * GRAYSON-SHIFT-TIMELINE-001 (Gavin, 2026-12-28: "Build the shift timeline"; "I approve. Make it happen."). Nothing is
 * tapped all night, on eight weeks of invented rotation data: the shift starts at 18:00 and ends at 06:00 by schedule,
 * TODAY's card counts to the end, and the next open asks "Ended at 06:00?" with KEEP and FIX.
 */
const SHOTS = import.meta.env.VITE_SHIFT_SHOTS as string | undefined;
const t = (day: number, h: number, m = 0) => new Date(2026, 9, day, h, m);

beforeEach(async () => {
  await seedRotation();
  vi.setSystemTime(t(27, 16, 45));
  const day = await startDay();
  vi.setSystemTime(t(27, 17)); await submitCheckIn(day.id, { energy: 3, stress: 3, mood: 3, soreness: 1, alcoholUrge: 0 });
  vi.setSystemTime(t(27, 18, 40)); await logWater(day.id, 16);
}, 120_000);
afterEach(() => { cleanup(); vi.useRealTimers(); });

async function open(at: Date, width: number) {
  await cleanup();
  await page.viewport(width, 900);
  vi.setSystemTime(at);
  const screen = await render(<App />);
  await expect.element(screen.getByRole("region", { name: "Mode" })).toBeVisible();
  return screen;
}
const dayId = async () => (await db.beyondDays.orderBy("startedAt").last())!.id;

it("19:11, nothing tapped: on the clock from 18:00 by schedule, and the card counts to 06:00", async () => {
  for (const width of [412, 360, 320]) {
    const screen = await open(t(27, 19, 11), width);
    await expect.poll(() => document.querySelector("[data-shift-timeline] .stl__meta")?.textContent ?? "").toBe("In 18:00 by schedule · out 06:00 · FIX");
    expect(document.querySelector("[data-shift-timeline] .stl__count")?.textContent).toBe("10:49LEFT");
    await expect.element(screen.getByRole("img", { name: "Tonight: shift 18:00 to 06:00, in 18:00 by schedule, now 19:11, 10:49 left." })).toBeVisible();
    // The night's marks sit on the bar: the 17:00 check-in and the 18:40 water.
    expect([...document.querySelectorAll(".stl__bar .stl__mark")].map((m) => m.className)).toEqual(expect.arrayContaining(["stl__mark stl__mark--check_in", "stl__mark stl__mark--water"]));
    // The ON THE CLOCK row and the red glow step aside for the card.
    expect(document.querySelector(".work-start--on")).toBeNull();
    expect(getComputedStyle(document.querySelector(".cc-sky")!).display).toBe("none");
    expect(document.documentElement.scrollWidth, `${width} overflows`).toBeLessThanOrEqual(width);
    expect((await axe.run(document.querySelector("section[aria-label=Mode]")!, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/shift-card-1911-${width}.png` });
  }
  const marks = await getWorkMarks(await dayId());
  expect(marks.started).toMatchObject({ occurredAt: t(27, 18).toISOString(), bySchedule: true });
  expect(await db.events.filter((e) => e.type === "WORK_PERIOD_STARTED").count()).toBe(1);
}, 180_000);

it("FIX opens the shift sheet", async () => {
  const screen = await open(t(27, 19, 11), 412);
  await screen.getByRole("button", { name: "Fix the shift's times" }).click();
  await expect.element(screen.getByRole("dialog", { name: /SHIFT/ })).toBeVisible();
}, 60_000);

it("05:00: STAYING LATE holds the 06:00 end; the tap ends it at the tap", async () => {
  let screen = await open(t(28, 5), 412);
  await screen.getByRole("button", { name: "STAYING LATE", exact: true }).click();
  await expect.element(screen.getByText("STAYING LATE · ENDS WHEN YOU TAP")).toBeVisible();
  screen = await open(t(28, 6, 20), 412);
  await expect.poll(() => document.querySelector("[data-shift-timeline] .stl__count")?.textContent ?? "").toBe("+0:20PAST 06:00");
  expect((await getWorkMarks(await dayId())).ended).toBeUndefined();
  // Past the scheduled end, SHIFT DOWN carries the one MARK WORK ENDED (REAL-DATA-001).
  await screen.getByRole("button", { name: "MARK WORK ENDED", exact: true }).click();
  await expect.poll(async () => (await getWorkMarks(await dayId())).ended?.occurredAt).toBe(t(28, 6, 20).toISOString());
  expect((await getWorkMarks(await dayId())).ended?.bySchedule).toBeUndefined();
}, 90_000);

it("07:30, nothing tapped all night: ended at 06:00 by schedule, and one line asks; KEEP settles it", async () => {
  for (const width of [412, 360, 320]) {
    await open(t(28, 7, 30), width);
    await expect.poll(() => document.querySelector("[data-shift-ended-check]")?.textContent ?? "").toMatch(/^Ended at 06:00\? Your schedule ended it; nothing was tapped\.KEEPFIX$/);
    expect(document.querySelector("[data-shift-timeline]")).toBeNull();
    expect(document.documentElement.scrollWidth, `${width} overflows`).toBeLessThanOrEqual(width);
    expect((await axe.run(document.querySelector("section[aria-label=Mode]")!, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/shift-ended-check-0730-${width}.png` });
  }
  expect((await getWorkMarks(await dayId())).ended).toMatchObject({ occurredAt: t(28, 6).toISOString(), bySchedule: true });
  const screen = await open(t(28, 7, 31), 412);
  const check = screen.getByRole("group", { name: "Shift end" });
  await check.getByRole("button", { name: "KEEP", exact: true }).click();
  await expect.element(check).not.toBeInTheDocument();
  await open(t(28, 7, 40), 412);
  await new Promise((r) => setTimeout(r, 800));
  expect(document.querySelector("[data-shift-ended-check]")).toBeNull();
}, 180_000);

it("after a FIX, a schedule mark is his own time: no \"by schedule\", and no second \"Ended at …?\"", async () => {
  await open(t(27, 19, 11), 412);
  await expect.poll(() => document.querySelector("[data-shift-timeline] .stl__meta")?.textContent ?? "").toBe("In 18:00 by schedule · out 06:00 · FIX");
  vi.setSystemTime(t(27, 19, 12));
  expect(await retimeWorkMark(await dayId(), "STARTED", t(27, 18, 10).toISOString())).toBe(true);
  await open(t(27, 19, 13), 412);
  await expect.poll(() => document.querySelector("[data-shift-timeline] .stl__meta")?.textContent ?? "").toBe("In 18:10 · out 06:00 · FIX");
  await open(t(28, 7, 30), 412);
  await expect.poll(() => document.querySelector("[data-shift-ended-check]")?.textContent ?? "").toMatch(/^Ended at 06:00\?/);
  vi.setSystemTime(t(28, 7, 31));
  expect(await retimeWorkMark(await dayId(), "ENDED", t(28, 6, 25).toISOString())).toBe(true);
  await open(t(28, 7, 32), 412);
  await expect.element(document.querySelector<HTMLElement>("section[aria-label=Mode]")!).toBeVisible();
  await new Promise((r) => setTimeout(r, 800));
  expect(document.querySelector("[data-shift-ended-check]")).toBeNull();
}, 120_000);
