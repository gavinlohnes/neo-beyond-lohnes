import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { render, cleanup } from "vitest-browser-react";
import axe from "axe-core";
import { App } from "../../src/app/App";
import { startDay } from "../../src/application/commands";
import { db } from "../../src/persistence/db";
import { exportNativeBackup } from "../../src/persistence/backup";

/**
 * GRAYSON-LABEL-SCAN-001 L3a: PHOTO OF LABEL beside SCAN BARCODE and after a barcode miss; the photo goes once to
 * Anthropic, the answer fills a form he checks (blanks stay blank), the sanity line, LOG marked "From the label", the
 * first-use line, and the off, keyless, offline and capped states. The photo is never kept.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
let labelAnswer: Record<string, unknown> = {};
let requests: Record<string, unknown>[] = [];
let fetchSpy: ReturnType<typeof vi.spyOn>;
const KEY = "beyond.alfredKey";

beforeEach(async () => {
  await page.viewport(360, 800);
  localStorage.clear();
  requests = [];
  labelAnswer = { name: "Protein Oat Bar", servingText: "1 bar (60 g)", servingGrams: 60, calories: 250, proteinG: 20, carbsG: 24, fatG: 9, fiberG: 5, unreadable: ["sodiumMg"] };
  fetchSpy = vi.spyOn(window, "fetch").mockImplementation(async (input, init) => {
    const url = String(input);
    if (url.startsWith("https://world.openfoodfacts.org/")) return new Response(JSON.stringify({ status: 0 }));
    if (!url.startsWith("https://api.anthropic.com/")) throw new Error(`unexpected fetch ${url}`);
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    // TODAY's brief also calls with the key set; only the label reader's calls are counted here.
    if (!JSON.stringify(body.tools ?? []).includes("record_label")) return new Response(JSON.stringify({ id: "b", type: "message", role: "assistant", model: "claude-haiku-5-5", stop_reason: "end_turn", content: [{ type: "text", text: "Brief." }], usage: { input_tokens: 1, output_tokens: 1 } }), { headers: { "content-type": "application/json" } });
    requests.push(body);
    return new Response(JSON.stringify({ id: "msg", type: "message", role: "assistant", model: "claude-haiku-5-5", stop_reason: "tool_use",
      content: [{ type: "tool_use", id: "t1", name: "record_label", input: labelAnswer }],
      usage: { input_tokens: 1600, output_tokens: 90 } }), { headers: { "content-type": "application/json" } });
  });
});
afterEach(async () => { await cleanup(); fetchSpy.mockRestore(); localStorage.clear(); });

async function labelPhoto(): Promise<File> {
  const canvas = document.createElement("canvas"); canvas.width = 3000; canvas.height = 2000;
  const ctx = canvas.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 3000, 2000); ctx.fillStyle = "#000"; ctx.font = "200px sans-serif"; ctx.fillText("Nutrition Facts", 100, 300);
  const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), "image/png"));
  return new File([blob], "label.png", { type: "image/png" });
}
async function openMeal() {
  const screen = await render(<App />);
  await screen.getByRole("button", { name: "Open LOG" }).click();
  await screen.getByRole("dialog").getByRole("button", { name: "MEAL", exact: true }).click();
  return screen;
}

describe("GRAYSON-LABEL-SCAN-001 L3a", () => {
  it("a label photo fills a form he checks; a blank stays blank; LOG saves it marked From the label; the photo isn't kept", async () => {
    localStorage.setItem(KEY, "sk-test");
    const day = await startDay();
    const screen = await openMeal();
    await screen.getByRole("button", { name: "PHOTO OF LABEL" }).click();
    await expect.element(screen.getByText("The photo goes to Anthropic with your key to read the numbers, and isn't kept.")).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/fuel/label-photo-pick-360.png` });
    await screen.getByLabelText("Choose a photo of the label").upload(await labelPhoto());
    await expect.element(screen.getByRole("textbox", { name: "Label food name" })).toHaveValue("Protein Oat Bar");

    // Sent once, shrunk to 1280 px on the long side, as JPEG, on the everyday model.
    expect(requests).toHaveLength(1);
    const image = ((requests[0]!.messages as { content: { type: string; source?: { media_type: string; data: string } }[] }[])[0]!.content[0])!;
    expect(image.source!.media_type).toBe("image/jpeg");
    const sent = new Image(); sent.src = `data:image/jpeg;base64,${image.source!.data}`; await sent.decode();
    expect([sent.naturalWidth, sent.naturalHeight]).toEqual([1280, 853]);
    expect(requests[0]!.model).toBe("claude-haiku-5-5");

    await expect.element(screen.getByRole("textbox", { name: "Serving as printed" })).toHaveValue("1 bar (60 g)");
    await expect.element(screen.getByRole("spinbutton", { name: "Label Calories" })).toHaveValue(250);
    // Default 4: the number it couldn't read is blank, never 0, and said so.
    await expect.element(screen.getByRole("spinbutton", { name: "Label Sodium (mg)" })).toHaveValue(null);
    await expect.element(screen.getByText("Couldn't read: sodium. Fill it in from the label.")).toBeVisible();
    await expect.element(screen.getByText("From the label")).toBeVisible();
    // 4·20 + 4·24 + 9·9 = 257 against 250: adds up.
    expect(document.querySelector("[data-label-sanity]")).toBeNull();
    const log = screen.getByRole("button", { name: "LOG", exact: true });
    // FIELD-AUTHORITY-001: LOG is the page's one red action.
    expect([...document.querySelectorAll<HTMLElement>("[data-label-photo] .btn-primary")].map((b) => b.textContent)).toEqual(["LOG"]);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/fuel/label-photo-form-360.png` });
    expect((await axe.run(document.querySelector<HTMLElement>("[data-label-photo]")!)).violations.map((v) => v.id)).toEqual([]);

    await screen.getByRole("spinbutton", { name: "Servings eaten" }).fill("2");
    await log.click();
    await expect.poll(async () => (await db.events.where("beyondDayId").equals(day.id).toArray()).find((e) => e.type === "MEAL_LOGGED")?.payload)
      .toMatchObject({ name: "Protein Oat Bar · 1 bar (60 g)", servings: 2, calories: 500, proteinG: 40, fiberG: 10, source: "label" });
    const saved = (await db.savedMeals.toArray()).find((m) => m.name === "Protein Oat Bar · 1 bar (60 g)");
    expect(saved).toMatchObject({ calories: 250, proteinG: 20, carbsG: 24, fatG: 9, fiberG: 5, source: "label" });
    expect(saved).not.toHaveProperty("sodiumMg");

    // Default 7: the photo is nowhere: not in any table, not in the backup.
    const backup = await (await exportNativeBackup(false)).text();
    expect(backup).not.toContain(image.source!.data.slice(0, 200));
    expect(backup).not.toMatch(/data:image|base64/);
  });

  it("LOG waits for every main number; the sanity line speaks when they don't add up, and never blocks LOG", async () => {
    localStorage.setItem(KEY, "sk-test");
    labelAnswer = { name: "", servingText: "", calories: 300, proteinG: 10, fatG: 5, fiberG: 1, sodiumMg: 200, unreadable: ["carbsG"] };
    await startDay();
    const screen = await openMeal();
    await screen.getByRole("button", { name: "PHOTO OF LABEL" }).click();
    await screen.getByLabelText("Choose a photo of the label").upload(await labelPhoto());
    await expect.element(screen.getByText("Couldn't read: carbs. Fill it in from the label.")).toBeVisible();
    const log = screen.getByRole("button", { name: "LOG", exact: true });
    await expect.element(log).toBeDisabled();
    await expect.element(screen.getByText("Give it a name to log it.")).toBeVisible();
    await screen.getByRole("textbox", { name: "Label food name" }).fill("Crackers");
    await expect.element(screen.getByText("Fill in carbs to log it.")).toBeVisible();
    await expect.element(log).toBeDisabled();
    await screen.getByRole("spinbutton", { name: "Label Carbs (g)" }).fill("20");
    // 4·10 + 4·20 + 9·5 = 165 against 300: 45% off.
    await expect.element(screen.getByText("These numbers don't add up. Check them against the label.")).toBeVisible();
    await expect.element(log).toBeEnabled();
    await screen.getByRole("spinbutton", { name: "Label Calories" }).fill("170");
    expect(document.querySelector("[data-label-sanity]")).toBeNull();
  });

  it("after a barcode miss, PHOTO OF LABEL is the next way in", async () => {
    localStorage.setItem(KEY, "sk-test");
    await startDay();
    const screen = await openMeal();
    await screen.getByRole("button", { name: "SCAN BARCODE" }).click();
    await screen.getByRole("textbox", { name: "Barcode number" }).fill("0000000000000");
    await screen.getByRole("button", { name: "LOOK UP" }).click();
    await expect.element(screen.getByText("Not found in Open Food Facts. Search by name, or add it with NEW MEAL.")).toBeVisible();
    await screen.getByRole("button", { name: "PHOTO OF LABEL" }).click();
    await expect.element(screen.getByLabelText("Take a photo of the label")).toBeInTheDocument();
  });

  it("without the reader it says why, with NEW MEAL right there: no key, offline, capped, and off", async () => {
    await startDay();
    const screen = await openMeal();
    await screen.getByRole("button", { name: "PHOTO OF LABEL" }).click();
    await expect.element(screen.getByText("Reading a label needs your Delta key (Connect Delta). Add it with NEW MEAL for now.")).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/fuel/label-photo-nokey-360.png` });
    await screen.getByRole("dialog").getByRole("button", { name: "NEW MEAL", exact: true }).click();
    await expect.element(screen.getByRole("textbox", { name: "New meal name" })).toBeVisible();
    expect(requests).toHaveLength(0);
    await cleanup();

    localStorage.setItem(KEY, "sk-test");
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const offline = await openMeal();
    await offline.getByRole("button", { name: "PHOTO OF LABEL" }).click();
    await expect.element(offline.getByText("Reading a label needs a connection. Add it with NEW MEAL, or try again with a signal.")).toBeVisible();
    online.mockRestore();
    await cleanup();

    localStorage.setItem("beyond.alfredCap", "1");
    localStorage.setItem("beyond.alfredSpend", JSON.stringify({ month: `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`, usd: 1 }));
    const capped = await openMeal();
    await capped.getByRole("button", { name: "PHOTO OF LABEL" }).click();
    await expect.element(capped.getByText(/Delta has reached this month's limit, so labels can't be read/)).toBeVisible();
    await cleanup();

    localStorage.setItem("beyond.foodLookup.v1", JSON.stringify({ labelScan: false }));
    const off = await openMeal();
    await expect.element(off.getByRole("button", { name: "SCAN BARCODE" })).toBeVisible();
    expect(off.getByRole("button", { name: "PHOTO OF LABEL" }).elements()).toHaveLength(0);
    expect(requests).toHaveLength(0);
  });
});
