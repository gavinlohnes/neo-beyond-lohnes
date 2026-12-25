/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { logBodyweight, startDay } from "../../src/application/commands";
import { logMeasurement } from "../../src/application/measurementCommands";
import { addProgressPhoto } from "../../src/application/progressPhotoCommands";
import { App } from "../../src/app/App";
import { elementShot } from "./helpers/elementShot";
import { openYouProgressView } from "./helpers/youProgress";

/**
 * GRAYSON-BODY-DATA-001 L17c: in YOU / Photos' comparison, each caption adds that day's trend weight and waist, and one
 * neutral line of differences sits under the pair. VITE_WALKTHROUGH_SHOTS=<dir> saves the PR screenshots.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const NOW = new Date(2026, 11, 20, 20);
const DAY = 86_400_000;
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daysAgo = (n: number) => new Date(NOW.getTime() - n * DAY);

async function photoBlob(): Promise<Blob> {
  const canvas = document.createElement("canvas"); canvas.width = 80; canvas.height = 120;
  canvas.getContext("2d")!.fillRect(0, 0, 80, 120);
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob!), "image/jpeg"));
}
/** 50 daily weigh-ins losing 0.2 lb a day. */
async function seedWeights(days = 50) {
  vi.setSystemTime(daysAgo(days));
  const day = await startDay();
  for (let i = 0; i < days; i += 1) {
    vi.setSystemTime(new Date(daysAgo(days - 1 - i).getTime() - 12 * 3_600_000));
    await logBodyweight(day.id, Math.round((212 - i * 0.2) * 10) / 10);
  }
  vi.setSystemTime(NOW);
}
async function openComparison() {
  const screen = await render(<App />);
  await screen.getByRole("navigation").getByRole("button", { name: "YOU", exact: true }).click();
  await openYouProgressView("photos");
  await screen.getByRole("button", { name: "COMPARE PHOTOS", exact: true }).click();
  const region = screen.getByRole("region", { name: "Same-pose photo comparison", exact: true });
  await expect.element(region).toBeVisible();
  return { screen, region };
}
const captions = () => [...document.querySelectorAll("#photo-comparison figcaption")].map((c) => c.textContent);
const difference = () => document.querySelector("#photo-comparison [data-photo-difference]")?.textContent ?? null;

beforeEach(async () => {
  await page.viewport(360, 900);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  localStorage.clear();
});
afterEach(async () => { await cleanup(); vi.useRealTimers(); });

describe("L17c · numbers under the two photos", () => {
  it("adds that day's trend and waist to each caption, and one neutral line of differences; axe clean at 320, 360, 412", async () => {
    await seedWeights();
    await logMeasurement({ site: "WAIST", inches: 43, measuredOn: ymd(daysAgo(38)) }, NOW);
    await logMeasurement({ site: "WAIST", inches: 41, measuredOn: ymd(daysAgo(2)) }, NOW);
    await addProgressPhoto(await photoBlob(), { pose: "FRONT", takenOn: ymd(daysAgo(40)) }, "IMPORT");
    await addProgressPhoto(await photoBlob(), { pose: "FRONT", takenOn: ymd(daysAgo(1)) }, "IMPORT");
    const { region } = await openComparison();
    await expect.poll(captions).toEqual([
      expect.stringMatching(/^[A-Z][a-z]{2} \d{1,2}, 2026 · trend \d{3}\.\d lb · waist 43\.0 in$/),
      expect.stringMatching(/^[A-Z][a-z]{2} \d{1,2}, 2026 · trend \d{3}\.\d lb · waist 41\.0 in$/),
    ]);
    await expect.poll(difference).toMatch(/^−\d+\.\d lb trend · −2\.0 in waist$/);
    expect(region.element().textContent).not.toMatch(/great|better|worse|progress!|well done/i);
    for (const width of [320, 360, 412]) {
      await page.viewport(width, 900);
      const r = await axe.run(region.element(), { runOnly: ["wcag2a", "wcag2aa"] });
      expect(r.violations.map((v) => v.id), `at ${width}`).toEqual([]);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    }
    if (SHOTS) await elementShot(`${SHOTS}/l17c-photos-360.png`, region.element() as HTMLElement);
  });

  it("says what's missing instead of guessing, and leaves out the part of the difference it can't give", async () => {
    await seedWeights(20);
    await logMeasurement({ site: "WAIST", inches: 41, measuredOn: ymd(daysAgo(3)) }, NOW);
    await addProgressPhoto(await photoBlob(), { pose: "FRONT", takenOn: ymd(daysAgo(60)) }, "IMPORT");
    await addProgressPhoto(await photoBlob(), { pose: "FRONT", takenOn: ymd(daysAgo(1)) }, "IMPORT");
    await openComparison();
    await expect.poll(captions).toEqual([
      expect.stringMatching(/ · no weigh-in near this day · no waist near this day$/),
      expect.stringMatching(/ · trend \d{3}\.\d lb · waist 41\.0 in$/),
    ]);
    expect(difference()).toBeNull();
    await page.viewport(320, 900);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
    if (SHOTS) await elementShot(`${SHOTS}/l17c-photos-missing-360.png`, document.getElementById("photo-comparison")!);
  });

  it("re-reads the numbers when YOU / Photos shows again after a waist is logged elsewhere; weigh-in never splits", async () => {
    await seedWeights(20);
    await addProgressPhoto(await photoBlob(), { pose: "FRONT", takenOn: ymd(daysAgo(60)) }, "IMPORT");
    await addProgressPhoto(await photoBlob(), { pose: "FRONT", takenOn: ymd(daysAgo(1)) }, "IMPORT");
    const { screen } = await openComparison();
    await expect.poll(captions).toEqual([expect.stringMatching(/ · no waist near this day$/), expect.stringMatching(/ · no waist near this day$/)]);
    expect(document.querySelector("#photo-comparison figcaption .progress-number")?.textContent).toBe("weigh-in");
    await screen.getByRole("button", { name: /^measurements$/i }).click();
    await logMeasurement({ site: "WAIST", inches: 41.25, measuredOn: ymd(daysAgo(1)) }, NOW);
    await screen.getByRole("button", { name: /^photos$/i }).click();
    await expect.poll(captions).toEqual([expect.stringMatching(/ · no waist near this day$/), expect.stringMatching(/ · waist 41\.3 in$/)]);
  });
});
