import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { startDay, updateSchedulePattern } from "../../src/application/commands";
import { WHATS_NEW, newestWhatsNewId } from "../../src/domain/whatsNew";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { WHATS_NEW_SEEN_KEY } from "../../src/ui/whatsNew/whatsNewSeen";

/**
 * GRAYSON-WHATS-NEW-001: after an update TODAY shows one quiet card of what changed; CLOSE hides it on this phone until
 * the next entry. A new phone (welcome not yet seen) never shows it. VITE_WHATS_NEW_SHOTS=<dir> saves screenshots.
 */
const SHOTS = import.meta.env.VITE_WHATS_NEW_SHOTS as string | undefined;
beforeEach(async () => {
  localStorage.removeItem(WHATS_NEW_SEEN_KEY);
  localStorage.setItem("beyond.welcomeSeen", "2026-10-01T00:00:00.000Z");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 13, 16, 40));
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
  await startDay();
  await page.viewport(360, 800);
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); localStorage.removeItem(WHATS_NEW_SEEN_KEY); localStorage.removeItem("beyond.welcomeSeen"); });

async function app() {
  const screen = await render(<App />);
  if (document.querySelector(".shift-change")) await screen.getByRole("button", { name: "CONTINUE", exact: true }).click();
  return screen;
}

it("shows what changed since the last one he closed, quietly; CLOSE hides it until the next entry", async () => {
  localStorage.setItem(WHATS_NEW_SEEN_KEY, String(newestWhatsNewId() - 2));
  const screen = await app();
  const card = screen.getByRole("region", { name: "WHAT'S NEW" });
  await expect.element(card).toBeVisible();
  const lines = [...card.element().querySelectorAll("li")].map((li) => li.textContent);
  expect(lines).toEqual([...WHATS_NEW[0]!.lines, ...WHATS_NEW[1]!.lines]);
  // No red: nothing filled, nothing primary.
  expect(card.element().querySelector(".btn-primary")).toBeNull();
  for (const width of [412, 360, 320]) {
    await page.viewport(width, 800);
    expect(card.element().scrollWidth, `${width}px`).toBeLessThanOrEqual(card.element().clientWidth + 1);
  }
  await page.viewport(360, 800);
  expect((await axe.run(card.element(), { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
  if (SHOTS) await card.screenshot({ path: `${SHOTS}/whats-new-today-360.png` });
  await screen.getByRole("button", { name: "Close what's new" }).click();
  await expect.poll(() => screen.getByRole("region", { name: "WHAT'S NEW" }).elements().length).toBe(0);
  expect(localStorage.getItem(WHATS_NEW_SEEN_KEY)).toBe(String(newestWhatsNewId()));
  await cleanup();
  const again = await app();
  await expect.element(again.getByRole("button", { name: "TODAY", exact: true })).toBeVisible();
  expect(again.getByRole("region", { name: "WHAT'S NEW" }).elements()).toHaveLength(0);
}, 60_000);

it("a phone that has never shown the welcome starts with nothing to show", async () => {
  localStorage.removeItem("beyond.welcomeSeen");
  sessionStorage.setItem("beyond.welcomeSkipThisLoad", "1");
  const screen = await app();
  await expect.element(screen.getByRole("button", { name: "TODAY", exact: true })).toBeVisible();
  expect(screen.getByRole("region", { name: "WHAT'S NEW" }).elements()).toHaveLength(0);
  // Saved, so the second open (the welcome now seen) stays quiet too.
  await expect.poll(() => localStorage.getItem(WHATS_NEW_SEEN_KEY)).toBe(String(newestWhatsNewId()));
});

it("a phone used before the card existed gets the recent updates once: three, then how many earlier", async () => {
  const screen = await app();
  const card = screen.getByRole("region", { name: "WHAT'S NEW" });
  await expect.element(card).toBeVisible();
  expect(card.element().querySelectorAll(".whats-new__entry")).toHaveLength(3);
  const earlier = WHATS_NEW.length - 3;
  if (earlier > 0) expect(card.element().textContent).toContain(`And ${earlier} earlier update`);
  await screen.getByRole("button", { name: "Close what's new" }).click();
  await expect.poll(() => document.activeElement && document.activeElement !== document.body).toBe(true);
});

it("a new phone with the welcome on: the welcome comes first, and neither open shows the changelog", async () => {
  (globalThis as { __beyondWelcome?: boolean }).__beyondWelcome = true;
  localStorage.removeItem("beyond.welcomeSeen");
  localStorage.removeItem(WHATS_NEW_SEEN_KEY);
  const first = await render(<App />);
  await expect.element(first.getByRole("dialog", { name: "WELCOME", exact: true })).toBeVisible();
  await expect.poll(() => localStorage.getItem(WHATS_NEW_SEEN_KEY)).toBe(String(newestWhatsNewId()));
  expect(first.getByRole("region", { name: "WHAT'S NEW" }).elements()).toHaveLength(0);
  await cleanup();
  const again = await app();
  await expect.element(again.getByRole("button", { name: "TODAY", exact: true })).toBeVisible();
  expect(again.getByRole("region", { name: "WHAT'S NEW" }).elements()).toHaveLength(0);
}, 60_000);
