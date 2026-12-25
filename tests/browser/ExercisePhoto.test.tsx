import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import axe from "axe-core";
import { exportDB } from "dexie-export-import";
import { db } from "../../src/persistence/db";
import { applyAnyRestore } from "../../src/persistence/restore";
import { removeExercisePhoto, setExercisePhoto, undoRemoveExercisePhoto } from "../../src/application/exercisePhotoCommands";
import { getExercisePhoto } from "../../src/application/exercisePhotoQueries";
import { ExerciseHowToSheet } from "../../src/ui/components/ExerciseHowToSheet";
import { PHOTO_MAX_EDGE_PX } from "../../src/domain/body/types";
import "../../src/ui/styles/global.css";

/** GRAYSON-EXERCISE-PHOTO-001: his own photo on an exercise, in HOW TO. Synthetic pictures only, never a photo of him. */
const SECRET = "GPS-00.0000N-00.0000W-SYNTHETIC";
const NOW = new Date(2026, 11, 25, 12);

beforeEach(async () => { await db.open(); });
afterEach(async () => { await cleanup(); await Promise.all(db.tables.map((t) => t.clear())); });

function canvasJpeg(width: number, height: number): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext("2d")!;
  const gradient = context.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, "#2a3a5a"); gradient.addColorStop(1, "#7ea2c9");
  context.fillStyle = gradient; context.fillRect(0, 0, width, height);
  context.fillStyle = "#e8e8e8"; context.fillRect(width * 0.35, height * 0.3, width * 0.3, height * 0.4);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b!), "image/jpeg", 0.92));
}
/** A camera-style JPEG carrying a synthetic EXIF secret right after the start-of-image marker. */
async function jpegWithExif(width: number, height: number): Promise<Blob> {
  const base = new Uint8Array(await (await canvasJpeg(width, height)).arrayBuffer());
  const body = [...new TextEncoder().encode("Exif"), 0, 0, 0x4d, 0x4d, 0x00, 0x2a, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0, ...new TextEncoder().encode(SECRET)];
  const length = body.length + 2;
  const segment = [0xff, 0xe1, (length >> 8) & 0xff, length & 0xff, ...body];
  const out = new Uint8Array(base.length + segment.length);
  out.set(base.subarray(0, 2)); out.set(segment, 2); out.set(base.subarray(2), 2 + segment.length);
  return new Blob([out], { type: "image/jpeg" });
}
const text = async (blob: Blob) => new TextDecoder("latin1").decode(new Uint8Array(await blob.arrayBuffer()));
const restore = (blob: Blob) => applyAnyRestore(new File([blob], "backup.json", { type: "application/json" }));

describe("commands", () => {
  it("stores the re-encoded picture under the library id, one per exercise, and refuses a non-image", async () => {
    const photo = await setExercisePhoto("leg-press", await jpegWithExif(3000, 2000), NOW);
    expect(photo.id).toBe("lib-leg-press");
    expect([photo.width, photo.height]).toEqual([PHOTO_MAX_EDGE_PX, Math.round(2000 * PHOTO_MAX_EDGE_PX / 3000)]);
    const stored = (await getExercisePhoto("lib-leg-press"))!;
    expect(stored.byteSize).toBe(stored.image.size);
    expect(await text(stored.image)).not.toContain(SECRET);
    await setExercisePhoto("lib-leg-press", await canvasJpeg(200, 300), NOW);
    expect(await db.exercisePhotos.count()).toBe(1);
    expect((await getExercisePhoto("leg-press"))!.width).toBe(200);
    await expect(setExercisePhoto("leg-press", new Blob(["hello"], { type: "text/plain" }))).rejects.toThrow("PHOTO_NOT_IMAGE");
    expect((await getExercisePhoto("leg-press"))!.width).toBe(200);
  });

  it("REMOVE hands the photo back for UNDO; UNDO doesn't overwrite a newer one", async () => {
    await setExercisePhoto("leg-press", await canvasJpeg(120, 80), NOW);
    const gone = (await removeExercisePhoto("leg-press"))!;
    expect(await getExercisePhoto("leg-press")).toBeNull();
    expect(await undoRemoveExercisePhoto(gone)).toBe(true);
    expect((await getExercisePhoto("leg-press"))!.width).toBe(120);
    const again = (await removeExercisePhoto("leg-press"))!;
    await setExercisePhoto("leg-press", await canvasJpeg(90, 90), NOW);
    expect(await undoRemoveExercisePhoto(again)).toBe(false);
    expect((await getExercisePhoto("leg-press"))!.width).toBe(90);
    expect(await removeExercisePhoto("lib-row")).toBeNull();
  });

  it("a backup carries the photo and restore brings back the same picture; a v32 backup restores with none", async () => {
    const photo = await setExercisePhoto("leg-press", await canvasJpeg(160, 120), NOW);
    const backup = await exportDB(db);
    await db.exercisePhotos.clear();
    await restore(backup);
    const back = (await getExercisePhoto("lib-leg-press"))!;
    expect(new Uint8Array(await back.image.arrayBuffer())).toEqual(new Uint8Array(await photo.image.arrayBuffer()));

    const json = JSON.parse(await (await exportDB(db)).text());
    json.data.databaseVersion = 32;
    json.data.tables = json.data.tables.filter((t: { name: string }) => t.name !== "exercisePhotos");
    json.data.data = json.data.data.filter((t: { tableName: string }) => t.tableName !== "exercisePhotos");
    await restore(new Blob([JSON.stringify(json)]));
    expect(await db.exercisePhotos.count()).toBe(0);
  });
});

