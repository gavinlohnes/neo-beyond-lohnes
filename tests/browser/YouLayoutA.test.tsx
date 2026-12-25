import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/fonts";
import { App } from "../../src/app/App";
import { db } from "../../src/persistence/db";
import { seedLivedMonth, MONTH_NOW } from "./helpers/livedMonth";
import { todaySettled } from "./helpers/todaySettled";

/**
 * YOU Layout A, "trim the scroll" (Gavin, 2026-12-13, "We will go with option 1. For YOU"). In order: the night strip,
 * the top row (Settings, Backup, Daily checks), the weight card with the one red action, three matching tiles,
 * lifestyle on one line, the views under three headings, the cave as one row of views (closed until one is picked),
 * "On record" for tonight with "Not fully logged" as a switch, then the systems. Synthetic data only.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
beforeEach(async () => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(MONTH_NOW); try { localStorage.clear(); } catch { /* ignore */ } });
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

const settle = async () => {
  for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish();
  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
};
const isRed = (color: string) => { const [r, g, b] = (color.match(/\d+/g) ?? []).map(Number); return r! > 150 && g! < 60 && b! < 60; };

async function openYou() {
  await seedLivedMonth();
  const screen = await render(<App />); await todaySettled();
  await screen.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: "YOU", exact: true }).click();
  await expect.element(screen.getByRole("article", { name: /^WEIGHT/ })).toBeVisible();
  return screen;
}

for (const width of [320, 360, 412]) it(`lays YOU out top to bottom in the picked order, with one red action, at ${width}px`, async () => {
  await page.viewport(width, 900);
  const screen = await openYou();
  const before = await db.events.count();
  // The shortcut groups, the cave and Systems render after their own reads (slowest on the first, cold test); wait for them.
  await expect.poll(() => [".data-home__groups", ".cave", "#workspace-COMMAND .sys-home"].every((sel) => document.querySelector(sel) !== null)).toBe(true);
  const order = [
    document.querySelector("[data-dash-day]"),
    document.querySelector(".you-top-shortcuts"),
    document.querySelector(".you-weight"),
    document.querySelector(".you-tiles"),
    document.querySelector(".you-life"),
    document.querySelector(".data-home__groups"),
    document.querySelector(".cave"),
    document.querySelector('section.data-history'),
    document.querySelector("#workspace-COMMAND .sys-home"),
  ];
  expect(order.map((el) => el !== null)).toEqual(order.map(() => true));
  for (let i = 1; i < order.length; i++) expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING, `step ${i}`).toBeTruthy();

  // The strip names his night with the shift's clock times; the last weigh-in is named by night with its time.
  expect(document.querySelector("[data-dash-day]")!.textContent).toMatch(/\d\d:\d\d|^No day started$/);
  await expect.element(screen.getByRole("article", { name: /^WEIGHT/ }).getByText(/^Last weigh-in: .* · \d\d:\d\d$/)).toBeVisible();

  // One red main action on YOU's own page: LOG WEIGH-IN.
  const reds = [...document.querySelectorAll<HTMLElement>(".you-home button, #workspace-COMMAND .sys-home button")]
    .filter((b) => b.getClientRects().length && isRed(getComputedStyle(b).backgroundColor)).map((b) => b.textContent);
  expect(reds).toEqual(["LOG WEIGH-IN"]);

  // Three matching tiles in one row, each the same height.
  const tiles = [...document.querySelectorAll<HTMLElement>(".you-tile")].map((t) => t.getBoundingClientRect());
  expect(new Set(tiles.map((r) => Math.round(r.top))).size).toBe(1);
  expect(new Set(tiles.map((r) => Math.round(r.height))).size).toBe(1);

  // No second search or hero on YOU's systems; Settings and Backup are the top row's, not the areas list's.
  expect(screen.getByRole("button", { name: "Find anything", exact: true }).elements()).toHaveLength(0);
  const areas = [...document.querySelectorAll('[aria-label="YOU areas"] button')].map((b) => b.textContent);
  expect(areas).not.toContain("Settings");
  expect(areas).not.toContain("Backup & recovery");

  // The cave is closed until a view is picked. Its views sit in one row that scrolls sideways; below 360 px they wrap
  // instead, so every chip shows in full and none (MONTH was one) starts off screen.
  const chips = [...document.querySelectorAll<HTMLElement>("[data-cave-tab]")].map((c) => c.getBoundingClientRect());
  if (width < 360) {
    expect(chips.length).toBeGreaterThan(0);
    for (const r of chips) { expect(r.left).toBeGreaterThanOrEqual(0); expect(r.right).toBeLessThanOrEqual(width); expect(r.height).toBeGreaterThanOrEqual(44); }
  } else expect(new Set(chips.map((r) => Math.round(r.top))).size).toBe(1);
  expect(document.querySelectorAll('[data-cave-tab][aria-pressed="true"]')).toHaveLength(0);

  // "Not fully logged" is a styled switch, not the browser's white checkbox.
  const toggle = screen.getByRole("switch", { name: "Not fully logged" });
  await expect.element(toggle).toBeVisible();
  expect(getComputedStyle(toggle.element()).appearance).toBe("none");

  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  await settle();
  const r = await axe.run(document.querySelector(".you-home")!, { runOnly: ["wcag2a", "wcag2aa"] });
  expect(r.violations.map((v) => v.id)).toEqual([]);
  if (SHOTS && width === 360) {
    await page.screenshot({ path: `${SHOTS}/you-layout-a-360-open.png` });
    await page.viewport(360, 2600); await settle();
    await page.screenshot({ path: `${SHOTS}/you-layout-a-360-full.png` });
  }
  expect(await db.events.count()).toBe(before);
});

