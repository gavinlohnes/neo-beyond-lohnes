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
import { getDayRatings, getShotLogView, getShotPlan } from "../../src/application/shotLogQueries";

/**
 * GRAYSON-EVOLUTION R10: the Shot log's and Shot settings' reads are wrapped (still the real ones) so each test can wait for every read it
 * started before the next test's db.delete(). Waiting for LAST SHOT wasn't enough: that render starts the day's
 * ratings read, which was still running when the next test deleted the database ("DatabaseClosedError: Database has
 * been closed", unhandled, on #1031's and three other PRs' tests 2/4). The same pattern as backupExport.test.tsx.
 */
vi.mock("../../src/application/shotLogQueries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/application/shotLogQueries")>();
  return { ...actual, getDayRatings: vi.fn(actual.getDayRatings), getShotLogView: vi.fn(actual.getShotLogView), getShotPlan: vi.fn(actual.getShotPlan) };
});
const reads = () => [...vi.mocked(getDayRatings).mock.results, ...vi.mocked(getShotLogView).mock.results, ...vi.mocked(getShotPlan).mock.results].map((r) => r.value as Promise<unknown>);
/** Every Shot log read started so far has finished, and nothing new started while waiting. */
async function readsSettled() {
  for (let seen = -1; seen !== reads().length;) { seen = reads().length; await Promise.allSettled(reads()); await new Promise((r) => setTimeout(r, 0)); }
}

beforeEach(async () => {
  try { localStorage.clear(); } catch { /* ignore */ }
  localStorage.setItem("beyond.orientation.v1", "seen-elsewhere");
  await db.delete();
  await db.open();
  vi.useFakeTimers({ toFake: ["Date"] });
  await page.viewport(360, 2400);
});
afterEach(async () => {
  await readsSettled();
  await cleanup();
  await readsSettled();
  vi.clearAllMocks();
  vi.useRealTimers();
});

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
