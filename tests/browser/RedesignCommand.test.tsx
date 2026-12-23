import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, cleanup } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { setHiddenFeature } from "../../src/ui/hiddenFeatures";
import { App } from "../../src/app/App";
import { SYSTEM_CAPABILITIES, CAPABILITY_GROUPS } from "../../src/ui/systemCatalog";
import { startDay } from "../../src/application/commands";
import { createSavedMeal } from "../../src/application/nutritionCommands";
import { db } from "../../src/persistence/db";
beforeEach(()=>{vi.useFakeTimers({toFake:['Date']});vi.setSystemTime(new Date(2026,9,12,18));window.history.replaceState(null,'',location.pathname);});
afterEach(()=>{cleanup();vi.useRealTimers();});
for(const width of [320,360,390,412])it(`groups all capabilities and retains backup/restore at ${width}`,async()=>{
 for(const feature of ["minimumDay","smallSteps","foodLookup"] as const)setHiddenFeature(feature,true);
 await page.viewport(width,844);await startDay();const screen=await render(<App/>);await screen.getByRole('button',{name:'YOU',exact:true}).click();
 await expect.poll(()=>document.querySelector('.more-control-center')).not.toBeNull(); // BUNDLE-002: MORE loads on first visit
 const root=document.querySelector('.more-control-center')!;
 // MORE-TRIM-001: Log has no browse row (LOG on TODAY is its home); search finds every row.
 for(const group of CAPABILITY_GROUPS.filter(g=>g!=='Log')){const summary=[...root.querySelectorAll('summary')].find(s=>(s.querySelector('.command-group__name')?.textContent??s.textContent)===group)!;expect(summary).toBeTruthy();(summary.parentElement as HTMLDetailsElement).open=true;}
 expect([...root.querySelectorAll('summary')].some(s=>(s.querySelector('.command-group__name')?.textContent??s.textContent)==='Log')).toBe(false);
 for(const entry of SYSTEM_CAPABILITIES.filter(e=>!('browse' in e)&&!['WORKOUT','EXERCISE LIBRARY','ROUTINES · WORKOUTS','MY MEALS','FUEL'].includes(e.label)))await expect.element(screen.getByRole('button',{name:`${entry.label} ${entry.description}`,exact:true})).toBeVisible();
 await document.fonts.ready;for(const a of document.getAnimations())if(a.effect?.getComputedTiming().iterations!==Infinity)a.finish();
 expect((await axe.run(root)).violations).toEqual([]);expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
 // YOU Layout A (spec item 12): the header's search is the one search on YOU.
 await screen.getByRole('button',{name:'Search everything',exact:true}).click();await screen.getByRole('textbox',{name:'Search everything',exact:true}).fill('backup');
 await screen.getByRole('button',{name:/^Go: BACKUP & RECOVERY Export/}).click();
 await expect.element(screen.getByRole('button',{name:'EXPORT BACKUP',exact:true})).toBeVisible();
 await expect.element(screen.getByText('RESTORE — REPLACES ALL DATA',{exact:true})).toBeVisible();
 expect(await db.events.where('type').equals('MEAL_LOGGED').count()).toBe(0);
});
it('finds a saved meal by name and opens servings in FUEL, without logging on navigation',async()=>{
 await startDay();await createSavedMeal({name:'Night sandwich',calories:400,proteinG:30,carbsG:40,fatG:12});
 const screen=await render(<App/>);await screen.getByRole('button',{name:'YOU',exact:true}).click();
 await screen.getByRole('button',{name:'Search everything',exact:true}).click();await screen.getByRole('textbox',{name:'Search everything',exact:true}).fill('Night sandwich');
 await screen.getByRole('button',{name:'Go: Night sandwich Saved meal · choose servings',exact:true}).click();
 await expect.element(screen.getByRole('dialog',{name:'SERVINGS',exact:true})).toBeVisible();
 await expect.element(screen.getByRole('button',{name:'FUEL',exact:true})).toHaveAttribute('aria-current','page');
 expect(await db.events.where('type').equals('MEAL_LOGGED').count()).toBe(0);
 await screen.getByRole('dialog').getByRole('button',{name:'CLOSE',exact:true}).click();await expect.poll(()=>document.activeElement).toBe(screen.getByRole('button',{name:'Go: Night sandwich Saved meal · choose servings',exact:true}).element());
});
it('opens an exercise history from search and leaves record search available for everything else',async()=>{
 const screen=await render(<App/>);await screen.getByRole('button',{name:'YOU',exact:true}).click();
 await screen.getByRole('button',{name:'Search everything',exact:true}).click();await screen.getByRole('textbox',{name:'Search everything',exact:true}).fill('Chest Press');
 await screen.getByRole('button',{name:'Go: Machine Chest Press Exercise · history and sets',exact:true}).click();
 await expect.element(screen.getByRole('heading',{name:'Machine Chest Press history',exact:true})).toBeVisible();
 await screen.getByRole('button',{name:'YOU',exact:true}).click();await screen.getByRole('button',{name:'Search everything',exact:true}).click();await screen.getByRole('textbox',{name:'Search everything',exact:true}).fill('unknown thing');
 await expect.element(screen.getByRole('textbox',{name:'Search everything',exact:true})).toHaveValue('unknown thing');
 expect(await db.performedSets.count()).toBe(0);
});
it('opens manual-first check-in from COMMAND and retains partial answers through dismissal',async()=>{
 await startDay();const screen=await render(<App/>);await screen.getByRole('button',{name:'YOU',exact:true}).click();
 await screen.getByRole('button',{name:'Search everything',exact:true}).click();await screen.getByRole('textbox',{name:'Search everything',exact:true}).fill('CHECK IN');
 await screen.getByRole('button',{name:'Go: CHECK IN Record or update how you feel',exact:true}).click();
 const sheet=screen.getByRole('dialog',{name:'CHECK IN',exact:true});await expect.element(sheet).toBeVisible();
 expect(sheet.element().querySelectorAll('[aria-pressed=true]')).toHaveLength(0);
 await sheet.getByRole('group',{name:'Energy',exact:true}).getByRole('button',{name:'3',exact:true}).click();
 await sheet.getByRole('button',{name:'CLOSE',exact:true}).click();await screen.getByRole('button',{name:'CHECK IN',exact:true}).click();
 await expect.element(sheet.getByRole('group',{name:'Energy',exact:true}).getByRole('button',{name:'3',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect.element(sheet.getByRole('button',{name:'SUBMIT CHECK-IN',exact:true})).toBeDisabled();expect(await db.events.where('type').equals('STATE_CHECKED_IN').count()).toBe(0);
});
