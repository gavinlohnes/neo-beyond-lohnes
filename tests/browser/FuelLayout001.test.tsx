/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { db } from "../../src/persistence/db";
import { App } from "../../src/app/App";
import { resetBootSequenceForTests } from "../../src/ui/components/BootSequence";
import { logWater, startDay } from "../../src/application/commands";
import { createSavedMeal, logMeal } from "../../src/application/nutritionCommands";
import { FIX_UNDO_MS } from "../../src/ui/hooks/useUndoWindow";
import { settleVisuals } from "./helpers/settleVisuals";

/**
 * GRAYSON-POLISH-001 P-FUEL slice 2: FUEL in his Layout A (the totals with "Change targets in YOU", then water and the
 * eating window, then the meals), A2 (a visible Fix label on each logged meal and water row), A6 (Food history's ADD A
 * MEAL TO THIS DAY is the outline button), F9 (the hydration chart says Start and End, not "16:30 NOW 16:30"), F10 (a
 * saved meal stays two lines at 360 px when logged) and A8 (water's "added" line and UNDO leave after FUEL's one undo
 * time). Synthetic meals only. VITE_WALKTHROUGH_SHOTS=<dir> saves 360 px screenshots.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
type Screen = Awaited<ReturnType<typeof render>>;

const fuel = () => document.querySelector<HTMLElement>("#workspace-FUEL")!;
const top = (selector: string) => fuel().querySelector(selector)!.getBoundingClientRect().top;
/** One line: shorter than two font sizes (two lines of any line height would pass it), as SavedMeals001a checks. */
const oneLine = (el: Element) => el.getBoundingClientRect().height > 0 && el.getBoundingClientRect().height < 2 * parseFloat(getComputedStyle(el).fontSize);

async function openFuel(): Promise<Screen> {
  const screen = await render(<App />);
  await screen.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: "FUEL", exact: true }).click();
  await expect.element(screen.getByRole("heading", { name: /^Today's meals/ })).toBeVisible();
  return screen;
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  await page.viewport(360, 800);
  vi.setSystemTime(new Date(2026, 11, 14, 19, 0));
  const day = await startDay();
  const bowl = await createSavedMeal({ name: "Chicken rice bowl", calories: 520, proteinG: 45, carbsG: 51, fatG: 13 });
  vi.setSystemTime(new Date(2026, 11, 14, 19, 30));
  await logMeal(day.id, bowl.id, 1);
  vi.setSystemTime(new Date(2026, 11, 14, 19, 45));
  await logWater(day.id, 16);
  vi.setSystemTime(new Date(2026, 11, 14, 20, 0));
});
afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
  resetBootSequenceForTests();
  window.history.replaceState(null, "", window.location.pathname);
});

