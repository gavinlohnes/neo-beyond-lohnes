import { afterEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { CaveBriefView } from "../../src/ui/screens/systems/CaveBrief";
import { markWorkStarted, setWorkContext, startDay } from "../../src/application/commands";
import { db } from "../../src/persistence/db";

/**
 * Dry-run review follow-up (2026-12-25): like TODAY's READY FOR TONIGHT, the cave's PREFLIGHT marks work food and the
 * bottle before the shift only. On shift the items show LATE with no READY or NOT NEEDED, so the on-shift line ("weren't
 * marked ready before the shift") stays true.
 */
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

it("before the shift PREFLIGHT offers READY; once the shift starts it doesn't, and nothing is saved", async () => {
  await page.viewport(360, 800);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 16, 16, 40));
  const day = await startDay(); await setWorkContext(day.id, "WORK", "MANUAL");

  vi.setSystemTime(new Date(2026, 9, 16, 17, 20));
  const before = await render(<CaveBriefView now={new Date()} />);
  const bottle = () => before.getByRole("listitem").filter({ hasText: "PACK · BOTTLE" });
  await expect.element(bottle().getByRole("button", { name: "READY", exact: true })).toBeVisible();
  await expect.element(bottle().getByText("Not confirmed.", { exact: true })).toBeVisible();
  await cleanup();

  vi.setSystemTime(new Date(2026, 9, 16, 18, 2)); await markWorkStarted(day.id);
  vi.setSystemTime(new Date(2026, 9, 16, 18, 30));
  const on = await render(<CaveBriefView now={new Date()} />);
  const item = on.getByRole("listitem").filter({ hasText: "PACK · BOTTLE" });
  await expect.element(item).toBeVisible();
  await expect.element(item.getByText("LATE", { exact: true })).toBeVisible();
  await expect.element(item.getByText("Not marked ready before the shift.", { exact: true })).toBeVisible();
  expect(item.element().querySelectorAll("button").length).toBe(0);
  expect(document.querySelectorAll(".brief__acts button").length === 0
    || [...document.querySelectorAll(".brief__acts button")].every((b) => !/^(READY|NOT NEEDED)$/.test(b.textContent ?? ""))).toBe(true);
  expect(await db.events.where("type").equals("PREPARATION_RECORDED").count()).toBe(0);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
});
