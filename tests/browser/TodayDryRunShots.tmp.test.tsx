import { afterEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import "../../src/ui/styles/global.css";
import { App } from "../../src/app/App";
import { TodayScreen } from "../../src/ui/screens/today/TodayScreen";
import { setWorkContext, startDay, updateSchedulePattern } from "../../src/application/commands";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { todaySettled } from "./helpers/todaySettled";

/** Temporary: prints 360 px screenshots for the dry-run fixes PR into the CI log, to be decoded and committed. Removed before merge. */
async function dump(name: string, element?: Element) {
  const b64 = await page.screenshot({ save: false, ...(element ? { element } : {}) });
  for (let i = 0; i * 3000 < b64.length; i++) console.log(`PSHOT|${name}|${i}|${b64.slice(i * 3000, (i + 1) * 3000)}`);
  console.log(`PSHOT|${name}|END|${b64.length}`);
}
afterEach(async () => { await cleanup(); vi.useRealTimers(); try { localStorage.clear(); } catch { /* ignore */ } });
async function schedule() {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 1, 12));
  const { id: _id, createdAt: _c, updatedAt: _u, ...s } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(s);
}

it.skip("shot #6: TODAY at 18:10 on a work night, the messages line", async () => {
  try { localStorage.clear(); } catch { /* ignore */ }
  await page.viewport(360, 800);
  await schedule();
  vi.setSystemTime(new Date(2026, 9, 16, 16, 40));
  const day = await startDay(); await setWorkContext(day.id, "WORK", "MANUAL");
  vi.setSystemTime(new Date(2026, 9, 16, 18, 10));
  const screen = await render(<App />);
  await expect.element(screen.getByRole("button", { name: /^Messages: On shift\./ })).toBeVisible();
  await todaySettled();
  await new Promise((r) => setTimeout(r, 300));
  await dump("today-1810-messages-360x800");
});

it("shot #4: TODAY at 07:15 after the last shift, the flip line", async () => {
  try { localStorage.clear(); } catch { /* ignore */ }
  await page.viewport(360, 800);
  await schedule();
  vi.setSystemTime(new Date(2026, 9, 27, 16, 40)); await startDay();
  vi.setSystemTime(new Date(2026, 9, 28, 7, 15));
  await render(<TodayScreen onOpenLife={() => {}} onOpenCave={() => {}} />);
  await expect.poll(() => document.querySelector(".redesign-today [data-flip-line]")?.textContent ?? "").toContain("Days off");
  await todaySettled();
  const line = document.querySelector<HTMLElement>(".redesign-today [data-flip-line]")!;
  const block = (line.closest("section, .today-quiet-lines, .today-flip-front") as HTMLElement | null) ?? line.parentElement!;
  block.scrollIntoView({ block: "center" });
  await new Promise((r) => setTimeout(r, 300));
  await dump("today-0715-flip-line-block", block);
});
