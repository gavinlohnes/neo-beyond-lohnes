/** User-owned review records; facts/choices, never Engine recommendations. */
export type WeeklyFocus =
  | { kind: "WEIGHT_DAYS" | "PROTEIN_DAYS" | "TRAINING_SESSIONS" | "PROTEIN_TARGET_DAYS"; target: number; text: string; suggested?: true | undefined }
  /** GRAYSON-WEEKLY-ACTION-001: days that reached his brisk goal; `goal` is the goal he had when he chose it. */
  | { kind: "BRISK_DAYS"; target: number; goal: number; text: string; suggested?: true | undefined }
  | { kind: "CUSTOM"; text: string };
export type WeeklyCountFocus = Exclude<WeeklyFocus, { kind: "CUSTOM" }>;
export interface WeeklyReviewPayload {
  weekStart: string;
  weekEnd: string;
  note: string;
  focus: WeeklyFocus | null;
  supersedes?: string;
}
export interface WeeklyReviewRecord extends WeeklyReviewPayload {
  id: string;
  recordedAt: string;
  seq?: number;
}
export interface ReviewWeek { start: string; end: string }
