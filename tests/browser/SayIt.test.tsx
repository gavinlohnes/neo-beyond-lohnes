import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, cleanup } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import { InsideScreen } from "../../src/ui/screens/more/InsideScreen";
import { startDay } from "../../src/application/commands";
import { db } from "../../src/persistence/db";

/** INSIDE round 2, pick 5: SAY IT shapes the picked words into "I feel …" and an optional "I need …", shown only. */
beforeEach(async () => { localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 1, 17)); await page.viewport(360, 800); });
afterEach(async () => { await cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

it("says the picked words as I feel … and I need …, saving and sending nothing, at 320 and 360 px", async () => {
  await startDay();
  const fetch = vi.spyOn(window, "fetch");
  const screen = await render(<InsideScreen active />);
  expect(screen.getByRole("button", { name: "SAY IT", exact: true }).elements()).toHaveLength(0);
  const kinds = screen.getByRole("group", { name: "Kinds of feeling" });
  await kinds.getByRole("button", { name: "Tired", exact: true }).click();
  const tired = screen.getByRole("group", { name: "Tired words" });
  await tired.getByRole("button", { name: "drained", exact: true }).click();
  await tired.getByRole("button", { name: "worn out", exact: true }).click();
  const storage = JSON.stringify(Object.entries(localStorage).sort());
  await screen.getByRole("button", { name: "SAY IT", exact: true }).click();
  const panel = screen.getByRole("region", { name: "Say it", exact: true });
  await expect.element(panel.getByText("I feel drained and worn out.", { exact: true })).toBeVisible();
  await panel.getByLabelText(/I need/).fill("an invented need");
  await expect.element(panel.getByText("I need an invented need.", { exact: true })).toBeVisible();
  for (const width of [320, 360]) {
    await page.viewport(width, 800);
    expect((await axe.run(screen.container)).violations).toEqual([]);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  }
  await panel.getByRole("button", { name: "DONE", exact: true }).click();
  await expect.element(screen.getByRole("button", { name: "SAY IT", exact: true })).toBeVisible();
  await screen.getByRole("button", { name: "SAY IT", exact: true }).click();
  await expect.element(screen.getByRole("region", { name: "Say it", exact: true }).getByLabelText(/I need/)).toHaveValue("");
  expect(await db.insideEntries.count()).toBe(0);
  expect(JSON.stringify(Object.entries(localStorage).sort())).toBe(storage);
  expect(JSON.stringify(await db.events.toArray())).not.toContain("invented need");
  expect(fetch).not.toHaveBeenCalled();
});
