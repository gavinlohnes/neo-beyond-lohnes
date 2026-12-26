import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { labelNumbersDisagree, readLabelAnswer } from "../src/domain/labelAnswer";
import { readNutritionLabel, RECORD_LABEL_TOOL } from "../src/application/labelScan";
import { LABEL_STATE_LINES, labelFirstUseShown, labelReaderState } from "../src/application/labelScanState";
import { getMonthSpend, setMonthlyCap } from "../src/application/alfred/alfredSpend";
import { FOOD_LOOKUP_DEFAULTS, readFoodLookupSettings, writeFoodLookupSettings } from "../src/application/foodLookup";

/** GRAYSON-LABEL-SCAN-001 L3a: the label reader's checks, its one call, its spend and its states. */
describe("readLabelAnswer", () => {
  it("takes a good answer as printed, rounding to the label's own precision", () => {
    const r = readLabelAnswer({ name: " Oat  Bar ", servingText: "1 bar (40 g)", servingGrams: 40, calories: 190, proteinG: 4, carbsG: 27.04, fatG: 7.5, fiberG: 3, sodiumMg: 135.4, unreadable: [] });
    expect(r).toEqual({ name: "Oat Bar", servingText: "1 bar (40 g)", servingGrams: 40, calories: 190, proteinG: 4, carbsG: 27, fatG: 7.5, fiberG: 3, sodiumMg: 135, unread: [] });
  });
  it("leaves a missing or unreadable field blank, never 0", () => {
    const r = readLabelAnswer({ calories: 120, proteinG: 0, fatG: 2, unreadable: ["carbsG", "fatG"] });
    expect(r.proteinG).toBe(0);
    expect([r.carbsG, r.fatG, r.fiberG, r.sodiumMg]).toEqual([null, null, null, null]);
    expect(r.unread).toEqual(["carbsG", "fatG", "fiberG", "sodiumMg"]);
  });
  it("reads unit strings, converts mg and g where the unit is the other one, and drops wrong units", () => {
    const r = readLabelAnswer({ calories: "210 kcal", proteinG: "12 g", carbsG: "500mg", fatG: "<1 g", fiberG: "3 cups", sodiumMg: "0.45 g" });
    expect(r).toMatchObject({ calories: 210, proteinG: 12, carbsG: 0.5, fatG: 0.5, fiberG: null, sodiumMg: 450 });
    expect(readLabelAnswer({ calories: "880 kJ" }).calories).toBeNull();
  });
  it("reads a thousands comma as thousands and a decimal comma as a decimal; leaves an ambiguous number blank (#975 review)", () => {
    expect(readLabelAnswer({ sodiumMg: "1,580 mg", calories: "1,200" })).toMatchObject({ sodiumMg: 1580, calories: 1200 });
    expect(readLabelAnswer({ fatG: "2,5 g", carbsG: "12,25 g", proteinG: "1,234.5 g" })).toMatchObject({ fatG: 2.5, carbsG: 12.3, proteinG: null });
    const blanks = readLabelAnswer({ sodiumMg: "1.580 mg", calories: "1.200", fatG: "1,2345 g", carbsG: "12,34,5 g", proteinG: "1..5 g" });
    expect(blanks).toMatchObject({ sodiumMg: null, calories: null, fatG: null, carbsG: null, proteinG: null });
    expect(readLabelAnswer({ fiberG: "0.125 g" }).fiberG).toBe(0.1);
  });
  it("leaves out-of-range, negative and non-numbers blank", () => {
    const r = readLabelAnswer({ calories: 25000, proteinG: -3, carbsG: "lots", fatG: Number.NaN, fiberG: {}, sodiumMg: 99999, servingGrams: 0 });
    expect(r.unread).toEqual(["calories", "proteinG", "carbsG", "fatG", "fiberG", "sodiumMg"]);
    expect(r.servingGrams).toBeNull();
  });
  it("never throws on rubbish", () => {
    for (const raw of [null, undefined, "text", 42, [], { unreadable: "all" }]) expect(readLabelAnswer(raw).unread).toHaveLength(6);
  });
});

