import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, cleanup } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import { InsideScreen } from "../../src/ui/screens/more/InsideScreen";
import { getToolCards } from "../../src/application/toolCardCommands";

/** INSIDE-002: YOU · INSIDE › MY TOOLS. Write a card, open it, USED, put away and UNDO. 320/360/412 px with axe. Invented words. */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
beforeEach(async () => { localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 1, 17)); await page.viewport(360, 800); });
afterEach(async () => { await cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

it("writes a card in his words, opens it large, marks it used, and puts it away with UNDO", async () => {
  const fetch = vi.spyOn(window, "fetch");
  const screen = await render(<InsideScreen active />);
  await expect.element(screen.getByText(/No cards yet/)).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/01-my-tools-empty.png` });
  await screen.getByRole("button", { name: "NEW CARD", exact: true }).click();
  await expect.element(screen.getByLabelText("Name")).toHaveFocus();
  await screen.getByRole("radio", { name: "Steps" }).click();
  await screen.getByLabelText("Name").fill("Card A");
  await screen.getByLabelText(/one per line/).fill("Step one\nStep two\nStep three");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/02-new-card.png` });
  await screen.getByRole("button", { name: "SAVE CARD", exact: true }).click();
  const card = screen.getByRole("article", { name: "Card A" });
  await expect.element(card).toBeVisible();
  expect(card.element().querySelectorAll("ol li")).toHaveLength(3);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/03-card-open.png` });
  await screen.getByRole("button", { name: "USED", exact: true }).click();
  await expect.poll(() => screen.container.textContent ?? "").toContain("Used, ");
  await screen.getByRole("button", { name: "EDIT", exact: true }).click();
  await expect.element(screen.getByLabelText("Name")).toHaveFocus();
  await screen.getByRole("button", { name: "CANCEL", exact: true }).click();
  for (const width of [320, 360, 412]) {
    await page.viewport(width, 800);
    expect((await axe.run(screen.container)).violations).toEqual([]);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  }
  await screen.getByRole("button", { name: "PUT AWAY", exact: true }).click();
  await expect.poll(async () => (await getToolCards()).length).toBe(0);
  await screen.getByRole("button", { name: "UNDO", exact: true }).click();
  await expect.poll(async () => (await getToolCards()).map((c) => c.name)).toEqual(["Card A"]);
  expect(fetch).not.toHaveBeenCalled();
});
