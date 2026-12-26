import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { App } from "../../src/app/App";
import { startDay } from "../../src/application/commands";
import { saveEatingWindowSettings } from "../../src/application/eatingWindow";
import { createSavedMeal } from "../../src/application/nutritionCommands";
import { startBlock } from "../../src/application/trainingBlock";
import { seedRotation } from "./helpers/rotation";
import { db } from "../../src/persistence/db";
import { exportNativeBackup, applyRestore } from "../../src/persistence/backup";

/**
 * SCRATCH HARNESS, NOT FOR MERGE: Dec 26 regression sweep after the Dec 24-25 merges (from F1's Dec 25 sweep). Walks the "One night in BEYOND" demo script
 * at 360 px on synthetic data (seedRotation), Tue Oct 27 2026 16:30 to Wed Oct 28 08:00, a work night. Every step
 * logs what it saw and a screenshot; nothing here asserts, so one broken step doesn't hide the rest.
 */
type Screen = Awaited<ReturnType<typeof render>>;
const t = (day: number, h: number, m = 0) => new Date(2026, 9, day, h, m);
const settle = async (ms = 600) => { await new Promise((r) => setTimeout(r, ms)); };
const norm = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

async function shot(name: string) {
  await settle(300);
  const overflow = document.documentElement.scrollWidth > window.innerWidth;
  const b64 = await page.screenshot({ save: false });
  console.log(`SWEEP-SHOT ${name} ${b64}`);
  if (overflow) console.log(`SWEEP-NOTE ${name} | overflows sideways (${document.documentElement.scrollWidth}px)`);
  const clippedEls = [...document.querySelectorAll<HTMLElement>("button, .chip, [role=tab], label, h1, h2, h3")].filter((el) => el.getClientRects().length > 0 && getComputedStyle(el).overflow !== "visible" ? el.scrollWidth > el.clientWidth + 1 : el.getClientRects().length > 0 && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0);
  if (clippedEls.length) console.log(`SWEEP-CLIP ${name} | ${clippedEls.slice(0, 12).map((el) => `${el.tagName.toLowerCase()}:${norm(el.getAttribute("aria-label") ?? el.textContent).slice(0, 40)} (${el.scrollWidth}>${el.clientWidth})`).join(" ; ")}`);
}
async function tall(name: string) { await page.viewport(360, 2200); await settle(500); await shot(name); await page.viewport(360, 800); await settle(300); }
const note = (step: string, msg: string) => console.log(`SWEEP-NOTE ${step} | ${msg}`);
async function step(name: string, fn: () => Promise<void>) {
  try { await fn(); console.log(`SWEEP-STEP ${name} | ran`); } catch (e) { console.log(`SWEEP-STEP ${name} | FAILED: ${norm(String((e as Error)?.message ?? e)).slice(0, 300)}`); try { await shot(`${name}-failed`); } catch { /* ignore */ } }
}
const has = (screen: Screen, role: Parameters<Screen["getByRole"]>[0], name: string | RegExp) => screen.getByRole(role, { name }).elements().length > 0;
async function tab(screen: Screen, name: string) { await screen.getByRole("navigation").getByRole("button", { name, exact: true }).click({ timeout: 8000 } as never); await settle(); }
async function openApp(at: Date): Promise<Screen> { await cleanup(); vi.setSystemTime(at); const s = await render(<App />); await settle(1200); return s; }

const origErr = console.error;
console.error = (...a: unknown[]) => { console.log(`SWEEP-ERR ${norm(a.map((x) => (x instanceof Error ? x.stack ?? x.message : String(x))).join(" ")).slice(0, 400)}`); origErr(...a); };
window.addEventListener("error", (e) => console.log(`SWEEP-ERR window ${norm(e.message)}`));
window.addEventListener("unhandledrejection", (e) => console.log(`SWEEP-ERR rejection ${norm(String((e as PromiseRejectionEvent).reason?.stack ?? (e as PromiseRejectionEvent).reason))}`.slice(0, 400)));
const crashed = () => /Something went wrong|crashed|ErrorBoundary/i.test(document.body.textContent ?? "");
beforeAll(async () => {
  await seedRotation();
  await page.viewport(360, 800);
  vi.setSystemTime(t(18, 12));
  await startBlock({ weeks: 4, focus: ["Chest"] }, t(18, 12));
  vi.setSystemTime(t(27, 15));
  await saveEatingWindowSettings({ enabled: true, eatingHours: 10, opensAt: { WORK: "14:00", RECOVERY: "14:00", OFF: "10:00" }, safetyCheckedAt: t(27, 15).toISOString() });
  await createSavedMeal({ name: "Chicken rice bowl", calories: 650, proteinG: 45, carbsG: 70, fatG: 18 });
}, 240_000);
afterEach(async () => { await cleanup(); });

