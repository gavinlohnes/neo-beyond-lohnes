import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import "../../src/ui/styles/fonts";
import { readYourNumbers } from "../../src/application/yourNumbers";
import { YOUR_NUMBER_DEFAULTS } from "../../src/domain/yourNumbers";
import { YourNumbersSettings } from "../../src/ui/screens/more/YourNumbersSettings";

/** GRAYSON-YOUR-NUMBERS-001 part 1 (build order row 6) on screen: Delta's two numbers, RESET with UNDO, RESET ALL. */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
async function fits(root: HTMLElement, name: string) {
  for (const width of [320, 360, 412]) {
    await page.viewport(width, 2000);
    await frame();
    expect(document.documentElement.scrollWidth, `${width}`).toBeLessThanOrEqual(width);
    for (const b of root.querySelectorAll<HTMLElement>("button")) {
      const r = b.getBoundingClientRect();
      expect(Math.min(r.width, r.height), `${width} ${b.textContent}`).toBeGreaterThanOrEqual(44);
    }
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}.png`, element: root });
  }
  expect((await axe.run(root, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
}

beforeEach(() => { localStorage.clear(); });
afterEach(async () => { await cleanup(); });

describe("MORE › Settings › Your numbers", () => {
  it("steps a number, says what changed, RESET with UNDO, RESET ALL after one ask", async () => {
    const screen = await render(<YourNumbersSettings />);
    const root = screen.container as HTMLElement;
    const label = "Check-ins before Delta learns your energy and mood";
    await expect.element(screen.getByRole("status", { name: label }).or(screen.getByLabelText(label))).toHaveTextContent("7 check-ins");
    await expect.element(screen.getByText("The day turns at 16:30.", { exact: false })).toBeVisible();
    expect(screen.getByRole("button", { name: "RESET ALL" }).query()).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: `More: ${label}` }));
    await userEvent.click(screen.getByRole("button", { name: `More: ${label}` }));
    expect(readYourNumbers().checkInsBeforeLearning).toBe(9);
    await expect.element(screen.getByLabelText(label)).toHaveTextContent("9 check-ins");
    await expect.element(root.querySelector("[data-your-number=checkInsBeforeLearning] [data-your-number-changed]") as HTMLElement).toHaveTextContent("from 7 check-ins");
    await userEvent.click(screen.getByRole("button", { name: "More: Workouts before Delta learns how you train" }));
    await fits(root, "your-numbers");

    await userEvent.click(screen.getByRole("button", { name: `Reset ${label}` }));
    expect(readYourNumbers().checkInsBeforeLearning).toBe(7);
    await expect.element(screen.getByRole("status").filter({ hasText: "back to 7 check-ins" })).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "UNDO" }));
    expect(readYourNumbers().checkInsBeforeLearning).toBe(9);

    await userEvent.click(screen.getByRole("button", { name: "RESET ALL" }));
    await userEvent.click(screen.getByRole("button", { name: "KEEP MINE" }));
    expect(readYourNumbers().workoutsBeforeLearning).toBe(4);
    await userEvent.click(screen.getByRole("button", { name: "RESET ALL" }));
    await userEvent.click(screen.getByRole("button", { name: "YES, RESET ALL" }));
    expect(readYourNumbers()).toEqual(YOUR_NUMBER_DEFAULTS);
    await expect.element(screen.getByLabelText(label)).toHaveTextContent("7 check-ins");
  });

  it("stops at the range's ends", async () => {
    const screen = await render(<YourNumbersSettings />);
    const less = screen.getByRole("button", { name: "Less: Workouts before Delta learns how you train" });
    await userEvent.click(less);
    await expect.element(less).toBeDisabled();
    expect(readYourNumbers().workoutsBeforeLearning).toBe(2);
  });
});
