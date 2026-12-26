import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import axe from "axe-core";
import "../../src/ui/styles/fonts";
import { MetricDetailSheet } from "../../src/ui/metrics/MetricDetailSheet";
import { App } from "../../src/app/App";
import { todaySettled } from "./helpers/todaySettled";
import { importActivitySnapshot } from "../../src/application/externalActivityCommands";
import { db } from "../../src/persistence/db";
import { syntheticGarminMonth } from "../helpers/syntheticGarminMonth";
import { seedLivedMonth, MONTH_FIRST_DAY, MONTH_NOW } from "./helpers/livedMonth";
import { captureDesignSurface } from "./helpers/designAudit";
import { BRISK_PREFS_KEY, readBriskSettings } from "../../src/application/briskPrefs";

/**
 * GRAYSON-BRISK-001 slice B: BODY · Steps shows brisk minutes from Health Bridge 0.18.0's schema 3 file. Synthetic
 * only: the shared lived month, then a later schema 3 file for the same hours with brisk minutes in its last 7 days.
 */
const H = 3_600_000, DAY = 24 * H, LATER = MONTH_NOW + 60_000;
const iso = (t: number) => new Date(t).toISOString().replace(".000Z", "Z");
const PER_DAY = [12, 0, 10, 4, 15, 9, 12]; // oldest first; the last is today so far

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(MONTH_NOW);
  await db.open(); await db.transaction("rw", db.tables, async () => { for (const t of db.tables) await t.clear(); });
  await seedLivedMonth();
  localStorage.removeItem(BRISK_PREFS_KEY);
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); localStorage.removeItem(BRISK_PREFS_KEY); });

/** `todayEvery`: give each of today's hours this many brisk minutes instead (for a long day of walking). */
async function importBrisk(todayEvery?: number) {
  const { activity } = syntheticGarminMonth(MONTH_FIRST_DAY, 30, MONTH_NOW, { calories: true });
  const firstOfWeek = MONTH_FIRST_DAY + 23 * DAY;
  const seen = new Set<number>();
  const hours = activity.hours.map((h) => {
    const t = Date.parse(h.startTime);
    // Schema 3 carries both fields on every hour; before this week, the steps weren't read (an older helper's hours).
    if (t < firstOfWeek) return { ...h, briskMinutesAt: null, stepsTooCoarse: null };
    const i = Math.floor((t - firstOfWeek) / DAY), first = !seen.has(i);
    seen.add(i);
    const m = i === 6 && todayEvery !== undefined ? todayEvery : first ? PER_DAY[i]! : 0;
    // Today: 30 of its steps came in records too long to judge.
    return { ...h, briskMinutesAt: [m, m, 0, 0, 0], stepsTooCoarse: i === 6 && first ? 30 : 0 };
  });
  vi.setSystemTime(LATER);
  await importActivitySnapshot({ ...activity, schemaVersion: 3, producer: { name: "BEYOND Health Bridge", version: "0.18.0" }, exportedAt: iso(LATER), hours });
}

it("shows today's brisk minutes against the goal, 7 lived days split by kind of day, and what they're from, at 320 and 360 px", async () => {
  await importBrisk();
  const today = (await db.beyondDays.toArray()).find((d) => d.status === "ACTIVE")!;
  await db.runningSessions.add({ id: "run-brisk", beyondDayId: today.id, status: "COMPLETED", startedAt: iso(MONTH_NOW - 2 * H),
    endedAt: iso(MONTH_NOW - H), completedSeconds: 1500 } as never);
  const before = await db.events.count();
  for (const width of [320, 360]) {
    await page.viewport(width, 900);
    const screen = await render(<MetricDetailSheet open metric="steps" onClose={() => {}} />);
    const section = screen.getByRole("region", { name: "BRISK MINUTES" });
    await expect.element(section.getByText(/of 10 brisk minutes/)).toBeVisible();
    const text = document.querySelector("[data-md-brisk]")!.textContent!;
    expect(text).toContain("12 of 10 brisk minutes · this lived day so far");
    expect(text).toMatch(/From Garmin steps at 100 a minute or faster\. \d+% of today's steps couldn't be judged\. Includes your run\./);
    const bars = section.getByRole("list", { name: "Brisk minutes, the last 7 lived days" });
    await expect.element(bars).toBeVisible();
    const items = [...document.querySelectorAll<HTMLElement>("[data-md-brisk] .md-brisk__day")];
    expect(items).toHaveLength(7);
    const said = (i: number) => items[i]!.querySelector(".visually-hidden")!.textContent;
    expect(said(1)).toMatch(/: 0 brisk minutes$/);
    expect(said(0)).toMatch(/: 12 brisk minutes, goal reached$/);
    expect(said(6)).toMatch(/: 12 brisk minutes so far, goal reached, includes a run$/);
    // Work days filled, days off outlined: the same split as the steps baseline.
    const kinds = items.map((li) => li.dataset.kind);
    expect(kinds.every((k) => k === "WORK" || k === "OFF")).toBe(true);
    expect(new Set(kinds).size).toBe(2);
    expect((await axe.run(document.querySelector("dialog[open]")!)).violations).toEqual([]);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    if (width === 360) await captureDesignSurface("YOU · steps metric with brisk minutes");
    await cleanup();
  }
  expect(await db.events.count()).toBe(before);
});

