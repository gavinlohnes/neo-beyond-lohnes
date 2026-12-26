import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { db } from "../../src/persistence/db";
import { startDay, logBodyweight, logWater } from "../../src/application/commands";
import { commandResult } from "./helpers/command";
import { submitCheckIn } from "../../src/application/commands";
import { captureDesignSurface } from "./helpers/designAudit";

/**
 * EXPORT-001 (Gavin, 2026-11-19, approved list item 2): MORE → Data safety → Readable records (CSV). Each area shows its
 * row count and date range before anything leaves; EXPORT sends a CSV to the share sheet or downloads it; cancelling the
 * share sheet says so; an empty area offers no button. Nothing is written, and the backup reminder is untouched.
 */
beforeEach(async () => { try { localStorage.clear(); } catch { /* ignore */ } await page.viewport(360, 800); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function openExport() {
  const screen = await render(<App />);
  await (await commandResult(screen, "BACKUP & RECOVERY")).click();
  await screen.getByText("Readable records (CSV)", { exact: true }).click();
  const panel = screen.getByRole("region", { name: "EXPORT RECORDS (CSV)" });
  await expect.element(panel).toBeVisible();
  return { screen, panel };
}

describe("EXPORT-001", () => {
  it("previews an area, exports a real CSV file, and writes nothing", async () => {
    const day = await startDay();
    await logBodyweight(day.id, 204.2);
    await logWater(day.id, 16);
    const shared: File[] = [];
    Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true });
    Object.defineProperty(navigator, "share", { value: async ({ files }: { files: File[] }) => { shared.push(...files); }, configurable: true });
    const before = await db.events.count();
    const { panel } = await openExport();
    await expect.poll(() => panel.element().querySelector("[data-export-preview]")?.textContent).toMatch(/^1 row · \d{4}-\d\d-\d\d to \d{4}-\d\d-\d\d$/);
    await panel.getByRole("button", { name: "Weight", exact: true }).click();
    await expect.poll(() => panel.element().querySelector("[data-export-preview]")?.textContent).toMatch(/^1 row/);
    await panel.getByRole("button", { name: "EXPORT WEIGHT", exact: true }).click();
    await expect.poll(() => panel.element().querySelector("[data-export-receipt]")?.textContent).toMatch(/^Shared 1 row · /);
    expect(shared[0]!.name).toMatch(/^beyond-weight-\d{4}-\d\d-\d\d\.csv$/);
    const text = await shared[0]!.text();
    expect(text.split("\r\n")[0]).toBe("lived_day,time,weight,unit,source");
    expect(text).toContain(",204.2,lb,you");
    expect(await db.events.count()).toBe(before);
    for (const b of panel.element().querySelectorAll("button")) expect(b.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    expect((await axe.run(panel.element(), { runOnly: ["wcag2a", "wcag2aa"] })).violations).toEqual([]);
  });

  it("says when the share sheet was cancelled, and an empty area offers no button", async () => {
    await startDay();
    Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true });
    Object.defineProperty(navigator, "share", { value: async () => { throw new DOMException("cancelled", "AbortError"); }, configurable: true });
    const { panel } = await openExport();
    await panel.getByRole("button", { name: "Weight", exact: true }).click();
    await expect.poll(() => panel.element().querySelector("[data-export-preview]")?.textContent).toBe("Nothing to export yet.");
    expect(panel.getByRole("button", { name: /^EXPORT/ }).elements()).toHaveLength(0);
    await panel.getByRole("button", { name: "Daily totals", exact: true }).click();
    await expect.poll(() => panel.element().querySelector("[data-export-preview]")?.textContent).toMatch(/^1 row/);
    await panel.getByRole("button", { name: "EXPORT DAILY TOTALS", exact: true }).click();
    await expect.poll(() => panel.element().querySelector("[data-export-receipt]")?.textContent).toBe("Export cancelled.");
  });

  it("EXPORT-ALL-001: a private area says what its file holds before anything leaves; CANCEL makes no file; at 320 and 360 px", async () => {
    const day = await startDay();
    await submitCheckIn(day.id, { energy: 3, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
    const shared: File[] = [];
    Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true });
    Object.defineProperty(navigator, "share", { value: async ({ files }: { files: File[] }) => { shared.push(...files); }, configurable: true });
    for (const width of [320, 360]) {
      await page.viewport(width, 800);
      const { panel } = await openExport();
      const privateRow = panel.getByRole("group", { name: "PRIVATE" });
      for (const name of ["Check-ins", "Journal", "Daily notes", "People"]) await expect.element(privateRow.getByRole("button", { name, exact: true })).toBeVisible();
      await expect.element(panel.getByRole("group", { name: "Area to export" }).getByRole("button", { name: "Sleep", exact: true })).toBeVisible();
      await privateRow.getByRole("button", { name: "Check-ins", exact: true }).click();
      await expect.poll(() => panel.element().querySelector("[data-export-preview]")?.textContent).toMatch(/^1 row/);
      await panel.getByRole("button", { name: "EXPORT CHECK-INS", exact: true }).click();
      const ask = panel.getByRole("group", { name: /^This file has your check-ins \(mood, stress, alcohol urge\)\. It leaves your phone when you share it\.$/ });
      await expect.element(ask).toBeVisible();
      await expect.poll(() => document.activeElement?.textContent).toBe("EXPORT");
      expect(shared).toHaveLength(0);
      for (const b of panel.element().querySelectorAll("button")) expect(b.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
      expect((await axe.run(panel.element(), { runOnly: ["wcag2a", "wcag2aa"] })).violations).toEqual([]);
      if (width === 360) await captureDesignSurface("MORE · export records, private check-ins ask", panel.element());
      await ask.getByRole("button", { name: "CANCEL", exact: true }).click();
      await expect.poll(() => document.activeElement?.textContent).toBe("EXPORT CHECK-INS");
      expect(shared).toHaveLength(0);
      await cleanup();
    }
    const { panel } = await openExport();
    await panel.getByRole("group", { name: "PRIVATE" }).getByRole("button", { name: "Check-ins", exact: true }).click();
    await panel.getByRole("button", { name: "EXPORT CHECK-INS", exact: true }).click();
    await panel.getByRole("button", { name: "EXPORT", exact: true }).click();
    await expect.poll(() => panel.element().querySelector("[data-export-receipt]")?.textContent).toMatch(/^Shared 1 row · /);
    expect(shared[0]!.name).toMatch(/^beyond-check-ins-\d{4}-\d\d-\d\d\.csv$/);
    expect((await shared[0]!.text()).split("\r\n")[0]).toBe("lived_day,time,energy,stress,mood,soreness,alcohol_urge,corrected");
  });
});
