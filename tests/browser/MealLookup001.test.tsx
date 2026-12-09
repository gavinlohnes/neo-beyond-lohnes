import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import axe from "axe-core";
import { AlfredSheet } from "../../src/ui/components/AlfredSheet";
import { LogEntrySheet } from "../../src/ui/components/LogEntrySheet";
import { FoodLookupSettingsCard } from "../../src/ui/screens/more/FoodLookupSettings";
import { startDay } from "../../src/application/commands";
import { logManualMeal } from "../../src/application/nutritionCommands";
import { getMealEntries } from "../../src/application/nutritionQueries";
import { readFoodLookupSettings, resetFoodLookupCache } from "../../src/application/foodLookup";
import { resetOffSearchSlots } from "../../src/application/barcodeLookup";
import { db } from "../../src/persistence/db";

/**
 * GRAYSON-MEAL-LOOKUP-001 (L1) on screen: the free helper's inline lookup card (source line, amount in place, OTHER
 * MATCHES, EDIT, LOG the one red), Delta's estimate with its assumed lines, renaming a logged meal from its fix sheet
 * and the FOOD LOOKUP card. Invented data; USDA and Open Food Facts answer from recorded shapes, never the network.
 */
const SHOTS = import.meta.env.VITE_WALKTHROUGH_SHOTS as string | undefined;
const nutrient = (id: number, unit: string, value: number) => ({ nutrientId: id, unitName: unit, value });
const food = (fdcId: number, description: string, kcal: number, p: number, c: number, f: number) => ({ fdcId, description, dataType: "Foundation",
  foodNutrients: [nutrient(1008, "KCAL", kcal), nutrient(1003, "G", p), nutrient(1005, "G", c), nutrient(1004, "G", f)] });
let anthropic: () => Response = () => new Response("{}", { status: 500 });
function reply(content: unknown[], stop = "tool_use") {
  return new Response(JSON.stringify({ id: "msg_1", type: "message", role: "assistant", model: "claude-haiku-5-5", content, stop_reason: stop, stop_sequence: null,
    usage: { input_tokens: 100, output_tokens: 20 } }), { headers: { "content-type": "application/json" } });
}

