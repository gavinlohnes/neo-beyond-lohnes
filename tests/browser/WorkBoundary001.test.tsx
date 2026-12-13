import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import { FastCapture } from "../../src/ui/components/FastCapture";
import { JournalScreen } from "../../src/ui/screens/more/JournalScreen";
import { WORK_BOUNDARY_SEEN_KEY } from "../../src/ui/components/WorkBoundaryNote";
import { startDay, updateSchedulePattern } from "../../src/application/commands";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { db } from "../../src/persistence/db";

/** GRAYSON-WORK-BOUNDARY-001 (C2.6): one quiet note on capture while on shift, once per run of shifts. */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const capture = (active = true) => render(<FastCapture busy={false} onBusy={() => {}} onSaved={() => {}} onOpenCapture={() => {}} active={active} />);
const note = () => document.querySelector<HTMLElement>('[role="note"][aria-label="On shift"]');

async function onShiftAt(hour: number) {
  vi.setSystemTime(new Date(2026, 9, 16, hour));
  const { id: _id, createdAt: _c, updatedAt: _u, ...fields } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern({ ...fields, weeks: [{ workdays: [0, 1, 2, 3, 4, 5, 6] }] });
  await startDay();
}
beforeEach(async () => { await page.viewport(360, 800); vi.useFakeTimers({ toFake: ["Date"] }); });
afterEach(async () => { await cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); await page.viewport(1280, 800); });

describe("GRAYSON-WORK-BOUNDARY-001 on quick capture", () => {
  it("on shift: the note shows above the box, never blocks typing, and GOT IT puts it away for the run", async () => {
    await onShiftAt(20);
    const screen = await capture();
    await expect.poll(note).not.toBeNull();
    await expect.element(screen.getByRole("note", { name: "On shift" })).toHaveTextContent("On shift: keep case details out of BEYOND.");
    // It reads nothing he types and blocks nothing: the box takes text and CAPTURE stays usable.
    await screen.getByRole("textbox", { name: "Capture a thought" }).fill("Call the shop about the filter");
    await expect.element(screen.getByRole("button", { name: "CAPTURE" })).toBeEnabled();
    const got = screen.getByRole("button", { name: "GOT IT" });
    expect(got.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    for (const width of [320, 360, 412]) {
      await page.viewport(width, 800);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    }
    await page.viewport(360, 800);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/capture-on-shift-360.png`, element: document.querySelector<HTMLElement>(".fast-capture")! });
    expect((await axe.run(document.querySelector<HTMLElement>(".fast-capture")!, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
    const eventsBefore = await db.events.count();
    await got.click();
    await expect.poll(note).toBeNull();
    // A device preference, not one of his records.
    expect(await db.events.count()).toBe(eventsBefore);
    expect(localStorage.getItem(WORK_BOUNDARY_SEEN_KEY)).toBe(new Date(2026, 9, 17, 6).toISOString());
    await cleanup();
    await capture();
    await new Promise((r) => setTimeout(r, 200));
    expect(note()).toBeNull();
  });

  it("the next night's shift is the same run; after days off it shows again", async () => {
    await onShiftAt(20);
    localStorage.setItem(WORK_BOUNDARY_SEEN_KEY, new Date(2026, 9, 16, 6).toISOString());
    await capture();
    await new Promise((r) => setTimeout(r, 200));
    expect(note()).toBeNull();
    // Carried on to tonight's shift, so tomorrow night stays quiet too.
    expect(localStorage.getItem(WORK_BOUNDARY_SEEN_KEY)).toBe(new Date(2026, 9, 17, 6).toISOString());
    await cleanup();
    localStorage.setItem(WORK_BOUNDARY_SEEN_KEY, new Date(2026, 9, 12, 6).toISOString());
    await capture();
    await expect.poll(note).not.toBeNull();
  });

  it("not on shift, or the sheet not showing: no note", async () => {
    await onShiftAt(17);
    await capture();
    await new Promise((r) => setTimeout(r, 200));
    expect(note()).toBeNull();
    await cleanup();
    vi.setSystemTime(new Date(2026, 9, 16, 20));
    await capture(false);
    await new Promise((r) => setTimeout(r, 200));
    expect(note()).toBeNull();
  });

  it("a day started before 16:30 on last night's shift shows the note (the early-morning start takes that shift)", async () => {
    await onShiftAt(5); // 5 AM, inside last night's 18:00 to 06:00 shift, before the 16:30 rollover
    await capture();
    await expect.poll(note).not.toBeNull();
  });

  it("a note left open from last night's shift goes when the sheet opens again off shift", async () => {
    await onShiftAt(20);
    const props = { busy: false, onBusy: () => {}, onSaved: () => {}, onOpenCapture: () => {} };
    const screen = await render(<FastCapture {...props} active />);
    await expect.poll(note).not.toBeNull();
    // Closed without GOT IT, the sheet stays mounted; he opens it next morning, off shift.
    await screen.rerender(<FastCapture {...props} active={false} />);
    vi.setSystemTime(new Date(2026, 9, 17, 10));
    await screen.rerender(<FastCapture {...props} active />);
    await expect.poll(note).toBeNull();
  });

  it("the journal shows it when he opens RECORD A DECISION on shift, and not before", async () => {
    await onShiftAt(20);
    const screen = await render(<JournalScreen />);
    await expect.element(screen.getByRole("button", { name: "RECORD A DECISION" })).toBeVisible();
    expect(note()).toBeNull();
    await screen.getByRole("button", { name: "RECORD A DECISION" }).click();
    await expect.element(screen.getByRole("note", { name: "On shift" })).toBeVisible();
    await screen.getByRole("button", { name: "GOT IT" }).click();
    await expect.poll(note).toBeNull();
  });
});