describe("labelNumbersDisagree (default 5)", () => {
  const n = { calories: 200, proteinG: 10, carbsG: 25, fatG: 6.7 }; // 4·10 + 4·25 + 9·6.7 = 200.3
  it("is quiet when they add up, and speaks past the threshold", () => {
    expect(labelNumbersDisagree(n, 20)).toBe(false);
    expect(labelNumbersDisagree({ ...n, calories: 160 }, 20)).toBe(true); // 25% off
    expect(labelNumbersDisagree({ ...n, calories: 170 }, 20)).toBe(false); // 17.8% off
    expect(labelNumbersDisagree({ ...n, calories: 170 }, 10)).toBe(true);
  });
  it("is off at 0, with a blank number, and for tiny amounts", () => {
    expect(labelNumbersDisagree({ ...n, calories: 100 }, 0)).toBe(false);
    expect(labelNumbersDisagree({ ...n, fatG: null }, 20)).toBe(false);
    expect(labelNumbersDisagree({ calories: 5, proteinG: 0, carbsG: 2, fatG: 0.5 }, 10)).toBe(false);
  });
});

describe("readNutritionLabel and its states", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());
  const photo = { base64: "AAAA", mediaType: "image/jpeg" as const };
  function fakeClient(input: unknown) {
    const requests: Record<string, unknown>[] = [];
    return { requests, client: { messages: { create: async (body: Record<string, unknown>) => {
      requests.push(body);
      return { content: [{ type: "tool_use", id: "t1", name: "record_label", input }], usage: { input_tokens: 1600, output_tokens: 90 } };
    } } } as never };
  }

  it("sends the photo once, on the everyday model, forced through record_label, and counts its cost", async () => {
    const { requests, client } = fakeClient({ calories: 150, proteinG: 17, carbsG: 6, fatG: 6.5, unreadable: [] });
    expect(labelFirstUseShown()).toBe(true);
    const { reading, costUsd } = await readNutritionLabel("sk-test", photo, client);
    expect(reading).toMatchObject({ calories: 150, proteinG: 17, unread: ["fiberG", "sodiumMg"] });
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ model: "claude-haiku-5-5", tool_choice: { type: "tool", name: "record_label" }, tools: [RECORD_LABEL_TOOL] });
    const content = (requests[0]!.messages as { content: { type: string; source?: { data: string } }[] }[])[0]!.content;
    expect(content[0]).toMatchObject({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: "AAAA" } });
    // Stop-and-ask line in the brief: one read must cost no more than a few cents. 1,600 in and 90 out on Haiku: $0.0002.
    expect(costUsd).toBeCloseTo(0.000205, 6);
    expect(getMonthSpend()).toBeCloseTo(costUsd, 9);
    expect(labelFirstUseShown()).toBe(false);
  });

  it("stops before sending at the cap", async () => {
    const { requests, client } = fakeClient({});
    setMonthlyCap(1); localStorage.setItem("beyond.alfredSpend", JSON.stringify({ month: `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`, usd: 1 }));
    await expect(readNutritionLabel("sk-test", photo, client)).rejects.toThrow("SPEND_CAP_REACHED");
    expect(requests).toHaveLength(0);
    expect(labelReaderState("sk-test", true)).toBe("cap");
  });

  it("says why it can't read: off, no key, offline", () => {
    expect(labelReaderState("sk-test", true)).toBe("ready");
    expect(labelReaderState(null, true)).toBe("nokey");
    expect(labelReaderState("sk-test", false)).toBe("offline");
    writeFoodLookupSettings({ ...readFoodLookupSettings(), labelScan: false });
    expect(labelReaderState("sk-test", true)).toBe("off");
    for (const line of Object.values(LABEL_STATE_LINES)) expect(line).toMatch(/NEW MEAL/);
  });

  it("settings: label photos on and the sanity line at 20% by default; an unknown threshold reads as the default", () => {
    expect(FOOD_LOOKUP_DEFAULTS).toMatchObject({ labelScan: true, labelSanityPct: 20 });
    localStorage.setItem("beyond.foodLookup.v1", JSON.stringify({ labelSanityPct: 15, labelScan: "yes" }));
    expect(readFoodLookupSettings()).toMatchObject({ labelScan: true, labelSanityPct: 20 });
    localStorage.setItem("beyond.foodLookup.v1", JSON.stringify({ labelSanityPct: 0, labelScan: false }));
    expect(readFoodLookupSettings()).toMatchObject({ labelScan: false, labelSanityPct: 0 });
  });
});