it("walks the demo script", async () => {
  let s: Screen;

  // M1 16:30: TODAY, no taps.
  vi.setSystemTime(t(27, 16, 30));
  await startDay();
  s = await openApp(t(27, 16, 31));
  await step("m1-today-no-taps", async () => {
    await shot("01-m1-today-1630");
    await tall("01b-m1-today-tall");
    note("M1", `kind-of-day question: ${/what kind of day/i.test(document.body.textContent ?? "")}`);
    note("M1", `What's next tonight list: ${document.querySelector("[aria-label=\"What's next tonight\"]") ? norm(document.querySelector("[aria-label=\"What's next tonight\"]")?.textContent).slice(0, 200) : "absent"}`);
    note("M1", `first screen text: ${norm(document.querySelector("main")?.textContent).slice(0, 400)}`);
  });

  await step("1600-weigh-in", async () => {
    await s.getByRole("button", { name: "Open LOG", exact: true }).click();
    const log = s.getByRole("dialog", { name: "LOG", exact: true });
    await expect.element(log).toBeVisible();
    note("weigh-in", `LOG sheet buttons: ${log.getByRole("button").elements().map((b) => norm(b.textContent)).join(" / ")}`);
    await shot("02-log-sheet");
    const bw = log.getByRole("button", { name: /BODYWEIGHT|WEIGHT/i });
    if (!bw.elements().length) { note("weigh-in", "no BODYWEIGHT in LOG"); return; }
    await bw.first().click(); await settle();
    await shot("03-bodyweight-sheet");
    const input = document.querySelector("dialog[open] input") as HTMLInputElement | null;
    note("weigh-in", `bodyweight sheet: ${norm(document.querySelector("dialog[open]")?.textContent).slice(0, 250)}`);
    if (input) { await s.getByRole("dialog").getByRole("textbox").first().fill("182.4").catch(async () => { await s.getByRole("spinbutton").first().fill("182.4"); }); }
    const save = s.getByRole("button", { name: /^LOG BODYWEIGHT/ });
    if (save.elements().length) { await save.first().click(); await settle(); }
    await shot("04-after-weigh-in");
    const closeSheet = s.getByRole("button", { name: "CLOSE", exact: true });
    if (closeSheet.elements().length) { await closeSheet.first().click(); await settle(); }
    await tab(s, "YOU");
    await tall("04b-you-after-weigh-in");
    note("weigh-in", `YOU shows 182.4: ${/182\.4/.test(document.body.textContent ?? "")}`);
  });

  await step("1635-check-in", async () => {
    s = await openApp(t(27, 16, 35));
    const btn = s.getByRole("button", { name: /CHECK IN/ });
    note("check-in", `CHECK IN buttons on TODAY: ${btn.elements().length}; texts: ${btn.elements().map((b) => norm(b.textContent)).join(" / ")}`);
    note("check-in", `check-in asked on TODAY sections: ${Array.from(document.querySelectorAll("section")).filter((x) => /check.?in/i.test(x.getAttribute("aria-label") ?? x.textContent?.slice(0, 80) ?? "")).map((x) => x.getAttribute("aria-label") ?? "unnamed").join(", ")}`);
    if (btn.elements().length) {
      await btn.first().click(); await settle(); await shot("05-check-in-open");
      const same = s.getByRole("button", { name: "SAME AS LAST" });
      if (same.elements().length) { await same.first().click(); await settle(); }
      await tall("05b-today-after-check-in");
      note("check-in", `after: CHECK IN buttons left ${s.getByRole("button", { name: /CHECK IN/ }).elements().length}; QUICK CHECK-IN buttons ${s.getByRole("button", { name: /QUICK CHECK-IN/ }).elements().length}`);
    }
  });

  // M2 17:00 dinner.
  await step("1700-m2-log-dinner", async () => {
    s = await openApp(t(27, 17, 0));
    await tab(s, "FUEL");
    await shot("06-fuel-1700");
    note("M2", `FUEL text: ${norm(document.querySelector("main")?.textContent).slice(0, 400)}`);
    const log = s.getByRole("button", { name: /^Log Chicken rice bowl|^Log$/ });
    note("M2", `Log buttons: ${log.elements().map((b) => (b.getAttribute("aria-label") ?? norm(b.textContent))).join(" / ")}`);
    if (!log.elements().length) return;
    await log.first().click(); await settle();
    await tall("07-fuel-after-log-tall");
    note("M2", `after log: ${norm(document.querySelector("main")?.textContent).slice(0, 300)}`);
    const again = s.getByRole("button", { name: /^Log Chicken rice bowl|^Log$/ });
    note("M2", `Log buttons after first log: ${again.elements().map((b) => (b.getAttribute("aria-label") ?? norm(b.textContent))).join(" / ")}`);
    if (again.elements().length) { await again.first().click(); await settle(); await tall("08-fuel-log-twice"); note("M2", `second log: ${norm(document.querySelector("dialog[open]")?.textContent ?? document.querySelector("[role=alertdialog]")?.textContent ?? "no ask shown").slice(0, 200)}`); }
    const cancel = s.getByRole("button", { name: /CANCEL|KEEP ONE|NOT NOW/ });
    if (cancel.elements().length) await cancel.first().click();
  });

  await step("1702-m2-fix-dinner", async () => {
    s = await openApp(t(27, 17, 2));
    await tab(s, "FUEL");
    const meal = s.getByRole("button", { name: /Chicken rice bowl/ });
    note("fix", `meal buttons: ${meal.elements().map((b) => b.getAttribute("aria-label") ?? norm(b.textContent)).join(" / ")}`);
    if (!meal.elements().length) return;
    await meal.first().click(); await settle();
    await shot("09-meal-tapped");
    note("fix", `sheet: ${norm(document.querySelector("dialog[open]")?.textContent).slice(0, 300)}`);
  });

  await step("1800-on-shift", async () => {
    s = await openApp(t(27, 18, 5));
    await shot("10-today-1805");
    const text = norm(document.querySelector("main")?.textContent);
    note("1800", `ON SHIFT: ${/ON SHIFT/.test(text)}; Shift ends 06:00: ${/Shift ends 06:00/.test(text)}`);
  });

  await step("on-shift-delta-and-water", async () => {
    s = await openApp(t(27, 22, 0));
    await tab(s, "FUEL");
    await tall("11-fuel-2200-tall");
    note("delta", `Tell Delta button on FUEL: ${has(s, "button", /Tell Delta/i)}; Delta-ish buttons: ${s.getByRole("button", { name: /Delta/i }).elements().map((b) => b.getAttribute("aria-label") ?? norm(b.textContent)).join(" / ")}`);
    const water = s.getByRole("button", { name: /water/i });
    note("water", `water buttons: ${water.elements().map((b) => b.getAttribute("aria-label") ?? norm(b.textContent)).join(" / ")}`);
  });

  await step("m3-start-fast", async () => {
    s = await openApp(t(28, 0, 10));
    const fast = s.getByRole("button", { name: /START FAST/ });
    note("M3", `START FAST on TODAY: ${fast.elements().length}`);
    await tall("12-today-0010-tall");
    if (fast.elements().length) { await fast.first().click(); await settle(); await tall("13-after-start-fast-tall"); note("M3", `after: ${norm(document.querySelector("[aria-label*='ating window'], .eating-window")?.textContent).slice(0, 200)}`); }
  });

  await step("0600-shift-ends", async () => {
    s = await openApp(t(28, 6, 2));
    await tall("14-today-0602-tall");
    const ended = s.getByRole("button", { name: /WORK ENDED/ });
    note("0600", `WORK ENDED buttons: ${ended.elements().length}`);
    if (ended.elements().length) { await ended.first().click(); await settle(); await shot("15-after-work-ended"); note("0600", `after: ${norm(document.querySelector("main")?.textContent).slice(0, 250)}`); }
  });

  await step("0615-m4-workout", async () => {
    s = await openApp(t(28, 6, 15));
    await tab(s, "TRAIN");
    await shot("16-train-0615");
    const start = s.getByRole("button", { name: /^START/ });
    note("M4", `START buttons: ${start.elements().map((b) => b.getAttribute("aria-label") ?? norm(b.textContent)).join(" / ")}`);
    if (!start.elements().length) return;
    await start.first().click(); await settle(1000);
    await shot("17-train-live");
    for (let n = 1; n <= 3; n++) {
      const w = s.getByRole("spinbutton", { name: `Set ${n} weight in pounds` });
      const r = s.getByRole("spinbutton", { name: `Set ${n} repetitions` });
      if (!w.elements().length || !r.elements().length) { note("M4", `set ${n} inputs not found`); break; }
      await w.first().fill("100"); await r.first().fill("10");
      await s.getByRole("button", { name: "DONE SET", exact: true }).first().click(); await settle(700);
      if (n === 1) await shot("18-rest-after-set-1");
      const skip = s.getByRole("button", { name: /SKIP/ });
      if (skip.elements().length) await skip.first().click();
      await settle(300);
    }
    await shot("18b-after-three-sets");
    const peek = s.getByRole("button", { name: /Exercises and finish$/ });
    note("M4", `exercise list peek: ${peek.elements().length}; LOCK SCREEN legend on live screen: ${/LOCK SCREEN/.test(document.body.textContent ?? "")}`);
    if (!peek.elements().length) return;
    await peek.first().click(); await settle(700);
    await tall("19-exercise-list-and-finish");
    const finish = s.getByRole("button", { name: "COMPLETE", exact: true });
    note("M4", `COMPLETE buttons: ${finish.elements().length}`);
    if (!finish.elements().length) return;
    const el = finish.first().element() as HTMLElement;
    el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerId: 1, isPrimary: true }));
    await settle(1300);
    el.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, button: 0, pointerId: 1, isPrimary: true }));
    await settle(1500);
    await tall("20-end-card-tall");
    note("M4", `Next up B: ${/Next up: Workout B/.test(document.body.textContent ?? "")}; end text: ${norm(document.querySelector("[role=dialog], main")?.textContent).slice(0, 300)}`);
    const close = s.getByRole("button", { name: /^(DONE|CLOSE|BACK TO TRAIN)$/ });
    if (close.elements().length) { await close.first().click(); await settle(); }
  });

  await step("0715-shift-down", async () => {
    s = await openApp(t(28, 7, 15));
    await tall("21-today-0715-tall");
    const sd = s.getByRole("button", { name: /START SHIFT DOWN/ });
    note("0715", `START SHIFT DOWN: ${sd.elements().length}`);
    if (sd.elements().length) {
      await sd.first().click(); await settle();
      await shot("22-shift-down-open");
      const done = s.getByRole("button", { name: /COMPLETE SHIFT DOWN/ });
      if (done.elements().length) { await done.first().click(); await settle(); }
      await tall("23-after-shift-down-tall");
      note("0715", `Log the night line: ${norm(Array.from(document.querySelectorAll("button, a")).find((b) => /Log the night/.test(b.textContent ?? ""))?.textContent) || "absent"}`);
    }
  });

  await step("0720-log-the-night", async () => {
    const line = s.getByRole("button", { name: /Log the night/ });
    if (!line.elements().length) { note("0720", "no Log the night button"); return; }
    await line.first().click(); await settle();
    await shot("24-log-the-night");
    note("0720", `sheet: ${norm(document.querySelector("dialog[open]")?.textContent ?? document.querySelector("main")?.textContent).slice(0, 300)}`);
  });

  await step("m5-block-review", async () => {
    s = await openApp(t(28, 7, 40));
    await tab(s, "TRAIN");
    const prog = s.getByRole("button", { name: /Progress/ });
    if (prog.elements().length) { await prog.first().click(); await settle(); }
    await tall("25-train-progress-tall");
    note("M5", `block line: ${norm(Array.from(document.querySelectorAll("h1,h2,h3,h4")).map((h) => h.textContent).filter((x) => /Block/.test(x ?? "")).join(" | "))}; REVIEW THE BLOCK: ${has(s, "button", /REVIEW THE BLOCK/)}`);
  });
