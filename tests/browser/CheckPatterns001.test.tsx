import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { logSleep, setWorkContext, startDay } from "../../src/application/commands";
import { answerCheck, setUpDailyChecks } from "../../src/application/dailyChecks";
import { db } from "../../src/persistence/db";
import { DailyChecksScreen } from "../../src/ui/screens/more/DailyChecksScreen";
import "../../src/ui/screens/more/operator.css";

/**
 * GRAYSON-DAILY-CHECKS-001 (L16i): patterns, not streaks. On Daily checks' 4w and 12w views, under the counts, a
 * "moved together" line with its counts and "(could be chance)", or a plain note when there isn't enough. 320/360/412 px
 * with axe; no streak words. VITE_WALKTHROUGH_SHOTS=<dir> saves the screenshot.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); await page.viewport(360, 900);
  await db.open(); await db.transaction("rw", db.tables, async () => { for (const t of db.tables) await t.clear(); });
});
afterEach(() => { cleanup(); vi.useRealTimers(); window.scrollTo(0, 0); });

async function fits(width: number) {
  await page.viewport(width, 900);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  expect((await axe.run(document.querySelector(".daily-checks")!)).violations).toEqual([]);
}

describe("L16i · patterns on the 4w and 12w views", () => {
  it("a line with counts once 8 work days a side are answered; fits 320, 360 and 412 with no axe violations", async () => {
    vi.setSystemTime(new Date(2026, 11, 1, 20));
    await startDay();
    const settings = (await setUpDailyChecks())!;
    const light = settings.checks.find((k) => k.startsWith("habit:"))!.slice("habit:".length);
    for (let i = 0; i < 16; i++) {
      vi.setSystemTime(new Date(2026, 11, 2 + i, 20));
      const day = await startDay();
      await setWorkContext(day.id, "WORK", "MANUAL");
      await answerCheck(light, i % 2 ? "NOT_DONE" : "DONE", day.id);
      await logSleep(day.id, i % 2 ? 400 + (i % 3) : 440 + (i % 3));
    }
    vi.setSystemTime(new Date(2026, 11, 18, 20));
    await startDay();
    const screen = await render(<DailyChecksScreen active />);
    await screen.getByRole("button", { name: "4w" }).click();
    const line = "On 8 work days with Light exercise, your sleep that day ran 40 minutes longer than on 8 work days without (could be chance).";
    await expect.element(screen.getByText(line)).toBeVisible();
    await expect.element(screen.getByText(/^A pattern, not proof/)).toBeVisible();
    for (const width of [320, 360, 412]) await fits(width);
    await page.viewport(360, 900);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/l16i-patterns-360.png`, element: document.querySelector("[data-pattern-lines]") as HTMLElement });
    await screen.getByRole("button", { name: "12w" }).click();
    await expect.element(screen.getByText(line)).toBeVisible();
    const text = document.querySelector(".daily-checks")!.textContent!.toLowerCase();
    for (const word of ["streak", "missed", "failed", "perfect", "great job"]) expect(text).not.toContain(word);
  });

  it("with too few answered days it says what a pattern needs, and shows no line", async () => {
    vi.setSystemTime(new Date(2026, 11, 9, 20));
    await startDay();
    await setUpDailyChecks();
    const screen = await render(<DailyChecksScreen active />);
    await screen.getByRole("button", { name: "4w" }).click();
    await expect.element(screen.getByText(/^Nothing has moved together clearly yet\. A pattern needs 8 answered days on each side/)).toBeVisible();
    expect(document.querySelectorAll(".pattern-lines__list li")).toHaveLength(0);
  });
});
