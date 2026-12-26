import { afterEach, beforeEach, it } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { startDay, submitCheckIn } from "../../src/application/commands";
import { TrainScreen } from "../../src/ui/screens/train/TrainScreen";
import { closeSheet, openExerciseList, openExerciseSheet, openTrainRow } from "./helpers/trainLayout";
import "../../src/ui/styles/global.css";

/** TEMPORARY: a measuring pass for TRAIN's one-handed audit (prints what's under 44 px, unlabelled or clipped). */
beforeEach(async () => { localStorage.clear(); await page.viewport(360, 800); });
afterEach(async () => { await cleanup(); localStorage.clear(); });

const label = (el: Element) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}.${[...el.classList].join(".")} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}"`;
async function measure(state: string, root: ParentNode = document) {
  const small: string[] = [], clipped: string[] = [];
  for (const el of root.querySelectorAll<HTMLElement>("button, a[href], input, select, summary, [role=button], [role=radio], [role=checkbox]")) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || getComputedStyle(el).visibility === "hidden") continue;
    if (el.matches("input[type=radio], input[type=checkbox]") && el.closest("label")) {
      const lr = el.closest("label")!.getBoundingClientRect();
      if (lr.height < 44) small.push(`${label(el)} label ${Math.round(lr.width)}x${Math.round(lr.height)}`);
      continue;
    }
    if (r.height < 44 || r.width < 44) small.push(`${label(el)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    if (r.right > window.innerWidth + 0.5 || el.scrollWidth > el.clientWidth + 1) clipped.push(`${label(el)} right=${Math.round(r.right)} sw=${el.scrollWidth} cw=${el.clientWidth}`);
  }
  const result = await axe.run(root === document ? document.body : (root as Element), { runOnly: ["wcag2a", "wcag2aa"] });
  console.log(`AUDIT ${state} ${JSON.stringify({ small, clipped, axe: result.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(" ")).join(", ")}`) })}`);
}

async function run(fontPct: number) {
  document.documentElement.style.fontSize = fontPct === 100 ? "" : `${fontPct}%`;
  const tag = `font${fontPct}`;
  const day = await startDay();
  await submitCheckIn(day.id, { energy: 4, stress: 2, mood: 4, soreness: 1, alcoholUrge: 0 });
  const screen = await render(<TrainScreen />);
  await new Promise((r) => setTimeout(r, 400));
  await measure(`${tag} home`);
  await screen.getByRole("button", { name: "START WORKOUT" }).click();
  await new Promise((r) => setTimeout(r, 400));
  await measure(`${tag} live`);
  const sheet = await openExerciseSheet(screen, "Machine Chest Press");
  await measure(`${tag} exercise-sheet`, sheet.element());
  await screen.getByRole("button", { name: "Swap Machine Chest Press" }).click();
  await new Promise((r) => setTimeout(r, 300));
  await measure(`${tag} swap`, document.querySelector("[data-swap-sheet]") ?? document);
  await closeSheet(screen);
  const list = await openExerciseList(screen);
  await measure(`${tag} exercise-list`, list.element());
  await closeSheet(screen);
  document.documentElement.style.fontSize = "";
}

it("measures TRAIN at 360 px, normal font", async () => { await run(100); });
it("measures TRAIN at 360 px, large font (130%)", async () => { await run(130); });
it("measures TRAIN's views list and history", async () => {
  await startDay();
  const screen = await render(<TrainScreen />);
  await openTrainRow(screen, "History");
  await new Promise((r) => setTimeout(r, 400));
  await measure("history");
  void screen;
});
