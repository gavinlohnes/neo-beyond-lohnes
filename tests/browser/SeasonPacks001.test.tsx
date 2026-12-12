import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/global.css";
import { HomePanel } from "../../src/ui/components/HomePanel";
import { addHomeItem, getHomeView, HOME_PREFIX } from "../../src/application/homeCommands";
import { SEASON_JOBS } from "../../src/application/homeSeasons";
import { db } from "../../src/persistence/db";

/** GRAYSON-SEASON-PACKS-001 (C3.5): spring and fall jobs ticked and added together on Home. Invented house details only. */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const packs = () => document.querySelector<HTMLElement>("[data-season-packs]")!;
beforeEach(async () => {
  await page.viewport(360, 800);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 12, 10));
  await addHomeItem({ item: "Winter car kit", details: "", repeat: { every: 1, unit: "YEARS", firstDue: "2027-10-01" } });
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); await page.viewport(1280, 800); });

describe("GRAYSON-SEASON-PACKS-001 on Home", () => {
  it("opens on spring in December; only the ticked jobs save, yearly from the date; a listed job can't be added twice", async () => {
    const screen = await render(<HomePanel active />);
    await screen.getByText("Spring and fall lists").click();
    await expect.element(screen.getByRole("button", { name: "SPRING" })).toHaveAttribute("aria-pressed", "true");
    await expect.element(screen.getByLabelText("First due")).toHaveValue("2027-04-01");
    const add = screen.getByRole("button", { name: /^ADD( \d+ JOBS?)?$/ });
    await expect.element(add).toBeDisabled();
    for (const width of [320, 360, 412]) {
      await page.viewport(width, 800);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    }
    await page.viewport(360, 800);

    await screen.getByRole("button", { name: "FALL" }).click();
    await expect.element(screen.getByLabelText("First due")).toHaveValue("2027-10-01");
    // Already on the list: shown ticked, not tickable, and never counted.
    const kit = screen.getByRole("checkbox", { name: /^Winter car kit · already on your list/ });
    await expect.element(kit).toBeChecked();
    await expect.element(kit).toBeDisabled();
    await screen.getByRole("checkbox", { name: new RegExp(`^${SEASON_JOBS.FALL[0]!.item}`) }).click();
    await screen.getByRole("checkbox", { name: new RegExp(`^${SEASON_JOBS.FALL[2]!.item}`) }).click();
    await screen.getByLabelText("First due").fill("2027-09-15");
    packs().scrollIntoView({ block: "start" });
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/season-fall-ticked-360.png`, element: packs() });
    expect((await axe.run(packs(), { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
    await screen.getByRole("button", { name: "ADD 2 JOBS" }).click();
    await expect.element(screen.getByRole("status")).toHaveTextContent("Added 2 fall jobs, every year from Sep 15.");
    // ADD is disabled now; focus lands on the line that says what was added, not on the page.
    await expect.poll(() => document.activeElement).toBe(screen.getByRole("status").element());

    const view = await getHomeView();
    expect(view.due.map((d) => [d.reminder.title, d.reminder.dueAt]).sort()).toEqual([
      [`${HOME_PREFIX}${SEASON_JOBS.FALL[0]!.item}`, "2027-09-15"],
      [`${HOME_PREFIX}${SEASON_JOBS.FALL[2]!.item}`, "2027-09-15"],
      [`${HOME_PREFIX}Winter car kit`, "2027-10-01"],
    ].sort());
    // The two just added now read as already listed; nothing is left ticked.
    await expect.element(screen.getByRole("checkbox", { name: new RegExp(`^${SEASON_JOBS.FALL[0]!.item} · already on your list`) })).toBeDisabled();
    await expect.element(screen.getByRole("button", { name: /^ADD$/ })).toBeDisabled();
    await expect.poll(() => document.querySelector(`[data-home-job="${SEASON_JOBS.FALL[2]!.item}"]`)?.textContent ?? "").toContain("Sep 15");
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/season-fall-added-360.png`, element: packs() });
    // Switching season clears the "Added" line, so it never reads as the other season's.
    await screen.getByRole("button", { name: "SPRING" }).click();
    await expect.poll(() => packs().querySelector('[role="status"]')).toBeNull();
    // Each job row is a full 44px tap target.
    const jobRows = packs().querySelectorAll(".season-job");
    expect(jobRows.length).toBeGreaterThan(0);
    for (const row of jobRows) expect(row.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  });

  it("switching season clears the ticks; keyboard only; a failed save keeps everything and says nothing saved", async () => {
    const screen = await render(<HomePanel active />);
    await screen.getByText("Spring and fall lists").click();
    const first = screen.getByRole("checkbox", { name: new RegExp(`^${SEASON_JOBS.SPRING[0]!.item}`) });
    (first.element() as HTMLElement).focus();
    await userEvent.keyboard(" ");
    await expect.element(first).toBeChecked();
    await expect.element(screen.getByRole("button", { name: "ADD 1 JOB" })).toBeEnabled();
    await screen.getByRole("button", { name: "FALL" }).click();
    await screen.getByRole("button", { name: "SPRING" }).click();
    await expect.element(first).not.toBeChecked();

    await first.click();
    const before = await db.obligations.toArray();
    vi.spyOn(db.obligations, "add").mockRejectedValueOnce(new Error("disk full"));
    await screen.getByRole("button", { name: "ADD 1 JOB" }).click();
    await expect.element(screen.getByRole("alert")).toBeVisible();
    expect(await db.obligations.toArray()).toEqual(before);
    await expect.element(first).toBeChecked();
  });
});
