import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { render, cleanup } from "vitest-browser-react";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { startDay } from "../../src/application/commands";
import { db } from "../../src/persistence/db";

/**
 * GRAYSON-LABEL-SCAN-001 slice B: after a barcode miss, the meal he saves from the label keeps that barcode, and the
 * next scan finds his copy first with Open Food Facts unreachable. The saved-meal editor adds, changes or removes it,
 * and the FOOD LOOKUP switch turns "saved meals first" off.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const KEY = "beyond.alfredKey";
const CODE = "4006381333931";
let offline = false;
let offCalls = 0;
let fetchSpy: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  await page.viewport(360, 800);
  localStorage.clear();
  offline = false; offCalls = 0;
  fetchSpy = vi.spyOn(window, "fetch").mockImplementation(async (input, init) => {
    const url = String(input);
    if (url.startsWith("https://world.openfoodfacts.org/")) {
      offCalls += 1;
      if (offline) throw new TypeError("Failed to fetch");
      return new Response(JSON.stringify({ status: 0 }));
    }
    if (!url.startsWith("https://api.anthropic.com/")) throw new Error(`unexpected fetch ${url}`);
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    if (!JSON.stringify(body.tools ?? []).includes("record_label")) return new Response(JSON.stringify({ id: "b", type: "message", role: "assistant", model: "claude-haiku-5-5", stop_reason: "end_turn", content: [{ type: "text", text: "Brief." }], usage: { input_tokens: 1, output_tokens: 1 } }), { headers: { "content-type": "application/json" } });
    return new Response(JSON.stringify({ id: "msg", type: "message", role: "assistant", model: "claude-haiku-5-5", stop_reason: "tool_use",
      content: [{ type: "tool_use", id: "t1", name: "record_label", input: { name: "Seed Crackers", servingText: "10 crackers (30 g)", servingGrams: 30, calories: 140, proteinG: 4, carbsG: 18, fatG: 6, unreadable: [] } }],
      usage: { input_tokens: 1600, output_tokens: 90 } }), { headers: { "content-type": "application/json" } });
  });
});
afterEach(async () => { await cleanup(); fetchSpy.mockRestore(); localStorage.clear(); });

async function labelPhoto(): Promise<File> {
  const canvas = document.createElement("canvas"); canvas.width = 800; canvas.height = 600;
  const ctx = canvas.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 800, 600);
  const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), "image/png"));
  return new File([blob], "label.png", { type: "image/png" });
}
async function openMeal() {
  const screen = await render(<App />);
  await screen.getByRole("button", { name: "Open LOG" }).click();
  await screen.getByRole("dialog").getByRole("button", { name: "MEAL", exact: true }).click();
  return screen;
}
async function scan(screen: Awaited<ReturnType<typeof openMeal>>, code: string) {
  await screen.getByRole("button", { name: "SCAN BARCODE" }).click();
  await screen.getByRole("textbox", { name: "Barcode number" }).fill(code);
  await screen.getByRole("button", { name: "LOOK UP" }).click();
}

describe("GRAYSON-LABEL-SCAN-001 slice B: the barcode memory", () => {
  it("a miss, then the label: the saved meal keeps the barcode, and the next scan finds it offline; the editor removes it", async () => {
    localStorage.setItem(KEY, "sk-test");
    await startDay();
    const screen = await openMeal();
    await scan(screen, CODE);
    await expect.element(screen.getByText("Not found in Open Food Facts. Search by name, or add it with NEW MEAL.")).toBeVisible();
    await screen.getByRole("button", { name: "PHOTO OF LABEL" }).click();
    await screen.getByLabelText("Choose a photo of the label").upload(await labelPhoto());
    await expect.element(screen.getByRole("textbox", { name: "Label food name" })).toHaveValue("Seed Crackers");
    await screen.getByRole("button", { name: "LOG", exact: true }).click();
    await expect.poll(async () => (await db.savedMeals.toArray()).find((m) => m.name.startsWith("Seed Crackers"))?.barcode).toBe(CODE);
    await cleanup();

    // Next time, with Open Food Facts unreachable: his copy, at once, without asking it.
    offline = true; offCalls = 0;
    const again = await openMeal();
    await scan(again, CODE);
    await expect.element(again.getByRole("heading", { name: /^Seed Crackers/ })).toBeVisible();
    await expect.element(again.getByText("Your saved meal for this barcode.")).toBeVisible();
    expect(offCalls).toBe(0);

    await again.getByRole("button", { name: "EDIT SAVED MEAL" }).click();
    const box = again.getByRole("textbox", { name: "Saved meal barcode" });
    await expect.element(box).toHaveValue(CODE);
    for (const width of [320, 360, 412]) {
      await page.viewport(width, 800);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/fuel/saved-meal-barcode-${width}.png` });
    }
    expect((await axe.run(again.getByRole("dialog").element())).violations.map((v) => v.id)).toEqual([]);
    await box.fill("12ab");
    await expect.element(again.getByText("A barcode is 6 to 14 digits. Leave it empty for none.")).toBeVisible();
    await expect.element(again.getByRole("button", { name: "SAVE CHANGES" })).toBeDisabled();
    await box.fill("");
    await again.getByRole("button", { name: "SAVE CHANGES" }).click();
    await expect.poll(async () => (await db.savedMeals.toArray()).find((m) => m.name.startsWith("Seed Crackers"))).not.toHaveProperty("barcode");
  });

  it("review B1: a miss, then NEW MEAL right on the scan page: the meal he types keeps the barcode", async () => {
    await startDay();
    const screen = await openMeal();
    await scan(screen, "012345678905");
    await expect.element(screen.getByText("The meal you save next keeps this barcode, so the next scan finds it.")).toBeVisible();
    await screen.getByRole("dialog").getByRole("button", { name: "NEW MEAL", exact: true }).click();
    // #1028 review note 3: NEW MEAL from here opens an empty form, with leftover typing cleared.
    await screen.getByRole("textbox", { name: "New meal name" }).fill("Leftover");
    await screen.getByRole("button", { name: "BACK TO MY MEALS" }).click();
    await scan(screen, "012345678905");
    await screen.getByRole("dialog").getByRole("button", { name: "NEW MEAL", exact: true }).click();
    await expect.element(screen.getByRole("textbox", { name: "New meal name" })).toHaveValue("");
    await screen.getByRole("textbox", { name: "New meal name" }).fill("Rye crispbread");
    await screen.getByRole("spinbutton", { name: "New meal Calories" }).fill("70");
    await screen.getByRole("spinbutton", { name: "New meal Protein (g)" }).fill("2");
    await screen.getByRole("button", { name: "LOG", exact: true }).click();
    await expect.poll(async () => (await db.savedMeals.toArray()).find((m) => m.name === "Rye crispbread")?.barcode).toBe("012345678905");
    const logged = (await db.events.where("type").equals("MEAL_LOGGED").toArray()).find((e) => (e.payload as { name?: string }).name === "Rye crispbread");
    expect((logged?.payload as Record<string, unknown>).barcode).toBeUndefined();
  });

  it("with saved meals first turned off, a scan asks Open Food Facts", async () => {
    const day = await startDay();
    void day;
    await db.savedMeals.add({ id: "m1", name: "Seed Crackers", calories: 140, proteinG: 4, carbsG: 18, fatG: 6, barcode: CODE, createdAt: "2026-12-20T12:00:00.000Z" });
    localStorage.setItem("beyond.foodLookup.v1", JSON.stringify({ barcodeSavedFirst: false }));
    const screen = await openMeal();
    await scan(screen, CODE);
    await expect.element(screen.getByText("Not found in Open Food Facts. Search by name, or add it with NEW MEAL.")).toBeVisible();
    expect(offCalls).toBe(1);
  });
});
