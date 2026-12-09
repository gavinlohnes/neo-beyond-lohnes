import type { FoodSearchResult } from "./foodLookupQueries";

/**
 * FOOD-001 (owner go 2026-10-30: barcode scanning, Open Food Facts as the provider): one product by
 * its barcode from Open Food Facts' public API. Like the USDA search it is a live, uncached lookup and
 * only ever pre-fills a form; nothing from Open Food Facts' database is kept except what the owner
 * logs. Data © Open Food Facts contributors, ODbL — the sheet says so beside every result.
 * Never throws: an unknown barcode, a product without the four macros, or a network failure is null.
 */
const OFF_PRODUCT_URL = "https://world.openfoodfacts.org/api/v2/product/";
const FIELDS = "product_name,brands,serving_size,serving_quantity,nutriments";

type Nutriments = Record<string, number | string | undefined>;
interface RawProduct { product_name?: string; brands?: string; serving_size?: string; serving_quantity?: number | string; nutriments?: Nutriments }

function num(value: unknown): number | null {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : null;
}

/** Per serving when the product gives one; otherwise per 100 g, said so. */
export function toBarcodeResult(code: string, product: RawProduct): FoodSearchResult | null {
  const name = product.product_name?.trim();
  if (!name) return null;
  const n = product.nutriments ?? {};
  const read = (suffix: string) => ({
    calories: num(n[`energy-kcal${suffix}`]), proteinG: num(n[`proteins${suffix}`]), carbsG: num(n[`carbohydrates${suffix}`]), fatG: num(n[`fat${suffix}`]),
    // NUTRIENTS-001: Open Food Facts gives sodium in grams; BEYOND keeps milligrams.
    fiberG: num(n[`fiber${suffix}`]), sodiumG: num(n[`sodium${suffix}`]),
  });
  const serving = read("_serving");
  const per100 = read("_100g");
  const complete = (m: ReturnType<typeof read>) => m.calories !== null && m.proteinG !== null && m.carbsG !== null && m.fatG !== null;
  const useServing = complete(serving) && !!product.serving_size;
  const macros = useServing ? serving : complete(per100) ? per100 : null;
  if (!macros) return null;
  return {
    fdcId: Number(code),
    description: name,
    ...(product.brands ? { brandOwner: product.brands.split(",")[0]!.trim() } : {}),
    calories: macros.calories!, proteinG: macros.proteinG!, carbsG: macros.carbsG!, fatG: macros.fatG!,
    ...(macros.fiberG !== null ? { fiberG: macros.fiberG } : {}),
    ...(macros.sodiumG !== null ? { sodiumMg: Math.round(macros.sodiumG * 1000) } : {}),
    servingDescription: useServing ? product.serving_size!.trim() : "100 g",
  };
}

export async function lookupBarcode(code: string, options?: { fetchImpl?: typeof fetch }): Promise<FoodSearchResult | null> {
  const digits = code.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 14) return null;
  try {
    const response = await (options?.fetchImpl ?? fetch)(`${OFF_PRODUCT_URL}${digits}.json?fields=${FIELDS}`);
    if (!response.ok) return null;
    const data = (await response.json()) as { status?: number; product?: RawProduct };
    return data.status === 1 && data.product ? toBarcodeResult(digits, data.product) : null;
  } catch {
    return null;
  }
}

/**
 * GRAYSON-MEAL-LOOKUP-001 default 9: Open Food Facts searched by name, asked only when USDA has no good match and at
 * most 10 times a minute (its published search limit). Full-text name search is the v1 `cgi/search.pl` endpoint
 * (API v2's /search filters by tags only). No account or key. Never throws: a network failure, a browser that refuses
 * the call (CORS) or the cap reached all read as "no matches", and the lookup goes on to Delta's estimate.
 * Barcodes stay strings, so leading zeros survive.
 */
const OFF_SEARCH_URL = "https://world.openfoodfacts.org/cgi/search.pl";
export const OFF_SEARCHES_PER_MINUTE = 10;
const offSearchTimes: number[] = [];

/** Whether one more name search fits under the cap right now; counts it when it does. */
export function takeOffSearchSlot(now = Date.now()): boolean {
  while (offSearchTimes.length && now - offSearchTimes[0]! >= 60_000) offSearchTimes.shift();
  if (offSearchTimes.length >= OFF_SEARCHES_PER_MINUTE) return false;
  offSearchTimes.push(now);
  return true;
}
/** Tests only: forget the searches counted so far. */
export function resetOffSearchSlots(): void { offSearchTimes.length = 0; }

export interface OffSearchResult { code: string; food: FoodSearchResult }

export async function searchOpenFoodFacts(query: string, options?: { fetchImpl?: typeof fetch; pageSize?: number }): Promise<OffSearchResult[]> {
  const q = query.trim();
  if (!q || !takeOffSearchSlot()) return [];
  const url = new URL(OFF_SEARCH_URL);
  url.searchParams.set("search_terms", q);
  url.searchParams.set("search_simple", "1");
  url.searchParams.set("action", "process");
  url.searchParams.set("json", "1");
  url.searchParams.set("page_size", String(options?.pageSize ?? 5));
  url.searchParams.set("fields", `code,${FIELDS}`);
  try {
    const response = await (options?.fetchImpl ?? fetch)(url.toString());
    if (!response.ok) return [];
    const data = (await response.json()) as { products?: (RawProduct & { code?: string })[] };
    return (data.products ?? []).flatMap((p) => {
      const code = typeof p.code === "string" ? p.code.replace(/\D/g, "") : "";
      const food = code ? toBarcodeResult(code, p) : null;
      return food ? [{ code, food }] : [];
    });
  } catch {
    return [];
  }
}
