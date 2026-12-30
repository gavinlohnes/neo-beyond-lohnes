/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, cleanup } from "vitest-browser-react";
import { page, cdp } from "vitest/browser";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { setWorkContext, startShiftDown, startDay, updateSchedulePattern } from "../../src/application/commands";
import { DEFAULT_SCHEDULE_PATTERN } from "../../src/engine/scheduledContext";
import { getEffectiveHydrationTotal } from "../../src/application/queries";
import { db } from "../../src/persistence/db";
import { MODE_ORDER } from "../../src/ui/screens/today/shiftClock";
import { setModePin } from "../../src/application/modePinQueries";
import { todaySettled } from "./helpers/todaySettled";

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 12, 17, 10));
  const { id: _id, createdAt: _c, updatedAt: _u, ...schedule } = DEFAULT_SCHEDULE_PATTERN;
  await updateSchedulePattern(schedule);
});
afterEach(async () => { cleanup(); vi.useRealTimers(); await cdp().send("Emulation.setEmulatedMedia", { features: [] }); window.scrollTo(0, 0); });

for (const width of [320, 360, 390, 412]) it(`keeps the compact TODAY hierarchy, blank stable check-in, canonical submission and accessible layout at ${width}`, async () => {
  await page.viewport(width, 844);
  const day = await startDay();
  for (const mode of MODE_ORDER) {
    setModePin(day.id, mode);
    const screen = await render(<App />);
    await expect.poll(() => document.querySelector('.mode-header')?.getAttribute('data-mode')).toBe(mode);
    const main = document.querySelector('.redesign-today')!;
    // TODAY-FOLD-001: center LOG owns logging; the next card stays quiet and At a Glance follows. TODAY's async
    // sections (TONIGHT'S ENERGY) settle first, so the order is checked on the final page.
    await todaySettled();
    // GRAYSON-POLISH-001 P-TODAY, his Layout A ("1 A and A"): the numbers right under the one action. Tonight's energy
    // follows them once there are sleeps to draw it; a fresh install has none, so its empty card hides (polish T5).
    // Layout A item 6: with his saved shifts, WHAT'S NEXT TONIGHT follows the numbers (and the band).
    expect([...main.children].filter((node) => node.tagName === 'SECTION').map((node) => node.getAttribute('aria-label'))).toEqual(['Day mode', 'Next action', "Today's numbers", "What's next tonight"]);
    // At most one red, and only LOG MEAL: the next thing to log, when no real next step leads.
    const reds = [...main.querySelectorAll<HTMLElement>('.btn-primary')].filter((el) => el.getClientRects().length).map((el) => el.textContent);
    expect(reds.length).toBeLessThanOrEqual(1);
    expect(reds.filter((t) => t !== 'LOG MEAL')).toEqual([]);
    expect(screen.getByRole('button', { name: 'CHECK IN', exact: true }).elements()).toHaveLength(1);
    expect(document.body.textContent).not.toContain('NOT CHECKED IN');
    expect(main.querySelector('.cc-systems')).toBeNull();
    expect(main.querySelector('.console-tools')).toBeNull();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    await screen.unmount();
  }
  const screen = await render(<App />);
  // GRAYSON-FLAKES-004: TONIGHT'S ENERGY arrives after first paint and moves the page; tap CHECK IN once it has.
  await todaySettled();
  await screen.getByRole('button', { name: 'CHECK IN', exact: true }).click();
  const sheet = screen.getByRole('dialog', { name: 'CHECK IN', exact: true });
  await expect.element(sheet).toBeVisible();
  const element = sheet.element();
  expect(element.querySelectorAll('[aria-pressed="true"]')).toHaveLength(0);
  const submit = sheet.getByRole('button', { name: 'SUBMIT CHECK-IN' });
  await expect.element(submit).toBeDisabled();
  for (const [index, label] of ['Energy', 'Stress', 'Mood', 'Soreness', 'Alcohol urge'].entries()) {
    await sheet.getByRole('group', { name: label, exact: true }).getByRole('button', { name: '3', exact: true }).click();
    expect(sheet.element()).toBe(element);
    expect((element as HTMLDialogElement).open).toBe(true);
    if (index < 4) await expect.element(submit).toBeDisabled();
  }
  expect((await axe.run(element)).violations).toEqual([]);
  await submit.click();
  await expect.poll(() => (element as HTMLDialogElement).open).toBe(false);
  await expect.poll(() => db.checkIns.where('beyondDayId').equals(day.id).count()).toBe(1);
  await expect.element(screen.getByRole('button', { name: 'CHECK IN', exact: true })).not.toBeInTheDocument();
}, 30_000); // Five renders and a full check-in: up to 15 s on a slow CI runner, right at the default limit.

