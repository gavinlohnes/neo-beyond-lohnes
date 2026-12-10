import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import "../../src/ui/screens/more/operator.css";
import { TodayScreen } from "../../src/ui/screens/today/TodayScreen";
import { DailyChecksScreen } from "../../src/ui/screens/more/DailyChecksScreen";
import { TodayQuietSettings } from "../../src/ui/screens/more/TodayQuietSettings";
import { completeShiftDown, markWorkEnded, startDay, startShiftDown, updateSchedulePattern } from "../../src/application/commands";
import { answerCheck, getDailyChecks, setUpDailyChecks } from "../../src/application/dailyChecks";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { LogNightLine } from "../../src/ui/screens/today/LogNightLine";

/**
 * GRAYSON-DAILY-CHECKS-001 L16h · "Log the night: N checks." After COMPLETE SHIFT DOWN on Sun Nov 15 2026 06:40 (the
 * night shift of the lived day that began Sat Nov 14 16:30), TODAY's quiet lines carry one muted line while a daily
 * check is unanswered on that day. Tapping opens Daily checks on that day, so the answers land there, even after the
 * 16:30 rollover. No red button, never above NEXT, and its switch sits with the other quiet lines. Invented data.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
const q = (sel: string) => document.querySelector(sel);

let nightId = "";
async function fixture({ shiftDown = true } = {}) {
  localStorage.setItem("beyond.orientation.v1", "seen-elsewhere");
  localStorage.setItem("beyond.logNudge.v1", JSON.stringify({ enabled: false }));
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(14, 16, 31));
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
  nightId = (await startDay(at(14, 16, 30).toISOString())).id;
  await setUpDailyChecks();
  vi.setSystemTime(at(15, 6, 5));
  await markWorkEnded(nightId);
  if (shiftDown) {
    vi.setSystemTime(at(15, 6, 30));
    const started = await startShiftDown(nightId, 10);
    vi.setSystemTime(at(15, 6, 40));
    await completeShiftDown(nightId, started);
  }
  vi.setSystemTime(at(15, 6, 45));
}
const habitRows = async () => (await getDailyChecks()).rows.filter((r): r is Extract<typeof r, { kind: "HABIT" }> => r.kind === "HABIT");
async function unansweredOnNight() {
  const view = await getDailyChecks();
  const i = view.dates.findIndex((d) => d.dayId === nightId);
  return view.rows.filter((r) => r.kind !== "EATING" && r.days[i]!.applies && r.days[i]!.answer === "UNRECORDED").length;
}
async function today(onOpenDailyChecks = vi.fn()) {
  const screen = await render(<TodayScreen onOpenLife={() => {}} onOpenDailyChecks={onOpenDailyChecks} />);
  await expect.poll(() => q(".today-quiet-lines")).not.toBeNull();
  return screen;
}

beforeEach(() => { localStorage.clear(); });
afterEach(async () => { await cleanup(); vi.useRealTimers(); window.scrollTo(0, 0); });

describe("L16h · Log the night on TODAY", () => {
  for (const width of [320, 360, 412]) it(`${width} px: after shift down, one muted line names the unanswered checks; no red; below NEXT; axe clean`, async () => {
    await page.viewport(width, 900);
    await fixture();
    const count = await unansweredOnNight();
    expect(count).toBeGreaterThan(0);
    const open = vi.fn();
    const screen = await today(open);
    const text = `Log the night: ${count} ${count === 1 ? "check" : "checks"}.`;
    await expect.element(screen.getByRole("button", { name: `${text} Open Daily checks on that day` })).toBeVisible();
    const line = q("[data-log-night]")!;
    expect(line.closest('[data-quiet-line="LOG_NIGHT"]')).not.toBeNull();
    // No second red: the line is a plain text link, and TODAY's red buttons are the same with it as without it.
    expect(line.querySelector(".btn-primary")).toBeNull();
    const next = q('[aria-label="Next action"]');
    if (next) expect(next.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const button = line.querySelector("button")!;
    expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    expect(parseFloat(getComputedStyle(button).fontSize)).toBeGreaterThanOrEqual(16);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    const r = await axe.run(q(".today-quiet-lines")!, { runOnly: ["wcag2a", "wcag2aa"], rules: { "color-contrast": { enabled: false } } });
    expect(r.violations.map((v) => v.id)).toEqual([]);
    if (SHOTS && width === 360) {
      await page.viewport(360, Math.min(2400, Math.ceil((line as HTMLElement).getBoundingClientRect().bottom + window.scrollY + 120)));
      await new Promise((r) => setTimeout(r, 200));
      await page.screenshot({ path: `${SHOTS}/l16h-log-night-360.png` });
      await page.viewport(width, 900);
    }
    await screen.getByRole("button", { name: `${text} Open Daily checks on that day` }).click();
    expect(open).toHaveBeenCalledWith(nightId);
  });

  it("not before shift down, and gone once every check of the night is answered", async () => {
    await fixture({ shiftDown: false });
    const before = await today();
    await new Promise((r) => setTimeout(r, 300));
    expect(q("[data-log-night]")).toBeNull();
    await before.unmount();

    await fixture();
    for (const row of await habitRows()) await answerCheck(row.habitId, "DONE", nightId);
    expect(await unansweredOnNight()).toBe(0);
    await today();
    await new Promise((r) => setTimeout(r, 300));
    expect(q("[data-log-night]")).toBeNull();
  });

  it("L16i (review N1): out of view the count is dropped, so coming back never shows the old number", async () => {
    await fixture();
    const started = at(14, 16, 30).toISOString();
    const line = (active: boolean) => <LogNightLine dayId={nightId} dayStartedAt={started} now={at(15, 6, 45)} active={active} onOpen={() => {}} />;
    const screen = await render(line(true));
    const before = await unansweredOnNight();
    await expect.poll(() => q("[data-log-night]")?.textContent).toBe(`Log the night: ${before} checks.`);
    await screen.rerender(line(false));
    expect(q("[data-log-night]")).toBeNull();
    await answerCheck((await habitRows())[0]!.habitId, "DONE", nightId);
    await screen.rerender(line(true));
    expect(q("[data-log-night]")?.textContent ?? "").not.toContain(`${before} checks`);
    await expect.poll(() => q("[data-log-night]")?.textContent).toBe(`Log the night: ${before - 1} ${before - 1 === 1 ? "check" : "checks"}.`);
  });

  it("its switch sits with the other quiet lines, after First at home; off, it never shows", async () => {
    const settings = await render(<TodayQuietSettings />);
    const names = [...document.querySelectorAll(".today-quiet-settings__name")].map((n) => n.textContent);
    expect(names.indexOf("Log the night (after shift down)")).toBe(names.indexOf("First at home") + 1);
    await settings.getByRole("button", { name: "Show Log the night (after shift down)" }).click();
    await settings.unmount();
    await fixture();
    localStorage.setItem("beyond.todayQuiet.v1", JSON.stringify({ ...JSON.parse(localStorage.getItem("beyond.todayQuiet.v1") ?? "{}"), off: ["LOG_NIGHT"] }));
    await today();
    await new Promise((r) => setTimeout(r, 300));
    expect(q("[data-log-night]")).toBeNull();
  });
});

describe("L16h · Daily checks opened from the line lands on the ending day", () => {
  for (const [label, time] of [["06:45, after the shift", at(15, 6, 45)], ["17:00, after the 16:30 rollover", at(15, 17)]] as const) {
    it(`${label}: the night's day, and a tap answers that day`, async () => {
      await fixture();
      vi.setSystemTime(time);
      const screen = await render(<DailyChecksScreen active focusDay={{ dayId: nightId, key: 1 }} />);
      const first = (await habitRows())[0]!;
      await expect.element(screen.getByRole("button", { name: `Done: ${first.name}` })).toBeVisible();
      const heading = screen.getByRole("heading", { level: 2 });
      if (time.getHours() >= 17) await expect.element(heading).not.toHaveTextContent("Today");
      else await expect.element(heading).toHaveTextContent("Today");
      await screen.getByRole("button", { name: `Done: ${first.name}` }).click();
      await expect.poll(async () => {
        const view = await getDailyChecks();
        const row = view.rows.find((r) => r.kind === "HABIT" && r.habitId === first.habitId) as Extract<typeof first, { kind: "HABIT" }>;
        const night = view.dates.findIndex((d) => d.dayId === nightId);
        return [row.days[night]!.answer, view.dates.at(-1)!.dayId === nightId ? "same" : row.days.at(-1)!.answer];
      }).toEqual(["DONE", time.getHours() >= 17 ? "UNRECORDED" : "same"]);
    });
  }
});
