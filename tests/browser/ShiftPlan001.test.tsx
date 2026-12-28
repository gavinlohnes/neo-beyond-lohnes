import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import "../../src/ui/styles/fonts";
import { db } from "../../src/persistence/db";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { getKeyMomentAlerts, setKeyMomentAlerts } from "../../src/application/keyMomentAlerts";
import { KeyMomentAlerts } from "../../src/ui/screens/more/KeyMomentAlerts";
import { CaffeineCutoff } from "../../src/ui/screens/systems/CaffeineCutoff";

/**
 * GRAYSON-SHIFT-PLAN-001 L4a, Part B on screen: KEY-MOMENT ALERTS says at most 4 a day and has a Caffeine cutoff switch,
 * on; ROUTE's caffeine card says whether the buzz reaches the phone. Invented data: the default rotation, saved.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
async function fits(root: HTMLElement, name: string) {
  for (const width of [320, 360, 412]) {
    await page.viewport(width, 1400);
    await frame();
    expect(document.documentElement.scrollWidth, `${width}`).toBeLessThanOrEqual(width);
    for (const b of root.querySelectorAll<HTMLElement>("button")) expect(b.getBoundingClientRect().height, `${width} ${b.textContent}`).toBeGreaterThanOrEqual(44);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}.png`, element: root });
  }
  expect((await axe.run(root, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
}

beforeEach(async () => {
  try { localStorage.clear(); } catch { /* ignore */ }
  localStorage.setItem("beyond.orientation.v1", "seen-elsewhere");
  await db.schedulePatterns.put({ ...DEFAULT_SCHEDULE_PATTERN, updatedAt: "2026-10-01T00:00:00.000Z" });
  await setKeyMomentAlerts({ off: [], quietFrom: null, quietTo: null });
});
afterEach(async () => { await cleanup(); vi.restoreAllMocks(); });

describe("GRAYSON-SHIFT-PLAN-001 · the caffeine cutoff buzz", () => {
  it("KEY-MOMENT ALERTS: at most 4 a day, the Caffeine cutoff switch is on, toggles and saves; fits 320/360/412, axe clean", async () => {
    await page.viewport(360, 1400);
    const screen = await render(<KeyMomentAlerts />);
    await expect.element(screen.getByText(/at most 4 a day/)).toBeVisible();
    await expect.element(screen.getByText(/except the caffeine cutoff/)).toBeVisible();
    const toggle = screen.getByRole("button", { name: "Caffeine cutoff alert", exact: true });
    await expect.element(toggle).toHaveAttribute("aria-pressed", "true");
    await expect.element(screen.getByText(/Its time follows your hours in ROUTE's caffeine card/)).toBeVisible();
    // The list order is the priority order: the cutoff comes right after Shift's done.
    const titles = [...(screen.container as HTMLElement).querySelectorAll(".card-title")].map((h) => h.textContent);
    // GRAYSON-NIGHT-DEBRIEF-001: Shift ending ranks right after the cutoff (off until he turns it on).
    expect(titles.slice(0, 5)).toEqual(["Before the shift", "Shift's done", "Caffeine cutoff", "Shift ending", "Shot day"]);
    await fits(screen.container as HTMLElement, "key-moment-alerts-caffeine");
    await userEvent.click(toggle);
    await expect.element(toggle).toHaveAttribute("aria-pressed", "false");
    await expect.poll(async () => (await getKeyMomentAlerts()).off).toEqual(["CAFFEINE_CUTOFF"]);
  });

  it("ROUTE's caffeine card says the buzz is on, and why it won't come when it's off or in quiet hours", async () => {
    await page.viewport(360, 900);
    const first = await render(<CaffeineCutoff />);
    const line = () => (first.container as HTMLElement).querySelector("[data-caffeine-buzz]")?.textContent ?? "";
    await expect.poll(line).toMatch(/^Buzz: on, next at \d\d:\d\d \w{3} · reaches your phone at the next SYNC GARMIN\.$/);
    await fits(first.container as HTMLElement, "caffeine-card-buzz");
    await cleanup();
    await setKeyMomentAlerts({ off: ["CAFFEINE_CUTOFF"], quietFrom: null, quietTo: null });
    const off = await render(<CaffeineCutoff />);
    await expect.element(off.getByText("Buzz: off (MORE → Work Schedule → KEY-MOMENT ALERTS).")).toBeVisible();
    await cleanup();
    // No Garmin nights: every cutoff is 6 h before the 06:00 end, 00:00, inside 23:00 to 01:00.
    await setKeyMomentAlerts({ off: [], quietFrom: "23:00", quietTo: "01:00" });
    const quiet = await render(<CaffeineCutoff />);
    await expect.element(quiet.getByText(/^Buzz: won't come, \d\d:\d\d \w{3} is in your quiet hours\.$/)).toBeVisible();
  });
});
