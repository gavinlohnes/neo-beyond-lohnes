import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { WhyTraceDisclosure } from "../../src/ui/components/WhyTrace";
import { startDay } from "../../src/application/commands";
import { db } from "../../src/persistence/db";
import { writeNotRightOn } from "../../src/application/corrections";
import { OPEN_RECORD_EVENT, type OpenRecordTarget } from "../../src/ui/openRecordEvent";
import { captureDesignSurface } from "./helpers/designAudit";
import { MemoryPanel } from "../../src/ui/components/MemoryPanel";
import { readNotRightOn } from "../../src/application/corrections";

/**
 * GRAYSON-NOT-RIGHT-001 (E8): WHY THIS? ends with THAT'S NOT RIGHT. A chip alone saves nothing; SAVE keeps the
 * correction, and the same Why then says "You said …" with OPEN to it. 320 and 360 px, axe, 44 px targets.
 */
const why = { rule: "Two short nights in a row, so Delta says so.", facts: [{ label: "Sleep", value: "4 h 10 m main sleep · Garmin" }, { label: "Day", value: "Dec 26 · work day" }] };
const memoryEvents = () => db.events.where("type").equals("MEMORY_RECORDED").count();
beforeEach(() => { try { localStorage.clear(); } catch { /* ignore */ } });
afterEach(async () => { await cleanup(); });

async function openWhy(onSleep = vi.fn()) {
  const screen = await render(<WhyTraceDisclosure why={why} correct={{ surface: "DELTA_LINE", key: why.rule, factRecords: { Sleep: onSleep } }} />);
  await screen.getByText("WHY THIS?", { exact: true }).click();
  await expect.element(screen.getByRole("button", { name: "THAT'S NOT RIGHT" })).toBeVisible();
  return screen;
}

describe("THAT'S NOT RIGHT", () => {
  for (const width of [320, 360]) {
    it(`keeps a correction only on SAVE and shows it back on the same Why, at ${width} px`, async () => {
      await page.viewport(width, 800);
      await startDay();
      const screen = await openWhy();
      await screen.getByRole("button", { name: "THAT'S NOT RIGHT" }).click();
      await expect.element(screen.getByRole("button", { name: "A fact is wrong" })).toHaveFocus();
      const save = screen.getByRole("button", { name: "SAVE", exact: true });
      await expect.element(save).toBeDisabled();
      await screen.getByRole("button", { name: "Doesn't fit me" }).click();
      await expect.element(screen.getByRole("button", { name: "Doesn't fit me" })).toHaveAttribute("aria-pressed", "true");
      // The picked chip looks picked, and SAVE is never a filled red action inside TODAY's panels.
      const picked = getComputedStyle(screen.getByRole("button", { name: "Doesn't fit me" }).element());
      const other = getComputedStyle(screen.getByRole("button", { name: "Already handled" }).element());
      expect(picked.boxShadow).not.toBe(other.boxShadow);
      expect(save.element().className).toContain("btn-secondary");
      expect(await memoryEvents()).toBe(0);
      const form = screen.getByRole("form", { name: "What isn't right" }).element() as HTMLElement;
      for (const b of form.querySelectorAll("button")) expect(b.getBoundingClientRect().height, b.textContent ?? "").toBeGreaterThanOrEqual(44);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
      expect((await axe.run(form, { runOnly: ["wcag2a", "wcag2aa"] })).violations).toEqual([]);
      if (width === 360) await captureDesignSurface("TODAY · Delta's Why, that's not right", form);

      await save.click();
      await expect.element(screen.getByText("Kept in Memory.")).toBeVisible();
      await expect.element(screen.getByRole("button", { name: "THAT'S NOT RIGHT" })).toHaveFocus();
      await expect.element(screen.getByText(/^You said: doesn't fit me \(/)).toBeVisible();
      expect(await memoryEvents()).toBe(1);
      const open = screen.getByRole("button", { name: /^Open your correction from/ });
      expect(open.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      const opened = new Promise<OpenRecordTarget>((resolve) => window.addEventListener(OPEN_RECORD_EVENT, (e) => resolve((e as CustomEvent<OpenRecordTarget>).detail), { once: true }));
      await open.click();
      expect((await opened).kind).toBe("MEMORY");
      if (width === 360) await captureDesignSurface("TODAY · Delta's Why, you said", screen.getByText(/^You said:/).element().closest(".why-trace") as HTMLElement);
    });
  }

  it("A fact is wrong opens a fact's record where the Why has one, and keeps which fact he flagged", async () => {
    await page.viewport(360, 800);
    await startDay();
    const onSleep = vi.fn();
    const screen = await openWhy(onSleep);
    await screen.getByRole("button", { name: "THAT'S NOT RIGHT" }).click();
    await screen.getByRole("button", { name: "A fact is wrong" }).click();
    await screen.getByRole("button", { name: "Sleep · open to fix" }).click();
    expect(onSleep).toHaveBeenCalledTimes(1);
    await screen.getByRole("button", { name: "Day", exact: true }).click();
    await screen.getByRole("button", { name: "SAVE", exact: true }).click();
    await expect.element(screen.getByText(/^You said: a fact is wrong: Day \(/)).toBeVisible();
  });

  it("CANCEL saves nothing, and the switch in Memory hides the button", async () => {
    await page.viewport(360, 800);
    await startDay();
    const screen = await openWhy();
    await screen.getByRole("button", { name: "THAT'S NOT RIGHT" }).click();
    await screen.getByRole("button", { name: "Something else" }).click();
    await screen.getByRole("button", { name: "CANCEL", exact: true }).click();
    expect(await memoryEvents()).toBe(0);
    await expect.element(screen.getByRole("button", { name: "THAT'S NOT RIGHT" })).toHaveFocus();
    writeNotRightOn(false);
    await expect.poll(() => document.querySelector(".not-right__start")).toBeNull();
  });

  it("the switch in MORE · Memory turns it off without closing its own section", async () => {
    await page.viewport(360, 800);
    await startDay();
    const screen = await render(<MemoryPanel />);
    await screen.getByText("MANAGE MEMORY", { exact: true }).click();
    const box = screen.getByRole("checkbox", { name: "Show THAT'S NOT RIGHT on every Why" });
    await expect.element(box).toBeChecked();
    await box.click();
    expect(readNotRightOn()).toBe(false);
    await new Promise((r) => setTimeout(r, 300));
    await expect.element(box).toBeVisible();
    await expect.element(box).not.toBeChecked();
    await expect.element(box).toHaveFocus();
  });
});
