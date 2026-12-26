import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import "../../src/ui/styles/fonts";
import { readYourNumbers, setYourNumber } from "../../src/application/yourNumbers";
import { YourNumbersSettings } from "../../src/ui/screens/more/YourNumbersSettings";

/** GRAYSON-YOUR-NUMBERS-001 part 2 (build order row 8) on screen: the Sleep and Training numbers, and the red/amber pair. */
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

describe("MORE › Settings › Your numbers: Sleep and Training", () => {
  it("lists Sleep and Training first, each at today's default", async () => {
    const screen = await render(<YourNumbersSettings />);
    const root = document.querySelector<HTMLElement>("[data-your-numbers]")!;
    await expect.element(screen.getByRole("region", { name: "Sleep" })).toBeVisible();
    await expect.element(screen.getByRole("region", { name: "Training" })).toBeVisible();
    await expect.element(screen.getByLabelText("Status line turns amber under this much sleep")).toHaveTextContent("6 h");
    await expect.element(screen.getByLabelText("Deload load")).toHaveTextContent("90%");
    await expect.element(screen.getByLabelText("Rest for an exercise with no rest of its own yet")).toHaveTextContent("90 s");
    await fits(root, "your-numbers-002");
  });

  it("red stops below amber and says why", async () => {
    setYourNumber("statusAmberSleepUnder", 300);
    const screen = await render(<YourNumbersSettings />);
    const label = "Status line turns red under this much sleep";
    const more = screen.getByRole("button", { name: `More: ${label}` });
    for (let i = 0; i < 3; i++) await userEvent.click(more);
    await expect.element(screen.getByLabelText(label)).toHaveTextContent("4 h 45 min");
    await expect.element(more).toBeDisabled();
    await expect.element(screen.getByText("Red stays below amber (5 h).")).toBeVisible();
    expect(readYourNumbers().statusRedSleepUnder).toBe(285);
  });

  it("a stall count of his own reads back", async () => {
    const screen = await render(<YourNumbersSettings />);
    await userEvent.click(screen.getByRole("button", { name: "More: Sessions without a record before a deload" }));
    await expect.element(screen.getByLabelText("Sessions without a record before a deload")).toHaveTextContent("5");
    expect(readYourNumbers().stallSessions).toBe(5);
  });
});
