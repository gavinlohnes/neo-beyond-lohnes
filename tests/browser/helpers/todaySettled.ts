import { expect } from "vitest";
import { getActiveDay } from "../../../src/application/queries";

/**
 * Frames in a row TODAY must hold still before a test acts on it. 20, not 10 (Dec 25): with WHAT'S NEXT TONIGHT and the
 * tonight line reading at mount, a section's save, re-read and render took more than 10 frames on a loaded CI shard
 * (TodaySettled.test.tsx, three runs in four on #953's shard 2).
 */
const STILL_FRAMES = 20;
/** About 5 s at 60 frames a second. Counted in frames, so a test that fakes timers can't stall it. */
const MAX_FRAMES = 300;

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/** TODAY's height and where its tiles sit: what a late section changes when it lands above the tiles. */
function todayLayout(): string {
  const root = document.querySelector(".redesign-today");
  const tiles = document.querySelector(".redesign-today .cc-fuel");
  return `${root?.getBoundingClientRect().height ?? "none"}|${tiles?.getBoundingClientRect().top ?? "none"}`;
}

/**
 * Waits until TODAY has stopped moving, so a tap or a layout check lands on the final page rather than racing it.
 * TODAY's async sections arrive after first paint. When a day exists, TONIGHT'S ENERGY (ENERGY-CURVE-001) appears once
 * its read settles (or, with too few sleeps to draw, leaves a hidden data-today-energy="none" mark: polish T5), and it pushes the tiles below it down, so a tap located before then can miss
 * (MetricPage001 on #622) and a section-order check can see the page without it (RedesignToday on #620).
 *
 * WHAT'S NEXT TONIGHT (Layout A item 6) is waited on the same way while the band shows.
 *
 * Other sections above the tiles read their own data and render nothing until it lands (the CoachCard in the next
 * section, LighterNightCard, the after-shift cards, the Eating Window card), so any of them can push the tiles down
 * after the energy wait (MetricPage002's WEIGHT tap after #836; flaky-test hunt, Dec 2026, item 1). So the helper then
 * waits until TODAY's
 * height and the tiles' top have held still for STILL_FRAMES frames in a row, and fails after MAX_FRAMES.
 */
export async function todaySettled(): Promise<void> {
  await expect.poll(() => document.querySelector(".redesign-today")).not.toBeNull();
  if (await getActiveDay()) await expect.poll(() => document.querySelector('.redesign-today [aria-label="Tonight\'s energy"], .redesign-today [data-today-energy="none"]')).not.toBeNull();
  // P-TODAY Layout A item 6: WHAT'S NEXT TONIGHT lands with its own read (or a hidden data-today-next="none" mark). It
  // isn't mounted while an operation or the late sleep prompt owns TODAY (the band is hidden then), so only wait while
  // the band shows.
  if (document.querySelector('.redesign-today .today-life-state') && !document.querySelector('.redesign-today .today-life-state')!.closest("[hidden]")) {
    await expect.poll(() => document.querySelector('.redesign-today [aria-label="What\'s next tonight"], .redesign-today [data-today-next="none"]')).not.toBeNull();
  }
  let last = todayLayout();
  let still = 0;
  for (let frame = 0; still < STILL_FRAMES; frame += 1) {
    if (frame >= MAX_FRAMES) throw new Error(`todaySettled: TODAY was still moving after ${MAX_FRAMES} frames (${last}).`);
    await nextFrame();
    const now = todayLayout();
    if (now === last) still += 1;
    else { still = 0; last = now; }
  }
}
