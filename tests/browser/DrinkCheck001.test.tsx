import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { startDay } from "../../src/application/commands";
import { saveQuitHabit } from "../../src/application/quitCommands";
import { getQuitSummary } from "../../src/application/quitQueries";
import { getStandingDrinks } from "../../src/application/drinkQueries";
import { db } from "../../src/persistence/db";
import { DailyChecksScreen } from "../../src/ui/screens/more/DailyChecksScreen";
import "../../src/ui/screens/more/operator.css";

/**
 * GRAYSON-DAILY-CHECKS-001 (L16c): the quit row's check is "Had a drink". One tap records it, tap again to clear, UNDO;
 * details are a fix; a clean day and a drink swap only when he says so, with one UNDO; the withdrawal note shows once;
 * 320/360/412 px with axe.
 */
const at = (day: number) => new Date(2026, 11, day, 17).toISOString();
beforeEach(async () => { vi.useFakeTimers({ toFake: ["Date"] }); await page.viewport(320, 900); });
afterEach(() => { cleanup(); vi.useRealTimers(); window.scrollTo(0, 0); });

async function fits(width: number) {
  await page.viewport(width, 900);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  for (const control of document.querySelectorAll<HTMLElement>(".daily-checks button, .daily-checks input, .daily-checks select")) {
    if (!control.getClientRects().length) continue;
    expect(control.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  }
  expect((await axe.run(document.querySelector(".daily-checks")!)).violations).toEqual([]);
}

async function setUp() {
  vi.setSystemTime(new Date(2026, 11, 9, 22));
  await saveQuitHabit({ name: "Alcohol" });
  const day = await startDay(at(9));
  const screen = await render(<DailyChecksScreen active />);
  await screen.getByRole("button", { name: "SET UP DAILY CHECKS" }).click();
  return { day, screen };
}

describe("GRAYSON-DAILY-CHECKS-001 L16c", () => {
  it("one tap records a drink, the week shows it, details are a fix with UNDO, tap again clears it; fits 320 to 412", async () => {
    const { screen } = await setUp();
    const check = screen.getByRole("button", { name: "Had a drink: Alcohol" });
    await check.click();
    await expect.element(check).toHaveAttribute("aria-pressed", "true");
    await expect.element(screen.getByText("Alcohol, today: Had a drink.")).toBeVisible();
    await expect.element(screen.getByRole("group", { name: "Alcohol, 7 lived days" }).getByRole("button", { name: /^Wed, Dec 9: Had a drink/ })).toBeVisible();

    await screen.getByRole("button", { name: "ADD OR FIX DETAILS" }).click();
    // Review of #822: a count it can't take says why.
    await screen.getByLabelText("Standard drinks (optional)").fill("40");
    await screen.getByRole("button", { name: "SAVE DETAILS" }).click();
    await expect.element(screen.getByRole("alert")).toHaveTextContent("Standard drinks go in halves, from 0.5 to 30.");
    await screen.getByLabelText("Standard drinks (optional)").fill("2");
    await screen.getByLabelText("Time (optional)").fill("21:15");
    for (const width of [320, 360, 412]) await fits(width);
    await screen.getByRole("button", { name: "SAVE DETAILS" }).click();
    await expect.element(screen.getByText("Had a drink: 2 standard drinks at 21:15.")).toBeVisible();
    expect((await getStandingDrinks())[0]!.payload).toMatchObject({ drinks: 2, at: new Date(2026, 11, 9, 21, 15).toISOString() });
    await screen.getByRole("button", { name: "UNDO" }).click();
    await expect.element(screen.getByText("Undone.")).toBeVisible();
    await expect.element(screen.getByText("Had a drink.", { exact: true })).toBeVisible();

    await check.click();
    await expect.element(check).toHaveAttribute("aria-pressed", "false");
    await expect.element(screen.getByText("Alcohol, today: Not recorded.")).toBeVisible();
    expect(await getStandingDrinks()).toHaveLength(0);
  });

  it("a drink on a clean day asks first; RECORD A DRINK swaps them and one UNDO puts the clean day back", async () => {
    const { day, screen } = await setUp();
    await screen.getByRole("button", { name: "No alcohol: Alcohol" }).click();
    await expect.element(screen.getByText("Alcohol, today: No alcohol.")).toBeVisible();
    await screen.getByRole("button", { name: "Had a drink: Alcohol" }).click();
    await expect.element(screen.getByText("Today is marked No alcohol. Record a drink instead?")).toBeVisible();
    await screen.getByRole("button", { name: "CANCEL" }).click();
    expect((await getQuitSummary(day.id))!.cleanToday).toBe(true);

    await screen.getByRole("button", { name: "Had a drink: Alcohol" }).click();
    await screen.getByRole("button", { name: "RECORD A DRINK" }).click();
    await expect.element(screen.getByRole("button", { name: "Had a drink: Alcohol" })).toHaveAttribute("aria-pressed", "true");
    await expect.element(screen.getByRole("button", { name: "No alcohol: Alcohol" })).toHaveAttribute("aria-pressed", "false");
    expect((await getQuitSummary(day.id))!.cleanToday).toBe(false);
    await screen.getByRole("button", { name: "UNDO" }).click();
    await expect.element(screen.getByRole("button", { name: "No alcohol: Alcohol" })).toHaveAttribute("aria-pressed", "true");
    expect(await getStandingDrinks()).toHaveLength(0);

    // And the other way round.
    await screen.getByRole("button", { name: "Had a drink: Alcohol" }).click();
    await screen.getByRole("button", { name: "RECORD A DRINK" }).click();
    await screen.getByRole("button", { name: "No alcohol: Alcohol" }).click();
    await expect.element(screen.getByText("Today has a drink recorded. Mark No alcohol instead?")).toBeVisible();
    await screen.getByRole("button", { name: "MARK NO ALCOHOL" }).click();
    await expect.element(screen.getByRole("button", { name: "No alcohol: Alcohol" })).toHaveAttribute("aria-pressed", "true");
    expect(await getStandingDrinks()).toHaveLength(0);
  });

  it("the withdrawal note shows once and GOT IT keeps it away; nothing he thinks about it is stored", async () => {
    const { screen } = await setUp();
    const note = screen.getByRole("note", { name: "Before you stop" });
    await expect.element(note).toBeVisible();
    await expect.element(note.getByText(/stopping all at once can be dangerous/)).toBeVisible();
    const before = await db.events.count();
    await note.getByRole("button", { name: "GOT IT" }).click();
    await expect.element(screen.getByText("That note won't show again.")).toBeVisible();
    await expect.element(screen.getByRole("note", { name: "Before you stop" })).not.toBeInTheDocument();
    expect(await db.events.count()).toBe(before);
    screen.unmount();
    const again = await render(<DailyChecksScreen active />);
    await expect.element(again.getByRole("button", { name: "Had a drink: Alcohol" })).toBeVisible();
    expect(document.querySelector('[aria-label="Before you stop"]')).toBeNull();
  });
});