it("asks for a Health Bridge update before any brisk minutes arrive", async () => {
  await page.viewport(360, 900);
  const screen = await render(<MetricDetailSheet open metric="steps" onClose={() => {}} />);
  await expect.element(screen.getByRole("region", { name: "BRISK MINUTES" }).getByText("Update Health Bridge to see brisk minutes.")).toBeVisible();
});

it("shows no brisk section on any other metric page", async () => {
  await importBrisk();
  await page.viewport(360, 900);
  const screen = await render(<MetricDetailSheet open metric="resting" onClose={() => {}} />);
  await expect.element(screen.getByRole("dialog", { name: "RESTING HEART RATE" })).toBeVisible();
  await expect.element(screen.getByText(/bpm/).first()).toBeVisible();
  expect(document.querySelector("[data-md-brisk]")).toBeNull();
});

it("adds one Brisk line to YOU's STEPS card once Health Bridge counts brisk minutes, and keeps the tiles even, at 320 and 360 px", async () => {
  await importBrisk();
  for (const width of [320, 360]) {
    await page.viewport(width, 900);
    const screen = await render(<App />); await todaySettled();
    await screen.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: "YOU", exact: true }).click();
    const card = screen.getByRole("button", { name: "Open steps history" });
    await expect.element(card).toBeVisible();
    await expect.poll(() => document.querySelector('[data-dash="steps"] [data-dash-extra] [aria-hidden="true"]')?.textContent).toBe("Brisk 12m");
    expect(document.querySelector('[data-dash="steps"] [data-dash-extra] .visually-hidden')?.textContent).toBe("Brisk 12 minutes");
    expect(card.element().getAttribute("aria-describedby")).toBe("bd-steps-value bd-steps-extra");
    const tiles = [...document.querySelectorAll<HTMLElement>(".you-tile")].map((t) => t.getBoundingClientRect());
    expect(new Set(tiles.map((r) => Math.round(r.height))).size).toBe(1);
    expect((await axe.run(document.querySelector(".you-tiles")!)).violations).toEqual([]);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    if (width === 360) await captureDesignSurface("YOU · STEPS card with brisk minutes");
    await cleanup();
  }
});

it("shows no Brisk line on the STEPS card before Health Bridge sends brisk minutes", async () => {
  await page.viewport(360, 900);
  const screen = await render(<App />); await todaySettled();
  await screen.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: "YOU", exact: true }).click();
  await expect.element(screen.getByRole("button", { name: "Open steps history" })).toBeVisible();
  expect(document.querySelector('[data-dash="steps"] [data-dash-extra]')).toBeNull();
});

/** The brisk text ends inside its own tile's padding box, so it never runs into the next tile. */
function stayInside(line: HTMLElement) {
  const tile = line.closest<HTMLElement>(".you-tile")!;
  const right = Math.max(...[...line.querySelectorAll<HTMLElement>('[aria-hidden="true"]')].flatMap((el) => [...el.getClientRects()].map((r) => r.right)));
  return right <= tile.getBoundingClientRect().right - parseFloat(getComputedStyle(tile).paddingRight) + 0.5;
}

