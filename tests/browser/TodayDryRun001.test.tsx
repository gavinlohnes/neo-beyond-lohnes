import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import "../../src/ui/styles/global.css";
import { TodayScreen } from "../../src/ui/screens/today/TodayScreen";
import { startDay, updateSchedulePattern } from "../../src/application/commands";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";

/**
 * Dry-run sweep of 2026-12-25 (the "One night in BEYOND" walk on made-up data), TODAY item #4: after the last shift of
 * a run, at 07:15, the stay-late line named "bed about 03:00" as if tonight's bed had passed. It now says the times are
 * for his days off. Tue Oct 27 2026 is Week A's last night before two days off, so the plan is STAY LATE.
 */
beforeEach(async () => {
  await page.viewport(360, 800);
  try { localStorage.clear(); sessionStorage.clear(); } catch { /* ignore */ }
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 1, 12));
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

it("#4: at 07:15 after the last shift, the flip line names its times as the days-off ones", async () => {
  vi.setSystemTime(new Date(2026, 9, 27, 16, 40)); await startDay();
  vi.setSystemTime(new Date(2026, 9, 28, 7, 15));
  await render(<TodayScreen onOpenLife={() => {}} onOpenCave={() => {}} />);
  await expect.poll(() => document.querySelector(".redesign-today [data-flip-line]")?.textContent ?? "").toBe("Days off: bed about 03:00, up about 12:00.");
  expect(document.body.textContent).not.toContain("Stay late: bed about 03:00");
});
