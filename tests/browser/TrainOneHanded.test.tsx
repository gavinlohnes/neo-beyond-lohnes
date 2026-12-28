import { afterEach, beforeEach, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import { closeSheet, openExerciseList, openExerciseSheet, openTrainRow } from "./helpers/trainLayout";
import "../../src/ui/styles/global.css";

/**
 * TRAIN one-handed pass (2026-12-26): mid-set, every control is a 44 px target, nothing runs off a 360 px screen, keyboard
 * focus always shows a ring, and axe is clean, at the normal text size and at an emulated large system font (Android
 * scales every text size, so the test scales each element's computed size). Synthetic data only.
 */
beforeEach(async () => { localStorage.clear(); await page.viewport(360, 800); });
afterEach(async () => { await cleanup(); localStorage.clear(); });

const label = (el: Element) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}.${[...el.classList].join(".")} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}"`;
async function measure(state: string, root: ParentNode = document) {
  const small: string[] = [], clipped: string[] = [];
  let measured = 0;
  for (const el of root.querySelectorAll<HTMLElement>("button, a[href], input, select, summary, [role=button], [role=radio], [role=checkbox]")) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || getComputedStyle(el).visibility === "hidden") continue;
    measured++;
    if (el.matches("input[type=radio], input[type=checkbox]") && el.closest("label")) {
      const lr = el.closest("label")!.getBoundingClientRect();
      if (lr.height < 44) small.push(`${label(el)} label ${Math.round(lr.width)}x${Math.round(lr.height)}`);
      continue;
    }
    if (r.height < 44 || r.width < 44) small.push(`${label(el)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    if (r.right > window.innerWidth + 0.5 || el.scrollWidth > el.clientWidth + 1) clipped.push(`${label(el)} right=${Math.round(r.right)} sw=${el.scrollWidth} cw=${el.clientWidth}`);
  }
  // Keyboard focus: tab through, and note any focused control with no visible ring (outline or box-shadow).
  // A form field's focus mark can be a border change (skin.css), so compare each control's border to its unfocused one.
  const resting = new Map([...document.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea, summary")]
    .map((el) => { const cs = getComputedStyle(el); return [el, { border: cs.borderColor, shadow: cs.boxShadow }] as const; }));
  const noRing: string[] = [];
  document.body.focus();
  for (let i = 0; i < 25; i++) {
    await userEvent.tab();
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) break;
    const cs = getComputedStyle(el);
    const before = resting.get(el);
    const ring = (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0)
      || (cs.boxShadow !== "none" && cs.boxShadow !== before?.shadow)
      || (before !== undefined && cs.borderColor !== before.border);
    if (!ring) noRing.push(label(el));
  }
  const result = await axe.run(root === document ? document.body : (root as Element), { runOnly: ["wcag2a", "wcag2aa"] });
  expect(measured, `${state}: controls found`).toBeGreaterThan(2);
  expect({ state, noRing: [...new Set(noRing)], small, clipped, axe: result.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(" ")).join(", ")}`) })
    .toEqual({ state, noRing: [], small: [], clipped: [], axe: [] });
}

/** Android's large system font scales every text size, so emulate it by scaling each element's computed size. */
function scaleText(factor: number) {
  if (factor === 1) return;
  // Only elements not scaled yet: a sheet opened later gets scaled once, and nothing is scaled twice.
  const els = [...document.body.querySelectorAll<HTMLElement>("*")].filter((el) => el.dataset.textScaled === undefined);
  const sizes = els.map((el) => parseFloat(getComputedStyle(el).fontSize));
  els.forEach((el, i) => {
    // A new element that only inherits a scaled parent's size is already at the large size.
    const parent = el.parentElement;
    const inherits = parent?.dataset.textScaled !== undefined && Math.abs(parseFloat(getComputedStyle(parent).fontSize) - sizes[i]!) < 0.01;
    if (!inherits) el.style.fontSize = `${sizes[i]! * factor}px`;
    el.dataset.textScaled = "";
  });
}
async function run(fontPct: number) {
  const factor = fontPct / 100;
  const tag = `font${fontPct}`;
  const day = await startDay();
  await submitCheckIn(day.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  const screen = await render(<TrainScreen />);
  // R10: a fixed 400 ms was not always enough for TRAIN to load on a busy CI runner (master, 2026-12-26: "controls
  // found: expected 0"). Wait for the screen itself, then let it settle as before.
  await expect.element(screen.getByRole("button", { name: "START WORKOUT" })).toBeVisible();
  await new Promise((r) => setTimeout(r, 400));
  scaleText(factor);
  await measure(`${tag} home`);
  await screen.getByRole("button", { name: "START WORKOUT" }).click();
  await expect.element(screen.getByRole("button", { name: "More for Machine Chest Press" })).toBeVisible();
  await new Promise((r) => setTimeout(r, 400));
  scaleText(factor);
  await measure(`${tag} live`);
  const sheet = await openExerciseSheet(screen, "Machine Chest Press");
  scaleText(factor);
  await measure(`${tag} exercise-sheet`, sheet.element());
  // A thumb scrolls the button to mid-screen; Playwright's own scroll puts it at the edge, under the sticky header, which
  // at 160% is several lines tall (keyboard focus clears it through scroll-padding-top).
  const swap = screen.getByRole("button", { name: "Swap Machine Chest Press" });
  (swap.element() as HTMLElement).scrollIntoView({ block: "center" });
  await swap.click();
  await new Promise((r) => setTimeout(r, 300));
  scaleText(factor);
  await measure(`${tag} swap`, document.querySelector("[data-swap-sheet]") ?? document);
  await closeSheet(screen);
  const list = await openExerciseList(screen);
  scaleText(factor);
  await measure(`${tag} exercise-list`, list.element());
  await closeSheet(screen);
}

it("TRAIN at 360 px, normal text size", async () => { await run(100); }, 60_000);
it("TRAIN at 360 px, large system font (130%)", async () => { await run(130); }, 60_000);
it("TRAIN at 360 px, largest system font (160%)", async () => { await run(160); }, 60_000);
it("TRAIN's history list at 360 px", async () => {
  await startDay();
  const screen = await render(<TrainScreen />);
  await openTrainRow(screen, "History");
  await new Promise((r) => setTimeout(r, 400));
  await measure("history");
});
