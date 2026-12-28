import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";

/**
 * GRAYSON-FAST-TIMER-001: when BEYOND can't put the phone's plan together, KEY MOMENT ALERTS says so with the reason,
 * where before it failed silently and SYNC GARMIN handed the phone no plan (so no lock screen timer either).
 */
vi.mock("../../src/ui/bridgeHandoff", async (original) => ({
  ...(await original<typeof import("../../src/ui/bridgeHandoff")>()),
  isAndroidDevice: () => true,
  currentBridgePlan: () => Promise.reject(new Error("Example failure reading the schedule")),
}));
const { PhoneAlertsCurrency } = await import("../../src/ui/screens/more/PhoneAlertsCurrency");

const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
afterEach(async () => { await cleanup(); localStorage.clear(); });

describe("GRAYSON-FAST-TIMER-001: a plan that can't be built", () => {
  it("names the failure and its reason, fits 320 to 412 and passes axe", async () => {
    await page.viewport(360, 900);
    const screen = await render(<PhoneAlertsCurrency />);
    const line = screen.getByText(/BEYOND couldn't put the phone's plan together/);
    await expect.element(line).toBeVisible();
    await expect.element(line).toHaveTextContent(
      "BEYOND couldn't put the phone's plan together, so SYNC GARMIN and UPDATE ALERTS send the phone none. What went wrong: Example failure reading the schedule");
    const block = document.querySelector<HTMLElement>("[data-phone-alerts]")!;
    for (const width of [320, 360, 412]) {
      await page.viewport(width, 900);
      expect(document.documentElement.scrollWidth, `${width}`).toBeLessThanOrEqual(width);
      for (const b of block.querySelectorAll<HTMLElement>("button")) expect(b.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    }
    await page.viewport(360, 900);
    const r = await axe.run(block, { runOnly: ["wcag2a", "wcag2aa"], rules: { "color-contrast": { enabled: false } } });
    expect(r.violations.map((v) => v.id)).toEqual([]);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/360-phone-alerts-failed.png`, element: block });
  });
});
