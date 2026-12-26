import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, cleanup } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import { InsideScreen } from "../../src/ui/screens/more/InsideScreen";
import { startDay } from "../../src/application/commands";
import { getInsideEntries } from "../../src/application/insideCommands";

/** INSIDE-003: NAME IT. Pick a kind, then words, up to three; save; UNDO. 320/360/412 px with axe. */
beforeEach(async () => { localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 1, 17)); await page.viewport(360, 800); });
afterEach(async () => { await cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

it("picks up to three words in two steps, saves them with a line, and UNDO takes the entry out", async () => {
  await startDay();
  const fetch = vi.spyOn(window, "fetch");
  const screen = await render(<InsideScreen active />);
  const kinds = screen.getByRole("group", { name: "Kinds of feeling" });
  await kinds.getByRole("button", { name: "Anxious", exact: true }).click();
  const anxious = screen.getByRole("group", { name: "Anxious words" });
  await anxious.getByRole("button", { name: "tense", exact: true }).click();
  await kinds.getByRole("button", { name: "Tired", exact: true }).click();
  const tired = screen.getByRole("group", { name: "Tired words" });
  await tired.getByRole("button", { name: "drained", exact: true }).click();
  await tired.getByRole("button", { name: "foggy", exact: true }).click();
  await expect.element(tired.getByRole("button", { name: "flat", exact: true })).toBeDisabled();
  await expect.element(screen.getByText("Picked: tense, drained, foggy. That's 3; tap one to take it off.")).toBeVisible();
  await screen.getByLabelText(/Anything to add/).fill("Placeholder line");
  for (const width of [320, 360, 412]) {
    await page.viewport(width, 800);
    expect((await axe.run(screen.container)).violations).toEqual([]);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  }
  await screen.getByRole("button", { name: "SAVE", exact: true }).click();
  await expect.poll(async () => (await getInsideEntries()).map((e) => e.words)).toEqual([["tense", "drained", "foggy"]]);
  await expect.element(screen.getByRole("group", { name: "Your recent words" })).toBeVisible();
  await screen.getByRole("button", { name: "UNDO", exact: true }).click();
  await expect.poll(async () => (await getInsideEntries()).length).toBe(0);
  expect(fetch).not.toHaveBeenCalled();
});

it("each kind of feeling shows its word whole on one line at 320, 360 and 412 px; the chips wrap instead", async () => {
  const screen = await render(<InsideScreen active />);
  const kinds = screen.getByRole("group", { name: "Kinds of feeling" });
  await expect.element(kinds.getByRole("button", { name: "Anxious", exact: true })).toBeVisible();
  const lines = (el: Element) => { const r = document.createRange(); r.selectNodeContents(el); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; };
  for (const width of [320, 360, 412]) {
    await page.viewport(width, 800);
    await new Promise((r) => setTimeout(r, 50));
    const chips = kinds.getByRole("button").elements();
    expect(chips.length).toBeGreaterThan(4);
    expect(chips.filter((c) => lines(c) > 1).map((c) => c.textContent)).toEqual([]);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  }
});
