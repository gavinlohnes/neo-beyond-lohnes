import { INSIDE_ROWS, type InsideRowId } from "../domain/inside";

/**
 * INSIDE-001: which rows he asks himself. Anxiety, self-talk and enjoyment start on; grip and functioning start off.
 * Only changed rows are stored. Travels with backups. Reads never throw.
 */
export const INSIDE_ROWS_KEY = "beyond.inside.rows.v1";

export function getInsideRowsOn(): Set<InsideRowId> {
  let saved: Record<string, unknown> = {};
  try { const raw = localStorage.getItem(INSIDE_ROWS_KEY); const parsed: unknown = raw ? JSON.parse(raw) : null; if (parsed && typeof parsed === "object") saved = parsed as Record<string, unknown>; } catch { /* default */ }
  return new Set(INSIDE_ROWS.filter((r) => typeof saved[r.id] === "boolean" ? saved[r.id] : r.defaultOn).map((r) => r.id));
}

export function setInsideRowOn(id: InsideRowId, on: boolean): void {
  const row = INSIDE_ROWS.find((r) => r.id === id);
  if (!row) return;
  let saved: Record<string, boolean> = {};
  try { const raw = localStorage.getItem(INSIDE_ROWS_KEY); const parsed: unknown = raw ? JSON.parse(raw) : null; if (parsed && typeof parsed === "object") saved = { ...(parsed as Record<string, boolean>) }; } catch { /* default */ }
  if (on === row.defaultOn) delete saved[id]; else saved[id] = on;
  try { if (Object.keys(saved).length) localStorage.setItem(INSIDE_ROWS_KEY, JSON.stringify(saved)); else localStorage.removeItem(INSIDE_ROWS_KEY); } catch { /* unavailable */ }
}
