import { afterEach, expect, it } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import "../../src/ui/styles/global.css";
import { GarminWorkoutSettings } from "../../src/ui/screens/health/GarminWorkoutSettings";

/** 360 px sweep, Dec 25: GARMIN WORKOUTS' four selects are 44 px tall with 16 px text (they were 19 px), at 320 and 360 px. */
afterEach(() => { cleanup(); localStorage.clear(); });

for (const width of [320, 360]) {
  it(`keeps each Garmin workout select a 44 px target at ${width} px`, async () => {
    await page.viewport(width, 800);
    const screen = await render(<GarminWorkoutSettings />);
    const selects = ["Workout history to sync", "Match sessions with", "Distance and pace", "Weeks shown in RUNS"].map((name) => screen.getByRole("combobox", { name }));
    for (const select of selects) {
      await expect.element(select).toBeVisible();
      const el = select.element();
      expect(el.getBoundingClientRect().height, el.getAttribute("aria-label") ?? el.closest("label")?.textContent ?? "").toBeGreaterThanOrEqual(44);
      expect(Number.parseFloat(getComputedStyle(el).fontSize)).toBeGreaterThanOrEqual(16);
    }
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  });
}
