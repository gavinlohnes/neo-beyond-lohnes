/**
 * P-TIME on YOU (FP-W5, 2026-12-25): YOU's own time fields are the shared 24-hour box he types four digits into, not
 * the phone's AM/PM wheel: the weigh-in's WHEN row, a shot's time (with its day in a box of its own) and a moved shot.
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import "../../src/ui/styles/global.css";
import { db } from "../../src/persistence/db";
import { startDay } from "../../src/application/commands";
import { saveShotPlan } from "../../src/application/shotLogCommands";
import { getShots } from "../../src/application/shotLogQueries";
import { defaultShotPlan } from "../../src/domain/body/shotLog";
import { ShotLogSection } from "../../src/ui/screens/body/ShotLog";
import { BodyScreen } from "../../src/ui/screens/body/BodyScreen";
import { ShotLogSettings } from "../../src/ui/screens/more/ShotLogSettings";
import { getShotPlan } from "../../src/application/shotLogQueries";

beforeEach(async () => {
  try { localStorage.clear(); } catch { /* ignore */ }
  localStorage.setItem("beyond.orientation.v1", "seen-elsewhere");
  await db.delete();
  await db.open();
  vi.useFakeTimers({ toFake: ["Date"] });
  await page.viewport(360, 2400);
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

it("the weigh-in's WHEN row takes four typed digits", async () => {
  vi.setSystemTime(new Date(2026, 11, 25, 18, 0));
  await startDay();
  vi.setSystemTime(new Date(2026, 11, 25, 19, 10));
  const screen = await render(<BodyScreen />);
  await screen.getByRole("button", { name: "Open BODYWEIGHT", exact: true }).click();
  const box = screen.getByRole("group", { name: "When", exact: true }).last().getByRole("textbox", { name: "Pick a time" });
  await expect.element(box).toHaveAttribute("inputmode", "numeric");
  await box.fill("1840");
  await expect.poll(() => [...document.querySelectorAll(".weigh-in__when")].at(-1)?.textContent ?? "").toMatch(/· 18:40$/);
  await screen.getByRole("spinbutton", { name: "Weight (lbs)" }).last().fill("182.4");
  await screen.getByRole("button", { name: "LOG BODYWEIGHT", exact: true }).last().click();
  await expect.poll(() => db.events.where("type").equals("BODYWEIGHT_LOGGED").count()).toBe(1);
  const [event] = await db.events.where("type").equals("BODYWEIGHT_LOGGED").toArray();
  expect([new Date(event!.occurredAt).getHours(), new Date(event!.occurredAt).getMinutes()]).toEqual([18, 40]);
  // GRAYSON-EVOLUTION R10: the event lands before BODY's re-read after the save finishes. Its receipt shows only once that
  // re-read is done; left running, the re-read hit the next test's db.delete() ("DatabaseClosedError: Database has been
  // closed", unhandled, from getMostRecentBodyweight, on #1031's and four other runs' tests 2/4).
  await expect.element(screen.getByText("182.4 lbs logged.", { exact: true }).first()).toBeVisible();
});

it("a shot's time is a typed 24-hour box beside its own day box", async () => {
  vi.setSystemTime(new Date(2026, 11, 25, 19, 10));
  await saveShotPlan({ ...defaultShotPlan(), on: true });
  const screen = await render(<ShotLogSection />);
  await screen.getByRole("button", { name: "LOG SHOT" }).click();
  const sheet = screen.getByRole("dialog", { name: "SHOT" });
  await expect.element(sheet.getByLabelText("Day taken")).toHaveValue("2026-12-25");
  const time = sheet.getByRole("textbox", { name: "Time taken" });
  await expect.element(time).toHaveValue("19:10");
  await time.fill("0830");
  await sheet.getByRole("spinbutton", { name: /^Dose in / }).fill("5");
  await sheet.getByRole("button", { name: "LOG SHOT" }).click();
  await expect.poll(async () => (await getShots()).length).toBe(1);
  const [shot] = await getShots();
  const taken = new Date(shot!.takenAt);
  expect([taken.getDate(), taken.getHours(), taken.getMinutes()]).toEqual([25, 8, 30]);
  // Let the Shot log's own re-read after the save land before the test ends; left running, it hit the next file's
  // db.delete() on CI ("DatabaseClosedError: Database has been closed", #951's tests 2/4).
  await expect.element(screen.getByText("LAST SHOT", { exact: true })).toBeVisible();
});

it("shot settings' usual time is the typed 24-hour box too", async () => {
  vi.setSystemTime(new Date(2026, 11, 25, 19, 10));
  await saveShotPlan({ ...defaultShotPlan(), on: true });
  const screen = await render(<ShotLogSettings />);
  await screen.getByRole("button", { name: "Open SHOT LOG" }).click();
  const time = screen.getByRole("textbox", { name: "Usual time" });
  await expect.element(time).toHaveAttribute("inputmode", "numeric");
  await time.fill("0730");
  await screen.getByRole("button", { name: "SAVE", exact: true }).click();
  await expect.poll(async () => (await getShotPlan()).time).toBe("07:30");
});
