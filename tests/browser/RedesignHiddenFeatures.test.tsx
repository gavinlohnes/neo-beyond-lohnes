import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, cleanup } from "vitest-browser-react";
import { App } from "../../src/app/App";
import { getHiddenFeatures } from "../../src/ui/hiddenFeatures";
import { startDay, enableMinimumDay, logWater } from "../../src/application/commands";
import { db } from "../../src/persistence/db";
beforeEach(()=>{vi.useFakeTimers({toFake:['Date']});vi.setSystemTime(new Date(2026,9,12,18));window.history.replaceState(null,'',location.pathname);});
afterEach(()=>{cleanup();vi.useRealTimers();});
it('hides optional tools by default, then restores all three without changing any canonical data',async()=>{
 const day=await startDay();await enableMinimumDay(day.id);await logWater(day.id,12);const before=await db.events.toArray();
 const screen=await render(<App/>);await screen.getByRole('button',{name:'YOU',exact:true}).click();
 // YOU Layout A (spec item 12): the header's search is the one search on YOU.
 const find=async(q:string)=>{if(!screen.getByRole('textbox',{name:'Search everything',exact:true}).elements().length)await screen.getByRole('button',{name:'Search everything',exact:true}).click();await screen.getByRole('textbox',{name:'Search everything',exact:true}).fill(q);};await find('food lookup');
 await expect.element(screen.getByRole('button',{name:'Go: HIDDEN FEATURES Show optional tools; your data is kept either way',exact:true})).toBeVisible();expect(screen.getByRole('button',{name:/^Go: FOOD LOOKUP FUEL/}).elements()).toHaveLength(0);
 await screen.getByRole('button',{name:'Go: HIDDEN FEATURES Show optional tools; your data is kept either way',exact:true}).click();
 for(const label of ['Minimum Day','Small Steps','Online food lookup']){const toggle=screen.getByRole('checkbox',{name:`Show ${label}`,exact:true});await expect.element(toggle).not.toBeChecked();await toggle.click();}
 expect(getHiddenFeatures()).toEqual({minimumDay:true,smallSteps:true,foodLookup:true});
 await find('food lookup');await screen.getByRole('button',{name:/^Go: FOOD LOOKUP FUEL/}).click();await expect.element(screen.getByRole('dialog',{name:'FOOD LOOKUP',exact:true})).toBeVisible();
 await screen.getByRole('dialog').getByRole('button',{name:'CLOSE',exact:true}).click();
 await find('small steps');await screen.getByRole('button',{name:'Go: SMALL STEPS One tool at a time',exact:true}).click();
 await expect.element(screen.getByRole('heading',{name:'Keep it small',exact:true})).toBeVisible();
 await expect.element(screen.getByRole('button',{name:/Inspect Minimum Day/})).toBeVisible();
 expect(await db.events.toArray()).toEqual(before);
 await screen.getByRole('button',{name:'YOU',exact:true}).click();await find('hidden features');await screen.getByRole('button',{name:'Go: HIDDEN FEATURES Show optional tools; your data is kept either way',exact:true}).click();
 for(const label of ['Minimum Day','Small Steps','Online food lookup'])await screen.getByRole('checkbox',{name:`Show ${label}`,exact:true}).click();
 expect(getHiddenFeatures()).toEqual({minimumDay:false,smallSteps:false,foodLookup:false});expect(await db.events.toArray()).toEqual(before);
});
it('retains the preference across a new app mount and survives invalid stored preferences',async()=>{
 localStorage.setItem('beyond.hiddenFeatures','invalid');expect(getHiddenFeatures()).toEqual({minimumDay:false,smallSteps:false,foodLookup:false});
 localStorage.setItem('beyond.hiddenFeatures',JSON.stringify({minimumDay:true,smallSteps:false,foodLookup:false}));
 const screen=await render(<App/>);await screen.getByRole('button',{name:'YOU',exact:true}).click();await screen.getByRole('button',{name:'Search everything',exact:true}).click();await screen.getByRole('textbox',{name:'Search everything',exact:true}).fill('minimum day');
 await expect.element(screen.getByRole('button',{name:'Go: MINIMUM DAY The six basics for a hard day',exact:true})).toBeVisible();expect(await db.events.count()).toBe(0);
});
it('keeps the original protein-only command reachable while Minimum Day is hidden',async()=>{
 const day=await startDay();const screen=await render(<App/>);await screen.getByRole('button',{name:'YOU',exact:true}).click();
 await screen.getByRole('button',{name:'Search everything',exact:true}).click();await screen.getByRole('textbox',{name:'Search everything',exact:true}).fill('protein only');await screen.getByRole('button',{name:'Go: PROTEIN ONLY Log protein without a meal',exact:true}).click();
 const sheet=screen.getByRole('dialog',{name:'PROTEIN ONLY',exact:true});await expect.element(sheet).toBeVisible();
 await sheet.getByRole('spinbutton',{name:'Protein (g)'}).fill('25');await sheet.getByRole('button',{name:'LOG PROTEIN',exact:true}).click();
 await expect.poll(()=>db.events.where('type').equals('PROTEIN_LOGGED').count()).toBe(1);expect(await db.events.where('type').equals('MEAL_LOGGED').count()).toBe(0);
 expect((await db.events.where('type').equals('PROTEIN_LOGGED').first())?.beyondDayId).toBe(day.id);
});
