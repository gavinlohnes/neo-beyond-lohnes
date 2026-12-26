import { afterEach, expect, it } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { WeeklyCheckInScreen } from "../../src/ui/screens/weekly/WeeklyCheckInScreen";
import { startDay } from "../../src/application/commands";
import { recordInside } from "../../src/application/insideCommands";

/** INSIDE round 2, pick 4: INSIDE THIS WEEK stays folded, shows nothing of INSIDE until opened, then his words. Invented data. */
afterEach(() => { cleanup(); });

for (const width of [320, 360]) {
  it(`keeps INSIDE THIS WEEK folded until he opens it, then shows ranges and his words at ${width} px`, async () => {
    await page.viewport(width, 800);
    const day = await startDay();
    await recordInside("START", { anxiety: 1 }, day.id);
    await recordInside("ANYTIME", { anxiety: 3 }, day.id, { words: ["Placeholder"], note: "an invented line" });
    const screen = await render(<WeeklyCheckInScreen />);
    const section = screen.getByRole("region", { name: "INSIDE THIS WEEK" });
    await expect.element(section).toBeVisible();
    const open = section.getByRole("button", { name: "SHOW INSIDE THIS WEEK" });
    await expect.element(open).toBeVisible();
    expect(document.body.textContent).not.toContain("Placeholder");
    expect(document.body.textContent).not.toContain("an invented line");
    await open.click();
    await expect.element(section.getByText("Light to Strong", { exact: true })).toBeVisible();
    await expect.element(section.getByText(/Placeholder/)).toBeVisible();
    await expect.element(section.getByText(/an invented line/)).toBeVisible();
    expect(section.element().textContent).not.toMatch(/↑|↓|score|average/i);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    const result = await axe.run(section.element(), { runOnly: ["wcag2a", "wcag2aa"] });
    expect(result.violations.map((v) => v.id)).toEqual([]);
    await section.getByRole("button", { name: "HIDE INSIDE THIS WEEK" }).click();
    await expect.poll(() => document.body.textContent?.includes("an invented line")).toBe(false);
  }, 60_000);
}
