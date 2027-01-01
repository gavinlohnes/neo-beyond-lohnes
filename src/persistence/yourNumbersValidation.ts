import { isValidYourNumber, YOUR_NUMBER_CHANGES_KEPT, YOUR_NUMBER_DEFAULTS, YOUR_NUMBER_PAIRS, YOUR_NUMBERS, type YourNumberChange, type YourNumberId, type YourNumbersStore } from "../domain/yourNumbers";

/**
 * GRAYSON-YOUR-NUMBERS-001: the Your numbers store, `localStorage` `beyond.yourNumbers.v1`. Only his overrides are
 * saved, with his last 20 changes. Configuration, not history, so no event (the same choice as the caffeine cut-off).
 * It travels in the backup's settings block (settingsTransfer.ts). An unknown id is dropped; a value out of range or
 * off its step is dropped back to the default, never clamped. A pair out of order (red sleep at or above amber) drops
 * the lower one back to its default. Never throws.
 */
export const YOUR_NUMBERS_KEY = "beyond.yourNumbers.v1";
const IDS = new Set<string>(YOUR_NUMBERS.map((d) => d.id));
const isId = (v: unknown): v is YourNumberId => typeof v === "string" && IDS.has(v);
const isIso = (v: unknown): v is string => typeof v === "string" && Number.isFinite(Date.parse(v));

export function parseYourNumbersStore(raw: unknown): YourNumbersStore {
  const out: YourNumbersStore = { values: {}, changes: [] };
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Record<string, unknown>;
  if (r.values && typeof r.values === "object") {
    for (const [id, value] of Object.entries(r.values as Record<string, unknown>)) {
      if (isId(id) && isValidYourNumber(id, value)) out.values[id] = value;
    }
    for (const [low, high] of YOUR_NUMBER_PAIRS) {
      const values = { ...YOUR_NUMBER_DEFAULTS, ...out.values };
      if (values[low] >= values[high]) {
        delete out.values[low];
        if ({ ...YOUR_NUMBER_DEFAULTS, ...out.values }[low] >= values[high]) delete out.values[high];
      }
    }
  }
  if (Array.isArray(r.changes)) {
    out.changes = r.changes.filter((c): c is YourNumberChange => {
      if (!c || typeof c !== "object") return false;
      const x = c as Record<string, unknown>;
      return isId(x.id) && isValidYourNumber(x.id, x.from) && isValidYourNumber(x.id, x.to) && isIso(x.at);
    }).map(({ id, from, to, at, source }) => ({ id, from, to, at, ...(source === "DELTA" ? { source } : {}) })).slice(-YOUR_NUMBER_CHANGES_KEPT);
  }
  return out;
}

export function readYourNumbersStore(): YourNumbersStore {
  try { return parseYourNumbersStore(JSON.parse(localStorage.getItem(YOUR_NUMBERS_KEY) ?? "null")); } catch { return { values: {}, changes: [] }; }
}

/** False when storage is blocked; the caller says so. */
export function writeYourNumbersStore(store: YourNumbersStore): boolean {
  try {
    if (!Object.keys(store.values).length && !store.changes.length) localStorage.removeItem(YOUR_NUMBERS_KEY);
    else localStorage.setItem(YOUR_NUMBERS_KEY, JSON.stringify(parseYourNumbersStore(store)));
    return true;
  } catch { return false; }
}