it("LOG WEIGH-IN opens one sheet that starts at the last weigh-in, steps by 0.1 and 1, saves and undoes", async () => {
  await page.viewport(360, 800);
  const screen = await openYou();
  await screen.getByRole("article", { name: /^WEIGHT/ }).getByRole("button", { name: "LOG WEIGH-IN", exact: true }).click();
  const sheet = screen.getByRole("dialog", { name: "BODYWEIGHT", exact: true });
  const value = sheet.getByRole("spinbutton", { name: "Weight (lbs)", exact: true });
  await expect.element(value).toHaveValue(205.2);
  // The title once and one close: no second BODYWEIGHT label or DONE inside the sheet.
  expect(sheet.getByText("BODYWEIGHT", { exact: true }).elements()).toHaveLength(1);
  expect(sheet.getByRole("button", { name: "DONE", exact: true }).elements()).toHaveLength(0);
  await sheet.getByRole("button", { name: "Take off 1 lb", exact: true }).click();
  await sheet.getByRole("button", { name: "Add 0.1 lb", exact: true }).click();
  await expect.element(value).toHaveValue(204.3);
  if (SHOTS) { await settle(); await page.screenshot({ path: `${SHOTS}/you-layout-a-360-weigh-in.png` }); }
  const before = await db.events.where("type").equals("BODYWEIGHT_LOGGED").count();
  await sheet.getByRole("button", { name: "LOG BODYWEIGHT", exact: true }).click();
  await expect.poll(() => db.events.where("type").equals("BODYWEIGHT_LOGGED").count()).toBe(before + 1);
  const undo = sheet.getByRole("button", { name: "UNDO", exact: true });
  await expect.element(undo).toBeVisible();
  if (SHOTS) { await settle(); await page.screenshot({ path: `${SHOTS}/you-layout-a-360-undo.png` }); }
  await undo.click();
  await sheet.getByRole("button", { name: "CLOSE", exact: true }).click();
  await expect.poll(() => document.querySelector(".you-weight")?.textContent ?? "").toContain("205.2");
});

it("Trend opens the weight screen titled WEIGHT, and the sleep tile's screen has LOG SLEEP", async () => {
  await page.viewport(360, 800);
  const screen = await openYou();
  const before = await db.events.count();
  await screen.getByRole("article", { name: /^WEIGHT/ }).getByRole("button", { name: "Trend", exact: true }).click();
  // The screen's own title (Weight progress has its own WEIGHT h3 further down).
    await expect.poll(() => [...document.querySelectorAll("#health-progress-heading")].some((h) => h.textContent === "WEIGHT" && h.getClientRects().length > 0)).toBe(true);
  await screen.getByRole("button", { name: "BACK TO YOU", exact: true }).click();
  await screen.getByRole("button", { name: "Open sleep history", exact: true }).click();
  await expect.element(screen.getByRole("button", { name: "LOG SLEEP", exact: true })).toBeVisible();
  expect(await db.events.count()).toBe(before);
});