beforeEach(async () => {
  await page.viewport(360, 800);
  try { localStorage.clear(); } catch { /* ignore */ }
  resetFoodLookupCache(); resetOffSearchSlots();
  vi.spyOn(window, "fetch").mockImplementation(async (input) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.startsWith("https://api.nal.usda.gov/")) return new Response(JSON.stringify({ foods: [food(171287, "Egg, whole, cooked, hard-boiled", 155, 12.6, 1.1, 10.6), food(173424, "Egg, whole, cooked, fried", 196, 13.6, 0.8, 14.8)] }));
    if (url.startsWith("https://world.openfoodfacts.org/")) return new Response(JSON.stringify({ products: [] }));
    if (url.startsWith("https://api.anthropic.com/")) return anthropic();
    throw new Error(`unexpected fetch ${url}`);
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); try { localStorage.clear(); } catch { /* ignore */ } });
const send = async (screen: Awaited<ReturnType<typeof render>>, text: string) => {
  await screen.getByRole("textbox", { name: "Message Alfred" }).fill(text);
  await screen.getByRole("button", { name: "SEND", exact: true }).click();
};
async function fits(root: Element, label: string) {
  for (const width of [320, 360, 412]) {
    await page.viewport(width, 800);
    await new Promise((r) => setTimeout(r, 50));
    expect(document.documentElement.scrollWidth, `${label} at ${width}`).toBeLessThanOrEqual(width);
    const r = await axe.run(root, { runOnly: ["wcag2a", "wcag2aa"] });
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), `${label} at ${width}`).toEqual([]);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/meal-lookup-${label}-${width}.png`, element: root as HTMLElement });
  }
  await page.viewport(360, 800);
}

describe("GRAYSON-MEAL-LOOKUP-001 on screen", () => {
  it("FIND FREE looks the food up inline: USDA numbers, a source line, the amount and OTHER MATCHES on the card, LOG writes its source", async () => {
    const day = await startDay();
    const screen = await render(<AlfredSheet open onClose={() => {}} onSaved={() => {}} />);
    await send(screen, "I ate hard boiled eggs");
    await screen.getByRole("button", { name: "FIND “hard boiled eggs” FREE" }).click();
    const card = screen.getByRole("group", { name: /^Log hard boiled eggs · 155 kcal/ });
    await expect.element(card.getByText("USDA · Egg, whole, cooked, hard-boiled · 100 g · amount guessed")).toBeVisible();
    // LOG is the card's one red action; OTHER MATCHES, EDIT and the source line are not.
    await expect.element(card.getByRole("button", { name: "LOG", exact: true })).toHaveClass("btn-primary");
    expect([...card.element().querySelectorAll(".btn-primary")].map((b) => b.textContent)).toEqual(["LOG"]);
    await fits(card.element(), "card");
    await card.getByRole("spinbutton", { name: "Amount (servings of 100 g)" }).fill("2");
    await expect.element(screen.getByRole("group", { name: /^Log hard boiled eggs · 310 kcal · 25 g protein/ })).toBeVisible();
    await expect.element(screen.getByText("USDA · Egg, whole, cooked, hard-boiled · 2 × 100 g")).toBeVisible();
    await screen.getByRole("button", { name: "OTHER MATCHES" }).click();
    await screen.getByRole("button", { name: "Egg, whole, cooked, fried · 100 g · 196 kcal" }).click();
    const fried = screen.getByRole("group", { name: /^Log hard boiled eggs · 392 kcal/ });
    await fried.getByRole("button", { name: "LOG", exact: true }).click();
    await expect.poll(async () => (await getMealEntries(day.id))[0]).toMatchObject({ name: "hard boiled eggs", source: "usda", sourceId: "173424", effectiveCalories: 392 });
    await expect.element(screen.getByRole("button", { name: "SEARCH ALL FOODS" })).toBeVisible();
  });

  it("Delta's estimate lists each food it assumed and a cooking-oil line; removing the oil lowers the totals before LOG", async () => {
    const day = await startDay();
    localStorage.setItem("beyond.alfredKey", "sk-ant-test-key");
    anthropic = () => reply([
      { type: "text", text: "Nothing matched, so this is my estimate." },
      { type: "tool_use", id: "toolu_1", name: "log_meal", input: { name: "Fried rice", source: "estimate", items: [
        { name: "Cooked rice", amount: "1.5 cups", calories: 300, protein_g: 6, carbs_g: 66, fat_g: 0.6, assumed: true },
        { name: "Egg", amount: "1 large", calories: 78, protein_g: 6.3, carbs_g: 0.6, fat_g: 5.3, assumed: true },
        { name: "Cooking oil", amount: "1 tbsp", calories: 120, protein_g: 0, carbs_g: 0, fat_g: 14, cooking_fat: true },
      ] } },
    ]);
    const screen = await render(<AlfredSheet open onClose={() => {}} onSaved={() => {}} />);
    await send(screen, "Log the fried rice I had, think harder about it please, it was a big plate from the place downtown");
    const card = screen.getByRole("group", { name: /^Log Fried rice · 498 kcal/ });
    await expect.element(card.getByText("Delta's estimate")).toBeVisible();
    await expect.element(card.getByText(/Cooking oil/)).toBeVisible();
    await fits(card.element(), "estimate");
    await card.getByRole("button", { name: "Remove Cooking oil" }).click();
    const lighter = screen.getByRole("group", { name: /^Log Fried rice · 378 kcal/ });
    await lighter.getByRole("button", { name: "LOG", exact: true }).click();
    await expect.poll(async () => (await getMealEntries(day.id))[0]).toMatchObject({ name: "Fried rice", source: "estimate", effectiveCalories: 378 });
  });

  it("a logged meal is renamed from its fix sheet, with UNDO; its source stays", async () => {
    const day = await startDay();
    await logManualMeal(day.id, { name: "Bar", calories: 200, proteinG: 20, carbsG: 20, fatG: 7, source: "off", sourceId: "0012345678905" });
    const [meal] = await getMealEntries(day.id);
    const screen = await render(<LogEntrySheet target={{ beyondDayId: day.id, rootEventId: meal!.rootEventId }} onClose={() => {}} onChanged={() => {}} />);
    await expect.element(screen.getByText("from Open Food Facts")).toBeVisible();
    await screen.getByRole("button", { name: "RENAME" }).click();
    await screen.getByRole("textbox", { name: "Meal name" }).fill("Chocolate protein bar");
    await screen.getByRole("button", { name: "SAVE NAME" }).click();
    await expect.element(screen.getByText(/^Renamed\./)).toBeVisible();
    await expect.poll(async () => (await getMealEntries(day.id))[0]).toMatchObject({ name: "Chocolate protein bar", source: "off", correctionCount: 1 });
    const sheet = document.querySelector<HTMLElement>("dialog[open]")!;
    await fits(sheet, "rename");
    await screen.getByRole("button", { name: "Undo the rename" }).click();
    await expect.poll(async () => (await getMealEntries(day.id))[0]!.name).toBe("Bar");
    expect(await db.events.where("type").equals("MEAL_LOG_CORRECTED").count()).toBe(2);
  });

  it("the FOOD LOOKUP card saves each choice at once and RESET puts the defaults back", async () => {
    const screen = await render(<FoodLookupSettingsCard />);
    await screen.getByRole("checkbox", { name: "3. Open Food Facts (entered by other users)" }).click();
    await screen.getByRole("combobox", { name: "“The usual” looks back" }).selectOptions("90");
    expect(readFoodLookupSettings()).toMatchObject({ off: false, usualDays: 90, logAtOnce: false });
    await fits(document.querySelector("[data-food-lookup-settings]")!, "settings");
    await screen.getByRole("button", { name: "RESET" }).click();
    await expect.element(screen.getByText("Food lookup is back to its defaults.")).toBeVisible();
    expect(readFoodLookupSettings()).toMatchObject({ off: true, usualDays: 30 });
    await expect.element(screen.getByRole("checkbox", { name: "3. Open Food Facts (entered by other users)" })).toBeChecked();
  });
});
