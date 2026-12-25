import { captureDesignSurface } from "./helpers/designAudit";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { render, cleanup } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { db } from "../../src/persistence/db";
import { startDay } from "../../src/application/commands";
import { createSavedMeal } from "../../src/application/nutritionCommands";
import { getMealEntries, getTotalMealProteinGrams } from "../../src/application/nutritionQueries";
import { openLogTarget } from "./helpers/logSheet";
let dayId: string;
beforeEach(async () => { window.history.replaceState(null, "", window.location.pathname); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2026, 9, 12, 17, 10)); dayId = (await startDay()).id; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });
const meal = { name: "Dinner", calories: 600, proteinG: 40, carbsG: 50, fatG: 20 };
for (const width of [320,360,390,412]) it(`logs a saved meal in two taps without navigating, once, at ${width}`, async () => {
  await page.viewport(width,844); await createSavedMeal(meal);
  const screen = await render(<App />);
  await openLogTarget(screen, 'MEAL');
  const sheet = screen.getByRole('dialog',{name:'MEAL',exact:true});
  await expect.element(sheet.getByRole('button',{name:'Log Dinner',exact:true})).toBeVisible();
  expect((await axe.run(sheet.element())).violations).toEqual([]);
  const log = sheet.getByRole('button',{name:'Log Dinner',exact:true}).element() as HTMLButtonElement;
  log.click(); log.click();
  await expect.poll(()=>getTotalMealProteinGrams(dayId)).toBe(40);
  await expect.element(screen.getByRole('button',{name:'TODAY',exact:true})).toHaveAttribute('aria-current','page');
  // OWNER-GO-001: the receipt is the message only.
  expect(screen.getByRole('button',{name:'UNDO',exact:true}).elements()).toHaveLength(0);
  expect(await db.events.where('type').equals('MEAL_LOGGED').count()).toBe(1);
});
it('logs an unsaved new meal with optional macros without creating a preset', async()=>{
  const screen=await render(<App />); await openLogTarget(screen, 'MEAL');
  await screen.getByRole('searchbox',{name:'Search your meals and foods',exact:true}).fill('Soup');
  await screen.getByRole('button',{name:'NEW MEAL ‘Soup’',exact:true}).click();
  const sheet=screen.getByRole('dialog',{name:'NEW MEAL',exact:true});
  await expect.element(sheet.getByRole('textbox',{name:'New meal name'})).toHaveValue('Soup');
  // P-LOG-2 L3: ticked by default; unticking it logs the meal without saving a preset.
  await expect.element(sheet.getByRole('checkbox',{name:'Save for next time'})).toBeChecked();
  await sheet.getByRole('checkbox',{name:'Save for next time'}).click();
  await expect.element(sheet.getByRole('checkbox',{name:'Save for next time'})).not.toBeChecked();
  await captureDesignSurface("LOG · new meal");
  await sheet.getByRole('spinbutton',{name:'New meal Calories',exact:true}).fill('320');
  await sheet.getByRole('spinbutton',{name:'New meal Protein (g)',exact:true}).fill('21');
  await sheet.getByRole('button',{name:'LOG',exact:true}).click();
  await expect.poll(()=>getMealEntries(dayId)).toMatchObject([{name:'Soup',savedMealId:null,effectiveCalories:320,effectiveProteinG:21,effectiveCarbsG:0}]);
  expect(await db.savedMeals.count()).toBe(0);
});
it('retains checked-save input on an atomic write failure, then retries exactly once', async()=>{
  const screen=await render(<App />);await openLogTarget(screen, 'MEAL');
  await screen.getByRole('button',{name:'NEW MEAL',exact:true}).click();
  const sheet=screen.getByRole('dialog',{name:'NEW MEAL',exact:true});
  await sheet.getByRole('textbox',{name:'New meal name'}).fill('Test meal');
  await sheet.getByRole('spinbutton',{name:'New meal Calories',exact:true}).fill('100');
  await sheet.getByRole('spinbutton',{name:'New meal Protein (g)',exact:true}).fill('10');
  await expect.element(sheet.getByRole('checkbox',{name:'Save for next time'})).toBeChecked();
  const failure=vi.spyOn(db.events,'add').mockRejectedValue(new Error('Disk full'));
  await sheet.getByRole('button',{name:'LOG',exact:true}).click();
  await expect.element(sheet.getByRole('alert')).toBeVisible();
  expect(await db.savedMeals.count()).toBe(0);
  await expect.element(sheet.getByRole('textbox',{name:'New meal name'})).toHaveValue('Test meal');
  failure.mockRestore();await sheet.getByRole('button',{name:'LOG',exact:true}).click();
  await expect.poll(()=>db.events.where('type').equals('MEAL_LOGGED').count()).toBe(1);
  expect(await db.savedMeals.count()).toBe(1);
});
it('updates servings in place and logs scaled canonical macros', async()=>{
  await createSavedMeal(meal);const screen=await render(<App />);
  await openLogTarget(screen, 'MEAL');
  await screen.getByRole('dialog').getByRole('button',{name:'Servings for Dinner',exact:true}).click();
  const sheet=screen.getByRole('dialog',{name:'SERVINGS',exact:true}); const node=sheet.element();
  await captureDesignSurface("LOG · saved meal servings");
  await sheet.getByRole('button',{name:'0.5 servings',exact:true}).click(); expect(sheet.element()).toBe(node);
  await sheet.getByRole('button',{name:'LOG',exact:true}).click();
  await expect.poll(()=>getMealEntries(dayId)).toMatchObject([{effectiveCalories:300,effectiveProteinG:20}]);
});
it('keeps one modal through LOG → NOTE, preserves the draft on browser Back, and returns focus', async()=>{
  const screen=await render(<App />); const trigger=screen.getByRole('button',{name:'Open LOG',exact:true});
  await trigger.click(); const node=screen.getByRole('dialog',{name:'LOG',exact:true}).element();
  await screen.getByRole('dialog').getByRole('button',{name:'NOTE',exact:true}).click();
  const sheet=screen.getByRole('dialog',{name:'NOTE',exact:true});expect(sheet.element()).toBe(node);
  await sheet.getByRole('textbox',{name:'Capture a thought'}).fill('Draft retained');
  window.history.back(); await expect.poll(()=>node.hasAttribute('open')).toBe(false);
  await expect.poll(()=>document.activeElement===trigger.element()).toBe(true);
  await trigger.click(); await screen.getByRole('dialog').getByRole('button',{name:'NOTE',exact:true}).click();
  await expect.element(screen.getByRole('dialog').getByRole('textbox',{name:'Capture a thought'})).toHaveValue('Draft retained');
  expect(await db.captureItems.count()).toBe(0);
});

