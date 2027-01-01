import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { completeShiftDown, markWorkEnded, startDay, startShiftDown, updateSchedulePattern } from "../../src/application/commands";
import { archiveToolCard, saveToolCard } from "../../src/application/toolCardCommands";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { db } from "../../src/persistence/db";

/**
 * INSIDE-013: MY TOOLS one tap from LOOKING BACK on the Close, only while he has a card that isn't put away. The tap
 * opens YOU · INSIDE at MY TOOLS and records nothing. Same invented night as GoodMoment; placeholder card only.
 */
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);

beforeEach(async () => {
  try { localStorage.clear(); } catch { /* ignore */ }
  localStorage.setItem("beyond.orientation.v1", "seen-elsewhere");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(14, 16, 31));
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
  const dayId = (await startDay(at(14, 16, 30).toISOString())).id;
  vi.setSystemTime(at(15, 6, 5));
  await markWorkEnded(dayId);
  vi.setSystemTime(at(15, 6, 30));
  const started = await startShiftDown(dayId, 10);
  vi.setSystemTime(at(15, 6, 40));
  await completeShiftDown(dayId, started);
  vi.setSystemTime(at(15, 6, 45));
  await page.viewport(360, 800);
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

async function lookingBack() {
  const screen = await render(<App />);
  const close = screen.getByRole("region", { name: "Close the day" });
  await expect.element(close).toBeVisible();
  await close.getByText(/^LOOKING BACK/).click();
  await expect.element(close.getByLabelText("One good moment, if one comes to mind")).toBeVisible();
  return { screen, close };
}

it("shows MY TOOLS under LOOKING BACK with a card, and it opens YOU · INSIDE at MY TOOLS, recording nothing", async () => {
  await saveToolCard({ kind: "STEPS", name: "Placeholder card", items: ["An invented step"] });
  const events = await db.events.count();
  const { screen, close } = await lookingBack();
  const button = close.getByRole("button", { name: "MY TOOLS", exact: true });
  await expect.element(button).toBeVisible();
  expect(button.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  expect((await axe.run(close.element())).violations).toEqual([]);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  await button.click();
  await expect.element(screen.getByRole("region", { name: "Inside", exact: true })).toBeVisible();
  await expect.element(screen.getByRole("heading", { name: "MY TOOLS", exact: true })).toBeVisible();
  expect(await db.events.count()).toBe(events);
  expect(await db.insideEntries.count()).toBe(0);
  expect((await db.toolCards.toArray()).map((c) => c.lastUsedAt ?? null)).toEqual([null]);
}, 60_000);

it("shows no MY TOOLS link with no cards, or with only put-away cards", async () => {
  const card = await saveToolCard({ kind: "STEPS", name: "Placeholder card", items: ["An invented step"] });
  await archiveToolCard(card.id);
  const { close } = await lookingBack();
  expect(close.getByRole("button", { name: "MY TOOLS", exact: true }).elements()).toHaveLength(0);
}, 60_000);
