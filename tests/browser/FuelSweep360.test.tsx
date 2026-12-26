import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { App } from "../../src/app/App";
import { startDay } from "../../src/application/commands";

/**
 * 360 px sweep, Dec 25: FUEL's water buttons are at least 44 px wide (three across at 360 px, wrapping when narrower),
 * and each panel's + and › buttons take a tap across 44 px though they draw 32.
 */
type Screen = Awaited<ReturnType<typeof render>>;
const nav = (screen: Screen, name: string) => screen.getByRole("navigation", { name: "Primary" }).getByRole("button", { name, exact: true });

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 5, 20));
  localStorage.setItem("beyond.orientation.v1", "seen-elsewhere");
  await startDay();
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); localStorage.removeItem("beyond.orientation.v1"); });

for (const width of [320, 360]) {
  it(`gives FUEL's water and panel buttons 44 px targets at ${width} px`, async () => {
    await page.viewport(width, 800);
    const screen = await render(<App />);
    await nav(screen, "FUEL").click();
    const add = screen.getByRole("group", { name: "Add water" });
    await expect.element(add).toBeVisible();
    const buttons = [...add.element().querySelectorAll("button")];
    expect(buttons.length).toBe(3);
    for (const b of buttons) expect(b.getBoundingClientRect().width, b.textContent ?? "").toBeGreaterThanOrEqual(44);
    if (width === 360) expect(new Set(buttons.map((b) => Math.round(b.getBoundingClientRect().top))).size).toBe(1);
    // The buttons in view, clear of the sticky header and the tab bar.
    const panelButtons = [...document.querySelectorAll<HTMLButtonElement>(".bf-panel__act, .bf-panel__open")].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.top > 80 && r.bottom < window.innerHeight - 80; });
    expect(panelButtons.length).toBeGreaterThan(0);
    for (const b of panelButtons) {
      const r = b.getBoundingClientRect();
      const x = r.left + r.width / 2;
      // A narrow panel stacks › over the srcline's +: each reaches out on its other sides only, so a tap never lands on the other.
      const stackedBelow = b.matches(".bf-panel:not(.bf-panel--wide) .bf-panel__open");
      const stackedAbove = Boolean(b.closest(".bf-panel__srcline"));
      for (const y of [...(stackedAbove ? [] : [r.top - 5]), ...(stackedBelow ? [] : [r.bottom + 5])]) {
        expect(document.elementFromPoint(x, y)?.closest("button"), `${b.getAttribute("aria-label")} at ${y}`).toBe(b);
      }
      // Its own drawn box is always its own.
      for (const y of [r.top + 2, r.bottom - 2]) expect(document.elementFromPoint(x, y)?.closest("button"), `${b.getAttribute("aria-label")} inside at ${y}`).toBe(b);
    }
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  }, 60_000);
}