it("keeps a long day's brisk minutes inside the STEPS tile at 320 px, in hours and minutes", async () => {
  await importBrisk(60);
  await page.viewport(320, 900);
  const screen = await render(<App />); await todaySettled();
  await screen.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: "YOU", exact: true }).click();
  await expect.poll(() => document.querySelector('[data-dash="steps"] [data-dash-extra] [aria-hidden="true"]')?.textContent).toMatch(/^Brisk \d+h \d+m$/);
  const line = document.querySelector<HTMLElement>('[data-dash="steps"] [data-dash-extra]')!;
  expect(line.querySelector(".visually-hidden")?.textContent).toMatch(/^Brisk \d+ minutes$/);
  expect(stayInside(line)).toBe(true);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
  const tiles = [...document.querySelectorAll<HTMLElement>(".you-tile")].map((t) => t.getBoundingClientRect());
  expect(new Set(tiles.map((r) => Math.round(r.height))).size).toBe(1);
});

it("keeps \"Brisk 12m\" to one line, so YOU's tiles grow by that one short line at most, at 320 and 360 px", async () => {
  const rowHeight = () => Math.round(document.querySelector<HTMLElement>(".you-tiles")!.getBoundingClientRect().height);
  const openYou = async () => {
    const screen = await render(<App />); await todaySettled();
    await screen.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: "YOU", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "Open steps history" })).toBeVisible();
  };
  const without: Record<number, number> = {};
  for (const width of [320, 360]) { await page.viewport(width, 900); await openYou(); without[width] = rowHeight(); await cleanup(); }
  await importBrisk();
  for (const width of [320, 360]) {
    await page.viewport(width, 900);
    await openYou();
    await expect.poll(() => document.querySelector('[data-dash="steps"] [data-dash-extra] [aria-hidden="true"]')?.textContent).toBe("Brisk 12m");
    const line = document.querySelector<HTMLElement>('[data-dash="steps"] [data-dash-extra]')!;
    const lines = line.getClientRects().length > 1 ? line.getClientRects().length : Math.round(line.getBoundingClientRect().height / parseFloat(getComputedStyle(line).lineHeight));
    const tiles = [...document.querySelectorAll<HTMLElement>(".you-tile")].map((t) => `${t.dataset.dash}:${Math.round(t.scrollHeight)}`).join(",");
    console.log(`BRISK-320 width=${width} lines=${lines} rowWithout=${without[width]} rowWith=${rowHeight()} tiles=${tiles}`);
    expect(stayInside(line)).toBe(true);
    expect(lines).toBe(1);
    // The line itself (13px at 1.3) and the tile's 4px gap; at 320 px it once wrapped to two 16px lines (41 px).
    expect(rowHeight() - without[width]!).toBeLessThanOrEqual(Math.ceil(parseFloat(getComputedStyle(line).lineHeight)) + 4 + 1); // 1 px for font rounding
    await cleanup();
  }
});

