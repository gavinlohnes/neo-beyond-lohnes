import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { App } from "../../src/app/App";
import { performDueDayRollover, startDay, updateSchedulePattern } from "../../src/application/commands";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { openLogTarget } from "./helpers/logSheet";

/**
 * GRAYSON-POLISH-001 P-TIME, second PR. FP-M6: the log sheets' TODAY and YESTERDAY chips carry the night's date under
 * the word, A3's one label ("Wed, Oct 28"), even at 02:00 when the calendar says the 29th. VITE_WALKTHROUGH_SHOTS=<dir>
 * saves a 360 px screenshot.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 27, 16, 35));
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
  await startDay();
  vi.setSystemTime(new Date(2026, 9, 28, 16, 40));
  await performDueDayRollover();
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

it("FP-M6: TODAY and YESTERDAY show their nights' dates; at 02:00 TODAY is still the night of Wed, Oct 28", async () => {
  await page.viewport(360, 800);
  vi.setSystemTime(new Date(2026, 9, 29, 2, 0));
  const screen = await render(<App />);
  if (document.querySelector(".shift-change")) await screen.getByRole("button", { name: "CONTINUE", exact: true }).click();
  await openLogTarget(screen, "WATER");
  const day = screen.getByRole("dialog", { name: "WATER", exact: true }).getByRole("group", { name: "Day" });
  // The words stay the buttons' names; the date sits under each.
  await expect.element(day.getByRole("button", { name: "TODAY", exact: true })).toHaveTextContent("TODAYWed, Oct 28");
  await expect.element(day.getByRole("button", { name: "YESTERDAY", exact: true })).toHaveTextContent("YESTERDAYTue, Oct 27");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/time/log-day-chips-dated-360.png` });
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
});
