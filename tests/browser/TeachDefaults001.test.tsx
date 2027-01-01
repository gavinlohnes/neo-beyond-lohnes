import { afterEach, beforeEach, expect, it } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import "../../src/ui/styles/fonts";
import { readYourNumbers } from "../../src/application/yourNumbers";
import { readTeachDefaults } from "../../src/persistence/teachDefaultsSettings";
import { YourNumbersSettings } from "../../src/ui/screens/more/YourNumbersSettings";

/**
 * GRAYSON-TEACH-DEFAULTS-001 part 1 on MORE › Your numbers: DELTA SUGGESTS offers the starting rest after three exercises
 * settled at 2 min; CHANGE TO with UNDO, DON'T ASK with ASK AGAIN, the off switch; 320 to 412 px and axe. Invented data.
 */
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
beforeEach(() => { localStorage.clear(); localStorage.setItem("beyond:restSecondsByExercise", JSON.stringify({ a: 120, b: 120, c: 135 })); });
afterEach(async () => { await cleanup(); });

it("offers, changes with UNDO, and stays calm at 320 to 412 px", async () => {
  const screen = await render(<YourNumbersSettings />);
  const root = screen.container as HTMLElement;
  const offer = screen.getByText(/^Your rest settled longer on 3 exercises, at about 120 s\. Change the starting rest from 90 s to 120 s\?$/);
  await expect.element(offer).toBeVisible();
  for (const width of [320, 360, 412]) {
    await page.viewport(width, 2000); await frame();
    expect(document.documentElement.scrollWidth, `${width}`).toBeLessThanOrEqual(width);
    for (const b of root.querySelectorAll<HTMLElement>("[data-delta-suggests] button")) {
      const r = b.getBoundingClientRect();
      expect(Math.min(r.width, r.height), `${width} ${b.textContent}`).toBeGreaterThanOrEqual(44);
    }
  }
  expect((await axe.run(root.querySelector("[data-delta-suggests]")!, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
  // Red is only ever the app's one primary button; this section has none.
  expect(root.querySelectorAll("[data-delta-suggests] .btn-primary")).toHaveLength(0);
  expect(readYourNumbers().startingRestSeconds).toBe(90);
  await screen.getByRole("button", { name: "CHANGE TO 120 S", exact: true }).click();
  await expect.poll(() => readYourNumbers().startingRestSeconds).toBe(120);
  await expect.element(screen.getByText("Changed", { exact: false }).first()).toBeVisible();
  await expect.element(screen.getByText(/as Delta suggested$/)).toBeVisible();
  await screen.getByRole("button", { name: "UNDO", exact: true }).click();
  await expect.poll(() => readYourNumbers().startingRestSeconds).toBe(90);
});

it("DON'T ASK ABOUT THIS lists it under Delta won't suggest, ASK AGAIN brings it back, and the switch turns it off", async () => {
  const screen = await render(<YourNumbersSettings />);
  await screen.getByRole("button", { name: "DON'T ASK ABOUT THIS", exact: true }).click();
  await expect.element(screen.getByText("Delta won't suggest:", { exact: true })).toBeVisible();
  expect(readTeachDefaults().never).toEqual(["startingRestSeconds"]);
  await expect.element(screen.getByText(/^Nothing to suggest\./)).toBeVisible();
  await screen.getByRole("button", { name: "Ask again about Rest for an exercise with no rest of its own yet", exact: true }).click();
  await expect.element(screen.getByRole("button", { name: "CHANGE TO 120 S", exact: true })).toBeVisible();
  await screen.getByRole("checkbox", { name: /Delta suggests changes after 3 of the same fix in 30 days/ }).click();
  await expect.element(screen.getByText("Off. Delta won't suggest changes to your numbers.", { exact: true })).toBeVisible();
  expect(readTeachDefaults().on).toBe(false);
  expect(readYourNumbers().startingRestSeconds).toBe(90);
});