it('keeps a partially selected check-in on dismissal and restores focus', async () => {
  await startDay();
  const screen = await render(<App />);
  const trigger = screen.getByRole('button', { name: 'CHECK IN', exact: true });
  await trigger.click();
  const sheet = screen.getByRole('dialog', { name: 'CHECK IN', exact: true });
  await sheet.getByRole('group', { name: 'Energy', exact: true }).getByRole('button', { name: '2', exact: true }).click();
  await sheet.getByRole('button', { name: 'CLOSE', exact: true }).click();
  await expect.poll(() => document.activeElement === trigger.element()).toBe(true);
  await trigger.click();
  await expect.element(sheet.getByRole('group', { name: 'Energy', exact: true }).getByRole('button', { name: '2', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect(await db.checkIns.count()).toBe(0);
});

it('renders a truthful empty day without a crash or write', async () => {
  const screen = await render(<App />);
  await expect.element(screen.getByRole('heading', { name: 'Mode not set', exact: true })).toBeVisible();
  await expect.element(screen.getByRole('button', { name: 'START DAY', exact: true })).toBeVisible();
  expect(await db.beyondDays.count()).toBe(0);
});

it('presents existing readings at a glance and opens the full DATA library without writing', async () => {
  await page.viewport(320, 844);
  await startDay();
  const screen = await render(<App />);
  await expect.element(screen.getByRole('heading', { name: 'AT A GLANCE', exact: true })).toBeVisible();
  const before = await db.events.toArray();
  await screen.getByRole('button', { name: 'SEE ALL', exact: true }).click();
  await expect.element(screen.getByRole('button', { name: 'YOU', exact: true })).toHaveAttribute('aria-current', 'page');
  expect(await db.events.toArray()).toEqual(before);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
});

it('keeps the water confirmation above navigation during an active operation', async () => {
  await page.viewport(360, 800);
  const day = await startDay();
  await startShiftDown(day.id, 10);
  const screen = await render(<App />);
  await screen.getByRole('button', { name: 'Open LOG', exact: true }).click();
  await screen.getByRole('dialog', { name: 'LOG', exact: true }).getByRole('button', { name: 'WATER', exact: true }).click();
  await screen.getByRole('dialog', { name: 'WATER', exact: true }).getByRole('button', { name: '+8 oz', exact: true }).click();
  await expect.poll(() => getEffectiveHydrationTotal(day.id)).toBe(8);
  await expect.element(screen.getByText('8 oz recorded.', { exact: true })).toBeVisible();
  const toast = document.querySelector('.redesign-toast')!.getBoundingClientRect();
  const nav = document.querySelector('.shell-nav')!.getBoundingClientRect();
  expect(toast.top).toBeGreaterThanOrEqual(0);
  expect(toast.bottom).toBeLessThanOrEqual(nav.top);
  // Focus goes back to the opener once the sheet has closed, which can land a frame after the toast.
  await expect.poll(() => document.activeElement?.getAttribute('aria-label')).toBe('Open LOG');
  expect(screen.getByRole('button', { name: 'UNDO', exact: true }).elements()).toHaveLength(0);
  expect(await db.events.where('type').equals('WATER_LOGGED').count()).toBe(1);
});

it('keeps note entry available as a sheet over TODAY with its draft after close', async () => {
  await startDay();
  const screen = await render(<App />);
  await screen.getByRole('button', { name: 'Open LOG', exact: true }).click();
  await screen.getByRole('dialog').getByRole('button', { name: 'NOTE', exact: true }).click();
  const sheet = screen.getByRole('dialog', { name: 'NOTE', exact: true });
  const input = sheet.getByRole('textbox', { name: 'Capture a thought' });
  await input.fill('Keep this interruption-safe note');
  await sheet.getByRole('button', { name: 'CLOSE', exact: true }).click();
  await screen.getByRole('button', { name: 'Open LOG', exact: true }).click();
  await screen.getByRole('dialog').getByRole('button', { name: 'NOTE', exact: true }).click();
  await expect.element(input).toHaveValue('Keep this interruption-safe note');
  await expect.element(screen.getByRole('button', { name: 'TODAY', exact: true })).toHaveAttribute('aria-current', 'page');
  expect(await db.captureItems.count()).toBe(0);
});

it('keeps displaced daily controls reachable in COMMAND without rendering them on TODAY', async () => {
  await startDay();
  const screen = await render(<App />);
  await screen.getByRole('button', { name: 'YOU', exact: true }).click();
  await screen.getByRole('button', { name: 'Search everything', exact: true }).click();
  await screen.getByRole('textbox', { name: 'Search everything', exact: true }).fill('TODAY TOOLS');
  await screen.getByRole('button', { name: /^Go: TODAY TOOLS / }).click();
  await expect.element(screen.getByRole('button', { name: 'Open END DAY', exact: true })).toBeVisible();
  await expect.element(screen.getByRole('button', { name: 'YOU', exact: true })).toHaveAttribute('aria-current', 'page');
  await screen.getByRole('button', { name: 'SEE ALL', exact: true }).click();
  await expect.element(screen.getByRole('button', { name: 'YOU', exact: true })).toHaveAttribute('aria-current', 'page');
});

// GRAYSON-POLISH-001 P-TODAY, his Layout A (Gavin, 2026-12-12, "1 A and A"): with no guidance, logging leads with one
// red LOG MEAL under Delta's line (it replaces TODAY-FOLD-001's "no red"); the numbers follow, then tonight.
it('TODAY-FOLD-001 + Layout A: missing guidance is calm, LOG MEAL is the one red, with one quiet check-in', async () => {
  await startDay(); const screen = await render(<App />);
  await expect.element(screen.getByRole('heading', { name: 'Log when you want.', exact: true })).toBeVisible();
  const root = document.querySelector('.redesign-today')!;
  await expect.poll(() => [...root.querySelectorAll<HTMLElement>('.btn-primary')].filter(el => el.getClientRects().length).map((el) => el.textContent)).toEqual(['LOG MEAL']);
  // Red on screen, not just by class (TODAY's other .btn-primary are drawn neutral).
  expect(getComputedStyle(screen.getByRole('button', { name: 'LOG MEAL', exact: true }).element()).backgroundColor).toBe('rgb(208, 20, 27)');
  expect(getComputedStyle(screen.getByRole('button', { name: 'LOG MEAL', exact: true }).element()).fontSize).toBe('16px'); // full size when it leads
  for (const gone of ['No guidance recorded yet', 'Your tools are ready', 'CHOOSE AN ACTION', 'NOT CHECKED IN']) expect(document.body.textContent).not.toContain(gone);
  await todaySettled(); // TODAY's async sections settle before the order is checked
  const sections = [...root.children].filter((node) => node.tagName === 'SECTION').map((node) => node.getAttribute('aria-label'));
  // No sleeps yet, so no energy card (T5); his saved shifts give WHAT'S NEXT TONIGHT (Layout A item 6).
  expect(sections).toEqual(['Day mode', 'Next action', "Today's numbers", "What's next tonight"]);
  // LOG MEAL sits between Delta's line and the numbers.
  const logMeal = screen.getByRole('button', { name: 'LOG MEAL', exact: true }).element();
  expect(root.querySelector('.console-guidance')!.compareDocumentPosition(logMeal) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(logMeal.compareDocumentPosition(root.querySelector('.today-numbers')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Log water', exact: true }).elements()).toHaveLength(0);
  expect(screen.getByRole('button', { name: 'Log a meal', exact: true }).elements()).toHaveLength(0);
  await expect.element(screen.getByRole('button', { name: 'Open LOG', exact: true })).toBeVisible();
  const checkIn = screen.getByRole('button', { name: 'CHECK IN', exact: true });
  expect(checkIn.elements()).toHaveLength(1);
  expect(checkIn.element().className).toContain('btn-secondary');
  const before = await db.events.toArray();
  await checkIn.click();
  await expect.element(screen.getByRole('dialog', { name: 'CHECK IN', exact: true })).toBeVisible();
  expect(await db.recommendations.count()).toBe(0); expect(await db.events.toArray()).toEqual(before);
});

it('FIELD-AUTHORITY-001: a fresh install has one red START DAY and nothing else asking', async () => {
  const screen = await render(<App />);
  await expect.element(screen.getByRole('button', { name: 'START DAY', exact: true })).toBeVisible();
  const root = document.querySelector('.redesign-today')!;
  const reds = [...root.querySelectorAll<HTMLElement>('.btn-primary')].filter(el => el.getClientRects().length);
  expect(reds.map((el) => el.textContent)).toEqual(['START DAY']);
  expect(screen.getByRole('button', { name: 'CHECK IN', exact: true }).elements()).toHaveLength(0);
  expect(document.body.textContent).not.toContain('CHOOSE AN ACTION');
  const sections = [...root.children].filter((node) => node.tagName === 'SECTION').map((node) => node.getAttribute('aria-label'));
  expect(sections).toEqual(['Day mode', 'Next action', "Today's numbers"]);
});

it('FIELD-AUTHORITY-001 + Layout A: an all-clear wears no red of its own', async () => {
  const { submitCheckIn } = await import('../../src/application/commands');
  const day = await startDay(); await submitCheckIn(day.id, { energy: 4, stress: 1, mood: 4, soreness: 0, alcoholUrge: 0 });
  const screen = await render(<App />);
  await expect.element(screen.getByRole('heading', { name: 'Nothing needs you.', exact: true })).toBeVisible();
  const root = document.querySelector('.redesign-today')!;
  // Layout A: the all-clear itself wears no red; the one red is LOG MEAL, the next thing to log.
  await expect.poll(() => [...root.querySelectorAll<HTMLElement>('.btn-primary')].filter(el => el.getClientRects().length).map((el) => el.textContent)).toEqual(['LOG MEAL']);
  // Red on screen, not just by class (TODAY's other .btn-primary are drawn neutral).
  expect(getComputedStyle(screen.getByRole('button', { name: 'LOG MEAL', exact: true }).element()).backgroundColor).toBe('rgb(208, 20, 27)');
  expect(getComputedStyle(screen.getByRole('button', { name: 'LOG MEAL', exact: true }).element()).fontSize).toBe('16px'); // full size when it leads
  expect(screen.getByRole('button', { name: 'CHECK IN', exact: true }).elements()).toHaveLength(0);
});

it('keeps RED Engine guidance and the explicit decline guard on the compact TODAY path', async () => {
  const { submitCheckIn } = await import('../../src/application/commands');
  const day = await startDay(); await submitCheckIn(day.id, { energy: 1, stress: 1, mood: 4, soreness: 0, alcoholUrge: 0 });
  const screen = await render(<App />);
  await expect.element(screen.getByRole('button', { name: 'Not today', exact: true })).toBeVisible();
  const before = await db.events.toArray(); await screen.getByRole('button', { name: 'Not today', exact: true }).click();
  await expect.element(screen.getByText('CONFIRM OVERRIDE', { exact: true })).toBeVisible();
  await expect.element(screen.getByRole('button', { name: 'PROCEED ANYWAY', exact: true })).toBeVisible();
  // One red per screen: while PROCEED ANYWAY waits, LOG MEAL is never red beside it.
  expect(screen.getByRole('button', { name: 'LOG MEAL', exact: true }).element().className).toContain('btn-secondary');
  expect(getComputedStyle(screen.getByRole('button', { name: 'LOG MEAL', exact: true }).element()).backgroundColor).not.toBe('rgb(208, 20, 27)');
  expect(await db.events.toArray()).toEqual(before); await screen.getByRole('button', { name: 'CANCEL', exact: true }).click();
  // GRAYSON-CHECKIN-FACTS-001: the check-in's step is optional and wears no red, so LOG MEAL leads again.
  expect(getComputedStyle(screen.getByRole('button', { name: "I'll do this", exact: true }).element()).backgroundColor).not.toBe('rgb(208, 20, 27)');
  await expect.poll(() => getComputedStyle(screen.getByRole('button', { name: 'LOG MEAL', exact: true }).element()).backgroundColor).toBe('rgb(208, 20, 27)');
  expect(getComputedStyle(screen.getByRole('button', { name: 'LOG MEAL', exact: true }).element()).fontSize).toBe('16px');
});

it('one red per screen: once guidance is declined and hands off nothing, its RECORDED button is grey and LOG MEAL leads', async () => {
  const { submitCheckIn } = await import('../../src/application/commands');
  const day = await startDay(); await submitCheckIn(day.id, { energy: 1, stress: 1, mood: 4, soreness: 0, alcoholUrge: 0 });
  const screen = await render(<App />);
  const red = 'rgb(208, 20, 27)';
  const drawnReds = () => [...document.querySelectorAll<HTMLElement>('.redesign-today button')].filter((b) => b.getClientRects().length && getComputedStyle(b).backgroundColor === red).map((b) => b.textContent);
  // Declining (through the RED override guard) records a decision with nothing to hand off.
  await screen.getByRole('button', { name: 'Not today', exact: true }).click();
  await screen.getByRole('button', { name: 'PROCEED ANYWAY', exact: true }).click();
  const recorded = screen.getByRole('button', { name: 'NOT DOING THIS — RECORDED', exact: true });
  await expect.element(recorded).toBeDisabled();
  await todaySettled();
  // A dead label is never the red; with nothing else asking, LOG MEAL leads again.
  expect(getComputedStyle(recorded.element()).backgroundColor).not.toBe(red);
  await expect.poll(drawnReds).toEqual(['LOG MEAL']);
});

it('T4 (polish audit): TODAY asks for the check-in once; COMMS keeps its own read and does not ask', async () => {
  await startDay(); const screen = await render(<App />);
  await todaySettled();
  await expect.poll(() => document.querySelector('.comms-line__text')?.textContent ?? '').toContain('Nothing to read yet.');
  expect(document.querySelector('.comms-line__text')!.textContent).not.toMatch(/check in/i);
  expect(screen.getByRole('button', { name: 'CHECK IN', exact: true }).elements().length).toBeLessThanOrEqual(1);
});

it('Layout A: LOG MEAL opens the MEAL sheet (his likely saved meals, Tell Delta, search) and writes nothing by itself', async () => {
  await startDay(); const screen = await render(<App />);
  await todaySettled();
  const before = await db.events.toArray();
  await screen.getByRole('button', { name: 'LOG MEAL', exact: true }).click();
  await expect.element(screen.getByRole('dialog', { name: 'MEAL', exact: true })).toBeVisible();
  expect(await db.events.toArray()).toEqual(before);
});

it("his day rule: at 02:10 TODAY still names the work night that started at 16:30, not the calendar date", async () => {
  const day = await startDay(); await setWorkContext(day.id, "WORK", "MANUAL");
  vi.setSystemTime(new Date(2026, 9, 13, 2, 10));
  await render(<App />);
  await expect.poll(() => document.querySelector("[data-today-date]")?.textContent).toBe("/// WORK NIGHT MON, OCT 12");
});

it('T5 (polish audit): on shift overnight the all-clear card hides, and short-sleep System Status still shows', async () => {
  const { submitCheckIn, logSleep, setWorkContext } = await import('../../src/application/commands');
  vi.setSystemTime(new Date(2026, 9, 13, 17)); const day = await startDay(); await setWorkContext(day.id, 'WORK', 'MANUAL');
  vi.setSystemTime(new Date(2026, 9, 14, 3)); await logSleep(day.id, 180, 'PRIMARY');
  await submitCheckIn(day.id, { energy: 4, stress: 1, mood: 4, soreness: 0, alcoholUrge: 0 });
  const screen = await render(<App />);
  await expect.element(screen.getByRole('button', { name: /STATUS · RED · 3h sleep/ })).toBeVisible();
  await expect.poll(() => document.querySelector('.today-briefing-entry') !== null).toBe(true);
  // The card is hidden for being an all-clear on shift, not for a missing or different recommendation.
  expect((await db.recommendations.toArray()).at(-1)?.kind).toBe('NO_ACTION_REQUIRED');
  expect(document.querySelector('.next-action-card.all-clear')).toBeNull();
  expect(document.body.textContent).not.toContain('GOT IT');
});

it('keeps short-sleep System Status separate from all-clear Engine guidance off shift', async () => {
  const { submitCheckIn, logSleep, setWorkContext } = await import('../../src/application/commands');
  vi.setSystemTime(new Date(2026, 9, 13, 17)); const day = await startDay(); await setWorkContext(day.id, 'WORK', 'MANUAL');
  // T5 (polish audit): off shift (13:00, after the 06:00 end and its tail), where the all-clear card still shows.
  vi.setSystemTime(new Date(2026, 9, 14, 13)); await logSleep(day.id, 180, 'PRIMARY');
  await submitCheckIn(day.id, { energy: 4, stress: 1, mood: 4, soreness: 0, alcoholUrge: 0 });
  const screen = await render(<App />);
  await expect.element(screen.getByRole('button', { name: 'GOT IT', exact: true })).toBeVisible();
  const status = screen.getByRole('button', { name: /STATUS · RED · 3h sleep/ }); await expect.element(status).toBeVisible();
  const before = await db.events.toArray(); await status.click();
  await expect.element(screen.getByRole('heading', { name: 'YOU // SYSTEMS', exact: true })).toBeVisible();
  expect(await db.events.toArray()).toEqual(before);
});

it('preserves the late-recovery main-sleep prompt and opens the existing sleep sheet', async () => {
  const { setWorkContext, markWorkEnded } = await import('../../src/application/commands');
  vi.setSystemTime(new Date(2026, 9, 13, 17)); const day = await startDay(); await setWorkContext(day.id, 'WORK', 'MANUAL');
  vi.setSystemTime(new Date(2026, 9, 14, 13, 30)); await markWorkEnded(day.id);
  const screen = await render(<App />); await screen.getByRole('button', { name: 'LOG MAIN SLEEP', exact: true }).click();
  await expect.element(screen.getByRole('dialog', { name: 'SLEEP', exact: true })).toBeVisible();
  expect(await db.events.where('type').equals('SLEEP_LOGGED').count()).toBe(0);
  await expect.element(screen.getByRole('button', { name: 'TODAY', exact: true })).toHaveAttribute('aria-current', 'page');
});

it('keeps reduced-motion logging and check-in free of entry animations at phone width', async () => {
  await cdp().send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await page.viewport(320, 844); await startDay(); const screen = await render(<App />);
  await screen.getByRole('button', { name: 'CHECK IN', exact: true }).click();
  await screen.getByRole('dialog').getByRole('group', { name: 'Energy', exact: true }).getByRole('button', { name: '3', exact: true }).click();
  expect(document.getAnimations().filter((a) => a.playState === 'running')).toHaveLength(0);
  await screen.getByRole('dialog').getByRole('button', { name: 'CLOSE', exact: true }).click();
  await screen.getByRole('button', { name: 'Open LOG', exact: true }).click();
  await screen.getByRole('dialog', { name: 'LOG', exact: true }).getByRole('button', { name: 'WATER', exact: true }).click();
  await expect.element(screen.getByRole('dialog', { name: 'WATER', exact: true })).toBeVisible();
  expect(document.getAnimations().filter((a) => a.playState === 'running')).toHaveLength(0);
});

for (const width of [320, 360, 390, 412]) it(`contains the fresh-install scene and keeps actions visible at ${width}`, async () => {
  await page.viewport(width, 844); const screen = await render(<App />);
  await expect.element(screen.getByRole("heading", { name: "Mode not set", exact: true })).toBeVisible();
  const hero = document.querySelector(".mode-empty")!.getBoundingClientRect();
  const skyline = document.querySelector(".mode-empty .cc-skyline")!.getBoundingClientRect();
  expect(getComputedStyle(screen.getByRole("button", { name: "START DAY", exact: true }).element()).backgroundColor).toBe("rgb(208, 20, 27)");
  expect(skyline.top).toBeGreaterThanOrEqual(hero.top); expect(skyline.bottom).toBeLessThanOrEqual(hero.bottom);
  // OWNER-GO-001: LOG is the middle of the bottom bar. Preserve reachability and no-write checks.
  const log = screen.getByRole("button", { name: "Open LOG", exact: true });
  const bounds = log.element().getBoundingClientRect();
  expect(bounds.top).toBeGreaterThanOrEqual(0);
  expect(document.querySelector(".shell-nav")!.contains(log.element())).toBe(true);
  expect(bounds.height).toBeGreaterThanOrEqual(44);
  expect(log.element().contains(document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2))).toBe(true);
  await log.click();
  await expect.element(screen.getByRole("dialog", { name: "LOG", exact: true })).toBeVisible();
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  expect(await db.beyondDays.count()).toBe(0);
});
