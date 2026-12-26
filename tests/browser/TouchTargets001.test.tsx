import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import "../../src/ui/styles/fonts";
import { App } from "../../src/app/App";
import { resetBootSequenceForTests } from "../../src/ui/components/BootSequence";
import { setWorkContext, startDay, submitCheckIn, logWater } from "../../src/application/commands";
import { MoreScreen } from "../../src/ui/screens/more/MoreScreen";
import { todaySettled } from "./helpers/todaySettled";

/** GRAYSON-TOUCH-001: one-handed on a night shift, TODAY's small links and folds, the brief, Delta's folds and
 *  MORE's search are full 44 px targets at 360 px, and the search box shows a keyboard ring. */
const welcomeOn = (on: boolean) => { (globalThis as { __beyondWelcome?: boolean }).__beyondWelcome = on; };
beforeEach(() => { try { localStorage.clear(); } catch { /* */ } welcomeOn(false); resetBootSequenceForTests(); });
afterEach(async () => { await cleanup(); vi.useRealTimers(); welcomeOn(false); resetBootSequenceForTests(); });
const frames = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
const heightOf = (root: ParentNode, selector: string) => {
  const el = root.querySelector<HTMLElement>(selector);
  expect(el, selector).not.toBeNull();
  return Math.round(el!.getBoundingClientRect().height);
};

it("TODAY's plan link, week and why folds, the brief and Delta's folds are at least 44 px tall at 360 px", async () => {
  await page.viewport(360, 800);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 16, 16, 40));
  const day = await startDay(); await setWorkContext(day.id, "WORK", "MANUAL");
  await submitCheckIn(day.id, { energy: 3, stress: 2, mood: 3, soreness: 2, alcoholUrge: 0 });
  await logWater(day.id, 16);
  vi.setSystemTime(new Date(2026, 9, 16, 17, 10));
  const screen = await render(<App />);
  await todaySettled();
  // The brief sits in a closed fold on TODAY: open it and wait for the free brief before measuring its button.
  const fold = document.querySelector<HTMLDetailsElement>("details.alfred-support")!;
  expect(fold).not.toBeNull();
  if (!fold.open) fold.querySelector("summary")!.click();
  await expect.poll(() => fold.querySelector<HTMLElement>("button.alfred-brief__open")?.getClientRects().length ?? 0).toBeGreaterThan(0);
  for (const selector of [".cc-tl-plan-link", ".today-life-state__week", ".today-life-state__why summary", ".alfred-support > summary", ".alfred-support button.alfred-brief__open"]) {
    expect(heightOf(document, selector), selector).toBeGreaterThanOrEqual(44);
  }
  expect(getComputedStyle(document.querySelector(".alfred-support > summary")!).display).toBe("list-item");
  await screen.getByRole("button", { name: "Ask Delta" }).first().click();
  const sheet = screen.getByRole("dialog", { name: "DELTA" });
  await expect.element(sheet).toBeVisible();
  await frames();
  for (const selector of [".alfred-coach__more > summary", ".alfred-context > details > summary"]) {
    expect(heightOf(sheet.element(), selector), selector).toBeGreaterThanOrEqual(44);
    // The folds keep their open marker: they stay list items.
    expect(getComputedStyle(sheet.element().querySelector(selector)!).display, selector).toBe("list-item");
  }
});

it("MORE's search box draws a ring when the keyboard is in it", async () => {
  await page.viewport(360, 800);
  const screen = await render(<MoreScreen />);
  const input = screen.getByRole("searchbox", { name: "Find a screen or action" });
  await expect.element(input).toBeInTheDocument();
  const box = input.element().closest<HTMLElement>(".command-search")!;
  expect(getComputedStyle(box).outlineStyle).toBe("none");
  (input.element() as HTMLInputElement).focus();
  await frames();
  expect(getComputedStyle(box).outlineStyle).toBe("solid");
  expect(parseFloat(getComputedStyle(box).outlineWidth)).toBeGreaterThanOrEqual(2);
});