it("HOW TO at 360 px: ADD PHOTO shows the picture, its date, REPLACE and REMOVE; REMOVE then UNDO brings it back", async () => {
  await page.viewport(360, 800);
  const screen = await render(<ExerciseHowToSheet exerciseId="leg-press" name="Leg Press" onClose={() => {}} />);
  const sheet = document.querySelector<HTMLElement>("[data-howto-sheet]")!;
  await expect.element(screen.getByRole("button", { name: "ADD PHOTO" })).toBeVisible();
  // The hidden file input sits above the guide; choose a synthetic picture the way the phone's picker would.
  const input = sheet.querySelector<HTMLInputElement>("[data-exercise-photo-input]")!;
  expect(input.accept).toBe("image/*");
  // No capture attribute, so the phone offers both the camera and the gallery.
  expect(input.hasAttribute("capture")).toBe(false);
  const transfer = new DataTransfer();
  transfer.items.add(new File([await canvasJpeg(1200, 900)], "seat.jpg", { type: "image/jpeg" }));
  input.files = transfer.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await expect.element(screen.getByRole("img", { name: "Your photo of Leg Press" })).toBeVisible();
  await expect.element(screen.getByText(/^Added /)).toBeVisible();
  await expect.element(screen.getByRole("button", { name: "REPLACE" })).toBeVisible();
  // The same photo shows from the library's id.
  expect((await getExercisePhoto("lib-leg-press"))?.width).toBe(1200);

  const section = sheet.querySelector<HTMLElement>("[data-exercise-photo]")!;
  const img = section.querySelector("img")!;
  await expect.poll(() => img.complete && img.naturalWidth > 0).toBe(true);
  expect(img.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth + 0.5);
  for (const el of section.querySelectorAll<HTMLElement>("p, button, figcaption")) {
    expect(el.getBoundingClientRect().right, `${el.textContent} fits`).toBeLessThanOrEqual(window.innerWidth + 0.5);
    expect(parseFloat(getComputedStyle(el).fontSize), `${el.textContent} is 16 px or more`).toBeGreaterThanOrEqual(16);
  }
  for (const b of section.querySelectorAll<HTMLElement>("button")) expect(b.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  const r = await axe.run(section, { runOnly: ["wcag2a", "wcag2aa"] });
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);

  await screen.getByRole("button", { name: "REMOVE" }).click();
  await expect.element(screen.getByRole("button", { name: "UNDO" })).toBeVisible();
  // Focus stays in the sheet, on ADD PHOTO, after the pressed REMOVE is gone.
  await expect.poll(() => document.activeElement?.textContent).toBe("ADD PHOTO");
  expect(await getExercisePhoto("leg-press")).toBeNull();
  const undo = sheet.querySelector<HTMLElement>("[data-exercise-photo] [role=status] button")!;
  expect(parseFloat(getComputedStyle(undo).fontSize)).toBeGreaterThanOrEqual(16);
  await screen.getByRole("button", { name: "UNDO" }).click();
  await expect.element(screen.getByRole("img", { name: "Your photo of Leg Press" })).toBeVisible();
  await expect.poll(() => document.activeElement?.textContent).toBe("REPLACE");
  expect((await getExercisePhoto("leg-press"))?.width).toBe(1200);
});

it("a custom exercise's HOW TO shows no photo section", async () => {
  const screen = await render(<ExerciseHowToSheet exerciseId="custom-123" name="My Move" onClose={() => {}} />);
  await expect.element(screen.getByText(/Your own exercise/)).toBeVisible();
  expect(document.querySelector("[data-exercise-photo]")).toBeNull();
});

it("when UNDO's 8 seconds run out while he's on it, focus stays in the sheet on ADD PHOTO", async () => {
  await setExercisePhoto("leg-press", await canvasJpeg(120, 90), NOW);
  const screen = await render(<ExerciseHowToSheet exerciseId="leg-press" name="Leg Press" onClose={() => {}} />);
  await screen.getByRole("button", { name: "REMOVE" }).click();
  const undo = screen.getByRole("button", { name: "UNDO" });
  await expect.element(undo).toBeVisible();
  (undo.element() as HTMLElement).focus();
  await new Promise((r) => setTimeout(r, 8600));
  expect(document.querySelector("[data-photo-undo]")).toBeNull();
  await expect.poll(() => document.activeElement?.textContent).toBe("ADD PHOTO");
}, 20_000);
