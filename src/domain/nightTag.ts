/**
 * GRAYSON-NIGHT-DEBRIEF-001 (Night Loop piece 2; Gavin, 2026-12-28: "Build the Night Loop"; slice B of
 * GRAYSON-SHIFT-TIMELINE-001): his own one-word read of the night, picked after the shift. Three plain words, none of
 * them good or bad; nothing is preselected and nothing is scored or counted against him.
 */
export const NIGHT_TAGS = ["CALM", "NORMAL", "BUSY"] as const;
export type NightTag = (typeof NIGHT_TAGS)[number];
export const NIGHT_TAG_LABEL: Record<NightTag, string> = { CALM: "Calm", NORMAL: "Normal", BUSY: "Busy" };

/** NIGHT_TAG_SET's payload: the whole value (latest wins). `tag: null` takes it off; UNDO names the event it undoes. */
export interface NightTagSetPayload {
  commandId: string;
  tag: NightTag | null;
  undoesEventId?: string;
}