it('reuses sleep and weight forms in sheets, keeps sleep input across dismissal, and preserves manual saves', async()=>{
  const screen=await render(<App />);
  await screen.getByRole('button',{name:'Open LOG',exact:true}).click();
  await screen.getByRole('dialog').getByRole('button',{name:'SLEEP',exact:true}).click();
  const sleep=screen.getByRole('dialog',{name:'SLEEP',exact:true});
  await sleep.getByRole('spinbutton',{name:'Hours',exact:true}).fill('6');
  await sleep.getByRole('spinbutton',{name:'Minutes',exact:true}).fill('30');
  await sleep.getByRole('button',{name:'CLOSE',exact:true}).click();
  await expect.poll(()=>window.history.state?.recordSheet).toBeUndefined();
  await screen.getByRole('button',{name:'Open LOG',exact:true}).click();
  await screen.getByRole('dialog').getByRole('button',{name:'SLEEP',exact:true}).click();
  await expect.element(sleep.getByRole('spinbutton',{name:'Hours',exact:true})).toHaveValue(6);
  await sleep.getByRole('button',{name:'LOG SLEEP',exact:true}).click();
  await expect.poll(()=>db.events.where('type').equals('SLEEP_LOGGED').count()).toBe(1);
  await sleep.getByRole('button',{name:'CLOSE',exact:true}).click();
  await expect.poll(()=>window.history.state?.recordSheet).toBeUndefined();
  await screen.getByRole('button',{name:'Open LOG',exact:true}).click();
  await screen.getByRole('dialog').getByRole('button',{name:'BODYWEIGHT',exact:true}).click();
  const weight=screen.getByRole('dialog',{name:'BODYWEIGHT',exact:true});
  await weight.getByRole('spinbutton',{name:'Weight (lbs)',exact:true}).fill('195.5');
  await weight.getByRole('button',{name:'LOG BODYWEIGHT',exact:true}).click();
  await expect.poll(()=>db.events.where('type').equals('BODYWEIGHT_LOGGED').count()).toBe(1);
  await expect.element(screen.getByRole('button',{name:'TODAY',exact:true})).toHaveAttribute('aria-current','page');
});

for (const shortcut of ['water','meal','weight','urge'] as const) it(`opens ?go=${shortcut} as a sheet over TODAY without writing`, async()=>{
  window.history.replaceState(null,'',`${window.location.pathname}?go=${shortcut}`);
  const before = await db.events.count();const screen=await render(<App />);
  await expect.element(screen.getByRole('dialog',{name:shortcut==='weight'?'BODYWEIGHT':shortcut.toUpperCase(),exact:true})).toBeVisible();
  await expect.element(screen.getByRole('button',{name:'TODAY',exact:true})).toHaveAttribute('aria-current','page');
  expect(await db.events.count()).toBe(before);
});


it('explains a water write failure, keeps the sheet open and retries without duplicate writes', async () => {
  const screen = await render(<App />);
  await openLogTarget(screen, 'WATER');
  const sheet = screen.getByRole('dialog', { name: 'WATER', exact: true });
  const fail = vi.spyOn(db.events, 'add').mockRejectedValue(new Error('Disk full.'));
  await sheet.getByRole('button', { name: '+12 oz', exact: true }).click();
  await expect.element(sheet.getByRole('alert')).toHaveTextContent("Water didn't save. Disk full. Try again.");
  expect(await db.events.where('type').equals('WATER_LOGGED').count()).toBe(0);
  fail.mockRestore();
  await sheet.getByRole('button', { name: '+12 oz', exact: true }).click();
  await expect.poll(() => db.events.where('type').equals('WATER_LOGGED').count()).toBe(1);
});
