import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import "../../src/ui/styles/fonts";
import { readYourNumbers } from "../../src/application/yourNumbers";
import { YourNumbersSettings } from "../../src/ui/screens/more/YourNumbersSettings";

/** GRAYSON-YOUR-NUMBERS-001 part 3 (build order row 12) on screen: the Shift and timing numbers, and learning's weeks. */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
async function fits(section: HTMLElement, name: string) {
  for (const width of [320, 360, 412]) {
    await page.viewport(width, 6000);
    await frame();
    expect(document.documentElement.scrollWidth, `${width}`).toBeLessThanOrEqual(width);
    for (const b of section.querySelectorAll<HTMLElement>("button")) {
      const r = b.getBoundingClientRect();
      expect(Math.min(r.width, r.height), `${width} ${b.textContent}`).toBeGreaterThanOrEqual(44);
    }
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}.png`, element: section });
  }
  expect((await axe.run(section, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
}

beforeEach(() => { localStorage.clear(); });
afterEach(async () => { await cleanup(); });

describe("MORE › Settings › Your numbers: Shift and timing", () => {
  it("lists Shift and timing after Training, each at today's default, and no empty Food group", async () => {
    const screen = await render(<YourNumbersSettings />);
    const groups = [...document.querySelectorAll<HTMLElement>("[data-your-numbers] > section")].map((s) => s.getAttribute("aria-label"));
    // GRAYSON-TEACH-DEFAULTS-001: DELTA SUGGESTS sits above the groups.
    expect(groups.slice(0, 5)).toEqual(["Delta suggests", "Sleep", "Training", "Shift and timing", "Delta"]);
    expect(groups).not.toContain("Food");
    await expect.element(screen.getByLabelText("Preflight, before a shift starts")).toHaveTextContent("1 h 30 min");
    await expect.element(screen.getByLabelText("Landing, before a shift ends")).toHaveTextContent("45 min");
    await expect.element(screen.getByLabelText("What AFTER SHIFT means when you log")).toHaveTextContent("1 h");
    await expect.element(screen.getByLabelText("Your drive home")).toHaveTextContent("1 h");
    await expect.element(screen.getByLabelText("Training this close to sleep counts as late")).toHaveTextContent("3 hours");
    await expect.element(screen.getByLabelText("Weeks before a kept learning goes out of date")).toHaveTextContent("8 weeks");
    await fits(screen.getByRole("region", { name: "Shift and timing" }).element() as HTMLElement, "your-numbers-003");
  });

  it("a drive of his own and a learning span of his own read back", async () => {
    const screen = await render(<YourNumbersSettings />);
    await userEvent.click(screen.getByRole("button", { name: "Less: Your drive home" }));
    await expect.element(screen.getByLabelText("Your drive home")).toHaveTextContent("55 min");
    await userEvent.click(screen.getByRole("button", { name: "More: Weeks before a kept learning goes out of date" }));
    await expect.element(screen.getByLabelText("Weeks before a kept learning goes out of date")).toHaveTextContent("9 weeks");
    expect(readYourNumbers()).toMatchObject({ driveMinutes: 55, learningOutdatedDays: 63 });
  });
});
