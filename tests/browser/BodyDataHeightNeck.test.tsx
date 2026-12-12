import { afterEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import "../../src/ui/styles/fonts";
import { BodyComposition } from "../../src/ui/screens/body/BodyComposition";
import { NutritionTargetsSettings } from "../../src/ui/screens/more/NutritionTargetsSettings";
import { SessionDraftProvider } from "../../src/ui/sessionDrafts";
import { db } from "../../src/persistence/db";
import { updateNutritionTargets } from "../../src/application/nutritionTargetCommands";
import { getMeasurements } from "../../src/application/measurementQueries";

/** GRAYSON-BODY-DATA-001 L17d: height once in YOU › Settings › Targets, and NECK on YOU / Measurements. */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const NOW = new Date(2026, 11, 12, 9);
afterEach(async () => { await cleanup(); vi.useRealTimers(); await page.viewport(1280, 800); });

function mountMeasurements() {
  return render(<SessionDraftProvider><BodyComposition active refreshKey={0} weights={[]} onWeight={() => {}}><p>Trends</p></BodyComposition></SessionDraftProvider>);
}

for (const width of [320, 360, 412]) it(`logs and corrects a neck tape like the other sites at ${width}px`, async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(NOW);
  await page.viewport(width, 800);
  const screen = await mountMeasurements();
  await screen.getByRole("button", { name: /^measurements$/i }).click();
  await expect.element(screen.getByText("Waist first. Add your neck on the same day for a body-fat estimate. Use the date you measured.", { exact: true })).toBeVisible();
  // Waist stays the default site.
  await expect.element(screen.getByRole("combobox", { name: "Measurement", exact: true })).toHaveValue("WAIST");
  await screen.getByRole("combobox", { name: "Measurement", exact: true }).selectOptions("NECK");
  await screen.getByRole("spinbutton", { name: "Inches", exact: true }).fill("16.5");
  await screen.getByLabelText("Measured on", { exact: true }).fill("2026-12-10");
  await screen.getByRole("button", { name: "SAVE MEASUREMENT", exact: true }).click();
  await expect.element(screen.getByRole("status").filter({ hasText: "Neck saved" })).toHaveTextContent("16.5 in");
  const overview = screen.getByRole("region", { name: "Latest measurements", exact: true });
  await expect.element(overview).toHaveTextContent("Neck16.5 in");
  if (SHOTS && width === 360) await page.viewport(360, 1500);
  if (SHOTS && width === 360) await page.screenshot({ path: `${SHOTS}/l17d-measurements-neck-360.png`, element: screen.container });

  await screen.getByRole("button", { name: "Correct Neck 16.5 inches measured 2026-12-10", exact: true }).click();
  await screen.getByRole("spinbutton", { name: "Corrected inches", exact: true }).fill("16.25");
  await screen.getByRole("button", { name: "SAVE CORRECTION", exact: true }).click();
  await expect.poll(async () => (await getMeasurements("NECK")).map((m) => [m.inches, m.originalInches])).toEqual([[16.25, 16.5]]);
  await expect.element(overview).toHaveTextContent("Neck16.25 in");
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  expect((await axe.run(screen.container, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
});

it("saves height once from Targets, shows it in the summary, fills the form with it, and UNDO puts it back", async () => {
  await page.viewport(360, 800);
  await updateNutritionTargets({ calorieTargetKcal: 2200 });
  const screen = await render(<NutritionTargetsSettings />);
  await screen.getByRole("button", { name: /TARGETS/ }).click();
  const height = screen.getByRole("spinbutton", { name: "Height (inches)", exact: true });
  await expect.element(height).toHaveValue(null);
  await expect.element(screen.getByText("Entered once, for waist-to-height and the tape body-fat estimate on YOU / Measurements. Blank means no height.", { exact: true })).toBeVisible();
  await height.fill("70.5");
  await expect.element(height).toHaveAccessibleDescription(/Entered once/);
  // The whole Targets form, so the screenshot shows where height sits (under Goal weight, above SAVE).
  if (SHOTS) { await page.viewport(360, 2600); await page.screenshot({ path: `${SHOTS}/l17d-targets-height-360.png`, element: document.querySelector<HTMLElement>(".equipment-row")! }); await page.viewport(360, 800); }
  await screen.getByRole("button", { name: "SAVE", exact: true }).click();
  await expect.element(screen.getByText("Targets saved · 2200 kcal · 1 g/lb protein · height 70.5 in", { exact: true })).toBeVisible();
  expect((await db.nutritionTargets.get("current"))?.heightInches).toBe(70.5);

  await screen.getByRole("button", { name: "UNDO", exact: true }).click();
  await expect.poll(async () => (await db.nutritionTargets.get("current"))?.heightInches).toBeUndefined();
  expect((await db.nutritionTargets.get("current"))?.calorieTargetKcal).toBe(2200);
});

it("opens filled with a saved height, clears it with blank, and refuses a second decimal without writing", async () => {
  await updateNutritionTargets({ heightInches: 71 });
  const screen = await render(<NutritionTargetsSettings />);
  await screen.getByRole("button", { name: /TARGETS/ }).click();
  const height = screen.getByRole("spinbutton", { name: "Height (inches)", exact: true });
  await expect.element(height).toHaveValue(71);

  await height.fill("70.55");
  const before = await db.nutritionTargets.get("current");
  await screen.getByRole("button", { name: "SAVE", exact: true }).click();
  await expect.element(screen.getByRole("alert")).toHaveTextContent("Height takes one decimal at most.");
  expect(await db.nutritionTargets.get("current")).toEqual(before);

  await height.fill("");
  await screen.getByRole("button", { name: "SAVE", exact: true }).click();
  await expect.poll(async () => (await db.nutritionTargets.get("current"))?.heightInches).toBeUndefined();
});
