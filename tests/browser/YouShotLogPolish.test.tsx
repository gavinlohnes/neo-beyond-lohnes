/**
 * Polish audit S1-S3 (YOU sprint, 2026-12-14): the "logged already" ask on shots, a FIX label and hold-to-remove on
 * shot rows, two rows of bigger rating buttons. Shot settings (S4, S5) are in PR 888.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import "../../src/ui/styles/global.css";
import { db } from "../../src/persistence/db";
import { logShot, saveShotPlan } from "../../src/application/shotLogCommands";
import { getShotLogView, getShots } from "../../src/application/shotLogQueries";
import { defaultShotPlan } from "../../src/domain/body/shotLog";
import { RatingsPanel, ShotLogSection } from "../../src/ui/screens/body/ShotLog";
import { holdToConfirm } from "./helpers/hold";

beforeEach(async () => {
  try { localStorage.clear(); } catch { /* ignore */ }
  localStorage.setItem("beyond.orientation.v1", "seen-elsewhere");
  await db.delete();
  await db.open();
  await page.viewport(360, 2400);
});
afterEach(async () => { await cleanup(); vi.restoreAllMocks(); });

const anHourAgo = () => new Date(Date.now() - 3_600_000).toISOString();

describe("S1: a second shot inside the shortest gap asks first", () => {
  it("nothing logs until LOG ANOTHER", async () => {
    await saveShotPlan({ ...defaultShotPlan(), on: true });
    await logShot({ takenAt: anHourAgo(), dose: 5, unit: "mg", siteId: "belly-left" });
    const screen = await render(<ShotLogSection />);
    await screen.getByRole("button", { name: "LOG SHOT" }).click();
    const sheet = screen.getByRole("dialog", { name: "SHOT" });
    await expect.element(sheet.getByRole("spinbutton", { name: "Dose in mg" })).toHaveValue(5);
    await sheet.getByRole("button", { name: "LOG SHOT" }).click();
    await expect.element(sheet.getByText(/^You logged a shot .* · 5 mg · belly left\. Log another\?$/)).toBeVisible();
    expect(await getShots()).toHaveLength(1);
    await sheet.getByRole("button", { name: "LOG ANOTHER" }).click();
    await expect.poll(async () => (await getShots()).length).toBe(2);
    await expect.element(sheet.getByText("How are you feeling? You can rate this later.")).toBeVisible();
  });

  it("FIX THAT ONE opens the earlier shot instead of logging a new one", async () => {
    await saveShotPlan({ ...defaultShotPlan(), on: true });
    await logShot({ takenAt: anHourAgo(), dose: 5, unit: "mg", siteId: "belly-left" });
    const screen = await render(<ShotLogSection />);
    await screen.getByRole("button", { name: "LOG SHOT" }).click();
    const sheet = screen.getByRole("dialog", { name: "SHOT" });
    await sheet.getByRole("button", { name: "LOG SHOT" }).click();
    await sheet.getByRole("button", { name: "FIX THAT ONE" }).click();
    await sheet.getByRole("spinbutton", { name: "Dose in mg" }).fill("2.5");
    await sheet.getByRole("button", { name: "SAVE FIX" }).click();
    await expect.poll(async () => (await getShots()).map((s) => s.dose)).toEqual([2.5]);
    // A fix is not a new shot: no rating ask, just the receipt and DONE.
    await expect.element(sheet.getByRole("button", { name: "DONE", exact: true })).toBeVisible();
    expect(sheet.getByText("How are you feeling? You can rate this later.").elements()).toHaveLength(0);
  });

  it("the ask takes focus, and CANCEL from FIX THAT ONE comes back to the dose he typed", async () => {
    await saveShotPlan({ ...defaultShotPlan(), on: true });
    await logShot({ takenAt: anHourAgo(), dose: 5, unit: "mg", siteId: "belly-left" });
    const screen = await render(<ShotLogSection />);
    await screen.getByRole("button", { name: "LOG SHOT" }).click();
    const sheet = screen.getByRole("dialog", { name: "SHOT" });
    await sheet.getByRole("spinbutton", { name: "Dose in mg" }).fill("7.5");
    await sheet.getByRole("button", { name: "LOG SHOT" }).click();
    const ask = sheet.getByText(/^You logged a shot .* Log another\?$/);
    await expect.element(ask).toHaveFocus();
    await sheet.getByRole("button", { name: "FIX THAT ONE" }).click();
    await expect.element(sheet.getByRole("button", { name: "SAVE FIX" })).toBeVisible();
    await sheet.getByRole("button", { name: "CANCEL" }).click();
    await expect.element(sheet.getByRole("spinbutton", { name: "Dose in mg" })).toHaveValue(7.5);
    await expect.element(sheet.getByRole("button", { name: "LOG ANOTHER" })).toBeVisible();
    expect(await getShots()).toHaveLength(1);
  });

  it("a shot outside the gap logs on the first tap", async () => {
    await saveShotPlan({ ...defaultShotPlan(), on: true });
    await logShot({ takenAt: new Date(Date.now() - 7 * 86_400_000).toISOString(), dose: 5, unit: "mg", siteId: "belly-left" });
    const screen = await render(<ShotLogSection />);
    await screen.getByRole("button", { name: "LOG SHOT" }).click();
    const sheet = screen.getByRole("dialog", { name: "SHOT" });
    await sheet.getByRole("button", { name: "LOG SHOT" }).click();
    await expect.poll(async () => (await getShots()).length).toBe(2);
    expect(sheet.getByRole("button", { name: "LOG ANOTHER" }).elements()).toHaveLength(0);
  });
});

describe("S2: shot rows say FIX, and removing one is a hold", () => {
  it("a quick tap explains; holding removes, with UNDO", async () => {
    await saveShotPlan({ ...defaultShotPlan(), on: true });
    await logShot({ takenAt: anHourAgo(), dose: 5, unit: "mg", siteId: "belly-left" });
    const screen = await render(<ShotLogSection />);
    const row = screen.getByRole("button", { name: /^Fix shot / });
    await expect.element(row).toBeVisible();
    expect(row.element().textContent).toMatch(/FIX$/);
    await row.click();
    const remove = screen.getByRole("button", { name: "REMOVE SHOT" });
    await remove.click();
    await expect.element(screen.getByText("Hold to remove.", { exact: true })).toBeVisible();
    expect(await getShots()).toHaveLength(1);
    await holdToConfirm(remove);
    await expect.poll(async () => (await getShots()).length).toBe(0);
    await expect.element(screen.getByText(/^Removed: /)).toBeVisible();
    await screen.getByRole("button", { name: "UNDO" }).click();
    await expect.poll(async () => (await getShots()).length).toBe(1);
  });
});

describe("S3: rating buttons", () => {
  it.each([320, 360])("wrap onto more than one row, each at least 44px wide, at %ipx", async (width) => {
    await page.viewport(width, 1600);
    await saveShotPlan({ ...defaultShotPlan(), on: true });
    // Inside about the real page and card padding (16px each side for both), not edge to edge.
    const screen = await render(<div style={{ padding: "0 32px" }}><RatingsPanel view={await getShotLogView()} /></div>);
    await expect.element(screen.getByRole("button", { name: "headache 10" })).toBeVisible();
    const zero = screen.getByRole("button", { name: "headache 0" }).element().getBoundingClientRect();
    const six = screen.getByRole("button", { name: "headache 10" }).element().getBoundingClientRect();
    expect(six.top).toBeGreaterThan(zero.top);
    for (let n = 0; n <= 10; n++) {
      const box = screen.getByRole("button", { name: `headache ${n}` }).element().getBoundingClientRect();
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  });
});
