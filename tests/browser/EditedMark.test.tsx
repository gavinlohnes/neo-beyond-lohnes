import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/fonts";
import "../../src/ui/styles/global.css";
import { correctBodyweight, logBodyweight, logWater, startDay } from "../../src/application/commands";
import { getBodyweightHistoryWithSources } from "../../src/application/bodyTrendQueries";
import { db } from "../../src/persistence/db";
import { HistoryScreen } from "../../src/ui/screens/history/HistoryScreen";
import { captureDesignSurface } from "./helpers/designAudit";

/** GRAYSON-EDITED-MARK-001: in History, a weigh-in he fixed says "edited", and a tap shows what it was. Invented data. */
beforeEach(async () => { await db.delete(); await db.open(); vi.useFakeTimers({ toFake: ["Date"] }); });
afterEach(async () => { await cleanup(); vi.useRealTimers(); await page.viewport(1280, 800); });

it("marks a fixed weigh-in \"edited\" and shows the original and each change, oldest first; an unfixed entry has no mark; at 320 and 360 px", async () => {
  vi.setSystemTime(new Date(2026, 10, 23, 17, 0));
  const day = await startDay();
  vi.setSystemTime(new Date(2026, 10, 23, 17, 10));
  await logBodyweight(day.id, 204);
  await logWater(day.id, 16);
  vi.setSystemTime(new Date(2026, 10, 23, 17, 40));
  const [w] = await getBodyweightHistoryWithSources();
  await correctBodyweight(day.id, w!.headEventId, 203.4);
  for (const width of [320, 360]) {
    await page.viewport(width, 800);
    const screen = await render(<HistoryScreen />);
    await screen.getByRole("button", { name: "SHOW" }).first().click();
    const mark = screen.getByRole("button", { name: "What changed in this weight log" });
    await expect.element(mark).toBeVisible();
    expect(screen.getByRole("button", { name: /^What changed in this water log/ }).elements()).toHaveLength(0);
    await mark.click();
    await expect.element(mark).toHaveAttribute("aria-expanded", "true");
    const story = [...document.querySelectorAll(".edited-mark__story [role='listitem']")].map((li) => li.textContent ?? "");
    expect(story).toHaveLength(2);
    expect(story[0]).toBe("Bodyweight logged: 204 lbs. · 17:10");
    expect(story[1]).toBe("Bodyweight corrected to 203.4 lbs. · 17:40");
    expect(mark.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    expect((await axe.run(document.body, { runOnly: ["wcag2a", "wcag2aa"] })).violations).toEqual([]);
    if (width === 360) await captureDesignSurface("History · a fixed weigh-in, what changed open");
    await cleanup();
  }
});
