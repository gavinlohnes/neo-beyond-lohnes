/**
 * GRAYSON-GYM-EQUIPMENT-001: the kinds of equipment his gym doesn't have. SWAP's suggestions and the block review's
 * same-muscle swap leave out library moves that use them; his own exercises always stay. A view setting kept on this
 * phone only, like the body map's chips (not in backups). Reads never throw; a bad value reads as nothing marked.
 */
export const GYM_EQUIPMENT_KEY = "beyond.gymEquipment.v1";
/** Every kind in the library besides bodyweight, which needs nothing. */
export const GYM_EQUIPMENT_KINDS = ["Barbell", "Dumbbell", "Machine", "Cable", "Kettlebell", "Ab Wheel"] as const;
export type GymEquipmentKind = (typeof GYM_EQUIPMENT_KINDS)[number];

export function getMissingEquipment(): GymEquipmentKind[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(GYM_EQUIPMENT_KEY) ?? "null");
    const list = raw && typeof raw === "object" && Array.isArray((raw as { missing?: unknown }).missing) ? (raw as { missing: unknown[] }).missing : [];
    return GYM_EQUIPMENT_KINDS.filter((kind) => list.includes(kind));
  } catch { return []; }
}

export function setMissingEquipment(missing: readonly string[]): void {
  const clean = GYM_EQUIPMENT_KINDS.filter((kind) => missing.includes(kind));
  try {
    if (clean.length) localStorage.setItem(GYM_EQUIPMENT_KEY, JSON.stringify({ missing: clean }));
    else localStorage.removeItem(GYM_EQUIPMENT_KEY);
  } catch { /* Storage may be unavailable. */ }
}

/** "none" or "Barbell, Kettlebell", for the SWAP sheet's line. */
export function describeMissingEquipment(missing: readonly string[]): string {
  return missing.length ? missing.join(", ") : "none";
}
