/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import "../../src/ui/styles/fonts";
import { App } from "../../src/app/App";
import { BodyComposition } from "../../src/ui/screens/body/BodyComposition";
import { WeightTrend } from "../../src/ui/screens/body/WeightTrend";
import { SessionDraftProvider } from "../../src/ui/sessionDrafts";
import { logBodyweight, startDay } from "../../src/application/commands";
import { logMeasurement } from "../../src/application/measurementCommands";
import { updateNutritionTargets } from "../../src/application/nutritionTargetCommands";
import { LEAN_NO_HEIGHT, LEAN_WAITING, RATIO_NO_HEIGHT, type TapeEntry } from "../../src/application/tapeEstimates";
import type { WeighIn } from "../../src/application/bodyTrendQueries";

/**
 * GRAYSON-BODY-DATA-001 L17e: waist-to-height on the waist tile, and the steady lean-mass line on YOU / Weight.
 * Synthetic numbers only. VITE_WALKTHROUGH_SHOTS=<dir> saves the PR screenshots.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const NOW = new Date(2026, 11, 12, 20);
const DAY = 86_400_000;

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(NOW); localStorage.clear(); });
afterEach(async () => { await cleanup(); vi.useRealTimers(); await page.viewport(1280, 800); });

/** Daily weigh-ins at 08:00 for `days` days ending Dec 12, falling 0.2 lb a day from 212. */
const HISTORY: WeighIn[] = Array.from({ length: 40 }, (_, i) => ({
  recordedAt: new Date(2026, 10, 3 + i, 8).toISOString(), weightLbs: Math.round((212 - 0.2 * i) * 10) / 10,
}));
const t = (site: string, inches: number, measuredOn: string): TapeEntry => ({ site, inches, measuredOn });
const TAPES = [
  t("WAIST", 41, "2026-11-21"), t("NECK", 16.5, "2026-11-21"),
  t("WAIST", 40.5, "2026-11-28"), t("NECK", 16.5, "2026-11-28"),
  t("WAIST", 40.25, "2026-12-05"), t("NECK", 16.5, "2026-12-05"),
  t("WAIST", 40, "2026-12-12"), t("NECK", 16.5, "2026-12-12"),
];

async function shot(name: string, element: Element) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, element: element as HTMLElement });
}

