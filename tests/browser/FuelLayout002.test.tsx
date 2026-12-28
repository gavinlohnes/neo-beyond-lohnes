/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { resetBootSequenceForTests } from "../../src/ui/components/BootSequence";
import { startDay, updateSchedulePattern } from "../../src/application/commands";
import { getEatingWindowSettings, saveEatingWindowSettings } from "../../src/application/eatingWindow";
import { createSavedMeal, logMeal } from "../../src/application/nutritionCommands";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { settleVisuals } from "./helpers/settleVisuals";
import { settleShiftBySchedule } from "../../src/application/shiftBySchedule";

/**
 * GRAYSON-POLISH-001 P-FUEL slice 3: F8 (the eating window, off, is one line with "Turn on"; on, a second line says
 * where today's window stands; its form comes after; Daily checks moves out of it to its own row), F7 (Food history
 * opens as its own view with Back, the day strip at the top) and Layout A's "Plan my meals" as a plain row. Synthetic
 * meals only. VITE_WALKTHROUGH_SHOTS=<dir> saves 360 px screenshots.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
type Screen = Awaited<ReturnType<typeof render>>;
const fuel = () => document.querySelector<HTMLElement>("#workspace-FUEL")!;
const shown = (el: Element | null) => !!el && el.getClientRects().length > 0;
const nav = (screen: Screen) => screen.getByRole("navigation", { name: "Primary" });

async function openFuel(): Promise<Screen> {
  const screen = await render(<App />);
  await nav(screen).getByRole("button", { name: "FUEL", exact: true }).click();
  await expect.element(screen.getByRole("heading", { name: /^Today's meals/ })).toBeVisible();
  return screen;
}
async function shot(name: string, el: HTMLElement) {
  if (!SHOTS) return;
  await settleVisuals(el);
  await page.screenshot({ path: `${SHOTS}/fuel/${name}-360.png`, element: el });
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  await page.viewport(360, 800);
  vi.setSystemTime(new Date(2026, 11, 14, 16, 31));
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
  const day = await startDay(new Date(2026, 11, 14, 16, 30).toISOString());
  const bowl = await createSavedMeal({ name: "Chicken rice bowl", calories: 520, proteinG: 45, carbsG: 51, fatG: 13 });
  vi.setSystemTime(new Date(2026, 11, 14, 19, 30));
  await logMeal(day.id, bowl.id, 1);
  vi.setSystemTime(new Date(2026, 11, 14, 20, 0));
  // GRAYSON-SHIFT-TIMELINE-001: Monday 20:00 is inside the scheduled shift; record its start before the app opens so FUEL
  // isn't re-read under the test.
  await settleShiftBySchedule();
});
afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
  resetBootSequenceForTests();
  window.history.replaceState(null, "", window.location.pathname);
});

describe("P-FUEL slice 3 · F8 the eating window", () => {
  it("off: a tile with Turn on beside water; Turn on opens the private questions and turns nothing on by itself", async () => {
    const screen = await openFuel();
    const head = fuel().querySelector<HTMLElement>(".eating-head")!;
    const summary = head.querySelector("summary")!;
    const turnOn = screen.getByRole("button", { name: "Turn on", exact: true });
    await expect.element(turnOn).toBeVisible();
    // Off, the tile is the name, OFF and Turn on, beside water (slice 4); the form (and DAILY CHECKS) aren't on the page.
    const s = summary.getBoundingClientRect(), b = turnOn.element().getBoundingClientRect();
    expect(b.top).toBeGreaterThanOrEqual(s.bottom - 1);
    expect(b.height).toBeGreaterThanOrEqual(44);
    expect(head.getBoundingClientRect().bottom).toBeLessThanOrEqual(fuel().querySelector('[data-dash="water"]')!.getBoundingClientRect().bottom + 1);
    expect(summary.textContent).toBe("EATING WINDOW · OFF");
    expect(head.querySelector("fieldset")).toBeNull();
    expect([...fuel().querySelectorAll("button")].some((x) => x.textContent === "DAILY CHECKS")).toBe(false);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
    expect((await axe.run(head, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
    await shot("eating-window-off-line", head);

    await turnOn.click();
    await expect.element(screen.getByRole("group", { name: "Before you start" })).toBeVisible();
    await expect.element(turnOn).not.toBeInTheDocument();
    expect(head.querySelector<HTMLDetailsElement>("details")!.open).toBe(true);
    expect((await getEatingWindowSettings())?.enabled ?? false).toBe(false);
  });

  it("off with a safety check already on record: Turn on opens the form with its own TURN ON, not the questions", async () => {
    await saveEatingWindowSettings({ enabled: false, eatingHours: 10, opensAt: { WORK: "14:00", RECOVERY: "14:00", OFF: "10:00" }, safetyCheckedAt: new Date(2026, 11, 1).toISOString() });
    const screen = await openFuel();
    await screen.getByRole("button", { name: "Turn on", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "TURN ON", exact: true })).toBeVisible();
    expect(document.querySelector('[aria-label="Before you start"]')).toBeNull();
    expect((await getEatingWindowSettings())?.enabled).toBe(false);
  });

  it("on: a second line says where today's window stands, and there's no Turn on", async () => {
    await saveEatingWindowSettings({ enabled: true, eatingHours: 10, opensAt: { WORK: "14:00", RECOVERY: "14:00", OFF: "10:00" }, safetyCheckedAt: new Date(2026, 11, 1).toISOString() });
    const screen = await openFuel();
    await expect.poll(() => fuel().querySelector("[data-eating-status]")?.textContent ?? null).toMatch(/^(Open · \d+ h \d\d m left · closes \d\d:\d\d|Opens \d\d:\d\d · closes \d\d:\d\d|Fasting \d+ h \d\d m.*)$/);
    await expect.element(screen.getByRole("button", { name: "Turn on", exact: true })).not.toBeInTheDocument();
    const head = fuel().querySelector<HTMLElement>(".eating-head")!;
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
    await shot("eating-window-on-line", head);
  });

  it("Daily checks is its own row under Meal tools and opens YOU › Daily checks", async () => {
    const screen = await openFuel();
    await screen.getByRole("list", { name: "More food tools" }).getByRole("button", { name: /^Daily checks/ }).click();
    await expect.element(nav(screen).getByRole("button", { name: "YOU", exact: true })).toHaveAttribute("aria-current", "page");
  });
});

describe("P-FUEL slice 3 · F7 Food history as its own view", () => {
  it("opens with the day strip at the top and nothing else of FUEL; Back returns to FUEL on the Food history button", async () => {
    const screen = await openFuel();
    const button = screen.getByRole("group", { name: "Food tools" }).getByRole("button", { name: "Food history", exact: true });
    await button.click();
    const heading = screen.getByRole("heading", { name: "Food history", exact: true });
    await expect.element(heading).toHaveFocus();
    // FUEL's page is out of the way: no totals, meals, saved meals or tools under the history.
    expect(shown(fuel().querySelector("#fuel-today-meals"))).toBe(false);
    expect(shown(fuel().querySelector('[aria-label="Food tools"]'))).toBe(false);
    expect(shown(fuel().querySelector(".eating-head"))).toBe(false);
    // Back on the title row, below the sticky header (not under it), then the day strip.
    const back = screen.getByRole("button", { name: "‹ Back", exact: true });
    const strip = fuel().querySelector('.food-history [aria-label="Seven lived days"]')!;
    const header = [...fuel().querySelectorAll(".field-header")].find((el) => el.getClientRects().length)!;
    await expect.poll(() => back.element().getBoundingClientRect().top >= header.getBoundingClientRect().bottom).toBe(true);
    const b = back.element().getBoundingClientRect(), h = heading.element().getBoundingClientRect();
    expect(b.bottom).toBeGreaterThan(h.top);
    expect(b.top).toBeLessThan(h.bottom);
    expect(h.bottom).toBeLessThanOrEqual(strip.getBoundingClientRect().top);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
    expect((await axe.run(fuel().querySelector(".fuel-history-view")!, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
    await shot("food-history-view", fuel().querySelector<HTMLElement>(".fuel-history-view")!);

    await back.click();
    await expect.element(button).toHaveFocus();
    expect(shown(fuel().querySelector("#fuel-today-meals"))).toBe(true);
    expect(fuel().querySelector(".fuel-history-view")).toBeNull();
  });

  it("leaving FUEL closes the view, so FUEL opens on its page next time", async () => {
    const screen = await openFuel();
    await screen.getByRole("group", { name: "Food tools" }).getByRole("button", { name: "Food history", exact: true }).click();
    await expect.element(screen.getByRole("heading", { name: "Food history", exact: true })).toHaveFocus();
    await nav(screen).getByRole("button", { name: "YOU", exact: true }).click();
    await nav(screen).getByRole("button", { name: "FUEL", exact: true }).click();
    await expect.poll(() => shown(fuel().querySelector("#fuel-today-meals"))).toBe(true);
    expect(fuel().querySelector(".fuel-history-view")).toBeNull();
  });
});

describe("P-FUEL slice 3 · Plan my meals as a plain row", () => {
  it("sits with Meal tools as a row and opens the draft below it", async () => {
    const screen = await openFuel();
    const rows = screen.getByRole("list", { name: "More food tools" });
    const row = rows.getByRole("button", { name: /^Plan my meals/ });
    await row.click();
    const plan = fuel().querySelector<HTMLElement>("#fuel-meal-plan")!;
    expect(plan.getBoundingClientRect().top).toBeGreaterThan(rows.element().getBoundingClientRect().top);
    await expect.element(screen.getByRole("button", { name: "Draft a plan", exact: true })).toBeVisible();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
    await shot("plan-my-meals-row", fuel().querySelector<HTMLElement>(".fuel-rows[aria-label='More food tools']")!.parentElement!);
  });
});
