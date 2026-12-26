import type { DomainEvent } from "./common/types";

/**
 * GRAYSON-EDITED-MARK-001: which logged values he fixed, and each fix, oldest first, from the correction events the app
 * already keeps. Pure. Only his own fixes count (source USER): Garmin following its newer data (SYSTEM) isn't an edit
 * of his. Check-ins have their own chains (checkInChains) and sets keep describeSetFix, so neither is read here. An
 * entry removed and put back isn't a fix.
 */
export const EDITED_KINDS = {
  SLEEP_LOG_CORRECTED: "sleep", BODYWEIGHT_LOG_CORRECTED: "weight", PROTEIN_LOG_CORRECTED: "protein", WATER_LOG_CORRECTED: "water",
  MEAL_LOG_CORRECTED: "meal", MEASUREMENT_LOG_CORRECTED: "measurement", SHOT_LOG_CORRECTED: "shot",
  RUNNING_SESSION_CORRECTED: "run", PROGRESS_PHOTO_CORRECTED: "photo",
} as const;
export type EditedKind = (typeof EDITED_KINDS)[keyof typeof EDITED_KINDS];

export interface EditedValue {
  /** The event that logged the value: the one a list shows as the entry. */
  root: DomainEvent;
  kind: EditedKind;
  /** His fixes to it, oldest first. */
  fixes: DomainEvent[];
}

const isFix = (e: DomainEvent): e is DomainEvent & { type: keyof typeof EDITED_KINDS } => Object.hasOwn(EDITED_KINDS, e.type);
const order = (a: DomainEvent, b: DomainEvent) => a.occurredAt.localeCompare(b.occurredAt) || (a.seq ?? 0) - (b.seq ?? 0);

/** The event a fix belongs to, by the id its payload names. */
function rootOf(fix: DomainEvent, byId: ReadonlyMap<string, DomainEvent>, events: readonly DomainEvent[]): DomainEvent | undefined {
  const p = fix.payload as { originalEventId?: string; rootEventId?: string; runningSessionId?: string; photoId?: string };
  if (p.originalEventId) return byId.get(p.originalEventId);
  if (p.rootEventId) return byId.get(p.rootEventId);
  if (fix.type === "RUNNING_SESSION_CORRECTED" && p.runningSessionId) {
    return events.find((e) => e.type === "RUNNING_SESSION_ENDED" && (e.payload as { runningSessionId?: string }).runningSessionId === p.runningSessionId);
  }
  if (fix.type === "PROGRESS_PHOTO_CORRECTED" && p.photoId) {
    return events.find((e) => e.type === "PROGRESS_PHOTO_ADDED" && (e.payload as { photoId?: string }).photoId === p.photoId);
  }
  return undefined;
}

/** Every value he fixed among these events, by its root event's id. A fix whose root isn't among them is left out. */
export function editedValues(events: readonly DomainEvent[]): Map<string, EditedValue> {
  const byId = new Map(events.map((e) => [e.id, e]));
  const out = new Map<string, EditedValue>();
  for (const fix of [...events].filter(isFix).sort(order)) {
    if (fix.source !== "USER") continue;
    const root = rootOf(fix, byId, events);
    if (!root) continue;
    const found = out.get(root.id) ?? { root, kind: EDITED_KINDS[fix.type], fixes: [] };
    found.fixes.push(fix);
    out.set(root.id, found);
  }
  return out;
}
