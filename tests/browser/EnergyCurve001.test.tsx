import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/fonts";
import { App } from "../../src/app/App";
import { db } from "../../src/persistence/db";
import { startDay } from "../../src/application/commands";
import { seedLivedMonth, MONTH_NOW } from "./helpers/livedMonth";
import { settleShiftBySchedule } from "../../src/application/shiftBySchedule";

/**
 * ENERGY-CURVE-001 (Gavin, 2026-11-19, HARVEST-003 part 1, approved): TONIGHT'S ENERGY on TODAY, an estimate from your
 * Garmin sleep and the two-process model, labelled as one. Synthetic data only (BODY-DASH-001's month of Garmin sleep).
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
beforeEach(async () => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(MONTH_NOW); try { localStorage.clear(); } catch { /* ignore */ } });
afterEach(async () => { await cleanup(); vi.useRealTimers(); });
const settle = async () => { await new Promise((r) => setTimeout(r, 300)); for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish(); };
const panel = () => document.querySelector<HTMLElement>('[aria-label="Tonight\'s energy"]');

describe("ENERGY-CURVE-001", () => {
  it("draws tonight's energy from Garmin sleep, names the lowest stretch, labels it an estimate, and writes nothing", async () => {
    await seedLivedMonth();
    // GRAYSON-SHIFT-TIMELINE-001: opening the app records the shift's scheduled edges once; settle them first.
    await settleShiftBySchedule();
    const before = await db.events.count();
    await page.viewport(360, 800);
    await render(<App />);
    await expect.poll(() => panel()?.textContent ?? "").toContain("TONIGHT'S ENERGY");
    const el = panel()!;
    // T6: at 22:10 he's on shift, so tonight's energy waits behind MORE TODAY; open it to read the card.
    document.querySelector<HTMLButtonElement>(".redesign-today .today-more__toggle")?.click();
    await expect.poll(() => el.getClientRects().length).toBeGreaterThan(0);
    // Layout A ("1 A and A"): tonight sits after the next action and the numbers.
    const order = [...document.querySelectorAll(".redesign-today section[aria-label]")].map((n) => n.getAttribute("aria-label"));
    expect(order.indexOf("Next action")).toBeGreaterThanOrEqual(0);
    expect(order.indexOf("Next action")).toBeLessThan(order.indexOf("Today's numbers"));
    expect(order.indexOf("Today's numbers")).toBeLessThan(order.indexOf("Tonight's energy"));
    expect(el.textContent).toContain("ESTIMATE");
    expect(el.querySelector("h2#today-energy-title")).not.toBeNull();
    expect(el.querySelector(".today-energy__line")).not.toBeNull();
    expect(el.querySelector(".today-energy__now")).not.toBeNull();
    expect(el.querySelector("[data-energy-low]")?.textContent).toMatch(/^Lowest stretch \d\d:\d\d–\d\d:\d\d\.$/);
    expect(el.textContent).toContain("Not a measurement or a score");
    // GRAYSON-C4.1-ENERGY-CURVE-001 (Gavin, 2026-11-24: "Yes, rewrite that clause").
    expect(el.textContent).toContain("a 24-hour rhythm whose low sits about 1.5 hours before you wake from a night-time sleep and, on a run of day sleeps, moves later by at most half an hour a day, because most night workers' body clocks lag.");
    expect(el.textContent).not.toContain("before your usual wake.");
    expect(el.textContent).not.toMatch(/\d+ ?%|score of|\/100/);
    expect(await db.events.count()).toBe(before);
    if (SHOTS) { await settle(); await page.screenshot({ path: `${SHOTS}/energy-curve.png`, element: el }); }
    for (const width of [320, 360, 412, 1024]) {
      await page.viewport(width, 900); await settle();
      expect(el.scrollWidth, `${width}`).toBeLessThanOrEqual(el.clientWidth + 1);
      for (const p of el.querySelectorAll("p")) if (p.getClientRects().length) expect(parseFloat(getComputedStyle(p).fontSize), p.textContent ?? "").toBeGreaterThanOrEqual(16);
    }
    const result = await axe.run(el, { runOnly: ["wcag2a", "wcag2aa"] });
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  });

  it("without three Garmin main sleeps TODAY shows no energy card (T5: an empty card hides)", async () => {
    await startDay();
    await page.viewport(360, 800);
    const screen = await render(<App />);
    await expect.element(screen.getByRole("region", { name: "Next action" })).toBeVisible();
    // The estimate's read has landed: it leaves only a hidden mark, no card.
    await expect.poll(() => document.querySelector('.redesign-today [data-today-energy="none"]')).not.toBeNull();
    expect(panel()).toBeNull();
  });
});