describe("P-FUEL slice 2 · Layout A", () => {
  it("puts the saved meals under the totals, then water and the eating window, then Today's meals and the buttons", async () => {
    const screen = await openFuel();
    expect(top('[data-dash="nutrition"]')).toBeLessThan(top(".fuel-targets-link"));
    // Dec 28 dry-run sweep (Gavin, 2026-12-25): saved meals and their Log buttons sit right under the totals, above the fold.
    expect(top(".fuel-targets-link")).toBeLessThan(top("#fuel-saved-meals"));
    expect(top("#fuel-saved-meals")).toBeLessThan(top('[aria-label="Add water"]'));
    await expect.poll(() => fuel().querySelector(".fuel-saved-row__log")).not.toBeNull();
    const firstLog = fuel().querySelector<HTMLElement>(".fuel-saved-row__log")!;
    expect(firstLog.getBoundingClientRect().bottom).toBeLessThanOrEqual(800 - 64);
    // P-FUEL slice 4 (Layout A item 2): water and the eating window share a row, side by side.
    const water = fuel().querySelector('[data-dash="water"]')!.getBoundingClientRect(), window = fuel().querySelector(".eating-head")!.getBoundingClientRect();
    expect(Math.abs(water.top - window.top)).toBeLessThan(2);
    expect(water.right).toBeLessThanOrEqual(window.left);
    expect(top(".eating-setup")).toBeLessThan(top("#fuel-today-meals"));
    expect(top("#fuel-today-meals")).toBeLessThan(top('[aria-label="Food tools"]'));
    // No empty frame where the targets link used to sit.
    const summary = fuel().querySelector<HTMLElement>('[aria-label="Nutrition recorded today"]');
    if (summary && !summary.childElementCount) expect(summary.getBoundingClientRect().height).toBe(0);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
    await screen.getByRole("button", { name: "Change targets in YOU", exact: true }).click();
    await expect.element(screen.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: "YOU", exact: true })).toHaveAttribute("aria-current", "page");
  });

  it("Tell Delta what you ate: FUEL's one red button, after water and the window, opens Delta with \"I ate \" and sends nothing", async () => {
    const screen = await openFuel();
    // Shown on screen: laid out, and not inside a closed disclosure (MANUAL MACROS keeps its SAVE & LOG folded away).
    const visible = (el: Element) => (el as HTMLElement).offsetParent !== null && el.getBoundingClientRect().height > 0 && !el.closest("details:not([open])");
    const reds = [...fuel().querySelectorAll(".btn-primary")].filter(visible);
    expect(reds.map((b) => b.textContent)).toEqual(["Tell Delta what you ate"]);
    // The saved meals and the eating window load after the red button; wait for both before measuring the order.
    await expect.poll(() => !!fuel().querySelector("#fuel-saved-meals") && !!fuel().querySelector(".eating-setup") && !!fuel().querySelector("#fuel-today-meals")).toBe(true);
    // Layout A's order holds (with #936's move): saved meals, water and the window, then the red button, then Today's meals.
    expect(top("#fuel-saved-meals")).toBeLessThan(top(".fuel-tell-delta"));
    expect(top(".eating-setup")).toBeLessThan(top(".fuel-tell-delta"));
    expect(top(".fuel-tell-delta")).toBeLessThan(top("#fuel-today-meals"));
    // Red, not BODY's light primary: the fill is the app's primary action colour.
    const red = fuel().querySelector<HTMLElement>(".fuel-tell-delta")!;
    const probe = document.createElement("span"); probe.style.color = "var(--action-primary-bg)"; document.body.append(probe);
    expect(getComputedStyle(red).backgroundColor).toBe(getComputedStyle(probe).color);
    probe.remove();
    expect(fuel().querySelector(".fuel-tell-delta")!.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    // A tall 360 px window, so the shot shows the totals down to Today's meals with the red button between.
    if (SHOTS) { await page.viewport(360, 1300); await settleVisuals(fuel()); await page.screenshot({ path: `${SHOTS}/fuel/tell-delta-360.png`, element: fuel() }); await page.viewport(360, 800); }
    const sent = vi.spyOn(window, "fetch");
    await screen.getByRole("button", { name: "Tell Delta what you ate", exact: true }).click();
    const box = screen.getByRole("dialog", { name: "DELTA" }).getByRole("textbox", { name: "Message Delta" });
    await expect.element(box).toHaveValue("I ate ");
    // Nothing sent: no request carries his draft.
    await new Promise((r) => setTimeout(r, 300));
    expect(sent.mock.calls.some(([, init]) => /I ate/.test(String(init?.body ?? "")))).toBe(false);
    sent.mockRestore();
  });

  it("#936 note 3: a saved meal's failed Log says so under the saved meals, above the fold, not down by Today's meals", async () => {
    await createSavedMeal({ name: "Turkey wrap", calories: 340, proteinG: 23, carbsG: 30, fatG: 9 });
    const screen = await openFuel();
    const wrap = screen.getByRole("group", { name: "Saved meal Turkey wrap" });
    await expect.element(wrap).toBeVisible();
    const failure = vi.spyOn(db.savedMeals, "get").mockRejectedValueOnce(new Error("Disk full"));
    await wrap.getByRole("button", { name: "Log", exact: true }).click();
    const alert = screen.getByRole("alert");
    await expect.element(alert).toHaveTextContent("Disk full");
    failure.mockRestore();
    const at = alert.element().getBoundingClientRect();
    expect(at.top).toBeGreaterThan(top("#fuel-saved-meals"));
    expect(at.top).toBeLessThan(top('[aria-label="Add water"]'));
    expect(at.bottom).toBeLessThanOrEqual(800 - 64);
    // #961 review note 1: a change to today's meals by another route (here the fix sheet's Ate half on the bowl, which
    // never goes through a saved row's Log) clears the line.
    await screen.getByRole("button", { name: "Fix Chicken rice bowl", exact: true }).click();
    await screen.getByRole("group", { name: "Servings, as first logged" }).getByRole("button", { name: "Ate half, ½ serving" }).click();
    await expect.poll(() => [...document.querySelectorAll('[role="alert"]')].some((el) => /Disk full/.test(el.textContent ?? ""))).toBe(false);
  });

  it("F9: the hydration chart labels the start and end of his day, with no NOW in the middle, beside the eating window", async () => {
    await openFuel();
    await expect.poll(() => fuel().querySelector('[data-dash="water"] .bd-axis')).not.toBeNull();
    const axis = fuel().querySelector('[data-dash="water"] .bd-axis')!;
    expect([...axis.querySelectorAll("span")].map((s) => s.textContent)).toEqual(["Start16:30", "End16:30"]);
    expect(axis.textContent).not.toContain("NOW");
    // P-FUEL slice 4: at half width the labels stay inside the card.
    const c = fuel().querySelector('[data-dash="water"]')!.getBoundingClientRect();
    for (const sp of axis.querySelectorAll("span")) { const r = sp.getBoundingClientRect(); expect(r.left).toBeGreaterThanOrEqual(c.left); expect(r.right).toBeLessThanOrEqual(c.right); }
    if (SHOTS) { await settleVisuals(fuel()); await page.screenshot({ path: `${SHOTS}/fuel/layout-a-top-360.png`, element: fuel() }); }
  });
});

