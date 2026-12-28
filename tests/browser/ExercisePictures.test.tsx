/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, expect, it } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { db } from "../../src/persistence/db";
import { setExercisePhoto } from "../../src/application/exercisePhotoCommands";
import { ExerciseHowToSheet } from "../../src/ui/components/ExerciseHowToSheet";
import { ExercisePicker } from "../../src/ui/screens/train/RoutineEditor";
import { settleVisuals } from "./helpers/settleVisuals";
import "../../src/ui/styles/global.css";

/** TDP-4: the library's pictures in HOW TO and the pickers. VITE_WALKTHROUGH_SHOTS=<dir> saves the PR screenshots. */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const shot = async (name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/360-${name}.png` }); };
const section = () => document.querySelector<HTMLElement>("[data-exercise-pictures]")!;
const loaded = (img: HTMLImageElement) => img.complete && img.naturalWidth > 0;
const nothing = () => {};
async function check(root: Element) {
  await settleVisuals(root);
  for (const width of [320, 412, 360]) {
    await page.viewport(width, 800);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    for (const el of root.querySelectorAll("*")) expect(el.getBoundingClientRect().right, `${el.tagName} at ${width}`).toBeLessThanOrEqual(width + 0.5);
  }
  const r = await axe.run(root, { runOnly: ["wcag2a", "wcag2aa"] });
  expect(r.violations.map((v) => v.id)).toEqual([]);
}

beforeEach(async () => { await page.viewport(360, 800); await db.open(); localStorage.clear(); });
afterEach(async () => { await cleanup(); await Promise.all(db.tables.map((t) => t.clear())); });

it("HOW TO shows a picture above the words; a tap shows the other; his own photo goes first once he adds one", async () => {
  const screen = await render(<ExerciseHowToSheet exerciseId="leg-press" name="Leg Press" onClose={nothing} />);
  const first = screen.getByRole("img", { name: "Leg Press, picture 1 of 2" });
  await expect.element(first).toBeVisible();
  await expect.poll(() => [...section().querySelectorAll("img")].every(loaded)).toBe(true);
  await expect.element(screen.getByRole("heading", { name: "Your photo" })).toBeVisible();
  const photo = () => document.querySelector("[data-exercise-photo]")!;
  const before = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  expect(before(section(), photo())).toBe(true);
  expect(before(section(), screen.getByRole("heading", { name: "Setup" }).element())).toBe(true);
  await check(section());
  await shot("how-to");
  await screen.getByRole("button", { name: /Tap for the other/ }).click();
  await expect.element(screen.getByRole("img", { name: "Leg Press, picture 2 of 2" })).toBeVisible();
  await expect.element(first).not.toBeInTheDocument();
  await cleanup();

  const canvas = document.createElement("canvas"); canvas.width = 120; canvas.height = 80;
  canvas.getContext("2d")!.fillRect(0, 0, 120, 80);
  await setExercisePhoto("leg-press", await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), "image/jpeg")));
  const again = await render(<ExerciseHowToSheet exerciseId="leg-press" name="Leg Press" onClose={nothing} />);
  await expect.element(again.getByRole("img", { name: "Your photo of Leg Press" })).toBeVisible();
  expect(before(photo(), section())).toBe(true);
});

it("an open exercise shows its pictures with its steps, and one without pictures shows only the steps", async () => {
  const screen = await render(<ExerciseHowToSheet exerciseId="fedb-Air_Bike" name="Air Bike" onClose={nothing} />);
  await expect.element(screen.getByRole("img", { name: "Air Bike, picture 1 of 2" })).toBeVisible();
  await expect.element(screen.getByRole("heading", { name: "Steps" })).toBeVisible();
  await cleanup();
  const none = await render(<ExerciseHowToSheet exerciseId="fedb-Kettlebell_Halo" name="Kettlebell Halo" onClose={nothing} />);
  await expect.element(none.getByRole("heading", { name: "Steps" })).toBeVisible();
  expect(section()).toBeNull();
});

it("a picture that can't load says so beside the words, and comes back when he's online", async () => {
  const screen = await render(<ExerciseHowToSheet exerciseId="fedb-Air_Bike" name="Air Bike" onClose={nothing} />);
  await expect.poll(() => section()?.querySelectorAll("img").length).toBe(2);
  for (const img of section().querySelectorAll("img")) img.dispatchEvent(new Event("error"));
  await expect.element(screen.getByText("Picture loads when online.")).toBeVisible();
  await expect.element(screen.getByRole("heading", { name: "Steps" })).toBeVisible();
  await check(section());
  await shot("offline");
  window.dispatchEvent(new Event("online"));
  await expect.element(screen.getByRole("img", { name: "Air Bike, picture 1 of 2" })).toBeVisible();
});

it("ADD EXERCISE rows carry a small picture that adds nothing to their names, and a row that can't load one drops it", async () => {
  const screen = await render(<ExercisePicker title="Add an exercise" taken={new Set()} onPick={nothing} onCancel={nothing} />);
  await screen.getByRole("searchbox", { name: "Search" }).fill("curl");
  const row = screen.getByRole("button", { name: /^Hammer Curl(?!s)/ });
  await expect.element(row).toBeVisible();
  const thumb = () => row.element().querySelector<HTMLImageElement>("[data-exercise-thumb]");
  await expect.poll(() => { const t = thumb(); return !!t && loaded(t); }).toBe(true);
  expect(thumb()!.alt).toBe("");
  await check(document.querySelector("[data-routine-picker]")!);
  await shot("add-exercise");
  thumb()!.dispatchEvent(new Event("error"));
  await expect.poll(() => thumb()).toBeNull();
  await expect.element(row).toBeVisible();
});