await step("tour-tabs-and-views", async () => {
    s = await openApp(t(28, 9, 0));
    for (const name of ["TODAY", "FUEL", "TRAIN", "YOU"]) {
      await tab(s, name).catch((e) => note("tour", `tab ${name}: ${String(e).slice(0, 120)}`));
      await settle(800);
      note("tour", `${name}: crashed=${crashed()} text=${norm(document.querySelector("main")?.textContent).slice(0, 160)}`);
      await tall(`30-tour-${name}`);
    }
    const youRows = () => [...document.querySelectorAll<HTMLButtonElement>('nav[aria-label="YOU shortcuts"] button')].filter((b) => b.getClientRects().length > 0);
    const names = youRows().map((b) => norm(b.textContent));
    note("tour", `YOU rows: ${names.join(" / ")}`);
    for (const n of names) {
      s = await openApp(t(28, 9, 5));
      await tab(s, "YOU"); await settle(800);
      const b = youRows().find((x) => norm(x.textContent) === n);
      if (!b) { note("tour", `YOU row ${n} not found on reopen`); continue; }
      b.click(); await settle(1200);
      note("tour", `YOU/${n}: crashed=${crashed()} overflow=${document.documentElement.scrollWidth > window.innerWidth} text=${norm(document.querySelector("main")?.textContent).slice(0, 200)}`);
      await tall(`31-you-${n.replace(/[^A-Za-z0-9]+/g, "-")}`);
    }
    s = await openApp(t(28, 9, 10));
    await tab(s, "TRAIN"); await settle(800);
    const trainBtns = [...document.querySelectorAll<HTMLButtonElement>("main button")].filter((b) => b.getClientRects().length > 0).map((b) => b.getAttribute("aria-label") ?? norm(b.textContent));
    note("tour", `TRAIN buttons: ${trainBtns.join(" / ").slice(0, 600)}`);
  });

  await step("log-sheets-tour", async () => {
    for (const opt of ["WATER", "MEAL", "PROTEIN", "SLEEP", "BODYWEIGHT", "NOTE", "URGE", "CHECKS"]) {
      s = await openApp(t(28, 9, 30));
      const open = s.getByRole("button", { name: "Open LOG", exact: true });
      if (!open.elements().length) { note("log-tour", "no Open LOG"); return; }
      await open.click(); await settle();
      const b = s.getByRole("dialog", { name: "LOG", exact: true }).getByRole("button", { name: opt, exact: true });
      if (!b.elements().length) { note("log-tour", `${opt} missing`); continue; }
      await b.click(); await settle(900);
      note("log-tour", `${opt}: crashed=${crashed()} dialog=${norm(document.querySelector("dialog[open]")?.getAttribute("aria-label"))}`);
      await tall(`40-log-${opt}`);
    }
  });
  await step("backup-round-trip", async () => {
    await cleanup();
    const before: Record<string, number> = {};
    for (const tb of db.tables) before[tb.name] = await tb.count();
    const blob = await exportNativeBackup(false, { inner: "include" });
    const text = await blob.text();
    note("backup", `export bytes=${text.length}; tables with rows: ${Object.entries(before).filter(([, c]) => c > 0).map(([k, c]) => `${k}:${c}`).join(", ")}`);
    await applyRestore(new File([text], "b.json", { type: "application/json" }));
    const diffs: string[] = [];
    for (const tb of db.tables) { const c = await tb.count(); if (c !== before[tb.name]) diffs.push(`${tb.name} ${before[tb.name]}->${c}`); }
    note("backup", `after full restore diffs: ${diffs.join(", ") || "none"}`);
    const plain = await (await exportNativeBackup(false, { inner: "leave-out" })).text();
    await applyRestore(new File([plain], "p.json", { type: "application/json" }));
    const diffs2: string[] = [];
    for (const tb of db.tables) { const c = await tb.count(); if (c !== before[tb.name]) diffs2.push(`${tb.name} ${before[tb.name]}->${c}`); }
    note("backup", `after plain restore diffs: ${diffs2.join(", ") || "none"}`);
    s = await openApp(t(28, 9, 20));
    note("backup", `app after restore crashed=${crashed()} text=${norm(document.querySelector("main")?.textContent).slice(0, 160)}`);
  });
}, 900_000);
