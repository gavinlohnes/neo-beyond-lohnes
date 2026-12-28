import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, cleanup } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import { InsideScreen } from "../../src/ui/screens/more/InsideScreen";
import { startDay } from "../../src/application/commands";
import { recordInside } from "../../src/application/insideCommands";
import { saveSessionNote } from "../../src/application/sessionNoteCommands";

/** INSIDE-006: YOU · INSIDE › SESSION SUMMARY. Nothing ticked to start; the preview is what's shared. Invented words. */
beforeEach(async () => {
  localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 10, 9)); await page.viewport(360, 800);
  const day = await startDay();
  await recordInside("ANYTIME", {}, day.id, { words: ["Word1"], note: "Placeholder line" });
  await saveSessionNote({ sessionOn: "2026-11-09", text: "Placeholder session note" });
});
afterEach(async () => { await cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

it("starts with nothing ticked, previews exactly what he picks over the last two weeks, and copies it without the network", async () => {
  const fetch = vi.spyOn(window, "fetch");
  const writeText = vi.fn(async (_text: string) => {});
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  const screen = await render(<InsideScreen active />);
  const section = screen.getByRole("region", { name: "SESSION SUMMARY" });
  await section.getByText("BUILD A SUMMARY", { exact: true }).click();
  await expect.element(section.getByLabelText("From")).toHaveValue("2026-10-28");
  await expect.element(section.getByLabelText("To")).toHaveValue("2026-11-10");
  await expect.element(section.getByText("Tick something to include.")).toBeVisible();
  for (const box of section.getByRole("checkbox").elements()) expect((box as HTMLInputElement).checked).toBe(false);
  await expect.element(section.getByRole("button", { name: "COPY", exact: true })).toBeDisabled();
  await section.getByRole("checkbox", { name: /Feeling words/ }).click();
  const preview = section.getByRole("region", { name: "PREVIEW", exact: true });
  await expect.element(preview).toHaveTextContent("Words: Word1");
  expect(preview.element().textContent).not.toMatch(/Placeholder/);
  await section.getByRole("checkbox", { name: "Notes (your own words)", exact: true }).click();
  await expect.element(preview).toHaveTextContent("Note: Placeholder session note");
  for (const width of [320, 412]) {
    await page.viewport(width, 800);
    expect((await axe.run(screen.container)).violations).toEqual([]);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  }
  await section.getByRole("button", { name: "COPY", exact: true }).click();
  await expect.poll(() => writeText.mock.calls.length).toBe(1);
  expect(writeText.mock.calls[0]![0]).toBe(preview.element().textContent);
  await section.getByLabelText("From").fill("2026-11-11");
  await expect.element(section.getByText("Pick a start date on or before the end date.")).toBeVisible();
  expect(fetch).not.toHaveBeenCalled();
});
