/**
 * YOU review follow-ups (2026-12-23): the weigh-in WHEN pick starts at NOW each time the sheet opens; a shot fix puts
 * focus on its dose and gives it back to where he was; LOG ANOTHER keeps its ask when the save fails.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import "../../src/ui/styles/global.css";
import { db } from "../../src/persistence/db";
import { startDay } from "../../src/application/commands";
import { logShot, saveShotPlan } from "../../src/application/shotLogCommands";
import { getShots } from "../../src/application/shotLogQueries";
import { defaultShotPlan } from "../../src/domain/body/shotLog";
import { ShotLogSection } from "../../src/ui/screens/body/ShotLog";
import { BodyScreen } from "../../src/ui/screens/body/BodyScreen";
import { holdToConfirm } from "./helpers/hold";

const failing = vi.hoisted(() => ({ on: false }));
vi.mock("../../src/application/shotLogCommands", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../src/application/shotLogCommands")>();
  return { ...real, logShot: async (...args: Parameters<typeof real.logShot>) => {
    if (failing.on) throw new Error("The save failed.");
    return real.logShot(...args);
  } };
});

beforeEach(async () => {
  try { localStorage.clear(); } catch { /* ignore */ }
  localStorage.setItem("beyond.orientation.v1", "seen-elsewhere");
  failing.on = false;
  await db.delete();
  await db.open();
  await page.viewport(360, 2400);
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); failing.on = false; });

const anHourAgo = () => new Date(Date.now() - 3_600_000).toISOString();

describe("shot fixes keep his place", () => {
  it("FIX THAT ONE focuses the dose, and CANCEL goes back to FIX THAT ONE", async () => {
    await saveShotPlan({ ...defaultShotPlan(), on: true });
    await logShot({ takenAt: anHourAgo(), dose: 5, unit: "mg", siteId: "belly-left" });
    const screen = await render(<ShotLogSection />);
    await screen.getByRole("button", { name: "LOG SHOT" }).click();
    const sheet = screen.getByRole("dialog", { name: "SHOT" });
    await sheet.getByRole("button", { name: "LOG SHOT" }).click();
    await sheet.getByRole("button", { name: "FIX THAT ONE" }).click();
    await expect.element(sheet.getByRole("button", { name: "SAVE FIX" })).toBeVisible();
    await expect.element(sheet.getByRole("spinbutton", { name: "Dose in mg" })).toHaveFocus();
    await sheet.getByRole("button", { name: "CANCEL" }).click();
    await expect.element(sheet.getByRole("button", { name: "FIX THAT ONE" })).toHaveFocus();
  });

  it("a row's FIX focuses the dose, and CANCEL or SAVE FIX goes back to that row", async () => {
    await saveShotPlan({ ...defaultShotPlan(), on: true });
    await logShot({ takenAt: anHourAgo(), dose: 5, unit: "mg", siteId: "belly-left" });
    const screen = await render(<ShotLogSection />);
    const row = screen.getByRole("button", { name: /^Fix shot / });
    await row.click();
    await expect.element(screen.getByRole("spinbutton", { name: "Dose in mg" })).toHaveFocus();
    await screen.getByRole("button", { name: "CANCEL" }).click();
    await expect.element(row).toHaveFocus();
    await row.click();
    await screen.getByRole("spinbutton", { name: "Dose in mg" }).fill("2.5");
    await screen.getByRole("button", { name: "SAVE FIX" }).click();
    await expect.poll(async () => (await getShots()).map((s) => s.dose)).toEqual([2.5]);
    await expect.element(screen.getByRole("button", { name: /^Fix shot / })).toHaveFocus();
  });

  it("REMOVE SHOT puts focus on the SHOT LOG heading, since the row is gone", async () => {
    await saveShotPlan({ ...defaultShotPlan(), on: true });
    await logShot({ takenAt: anHourAgo(), dose: 5, unit: "mg", siteId: "belly-left" });
    const screen = await render(<ShotLogSection />);
    await screen.getByRole("button", { name: /^Fix shot / }).click();
    await holdToConfirm(screen.getByRole("button", { name: "REMOVE SHOT" }));
    await expect.poll(async () => (await getShots()).length).toBe(0);
    await expect.element(screen.getByRole("heading", { name: /^SHOT LOG/ })).toHaveFocus();
  });

  it("LOG ANOTHER keeps its ask when the save fails, and works on the next try", async () => {
    await saveShotPlan({ ...defaultShotPlan(), on: true });
    await logShot({ takenAt: anHourAgo(), dose: 5, unit: "mg", siteId: "belly-left" });
    const screen = await render(<ShotLogSection />);
    await screen.getByRole("button", { name: "LOG SHOT" }).click();
    const sheet = screen.getByRole("dialog", { name: "SHOT" });
    await sheet.getByRole("button", { name: "LOG SHOT" }).click();
    const another = sheet.getByRole("button", { name: "LOG ANOTHER" });
    await expect.element(another).toBeVisible();
    failing.on = true;
    await another.click();
    await expect.element(sheet.getByRole("alert").filter({ hasText: /not logged|save failed/i })).toBeVisible();
    await expect.element(another).toBeVisible();
    expect(await getShots()).toHaveLength(1);
    failing.on = false;
    await another.click();
    await expect.poll(async () => (await getShots()).length).toBe(2);
  });
});

it("the weigh-in WHEN pick goes back to NOW when the sheet closes", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 23, 18, 0));
  await startDay();
  vi.setSystemTime(new Date(2026, 11, 23, 19, 10));
  const screen = await render(<BodyScreen />);
  await screen.getByRole("button", { name: "Open BODYWEIGHT", exact: true }).click();
  const when = () => screen.getByRole("group", { name: "When", exact: true }).last();
  await when().getByRole("button", { name: "1 H AGO", exact: true }).click();
  await expect.element(when().getByRole("button", { name: "1 H AGO", exact: true })).toHaveAttribute("aria-pressed", "true");
  await screen.getByRole("button", { name: "DONE", exact: true }).click();
  await screen.getByRole("button", { name: "Open BODYWEIGHT", exact: true }).click();
  await expect.element(when().getByRole("button", { name: "NOW", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect.element(when().getByRole("button", { name: "1 H AGO", exact: true })).toHaveAttribute("aria-pressed", "false");
});
