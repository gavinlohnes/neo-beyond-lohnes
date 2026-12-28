import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { db } from "../../src/persistence/db";
import { logEvent, newId } from "../../src/application/commands";
import { WeeklyDashboard } from "../../src/ui/screens/review/WeeklyDashboard";
import { seedRotation } from "./helpers/rotation";
import { elementShot } from "./helpers/elementShot";

/**
 * GRAYSON-NIGHT-NOTICES-001 (Night Loop piece 3; Gavin, 2026-12-28 "Build the Night Loop"). On eight weeks of invented
 * rotation data, the work nights of the week of Oct 12 are named busy and calm in turn: the weekly review shows DELTA
 * NOTICED · PATTERNS, NOT CAUSES with at most three plain sentences, no grades, and writes nothing.
 * VITE_NIGHT_NOTICES_SHOTS=<dir> (inside the repo) saves a screenshot.
 */
const SHOTS = import.meta.env.VITE_NIGHT_NOTICES_SHOTS as string | undefined;

beforeEach(async () => {
  await seedRotation();
  const from = new Date(2026, 9, 12).getTime(), to = new Date(2026, 9, 19).getTime();
  const nights = (await db.beyondDays.toArray()).filter((d) => d.workContext === "WORK" && Date.parse(d.startedAt) >= from && Date.parse(d.startedAt) < to)
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  let i = 0;
  for (const d of nights) { const commandId = newId(); await logEvent(d.id, "NIGHT_TAG_SET", { commandId, tag: i++ % 2 === 0 ? "BUSY" : "CALM" }, "USER", commandId); }
  vi.setSystemTime(new Date(2026, 9, 20, 17));
}, 120_000);
afterEach(() => { cleanup(); vi.useRealTimers(); });

it("the weekly review says what Delta noticed about the nights, plainly, at 412/360/320", async () => {
  await page.viewport(412, 900);
  const before = await db.events.count();
  const screen = await render(<WeeklyDashboard />);
  const block = screen.getByRole("region", { name: /DELTA NOTICED · PATTERNS, NOT CAUSES/ });
  await expect.element(block).toBeVisible();
  const lines = [...block.element().querySelectorAll("li")].map((li) => li.textContent ?? "");
  expect(lines.length).toBeGreaterThan(0);
  expect(lines.length).toBeLessThanOrEqual(3);
  expect(lines.some((l) => /^Sleep after the \d nights you called busy: \d+\.\d h on average; after the other \d nights: \d+\.\d h\.$/.test(l))).toBe(true);
  expect(lines.some((l) => /^You named \d of \d nights: /.test(l)) || lines.length === 3).toBe(true);
  for (const l of lines) expect(l).not.toMatch(/score|grade|streak|should|better|worse|because|%/i);
  for (const width of [412, 360, 320]) {
    await page.viewport(width, 900);
    expect(document.documentElement.scrollWidth, `${width}`).toBeLessThanOrEqual(width);
  }
  expect((await axe.run(block.element(), { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
  if (SHOTS) await elementShot(`${SHOTS}/delta-noticed-360.png`, block.element() as HTMLElement);
  expect(await db.events.count()).toBe(before);
}, 120_000);
