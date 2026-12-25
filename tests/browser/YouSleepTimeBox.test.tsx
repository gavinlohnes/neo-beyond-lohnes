/**
 * P-TIME FP-T1 on YOU's sleep (2026-12-25): NOT RIGHT?'s own-times form types its fell-asleep and woke-up times in the
 * shared 24-hour box, each beside its own day box, in place of the phone's date-and-AM/PM wheel.
 */
import { afterEach, beforeEach, expect, it } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import "../../src/ui/styles/global.css";
import { db } from "../../src/persistence/db";
import { importSleepSnapshot } from "../../src/application/externalSleepCommands";
import { getImportedSleep } from "../../src/application/externalSleepQueries";
import { ImportedSleepEvidence } from "../../src/ui/screens/health/ImportedSleepEvidence";
import { syntheticSleep } from "../helpers/syntheticSleep";

beforeEach(async () => { await db.open(); await db.transaction("rw", db.tables, async () => { for (const t of db.tables) await t.clear(); }); await page.viewport(360, 1600); });
afterEach(async () => { await cleanup(); });

it("NOT RIGHT?'s times are typed 24-hour boxes beside day boxes, and save what he typed", async () => {
  await importSleepSnapshot(syntheticSleep());
  const screen = await render(<ImportedSleepEvidence />);
  await screen.getByRole("button", { name: "NOT RIGHT?" }).first().click();
  await screen.getByRole("button", { name: "USE MY TIMES" }).click();
  const form = screen.getByRole("form", { name: "Your times for this night" });
  const asleep = form.getByRole("textbox", { name: "Fell asleep" });
  await expect.element(asleep).toHaveAttribute("inputmode", "numeric");
  const value = (label: string) => (form.getByLabelText(label, { exact: true }).element() as HTMLInputElement).value;
  expect(value("Fell asleep")).toMatch(/^\d\d:\d\d$/);
  expect(value("Sleep day")).toMatch(/^\d{4}-\d\d-\d\d$/);
  expect(value("Wake day")).toMatch(/^\d{4}-\d\d-\d\d$/);
  const woke = form.getByRole("textbox", { name: "Woke up" });
  const wokeAt = (woke.element() as HTMLInputElement).value;
  // Ten minutes earlier than Garmin's wake time, typed as four digits.
  const [h, m] = wokeAt.split(":").map(Number);
  const earlier = (h! * 60 + m! - 10 + 1440) % 1440;
  const typed = `${String(Math.floor(earlier / 60)).padStart(2, "0")}${String(earlier % 60).padStart(2, "0")}`;
  expect(earlier).toBeLessThan(h! * 60 + m!); // the synthetic night wakes after 00:10, so the wake day stays
  await woke.fill(typed);
  await form.getByLabelText("Minutes asleep").fill("40");
  await form.getByRole("button", { name: "SAVE" }).click();
  const shown = `${typed.slice(0, 2)}:${typed.slice(2)}`;
  await expect.element(screen.getByText(new RegExp(`^Your times: \\d\\d:\\d\\d → ${shown}, 40m asleep\\.$`))).toBeVisible();
  expect((await getImportedSleep()).some((r) => r.ownerTimes)).toBe(true);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
});
