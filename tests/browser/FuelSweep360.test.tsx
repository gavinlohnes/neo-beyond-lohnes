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
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
/**
 * Flaky-test hunt, Dec 26 (#1015, "Log food at 188: expected null"): the check ran while FUEL was still loading and
 * fading in, so it passed or failed on where a fractional pixel fell. Hit-tested once FUEL settled, it missed every time:
 * the + reached 5 px past its border, not 6 (fixed in foundation.css). Finish the page's animations, then wait until
 * every panel button's box has held still for 10 frames in a row (300 frames at most), so the check reads the layout
 * he taps.
 */
/** What a tap at (x, y) lands on, in words, so a miss names what took the tap. */
function hitAt(x: number, y: number): string {
  const el = document.elementFromPoint(x, y);
  if (!el) return "nothing";
  const path: string[] = [];
  for (let n: Element | null = el; n && path.length < 4; n = n.parentElement) {
    path.push(`${n.tagName.toLowerCase()}${n.className && typeof n.className === "string" ? "." + n.className.trim().split(/\s+/).join(".") : ""}`);
  }
  return path.join(" < ");
}
async function fuelSettled() {
  const layout = () => [...document.querySelectorAll<HTMLElement>(".bf-panel__act, .bf-panel__open")]
    .map((b) => { const r = b.getBoundingClientRect(); return `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`; }).join("|");
  let last = "", still = 0;
  for (let frame = 0; still < 10; frame += 1) {
    if (frame >= 300) throw new Error(last === "" ? "fuelSettled: FUEL showed no panel buttons." : `fuelSettled: FUEL was still moving after 300 frames (${last}).`);
    for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish();
    await nextFrame();
    const now = layout();
    if (now === last && now !== "") still += 1; else { still = 0; last = now; }
  }
}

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
    await fuelSettled();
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
        expect(document.elementFromPoint(x, y)?.closest("button"), `${b.getAttribute("aria-label")} at ${y} hit ${hitAt(x, y)}`).toBe(b);
      }
      // Its own drawn box is always its own.
      for (const y of [r.top + 2, r.bottom - 2]) expect(document.elementFromPoint(x, y)?.closest("button"), `${b.getAttribute("aria-label")} inside at ${y} hit ${hitAt(x, y)}`).toBe(b);
    }
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  }, 60_000);
}
