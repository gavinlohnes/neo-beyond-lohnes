import { YOUR_NUMBERS, type YourNumberId } from "../domain/yourNumbers";

/**
 * GRAYSON-TEACH-DEFAULTS-001: `localStorage` `beyond.teachDefaults.v1`. Whether Delta suggests his numbers at all (on
 * by default), each number's NOT NOW (the latest fix it had seen; it asks again after three newer ones), and the numbers
 * he said DON'T ASK ABOUT THIS for. Rest memory has no dates, so NOT NOW on the rest number keeps the exercises it had
 * counted instead. Travels in the backup (settingsTransfer.ts). Never throws.
 */
export const TEACH_DEFAULTS_KEY = "beyond.teachDefaults.v1";
export interface TeachDefaultsSettings {
  on: boolean;
  notNow: Partial<Record<YourNumberId, string>>;
  never: YourNumberId[];
  restNotNow: string[];
}
export const DEFAULT_TEACH_DEFAULTS: TeachDefaultsSettings = { on: true, notNow: {}, never: [], restNotNow: [] };
const IDS = new Set<string>(YOUR_NUMBERS.map((d) => d.id));
const isId = (v: unknown): v is YourNumberId => typeof v === "string" && IDS.has(v);

export function parseTeachDefaults(raw: unknown): TeachDefaultsSettings {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_TEACH_DEFAULTS, notNow: {}, never: [], restNotNow: [] };
  const r = raw as Record<string, unknown>;
  const notNow: Partial<Record<YourNumberId, string>> = {};
  if (r.notNow && typeof r.notNow === "object") {
    for (const [id, at] of Object.entries(r.notNow as Record<string, unknown>)) if (isId(id) && typeof at === "string" && Number.isFinite(Date.parse(at))) notNow[id] = at;
  }
  return {
    on: r.on !== false,
    notNow,
    never: Array.isArray(r.never) ? [...new Set(r.never.filter(isId))] : [],
    restNotNow: Array.isArray(r.restNotNow) ? [...new Set(r.restNotNow.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length < 200))].slice(0, 500) : [],
  };
}

export function readTeachDefaults(): TeachDefaultsSettings {
  try { return parseTeachDefaults(JSON.parse(localStorage.getItem(TEACH_DEFAULTS_KEY) ?? "null")); } catch { return parseTeachDefaults(null); }
}

/** False when storage is blocked. */
export function writeTeachDefaults(settings: TeachDefaultsSettings): boolean {
  try { localStorage.setItem(TEACH_DEFAULTS_KEY, JSON.stringify(parseTeachDefaults(settings))); return true; } catch { return false; }
}