for (const width of [320, 360, 412]) it(`draws the lean-mass line beside the weight trend at ${width}px, axe clean, no overflow`, async () => {
  await page.viewport(width, 1200);
  const screen = await render(<div style={{ padding: 16 }}><WeightTrend history={HISTORY} goalWeightLbs={190} now={NOW} leanMass={{ entries: TAPES, heightInches: 70 }} /></div>);
  const section = screen.getByRole("region", { name: "Lean mass", exact: true });
  await expect.element(section).toBeVisible();
  const readout = section.getByText(/^Lean mass about \d{3} lb \(estimate\) · body fat about \d{2}% \(estimate\)$/);
  await expect.element(readout).toBeVisible();
  await expect.element(section.getByRole("img", { name: /^Lean mass estimate from Nov 21 to Dec 12, \d{3} to \d{3} lb$/ })).toBeVisible();
  await expect.element(section.getByText("4 tape days", { exact: true })).toBeVisible();
  expect(document.querySelectorAll("[data-lean-line]")).toHaveLength(1);
  // The way it is worked out is one tap away, closed by default.
  await section.getByText("How is this worked out?", { exact: true }).click();
  await expect.element(section.getByText(/Hodgdon and Beckett/)).toBeVisible();
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  expect((await axe.run(screen.container, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
  if (width === 360) await shot("l17e-lean-mass-360", screen.container);
});

it("the empty, sparse and no-height states say what is missing, and the chart-less card shows no line", async () => {
  await page.viewport(360, 1200);
  const screen = await render(<div style={{ padding: 16 }}>
    <section aria-label="Empty"><WeightTrend history={HISTORY} now={NOW} leanMass={{ entries: [], heightInches: 70 }} /></section>
    <section aria-label="Sparse"><WeightTrend history={HISTORY} now={NOW} leanMass={{ entries: TAPES.slice(0, 4), heightInches: 70 }} /></section>
    <section aria-label="No height"><WeightTrend history={HISTORY} now={NOW} leanMass={{ entries: TAPES, heightInches: undefined }} /></section>
    <section aria-label="Hidden"><WeightTrend history={HISTORY} now={NOW} hideChart leanMass={{ entries: TAPES, heightInches: 70 }} /></section>
  </div>);
  const empty = screen.getByRole("region", { name: "Empty", exact: true });
  await expect.element(empty.getByText(LEAN_WAITING, { exact: true })).toBeVisible();
  expect(empty.element().textContent).not.toContain("so far");
  const sparse = screen.getByRole("region", { name: "Sparse", exact: true });
  await expect.element(sparse.getByText(LEAN_WAITING, { exact: true })).toBeVisible();
  await expect.element(sparse.getByText("2 of 3 so far.", { exact: true })).toBeVisible();
  await expect.element(screen.getByRole("region", { name: "No height", exact: true }).getByText(LEAN_NO_HEIGHT, { exact: true })).toBeVisible();
  expect(screen.getByRole("region", { name: "Hidden", exact: true }).element().querySelector(".lean-mass")).toBeNull();
  expect(document.querySelectorAll("[data-lean-readout]")).toHaveLength(0);
  // One state at a time: the app shows one weight card, so this page's three "Lean mass" regions are the test's own.
  for (const name of ["Empty", "Sparse", "No height"]) {
    expect((await axe.run(screen.getByRole("region", { name, exact: true }).element(), { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
  }
  if (SHOTS) {
    await shot("l17e-lean-mass-empty-360", empty.element().querySelector(".lean-mass")!);
    await shot("l17e-lean-mass-sparse-360", sparse.element().querySelector(".lean-mass")!);
    await shot("l17e-lean-mass-no-height-360", screen.getByRole("region", { name: "No height", exact: true }).element().querySelector(".lean-mass")!);
  }
});

function mountMeasurements() {
  return render(<SessionDraftProvider><BodyComposition active refreshKey={0} weights={[]} onWeight={() => {}}><p>Trends</p></BodyComposition></SessionDraftProvider>);
}

for (const width of [320, 360, 412]) it(`shows waist-to-height and its line on the waist tile at ${width}px`, async () => {
  await page.viewport(width, 1500);
  await updateNutritionTargets({ heightInches: 70 });
  await logMeasurement({ site: "WAIST", inches: 41, measuredOn: "2026-11-21" }, NOW);
  await logMeasurement({ site: "WAIST", inches: 40, measuredOn: "2026-12-12" }, NOW);
  await logMeasurement({ site: "NECK", inches: 16.5, measuredOn: "2026-12-12" }, NOW);
  const screen = await mountMeasurements();
  await screen.getByRole("button", { name: /^measurements$/i }).click();
  const overview = screen.getByRole("region", { name: "Latest measurements", exact: true });
  await expect.element(overview.getByText("Waist-to-height 0.57", { exact: true })).toBeVisible();
  await expect.element(overview.getByRole("img", { name: "Waist-to-height over 2 waist tapes, from 0.59 to 0.57", exact: true })).toBeVisible();
  // Neutral: no cutoff, no verdict words.
  expect(overview.element().textContent).not.toMatch(/healthy|risk|over|under|good|bad/i);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  expect((await axe.run(screen.container, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
  if (width === 360) await shot("l17e-waist-height-360", overview.element());
});

it("without a height the waist tile says where to add it, and one waist shows the ratio with no line", async () => {
  await page.viewport(360, 1500);
  await logMeasurement({ site: "WAIST", inches: 40, measuredOn: "2026-12-12" }, NOW);
  const screen = await mountMeasurements();
  await screen.getByRole("button", { name: /^measurements$/i }).click();
  const overview = screen.getByRole("region", { name: "Latest measurements", exact: true });
  await expect.element(overview.getByText(RATIO_NO_HEIGHT, { exact: true })).toBeVisible();
  if (SHOTS) await shot("l17e-waist-height-no-height-360", overview.element());
  await cleanup();

  await updateNutritionTargets({ heightInches: 70 });
  const again = await mountMeasurements();
  await again.getByRole("button", { name: /^measurements$/i }).click();
  const tile = again.getByRole("region", { name: "Latest measurements", exact: true });
  await expect.element(tile.getByText("Waist-to-height 0.57", { exact: true })).toBeVisible();
  expect(tile.element().querySelector(".waist-height__line")).toBeNull();
});

it("YOU / Weight reads his tapes and height from the app and shows the lean-mass readout", async () => {
  await page.viewport(360, 900);
  vi.setSystemTime(NOW.getTime() - 41 * DAY);
  const day = await startDay();
  for (const [i, w] of HISTORY.entries()) { vi.setSystemTime(Date.parse(w.recordedAt)); await logBodyweight(day.id, w.weightLbs); }
  vi.setSystemTime(NOW);
  for (const tape of TAPES) await logMeasurement({ site: tape.site as "WAIST", inches: tape.inches, measuredOn: tape.measuredOn }, NOW);
  await updateNutritionTargets({ heightInches: 70 });
  const screen = await render(<App />);
  await screen.getByRole("navigation").getByRole("button", { name: "YOU", exact: true }).click();
  await expect.element(screen.getByRole("region", { name: "Your numbers" })).toBeVisible();
  await expect.poll(() => [...document.querySelectorAll("summary")].some((s) => s.textContent === "Today's readings")).toBe(true);
  [...document.querySelectorAll("summary")].find((s) => s.textContent === "Today's readings")!.click();
  await expect.poll(() => document.querySelector(".data-weight-instrument [data-lean-readout]")?.textContent ?? "")
    .toMatch(/^Lean mass about \d{3} lb \(estimate\) · body fat about \d{2}% \(estimate\)$/);
});

it("a tape logged while PROGRESS is open shows on YOU / Weight once PROGRESS closes", async () => {
  await page.viewport(360, 900);
  vi.setSystemTime(NOW.getTime() - 41 * DAY);
  const day = await startDay();
  for (const w of HISTORY) { vi.setSystemTime(Date.parse(w.recordedAt)); await logBodyweight(day.id, w.weightLbs); }
  vi.setSystemTime(NOW);
  // Two tape days to start: the line waits.
  for (const tape of TAPES.slice(0, 4)) await logMeasurement({ site: tape.site as "WAIST", inches: tape.inches, measuredOn: tape.measuredOn }, NOW);
  await updateNutritionTargets({ heightInches: 70 });
  const screen = await render(<App />);
  const you = screen.getByRole("navigation").getByRole("button", { name: "YOU", exact: true });
  await you.click();
  await screen.getByRole("region", { name: "VIEWS" }).getByRole("button", { name: "Measurements", exact: true }).click();
  await expect.element(screen.getByRole("heading", { name: "PROGRESS", exact: true })).toBeVisible();
  // Logged inside PROGRESS (Measurements); the read waits for PROGRESS to close.
  for (const tape of TAPES.slice(4)) await logMeasurement({ site: tape.site as "WAIST", inches: tape.inches, measuredOn: tape.measuredOn }, NOW);
  await you.click();
  await expect.poll(() => [...document.querySelectorAll("summary")].some((s) => s.textContent === "Today's readings")).toBe(true);
  const readings = [...document.querySelectorAll("summary")].find((s) => s.textContent === "Today's readings")!;
  if (!readings.parentElement!.hasAttribute("open")) readings.click();
  await expect.poll(() => document.querySelector(".data-weight-instrument [data-lean-readout]")?.textContent ?? "")
    .toMatch(/^Lean mass about \d{3} lb \(estimate\) · body fat about \d{2}% \(estimate\)$/);
});
