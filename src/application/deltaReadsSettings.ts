import { DELTA_READS, findRow, stateOf, type DeltaReadState, type StoredDeltaReads } from "../domain/deltaReads";

/**
 * GRAYSON-DELTA-READS-001 slice A: his choice per row of what Delta may read. Only changed rows are stored, so a row he
 * never touched follows its default. Travels with backups (settingsTransfer's TRAVELLING_SETTINGS). Reads never
 * throw; a bad value reads as "nothing changed".
 */
export const DELTA_READS_KEY = "beyond.deltaReads.v1";
const STATES: readonly DeltaReadState[] = ["ALWAYS", "PERSONAL", "NEVER"];

export function getDeltaReads(): StoredDeltaReads {
  try {
    const raw = localStorage.getItem(DELTA_READS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    const rows = parsed && typeof parsed === "object" ? (parsed as { rows?: unknown }).rows : null;
    if (!rows || typeof rows !== "object") return {};
    const out: Record<string, DeltaReadState> = {};
    for (const [id, state] of Object.entries(rows as Record<string, unknown>)) {
      const row = findRow(id);
      if (row && typeof state === "string" && (STATES as readonly string[]).includes(state) && row.states.includes(state as DeltaReadState)) out[id] = state as DeltaReadState;
    }
    return out;
  } catch { return {}; }
}

function save(rows: StoredDeltaReads): void {
  try {
    if (Object.keys(rows).length === 0) localStorage.removeItem(DELTA_READS_KEY);
    else localStorage.setItem(DELTA_READS_KEY, JSON.stringify({ rows }));
  } catch { /* Storage may be unavailable. */ }
}

/** Sets one row. Returns what it was, for UNDO. A row's default isn't stored. */
export function setDeltaRead(id: string, state: DeltaReadState): DeltaReadState {
  const row = findRow(id);
  if (!row) throw new Error(`DELTA_READ_UNKNOWN: ${id}`);
  if (!row.states.includes(state)) throw new Error(`DELTA_READ_STATE_NOT_OFFERED: ${id} can't be ${state}.`);
  const current = getDeltaReads();
  const before = stateOf(row, current);
  const next: Record<string, DeltaReadState> = { ...current };
  if (state === row.default) delete next[id]; else next[id] = state;
  save(next);
  return before;
}

/** Every row with its effective state, for the page. */
export function describeDeltaReads(): { id: string; state: DeltaReadState }[] {
  const stored = getDeltaReads();
  return DELTA_READS.map((r) => ({ id: r.id, state: stateOf(r, stored) }));
}
