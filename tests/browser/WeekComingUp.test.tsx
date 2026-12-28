import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { WeekAheadView } from "../../src/ui/screens/weekly/WeekAheadView";
import { createObligation } from "../../src/application/intentCommands";
import { db } from "../../src/persistence/db";
import { captureDesignSurface } from "./helpers/designAudit";

/**
 * GRAYSON-COMING-UP-001, Week Ahead's part: COMING UP AFTER THIS WEEK lists what he set to show early and is due after
 * the seven days, with OPEN to each. Nothing shows when there is none. 320 and 360 px, axe, 44 px.
 */
const now = new Date(2026, 11, 1, 9);
beforeEach(async () => { await db.delete(); await db.open(); });
afterEach(async () => { await cleanup(); });

describe("Week Ahead · Coming up", () => {
  for (const width of [320, 360]) {
    it(`lists what shows early after this week, soonest first, at ${width} px`, async () => {
      await page.viewport(width, 800);
      const gift = await createObligation({ title: "Placeholder gift for a long title that wraps on a small phone", dueAt: "2026-12-10", leadDays: 14 });
      await createObligation({ title: "Placeholder renewal", dueAt: "2026-12-20", leadDays: 30 });
      await createObligation({ title: "Inside the week", dueAt: "2026-12-05", leadDays: 7 });
      const onOpen = vi.fn();
      const screen = await render(<WeekAheadView now={now} onOpenPlanItem={onOpen} />);
      const list = screen.getByRole("region", { name: "COMING UP AFTER THIS WEEK" });
      await expect.element(list).toBeVisible();
      const items = [...list.element().querySelectorAll("li")].map((li) => li.textContent);
      expect(items).toEqual(["Placeholder gift for a long title that wraps on a small phone · due Thu, Dec 10OPEN", "Placeholder renewal · due Sun, Dec 20OPEN"]);
      expect(list.element().textContent).not.toContain("Inside the week");
      for (const b of list.element().querySelectorAll("button")) expect(b.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
      expect((await axe.run(list.element(), { runOnly: ["wcag2a", "wcag2aa"] })).violations).toEqual([]);
      if (width === 360) await captureDesignSurface("WEEKLY · Week Ahead, coming up after this week", list.element());
      await screen.getByRole("button", { name: `Open ${gift.title}` }).click();
      expect(onOpen).toHaveBeenCalledWith(gift.id);
    });
  }

  it("says nothing when nothing is showing early, and has no OPEN without a way to open", async () => {
    await page.viewport(360, 800);
    await createObligation({ title: "No lead time", dueAt: "2026-12-12" });
    const screen = await render(<WeekAheadView now={now} />);
    await expect.poll(() => document.querySelectorAll("[data-week-ahead-day]").length).toBe(7);
    expect(document.querySelector("[data-week-coming-up]")).toBeNull();
    await cleanup();
    await createObligation({ title: "Placeholder early", dueAt: "2026-12-12", leadDays: 14 });
    const again = await render(<WeekAheadView now={now} />);
    await expect.element(again.getByRole("region", { name: "COMING UP AFTER THIS WEEK" })).toBeVisible();
    expect(again.getByRole("button", { name: "Open Placeholder early" }).elements()).toHaveLength(0);
    void screen;
  });
});