it("sets his brisk goal and pace on the STEPS page, each with RESET, showing today's minutes at each pace, at 320 and 360 px", async () => {
  await importBrisk();
  const before = await db.events.count();
  for (const width of [320, 360]) {
    await page.viewport(width, 900);
    localStorage.removeItem(BRISK_PREFS_KEY);
    const screen = await render(<MetricDetailSheet open metric="steps" onClose={() => {}} />);
    const section = screen.getByRole("region", { name: "BRISK MINUTES" });
    await expect.element(section.getByText("Goal 10 min · pace 100 steps a minute")).toBeVisible();
    // One button: "Change your brisk goal and pace" closed, "Done changing…" open.
    const change = section.getByRole("button", { name: /brisk goal and pace$/ });
    await change.click();
    await expect.element(change).toHaveAttribute("aria-expanded", "true");
    await expect.poll(() => document.activeElement?.getAttribute("aria-label")).toBe("Lower the goal to 5 minutes");
    // Each pace says what today would count at it (12 minutes at 90 and 100 a minute in this file, none faster).
    const paces = section.getByRole("group", { name: "PACE THAT COUNTS AS BRISK" });
    await expect.element(paces.getByRole("radio", { name: /^100\+ a minute \(usual\)/ })).toBeChecked();
    expect([...document.querySelectorAll(".md-brisk__pace")].map((l) => l.textContent)).toEqual([
      "90+ a minute12 minutes today", "100+ a minute (usual)12 minutes today", "110+ a minute0 minutes today", "120+ a minute0 minutes today", "130+ a minute0 minutes today"]);
    await expect.element(section.getByRole("button", { name: "Reset the goal: it's the usual 10 minutes" })).toHaveAttribute("aria-disabled", "true");
    await section.getByRole("button", { name: "Raise the goal to 15 minutes" }).click();
    await section.getByRole("button", { name: "Raise the goal to 20 minutes" }).click();
    await expect.element(section.getByText(/12 of 20 brisk minutes/)).toBeVisible();
    await paces.getByRole("radio", { name: /^110\+ a minute/ }).click();
    await expect.element(section.getByText(/0 of 20 brisk minutes/)).toBeVisible();
    await expect.element(section.getByText("Goal 20 min · pace 110 steps a minute")).toBeVisible();
    expect(readBriskSettings()).toEqual({ goal: 20, cadence: 110 });
    expect(document.querySelector("[data-md-brisk-source]")!.textContent).toMatch(/^From Garmin steps at 110 a minute or faster\./);
    for (const b of document.querySelectorAll<HTMLElement>(".md-brisk__settings button")) expect(b.getBoundingClientRect().height, b.textContent!).toBeGreaterThanOrEqual(44);
    expect((await axe.run(document.querySelector("dialog[open]")!)).violations).toEqual([]);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    for (const el of document.querySelectorAll<HTMLElement>(".md-brisk__settings *")) {
      if (el.getClientRects().length) expect(el.getBoundingClientRect().right, el.className).toBeLessThanOrEqual(document.querySelector(".md-brisk")!.getBoundingClientRect().right + 0.5);
    }
    if (width === 360) await captureDesignSurface("YOU · steps brisk goal and pace open", document.querySelector("[data-md-brisk-settings]")!);
    await section.getByRole("button", { name: "Reset the pace to 100 steps a minute" }).click();
    await section.getByRole("button", { name: "Reset the goal to 10 minutes" }).click();
    await expect.element(section.getByText(/12 of 10 brisk minutes/)).toBeVisible();
    expect(localStorage.getItem(BRISK_PREFS_KEY)).toBeNull();
    // RESET at the usual value stays where his finger is rather than dropping focus to the page.
    await expect.poll(() => document.activeElement?.getAttribute("aria-label")).toBe("Reset the goal: it's the usual 10 minutes");
    // Playwright won't click an aria-disabled button, so press it from where focus already is: it does nothing.
    await userEvent.keyboard("{Enter}");
    expect(localStorage.getItem(BRISK_PREFS_KEY)).toBeNull();
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Reset the goal: it's the usual 10 minutes");
    await section.getByRole("button", { name: "Done changing your brisk goal and pace" }).click();
    await expect.element(change).toHaveAttribute("aria-expanded", "false");
    await expect.poll(() => document.activeElement?.getAttribute("aria-label")).toBe("Change your brisk goal and pace");
    await cleanup();
  }
  expect(await db.events.count()).toBe(before);
});

it("counts YOU's STEPS card at his pace as soon as he closes the STEPS page", async () => {
  await importBrisk();
  await page.viewport(360, 900);
  const screen = await render(<App />); await todaySettled();
  await screen.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: "YOU", exact: true }).click();
  const extra = () => document.querySelector('[data-dash="steps"] [data-dash-extra] [aria-hidden="true"]')?.textContent;
  await expect.poll(extra).toBe("Brisk 12m");
  await screen.getByRole("button", { name: "Open steps history" }).click();
  const section = screen.getByRole("region", { name: "BRISK MINUTES" });
  await section.getByRole("button", { name: "Change your brisk goal and pace" }).click();
  await section.getByRole("group", { name: "PACE THAT COUNTS AS BRISK" }).getByRole("radio", { name: /^110\+ a minute/ }).click();
  await expect.element(section.getByText(/0 of 10 brisk minutes/)).toBeVisible();
  await userEvent.keyboard("{Escape}");
  await expect.poll(() => document.querySelector("dialog[open] [data-md-brisk]")).toBeNull();
  await expect.poll(extra).toBe("Brisk 0m");
});
