import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, cleanup } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import { OperatorContextPanel } from "../../src/ui/components/OperatorContextPanel";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { readOperatorContext } from "../../src/application/operatorContext";
import { getDeltaReads } from "../../src/application/deltaReadsSettings";
import { db } from "../../src/persistence/db";

/**
 * GRAYSON-DELTA-READS-001 slice A: YOU · Memory › WHAT DELTA READS. Set Check-ins to Never, see it leave Delta's
 * context at once, UNDO puts it back. 320/360/412 px with axe. Invented data.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
beforeEach(async () => { localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 10, 1, 17)); await page.viewport(360, 800); });
afterEach(async () => { await cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

it("one tap keeps check-ins out of Delta's context, UNDO brings them back, nothing is written or sent", async () => {
  const day = await startDay();
  await submitCheckIn(day.id, { energy: 3, stress: 3, mood: 3, soreness: 1, alcoholUrge: 1 });
  const fetch = vi.spyOn(window, "fetch"); const events = await db.events.count();
  const screen = await render(<OperatorContextPanel active />);
  await screen.getByText("WHAT DELTA READS", { exact: true }).click();
  await expect.element(screen.getByText("Delta reads these when you talk to it. Nothing here leaves your phone unless you send a message.")).toBeVisible();
  const checkIns = screen.getByRole("radiogroup", { name: "Check-ins: when Delta may read it" });
  // EVOLUTION pick B3: Check-ins default to "When I include personal".
  await expect.element(checkIns.getByRole("radio", { name: "When I include personal" })).toHaveAttribute("aria-checked", "true");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/01-what-delta-reads.png` });
  await checkIns.getByRole("radio", { name: "Never" }).click();
  await expect.element(checkIns.getByRole("radio", { name: "Never" })).toHaveAttribute("aria-checked", "true");
  await expect.element(screen.getByRole("status")).toHaveTextContent("Check-ins: Never.");
  expect(getDeltaReads()).toEqual({ check_in: "NEVER" });
  const off = await readOperatorContext({ purpose: "conversation", includePersonal: false });
  expect(off.text).not.toContain("CHECK-IN TODAY");
  expect(off.text).toContain("KEPT OUT BY HIM: Check-ins.");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/02-check-ins-never-with-undo.png`, element: checkIns.element().closest("fieldset")! });
  for (const width of [320, 360, 412]) {
    await page.viewport(width, 800);
    expect((await axe.run(screen.container)).violations).toEqual([]);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  }
  await screen.getByRole("button", { name: "UNDO", exact: true }).click();
  await expect.element(checkIns.getByRole("radio", { name: "When I include personal" })).toHaveAttribute("aria-checked", "true");
  expect(getDeltaReads()).toEqual({});
  expect((await readOperatorContext({ purpose: "conversation", includePersonal: false })).text).not.toContain("CHECK-IN TODAY");
  expect((await readOperatorContext({ purpose: "conversation", includePersonal: true })).text).toContain("CHECK-IN TODAY");
  // The local list marks what he kept out.
  await screen.getByRole("radiogroup", { name: "Quit tracker: when Delta may read it" }).getByRole("radio", { name: "Never" }).click();
  await screen.getByText("WHAT BEYOND KNOWS", { exact: true }).click();
  await screen.getByText("Coverage and limits", { exact: true }).click();
  await expect.element(screen.getByText(/Quit records: off by you/)).toBeVisible();
  expect(await db.events.count()).toBe(events); expect(fetch).not.toHaveBeenCalled();
});
