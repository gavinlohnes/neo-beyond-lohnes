/**
 * GRAYSON-COMING-UP-001 (C3.2, Gavin 2026-11-24): "Show it early". His own lead time on a task, home job or person's
 * date, in whole days, 3 to 60. From that many days before the due date until the day before, the item reads as
 * coming up wherever due-soon items show. Missing means the usual two days. Only he sets it; it is never inferred,
 * and the due date stays true.
 */
export const LEAD_DAYS_MIN = 3;
export const LEAD_DAYS_MAX = 60;
/** The usual due-soon window when an item has no lead time of its own. */
export const DEFAULT_SOON_DAYS = 2;
/** New People dates start here (the campaign plan's gift lead time), one tap to change. */
export const PEOPLE_DATE_LEAD_DAYS = 14;

/** The chips: None, 3 days, 1 week, 2 weeks. Any other whole number 3 to 60 goes in Other. */
export const LEAD_CHOICES: readonly { days: number | null; label: string }[] = [
  { days: null, label: "None" },
  { days: 3, label: "3 days" },
  { days: 7, label: "1 week" },
  { days: 14, label: "2 weeks" },
];

export function isValidLeadDays(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= LEAD_DAYS_MIN && value <= LEAD_DAYS_MAX;
}

/** "1 week early", "2 weeks early", "10 days early". */
export function describeLead(days: number): string {
  if (days % 7 === 0) { const weeks = days / 7; return `${weeks} ${weeks === 1 ? "week" : "weeks"} early`; }
  return `${days} days early`;
}

const daysUntil = (today: string, iso: string) => Math.round((Date.parse(`${iso}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);

/**
 * Inside its own lead time and more than the usual two days out: the item reads "Coming up". Within two days it's an
 * ordinary due-soon item; on or past the due date it's due. A missing or malformed lead time is never coming up.
 */
export function isComingUp(item: { dueAt?: string; leadDays?: number }, today: string): boolean {
  if (!item.dueAt || !isValidLeadDays(item.leadDays)) return false;
  const days = daysUntil(today, item.dueAt);
  return days > DEFAULT_SOON_DAYS && days <= item.leadDays;
}
