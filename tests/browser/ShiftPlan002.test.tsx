import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import "../../src/ui/styles/fonts";
import { db } from "../../src/persistence/db";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { getKeyMomentAlerts, setKeyMomentAlerts } from "../../src/application/keyMomentAlerts";
import { KeyMomentAlerts } from "../../src/ui/screens/more/KeyMomentAlerts";

/**
 * GRAYSON-SHIFT-PLAN-001 Part C (L4b) on screen: each alert's name, line and time are his, with RESET and RESET ALL;
 * each row says its next real time. Invented data: the default rotation, saved.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
async function fits(root: HTMLElement, name: string) {
  for (const width of [320, 360, 412]) {
    await page.viewport(width, 2600);
    await frame();
    expect(document.documentElement.scrollWidth, `${width}`).toBeLessThanOrEqual(width);
    for (const b of root.querySelectorAll<HTMLElement>("button")) expect(b.getBoundingClientRect().height, `${width} ${b.textContent}`).toBeGreaterThanOrEqual(44);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}.png`, element: root });
  }
  expect((await axe.run(root, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => v.id)).toEqual([]);
}
const ON = { off: [], quietFrom: null, quietTo: null };

beforeEach(async () => {
  try { localStorage.clear(); } catch { /* ignore */ }
  localStorage.setItem("beyond.orientation.v1", "seen-elsewhere");
  await db.schedulePatterns.put({ ...DEFAULT_SCHEDULE_PATTERN, updatedAt: "2026-10-01T00:00:00.000Z" });
  await setKeyMomentAlerts(ON);
});
afterEach(async () => { await cleanup(); vi.restoreAllMocks(); });

describe("GRAYSON-SHIFT-PLAN-001 Part C · his names and times", () => {
  it("EDIT a row: name, line and time save; the row's when and Next: follow; RESET and RESET ALL go back; fits, axe clean", async () => {
    await page.viewport(360, 2600);
    const screen = await render(<KeyMomentAlerts />);
    const root = screen.container as HTMLElement;
    const nextOf = (title: string) => [...root.querySelectorAll(".card")].find((c) => c.querySelector(".card-title")?.textContent === title)?.querySelector("[data-next-alert]")?.textContent ?? "";
    await expect.poll(() => nextOf("Before the shift")).toMatch(/^Next: \w{3} \d\d:30\.$/);

    await userEvent.click(screen.getByRole("button", { name: "Edit Before the shift alert" }));
    await userEvent.fill(screen.getByRole("textbox", { name: "Before the shift alert name" }), "Kit and keys");
    await userEvent.fill(screen.getByRole("textbox", { name: "Before the shift alert line" }), "Radio, badge, water");
    await userEvent.click(screen.getByRole("button", { name: "SAVE NAME AND LINE" }));
    await expect.poll(async () => (await getKeyMomentAlerts()).custom).toEqual({ BEFORE_SHIFT: { title: "Kit and keys", text: "Radio, badge, water" } });
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Before the shift alert time" }), "60");
    await expect.poll(async () => (await getKeyMomentAlerts()).custom?.BEFORE_SHIFT?.minutes).toBe(60);
    await expect.element(screen.getByText("1 h before it starts")).toBeVisible();
    await expect.poll(() => nextOf("Before the shift")).toMatch(/^Next: \w{3} \d\d:00\.$/);
    await fits(root, "key-moment-alerts-edit");

    await userEvent.click(screen.getByRole("button", { name: "Reset Before the shift alert" }));
    await expect.poll(async () => (await getKeyMomentAlerts()).custom).toBeUndefined();
    await expect.element(screen.getByText("30 minutes before it starts")).toBeVisible();
    // #1017 review notes 1, 5 and 6: BEYOND's name follows his time; EDIT is 44 px both ways; RESET clears a draft.
    const chip = screen.getByRole("button", { name: "Edit Before the shift alert" }).element().getBoundingClientRect();
    expect(Math.min(chip.width, chip.height)).toBeGreaterThanOrEqual(44);
    const nameBox = screen.getByRole("textbox", { name: "Before the shift alert name" });
    await expect.element(nameBox).toHaveAttribute("placeholder", "Shift in 30 minutes");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Before the shift alert time" }), "60");
    await expect.element(nameBox).toHaveAttribute("placeholder", "Shift in 1 h");
    await userEvent.fill(nameBox, "Unsaved draft");
    await userEvent.click(screen.getByRole("button", { name: "Reset Before the shift alert" }));
    await expect.poll(async () => (await getKeyMomentAlerts()).custom).toBeUndefined();
    await expect.element(nameBox).toHaveValue("");

    await userEvent.click(screen.getByRole("button", { name: "Edit Task due alert" }));
    await expect.element(screen.getByText("Its line is the task's own name.")).toBeVisible();
    await userEvent.fill(screen.getByRole("textbox", { name: "Task due alert time" }), "1115");
    await expect.poll(async () => (await getKeyMomentAlerts()).custom?.TASK_DUE?.clock).toBe("11:15");
    await userEvent.click(screen.getByRole("button", { name: "RESET ALL NAMES AND TIMES" }));
    await expect.poll(async () => await getKeyMomentAlerts()).toEqual(ON);
  });
});
