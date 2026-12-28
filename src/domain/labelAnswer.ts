/**
 * GRAYSON-LABEL-SCAN-001 L3a (defaults 3 to 5): the model's structured answer about a nutrition-label photo, checked
 * before any of it reaches his food form. Pure and deterministic.
 *
 * A number it couldn't read, or one that doesn't make sense (wrong units, out of range, not a number), is left blank
 * (null): never guessed and never 0. The form shows the blanks for him to fill in from the label.
 */
export type LabelField = "calories" | "proteinG" | "carbsG" | "fatG" | "fiberG" | "sodiumMg";
export const LABEL_FIELDS: readonly LabelField[] = ["calories", "proteinG", "carbsG", "fatG", "fiberG", "sodiumMg"];
export const LABEL_FIELD_WORDS: Readonly<Record<LabelField, string>> = {
  calories: "calories", proteinG: "protein", carbsG: "carbs", fatG: "fat", fiberG: "fiber", sodiumMg: "sodium",
};

export interface LabelReading {
  /** The product's name when the label shows one; "" when it doesn't. */
  name: string;
  /** The serving as printed ("2/3 cup (55 g)"); "" when unreadable. */
  servingText: string;
  /** The serving's weight or volume in grams or ml, when printed. */
  servingGrams: number | null;
  calories: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  fiberG: number | null;
  sodiumMg: number | null;
  /** The fields left blank, in form order. */
  unread: LabelField[];
}

/** Per serving. Far above any real label's serving, so a misread decimal or a per-package total is left blank. */
const MAX: Readonly<Record<LabelField, number>> = { calories: 2000, proteinG: 200, carbsG: 300, fatG: 200, fiberG: 100, sodiumMg: 10000 };
const MAX_SERVING_GRAMS = 2000;

/**
 * A number from the answer: a JSON number or a string like "12", "12 g", "<1 g" or "250 mg". `unit` is the field's
 * unit: a gram field given in mg (or the reverse for sodium) is converted; any other unit leaves it blank.
 */
/**
 * A printed number. "1,580" is a thousands separator (US labels); "2,5" is a decimal comma (one or two digits after it).
 * "1.580" in mg or kcal is a European thousands point no US label prints, so it's ambiguous. Anything ambiguous is left
 * blank rather than guessed (#975 review).
 */
function numberOf(s: string, unit: "kcal" | "g" | "mg"): number | null {
  // L3a review note: a thousands group never starts with 0, so "0,125" is ambiguous (left blank), not 125.
  if (/^[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+)?$/.test(s)) return Number(s.replace(/,/g, ""));
  if (/^\d+,\d{1,2}$/.test(s)) return Number(s.replace(",", "."));
  if (/^\d+\.\d{3}$/.test(s) && unit !== "g") return null;
  if (/^\d+(?:\.\d+)?$/.test(s)) return Number(s);
  return null;
}

function amountOf(value: unknown, unit: "kcal" | "g" | "mg"): number | null {
  let n: number; let given = "";
  if (typeof value === "number") n = value;
  else if (typeof value === "string") {
    const m = /^\s*(?:<\s*)?(\d[\d.,]*)\s*([a-zA-Zµ]*)\s*$/.exec(value);
    if (!m) return null;
    const parsed = numberOf(m[1]!, unit);
    if (parsed === null) return null;
    n = parsed; given = m[2]!.toLowerCase();
    // "<1 g" is how labels print a trace; it reads as 0.5 so it's neither 0 nor a whole gram.
    if (/^\s*</.test(value)) n = n / 2;
  } else return null;
  if (!Number.isFinite(n) || n < 0) return null;
  if (!given) return n;
  // Calories in kJ (European labels print both) are left blank rather than converted: the kcal figure is on the label.
  if (unit === "kcal") return given === "kcal" || given === "cal" || given === "calories" ? n : null;
  if (unit === "g") return given === "g" ? n : given === "mg" ? n / 1000 : null;
  return given === "mg" ? n : given === "g" ? n * 1000 : null;
}

const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;
const text = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Validates the answer (an object, or anything else) into a reading. Never throws. */
export function readLabelAnswer(raw: unknown): LabelReading {
  const r = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const unit: Readonly<Record<LabelField, "kcal" | "g" | "mg">> = { calories: "kcal", proteinG: "g", carbsG: "g", fatG: "g", fiberG: "g", sodiumMg: "mg" };
  const said = new Set(Array.isArray(r.unreadable) ? r.unreadable.filter((f): f is string => typeof f === "string") : []);
  const values = {} as Record<LabelField, number | null>;
  for (const field of LABEL_FIELDS) {
    const n = said.has(field) ? null : amountOf(r[field], unit[field]);
    values[field] = n === null || n > MAX[field] ? null : round(n, field === "sodiumMg" || field === "calories" ? 0 : 1);
  }
  const grams = amountOf(r.servingGrams, "g");
  return {
    name: text(r.name, 80),
    servingText: text(r.servingText, 60),
    servingGrams: grams !== null && grams > 0 && grams <= MAX_SERVING_GRAMS ? round(grams, 1) : null,
    ...values,
    unread: LABEL_FIELDS.filter((f) => values[f] === null),
  };
}

/** The sanity line's thresholds he can choose (default 20): percent, or 0 for off. */
export type LabelSanityPct = 0 | 10 | 20 | 30;
export const LABEL_SANITY_CHOICES: readonly LabelSanityPct[] = [10, 20, 30, 0];

/**
 * Default 5: whether the label's calories and macros disagree by more than `pct` percent (4 kcal per gram of protein
 * and carbs, 9 per gram of fat). False when a number is missing, when the threshold is off, or when both are tiny
 * (under 20 kcal, where rounding on the label alone moves it that much).
 */
export function labelNumbersDisagree(n: { calories: number | null; proteinG: number | null; carbsG: number | null; fatG: number | null }, pct: LabelSanityPct): boolean {
  if (pct === 0 || n.calories === null || n.proteinG === null || n.carbsG === null || n.fatG === null) return false;
  const fromMacros = 4 * n.proteinG + 4 * n.carbsG + 9 * n.fatG;
  if (Math.max(n.calories, fromMacros) < 20) return false;
  const base = Math.max(n.calories, 1);
  return Math.abs(n.calories - fromMacros) / base * 100 > pct;
}
