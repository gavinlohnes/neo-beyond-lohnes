import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { logWater, startDay, updateSchedulePattern } from "../../src/application/commands";
import { createSavedMeal, logMeal } from "../../src/application/nutritionCommands";
import { saveShotPlan } from "../../src/application/shotLogCommands";
import { defaultShotPlan } from "../../src/domain/body/shotLog";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { db } from "../../src/persistence/db";

/**
 * GRAYSON-POLISH-001 P-LOG, his Layout B (first PR): the LOG sheet's night line, one red SAY IT TO DELTA, the 3 by 3 grid in
 * order of use with Shot greyed while off, the workout link, and JUST LOGGED, whose rows open the existing fix sheet.
 * VITE_WALKTHROUGH_SHOTS=<dir> saves 360 px screenshots.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
let dayId: string;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  // Tue Oct 13 2026 is a work night (shift 18:00 to 06:00); the day opened at 16:40.
  vi.setSystemTime(new Date(2026, 9, 13, 16, 40));
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
  dayId = (await startDay()).id;
  const bowl = await createSavedMeal({ name: "Chicken rice bowl", calories: 520, proteinG: 45, carbsG: 60, fatG: 10 });
  vi.setSystemTime(new Date(2026, 9, 13, 19, 30)); await logMeal(dayId, bowl.id, 1);
  vi.setSystemTime(new Date(2026, 9, 13, 23, 10)); await logWater(dayId, 16);
  vi.setSystemTime(new Date(2026, 9, 14, 1, 5)); await logWater(dayId, 12);
  vi.setSystemTime(new Date(2026, 9, 14, 2, 15)); await logWater(dayId, 8);
  vi.setSystemTime(new Date(2026, 9, 14, 4, 22));
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

async function openLog(width = 360) {
  await page.viewport(width, 800);
  const screen = await render(<App />);
  if (document.querySelector(".shift-change")) await screen.getByRole("button", { name: "CONTINUE", exact: true }).click();
  await screen.getByRole("button", { name: "Open LOG", exact: true }).click();
  const sheet = screen.getByRole("dialog", { name: "LOG", exact: true });
  await expect.element(sheet).toBeVisible();
  for (const animation of document.getAnimations()) animation.finish();
  return { screen, sheet };
}

for (const width of [320, 360, 412]) {
  it(`at ${width}px: the night line, one red SAY IT TO DELTA, the grid in order, Shot greyed while off`, async () => {
    const { sheet } = await openLog(width);
    // 04:22 on Wednesday still belongs to Tuesday's work night, and the shift runs to 06:00.
    await expect.element(sheet.getByText("Work night Tue, Oct 13 · 04:22 · on shift", { exact: true })).toBeVisible();
    expect([...sheet.element().querySelectorAll(".log-tile .log-tile__label")].map((el) => el.textContent))
      .toEqual(["MEAL", "WATER", "BODYWEIGHT", "PROTEIN", "SLEEP", "NOTE", "URGE", "SHOT", "CHECKS"]);
    const shot = sheet.element().querySelector<HTMLButtonElement>('[data-log-tile="shot"]')!;
    expect(shot.disabled).toBe(true);
    expect(shot.textContent).toContain("Turn on in YOU");
    // Red only on SAY IT TO DELTA: it is the sheet's one primary button.
    expect([...sheet.element().querySelectorAll<HTMLElement>(".btn-primary")].filter((el) => el.checkVisibility()).map((el) => el.textContent)).toEqual(["SAY IT TO DELTA"]);
    await expect.element(sheet.getByRole("button", { name: "Log a workout in TRAIN ›", exact: true })).toBeVisible();
    // Tiles stay 44 px or more, and the sheet never scrolls sideways.
    for (const tile of sheet.element().querySelectorAll<HTMLElement>(".log-tile")) expect(tile.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    // Every label fits whole on one line (no clipped BODYWEIGHT at 320 px).
    for (const label of sheet.element().querySelectorAll<HTMLElement>(".log-tile__label")) expect(label.scrollWidth, label.textContent!).toBeLessThanOrEqual(label.clientWidth);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    expect((await axe.run(sheet.element(), { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
    if (SHOTS && width === 360) await page.screenshot({ path: `${SHOTS}/log/log-sheet-layout-b-360.png` });
  });
}

it("JUST LOGGED shows this night's last three, newest first, and a row opens the fix sheet", async () => {
  const { screen, sheet } = await openLog();
  const just = sheet.getByRole("region", { name: "JUST LOGGED" });
  const rows = () => [...just.element().querySelectorAll(".log-just__row")].map((el) => el.getAttribute("aria-label"));
  await expect.poll(rows).toEqual(["Fix Water, 8 oz, 02:15", "Fix Water, 12 oz, 01:05", "Fix Water, 16 oz, 23:10"]);
  expect([...just.element().querySelectorAll(".log-just__fix")].map((el) => el.textContent)).toEqual(["Fix", "Fix", "Fix"]);
  await just.getByRole("button", { name: "Fix Water, 12 oz, 01:05", exact: true }).click();
  await expect.element(screen.getByRole("dialog", { name: /water/i }).last()).toBeVisible();
  // Opening the fix sheet logs nothing.
  expect(await db.events.where("type").equals("WATER_LOGGED").count()).toBe(3);
});

it("a tile opens the sheet it opened before, and Shot opens when the shot log is on", async () => {
  const { screen, sheet } = await openLog();
  await sheet.getByRole("button", { name: "WATER", exact: true }).click();
  await expect.element(screen.getByRole("button", { name: "+8 oz", exact: true })).toBeVisible();
  await cleanup();
  await saveShotPlan({ ...defaultShotPlan(), on: true });
  const again = await openLog();
  const shot = again.sheet.element().querySelector<HTMLButtonElement>('[data-log-tile="shot"]')!;
  expect(shot.disabled).toBe(false);
  expect(shot.textContent).not.toContain("Turn on in YOU");
  shot.click();
  await expect.element(again.screen.getByRole("dialog", { name: "SHOT", exact: true })).toBeVisible();
});

it("at 360 by 800 the sheet fits one screen down to JUST LOGGED's last row, with the hold hint showing", async () => {
  localStorage.removeItem("beyond.logHoldSeen");
  const { sheet } = await openLog();
  const foot = sheet.getByText("Hold +LOG on any tab for quick buttons.", { exact: true });
  await expect.element(foot).toBeVisible();
  expect(foot.element().getBoundingClientRect().bottom).toBeLessThanOrEqual(800);
  await expect.poll(() => sheet.element().querySelectorAll(".log-just__row").length).toBe(3);
  const last = sheet.element().querySelectorAll<HTMLElement>(".log-just__row")[2]!;
  expect(last.getBoundingClientRect().bottom).toBeLessThanOrEqual(800);
});