describe("P-FUEL slice 2 · rows", () => {
  it("A2: each of today's meals shows Fix and is named for it; one tap opens the fix sheet", async () => {
    const screen = await openFuel();
    const row = screen.getByRole("region", { name: /^Today's meals/ }).getByRole("button", { name: "Fix Chicken rice bowl", exact: true });
    await expect.element(row).toBeVisible();
    expect(row.element().querySelector(".fuel-fix-label")!.textContent).toBe("Fix ›");
    await row.click();
    await expect.element(screen.getByRole("dialog", { name: /^CHICKEN RICE BOWL/ })).toBeVisible();
  });

  it("A2 and A6: Food history's meal and water rows show Fix; ADD A MEAL TO THIS DAY is the outline button", async () => {
    const screen = await openFuel();
    await screen.getByRole("group", { name: "Food tools" }).getByRole("button", { name: "Food history", exact: true }).click();
    await expect.element(screen.getByRole("region", { name: "Selected food day" }).getByRole("button", { name: /^Fix .*Chicken rice bowl/ })).toBeVisible();
    const rows = [...fuel().querySelectorAll<HTMLElement>(".food-history__entry")];
    expect(rows.length).toBe(2);
    for (const r of rows) {
      const label = r.querySelector<HTMLElement>(".fuel-fix-label")!;
      expect(label.textContent).toBe("Fix ›");
      expect(label.getBoundingClientRect().width).toBeGreaterThan(0);
      expect(r.getAttribute("aria-label")).toMatch(/^Fix /);
    }
    const add = screen.getByRole("button", { name: /^ADD A MEAL TO THIS DAY/ });
    await expect.element(add).toHaveClass("btn-secondary");
    expect(add.element().classList.contains("btn-primary")).toBe(false);
    if (SHOTS) { await settleVisuals(fuel()); await page.screenshot({ path: `${SHOTS}/fuel/food-history-fix-labels-360.png`, element: fuel().querySelector<HTMLElement>(".food-history")! }); }
    const results = await axe.run(fuel().querySelector(".food-history")!, { runOnly: ["wcag2a", "wcag2aa"] });
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });

  it("F10: a saved meal logged today stays two lines at 360 px, with its Logged time on the numbers line", async () => {
    await openFuel();
    await expect.poll(() => fuel().querySelector(".fuel-saved-row__open")?.textContent).toContain("Logged");
    const open = fuel().querySelector<HTMLElement>(".fuel-saved-row__open")!;
    expect(open.textContent).toBe("Chicken rice bowl520 kcal · 45 g · Logged 19:30");
    expect(open.children.length).toBe(2);
    for (const part of open.children) expect(oneLine(part)).toBe(true);
    if (SHOTS) { const list = fuel().querySelector<HTMLElement>("#fuel-saved-meals")!.closest("section")!; await page.screenshot({ path: `${SHOTS}/fuel/saved-row-two-lines-360.png`, element: list }); }
  });
});

describe("P-FUEL slice 2 · A8 water's undo line", () => {
  it("the added line and its UNDO leave after FIX_UNDO_MS, and the Last line comes back", async () => {
    const screen = await openFuel();
    const card = () => fuel().querySelector<HTMLElement>('[data-dash="water"]')!;
    await screen.getByRole("group", { name: "Add water" }).getByRole("button", { name: "+8 oz", exact: true }).click();
    await expect.poll(() => card().querySelector(".bd-confirm")?.textContent ?? "").toMatch(/UNDO$/);
    const shown = performance.now();
    await expect.poll(() => card().querySelector(".bd-confirm"), { timeout: FIX_UNDO_MS + 3000 }).toBeNull();
    expect(performance.now() - shown).toBeGreaterThanOrEqual(FIX_UNDO_MS - 500);
    await expect.poll(() => card().textContent).toContain("Last 20:00 · +8 oz");
    // The #903 review's note 1: fixing an older water entry moves the total, but the old add's UNDO doesn't come back.
    await screen.getByRole("group", { name: "Food tools" }).getByRole("button", { name: "Food history", exact: true }).click();
    await screen.getByRole("region", { name: "Selected food day" }).getByRole("button", { name: /^Fix Water.*19:45$/ }).click();
    const sheet = screen.getByRole("dialog");
    await sheet.getByRole("button", { name: "EDIT AMOUNT" }).click();
    await sheet.getByRole("spinbutton", { name: "Water (oz)", exact: true }).fill("20");
    await sheet.getByRole("button", { name: "SAVE AMOUNT" }).click();
    await expect.poll(() => card().textContent).toContain("28");
    await new Promise((r) => setTimeout(r, 300));
    expect(card().querySelector(".bd-confirm")).toBeNull();
  }, FIX_UNDO_MS + 15_000);
});
