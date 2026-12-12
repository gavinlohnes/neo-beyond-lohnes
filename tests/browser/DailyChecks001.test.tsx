import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { startDay } from "../../src/application/commands";
import { getHabitAnswer } from "../../src/application/habitCommands";
import { saveQuitHabit } from "../../src/application/quitCommands";
import { getQuitSummary } from "../../src/application/quitQueries";
import { db } from "../../src/persistence/db";
import { DailyChecksScreen } from "../../src/ui/screens/more/DailyChecksScreen";
import { App } from "../../src/app/App";
import "../../src/ui/screens/more/operator.css";

/**
 * GRAYSON-DAILY-CHECKS-001 (L16b): YOU › Daily checks. One tap to answer, tap again to clear, UNDO; a past day fixed
 * with UNDO; a watch walk pre-lit and saved only on CONFIRM ALL; the two-week line once; 320/360/412 px with axe; no
 * streak words.
 */
const at = (day: number) => new Date(2026, 11, day, 17).toISOString();
beforeEach(async () => { vi.useFakeTimers({ toFake: ["Date"] }); await page.viewport(320, 900); });
afterEach(() => { cleanup(); vi.useRealTimers(); window.scrollTo(0, 0); });

async function fits(width: number) {
  await page.viewport(width, 900);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  for (const control of document.querySelectorAll<HTMLElement>(".daily-checks button, .daily-checks input, .daily-checks select")) {
    if (!control.getClientRects().length) continue;
    expect(control.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  }
  expect((await axe.run(document.querySelector(".daily-checks")!)).violations).toEqual([]);
}
const habitIdNamed = async (name: string) => (await db.habits.toArray()).find((h) => h.name === name)!.id;

describe("GRAYSON-DAILY-CHECKS-001 L16b", () => {
  it("SET UP, answer in one tap, tap again to clear, UNDO; fits 320, 360 and 412 with no axe violations", async () => {
    vi.setSystemTime(new Date(2026, 11, 9, 20));
    await saveQuitHabit({ name: "Alcohol" });
    const day = await startDay(at(9));
    const screen = await render(<DailyChecksScreen active />);
    await screen.getByRole("button", { name: "SET UP DAILY CHECKS" }).click();
    await expect.element(screen.getByText("3 to answer today")).toBeVisible();
    const light = await habitIdNamed("Light exercise");

    await screen.getByRole("button", { name: "Done: Light exercise" }).click();
    await expect.element(screen.getByRole("button", { name: "Done: Light exercise" })).toHaveAttribute("aria-pressed", "true");
    await expect.element(screen.getByText("2 to answer today")).toBeVisible();
    expect(await getHabitAnswer(light, day.id)).toBe("DONE");
    await screen.getByRole("button", { name: "Done: Light exercise" }).click();
    await expect.element(screen.getByText("Light exercise, today: Not recorded.")).toBeVisible();
    expect(await getHabitAnswer(light, day.id)).toBe("UNRECORDED");
    await screen.getByRole("button", { name: "UNDO" }).click();
    await expect.element(screen.getByText("Undone.")).toBeVisible();
    expect(await getHabitAnswer(light, day.id)).toBe("DONE");

    await screen.getByRole("button", { name: "No alcohol: Alcohol" }).click();
    await expect.element(screen.getByRole("button", { name: "No alcohol: Alcohol" })).toHaveAttribute("aria-pressed", "true");
    expect((await getQuitSummary(day.id))!.cleanToday).toBe(true);
    // L16c: the quit row's check is "Had a drink" (tests/browser/DrinkCheck001.test.tsx).
    await expect.element(screen.getByRole("button", { name: "Had a drink: Alcohol" })).toHaveAttribute("aria-pressed", "false");

    for (const width of [320, 360, 412]) await fits(width);
    const text = document.querySelector(".daily-checks")!.textContent!.toLowerCase();
    for (const word of ["streak", "missed", "failed", "perfect", "great job"]) expect(text).not.toContain(word);
  });

  it("a past day: step back, answer, UNDO; tapping a week square opens that day", async () => {
    vi.setSystemTime(new Date(2026, 11, 7, 20)); const monday = await startDay(at(7));
    vi.setSystemTime(new Date(2026, 11, 9, 20)); await startDay(at(9));
    const screen = await render(<DailyChecksScreen active />);
    await screen.getByRole("button", { name: "SET UP DAILY CHECKS" }).click();
    const vig = await habitIdNamed("Vigorous exercise");

    await screen.getByRole("button", { name: "Previous day" }).click();
    await expect.element(screen.getByRole("heading", { name: "Tue, Dec 8" })).toBeVisible();
    await expect.element(screen.getByText("No day record for this day, so it can't be answered here.").first()).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Done: Vigorous exercise" })).toBeDisabled();

    await screen.getByRole("group", { name: "Vigorous exercise, 7 lived days" }).getByRole("button", { name: /^Mon, Dec 7: Not recorded/ }).click();
    await expect.element(screen.getByRole("heading", { name: "Mon, Dec 7" })).toBeVisible();
    await screen.getByRole("button", { name: "Didn't do it: Vigorous exercise" }).click();
    await expect.element(screen.getByText("Vigorous exercise, Mon, Dec 7: Didn't do it.")).toBeVisible();
    expect(await getHabitAnswer(vig, monday.id)).toBe("NOT_DONE");
    await screen.getByRole("button", { name: "UNDO" }).click();
    await expect.element(screen.getByText("Undone.")).toBeVisible();
    expect(await getHabitAnswer(vig, monday.id)).toBe("UNRECORDED");
    await screen.getByRole("button", { name: "Next day" }).click();
    await screen.getByRole("button", { name: "Next day" }).click();
    await expect.element(screen.getByRole("heading", { name: "Today" })).toBeVisible();
  });

  it("a watch walk shows pre-lit, is not saved, and CONFIRM ALL saves it with UNDO", async () => {
    vi.setSystemTime(new Date(2026, 11, 9, 20));
    const day = await startDay(at(9));
    const start = new Date(2026, 11, 9, 18), end = new Date(2026, 11, 9, 18, 25);
    await db.externalWorkouts.put({
      id: "walk-1", dataOriginPackage: "com.garmin.android.apps.connectmobile", lastModifiedTime: end.toISOString(), exerciseType: 79,
      kind: "WALK", title: null, startTime: start.toISOString(), endTime: end.toISOString(), startZoneOffsetSeconds: null, endZoneOffsetSeconds: null,
      distanceMeters: null, averageSpeedMetersPerSecond: null, heartRateAvgBpm: null, heartRateMaxBpm: null, elevationGainedMeters: null,
      activeCaloriesKcal: null, exportedAt: end.toISOString(),
    });
    const screen = await render(<DailyChecksScreen active />);
    await screen.getByRole("button", { name: "SET UP DAILY CHECKS" }).click();
    const light = await habitIdNamed("Light exercise");
    await expect.element(screen.getByText("From your watch: Walk, 25 min. Not saved until you tap ✓.")).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Done: Light exercise" })).toHaveAttribute("data-prefilled", "true");
    expect(await getHabitAnswer(light, day.id)).toBe("UNRECORDED");

    await screen.getByRole("button", { name: "CONFIRM ALL (1)" }).click();
    await expect.element(screen.getByText("Saved from your records.")).toBeVisible();
    expect(await getHabitAnswer(light, day.id)).toBe("DONE");
    await screen.getByRole("button", { name: "UNDO" }).click();
    await expect.element(screen.getByText("Undone.")).toBeVisible();
    expect(await getHabitAnswer(light, day.id)).toBe("UNRECORDED");
  });

  it("the two-week line shows once; KEEP silences it", async () => {
    vi.setSystemTime(new Date(2026, 11, 1, 20));
    const screen = await render(<DailyChecksScreen active />);
    await screen.getByRole("button", { name: "SET UP DAILY CHECKS" }).click();
    await expect.element(screen.getByRole("button", { name: "Done: Light exercise" })).toBeVisible();
    await screen.unmount();
    vi.setSystemTime(new Date(2026, 11, 14, 20));
    const later = await render(<DailyChecksScreen active />);
    await expect.element(later.getByText("You haven't used Light exercise in two weeks. Keep it on your checks?")).toBeVisible();
    await later.getByRole("button", { name: "KEEP" }).click();
    await expect.element(later.getByText("Light exercise stays.")).toBeVisible();
    await expect.element(later.getByText("You haven't used Vigorous exercise in two weeks. Keep it on your checks?")).toBeVisible();
  });

  it("YOU › Daily checks is one tap from the YOU landing; FUEL › Eating window links to it", async () => {
    (globalThis as { __beyondWelcome?: boolean }).__beyondWelcome = false;
    vi.setSystemTime(new Date(2026, 11, 9, 20));
    await page.viewport(360, 800);
    const screen = await render(<App />);
    const nav = screen.getByRole("navigation", { name: "Primary" });
    await nav.getByRole("button", { name: "YOU", exact: true }).click();
    await screen.getByRole("group", { name: "YOU shortcuts" }).getByRole("button", { name: "Daily checks", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "SET UP DAILY CHECKS" })).toBeVisible();

    await nav.getByRole("button", { name: "FUEL", exact: true }).click();
    // L17b: FUEL renders after the tab switch; read the section once it's there (it was read too early on a full run).
    const visibleSetup = () => [...document.querySelectorAll<HTMLDetailsElement>("#workspace-FUEL details.eating-setup")].find((e) => e.getClientRects().length);
    await expect.poll(visibleSetup).toBeTruthy();
    const setup = visibleSetup()!;
    setup.querySelector<HTMLElement>("summary")!.click();
    await expect.poll(() => setup.open).toBe(true);
    await screen.getByRole("button", { name: "DAILY CHECKS", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "SET UP DAILY CHECKS" })).toBeVisible();
  });
});
