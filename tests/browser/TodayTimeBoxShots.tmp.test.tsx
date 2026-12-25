import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { startDay, updateSchedulePattern } from "../../src/application/commands";
import { saveEatingWindowSettings } from "../../src/application/eatingWindow";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { TodayScreen } from "../../src/ui/screens/today/TodayScreen";
import "../../src/ui/styles/global.css";

/**
 * P-TIME FP-T1 on TODAY (Dec 25, after YOU's #970): the Eating Window card's MOVE TODAY and fast-time fixes take the
 * shared typed 24-hour box, four digits, in place of the phone's AM/PM wheel. Sat Nov 14 2026 is a Week A work night.
 */
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
const on = { enabled: true, eatingHours: 10, opensAt: { WORK: "14:00", RECOVERY: "14:00", OFF: "10:00" }, safetyCheckedAt: at(14, 16).toISOString() };

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(14, 16, 31));
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
  await page.viewport(360, 900);
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

const shout = (name: string, b64: string) => {
  for (let i = 0; i * 3000 < b64.length; i++) console.log(`PSHOT|${name}|${i}|${b64.slice(i * 3000, (i + 1) * 3000)}`);
  console.log(`PSHOT|${name}|END|${b64.length}`);
};

it("temporary: 360 px shot of MOVE TODAY's typed box", async () => {
  await saveEatingWindowSettings(on);
  await startDay(at(14, 16, 30).toISOString());
  vi.setSystemTime(at(15, 0, 5));
  localStorage.setItem("beyond.orientation.v1", "seen");
  const screen = await render(<TodayScreen onOpenLife={() => {}} />);
  const card = screen.getByRole("region", { name: "Eating window" });
  await card.getByRole("button", { name: "MOVE TODAY" }).click();
  await card.getByRole("textbox", { name: "Today it opens at" }).fill("1230");
  const group = card.getByRole("group", { name: "Move today's window" });
  await expect.element(group).toBeVisible();
  shout("today-eating-move-timebox-360", await page.screenshot({ save: false, element: card.element() as HTMLElement }));
});
