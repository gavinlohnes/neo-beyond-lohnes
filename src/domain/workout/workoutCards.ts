import type { MuscleGroup } from "./exerciseLibrary";
import type { ExercisePrescription } from "./types";

/**
 * GRAYSON-WORKOUT-CARDS-001: the pure parts of TRAIN's Workouts screen. Each workout he has is a card with about how
 * long it takes, what it works and when he last did it; an "I have" chip shows only the cards that fit. Nothing here
 * reads storage: the muscle lookup and the dates come in as arguments.
 */

export type WorkoutCardKind = "GYM" | "HOME" | "STRETCH" | "RUN" | "CARDIO";
export const WORKOUT_CARD_GROUPS: readonly WorkoutCardKind[] = ["GYM", "HOME", "STRETCH", "RUN", "CARDIO"];

/** The "I have" chips after Any, in minutes. */
export const WORKOUT_TIME_CHIPS = [15, 25, 40, 60] as const;
export type WorkoutTimeChip = (typeof WORKOUT_TIME_CHIPS)[number] | null;

/** A stretch's, a run's or a cardio session's length in whole minutes (at least 1); null when it has no length. */
export function wholeMinutes(seconds: number): number | null {
  return Number.isFinite(seconds) && seconds > 0 ? Math.max(1, Math.round(seconds / 60)) : null;
}

/** "about 45 min", or "Time unknown" when the estimate is null (an empty routine). */
export function describeCardMinutes(minutes: number | null): string {
  return minutes === null ? "Time unknown" : `about ${minutes} min`;
}

/**
 * Up to three muscle groups by set count, most first ("Chest, back, arms"). An exercise with no group is left out of
 * the count; with none grouped the line says "Strength". Ties keep the routine's own order.
 */
export function describeWorkedGroups(
  exercises: readonly Pick<ExercisePrescription, "exerciseId" | "sets">[],
  groupOf: (exerciseId: string) => MuscleGroup | null,
  max = 3,
): string {
  const counts = new Map<MuscleGroup, number>();
  for (const exercise of exercises) {
    const group = groupOf(exercise.exerciseId);
    if (!group) continue;
    counts.set(group, (counts.get(group) ?? 0) + Math.max(0, exercise.sets));
  }
  const top = [...counts.entries()].filter(([, sets]) => sets > 0)
    .map(([group, sets], order) => ({ group, sets, order }))
    .sort((a, b) => b.sets - a.sets || a.order - b.order)
    .slice(0, max)
    .map(({ group }, index) => (index === 0 ? group : group.toLowerCase()));
  return top.length ? top.join(", ") : "Strength";
}

/** Whether a card shows under a chip: Any shows every card; a chip only cards whose minutes are known and fit. */
export function fitsChip(minutes: number | null, chip: WorkoutTimeChip): boolean {
  return chip === null || (minutes !== null && minutes <= chip);
}

export function cardsThatFit<T extends { minutes: number | null }>(cards: readonly T[], chip: WorkoutTimeChip): T[] {
  return cards.filter((card) => fitsChip(card.minutes, chip));
}

/**
 * The line when a chip leaves nothing: "Nothing fits in 15 minutes. The shortest is Stretch, about 20 min." Null when
 * something fits, under Any, or when there are no cards at all.
 */
export function nothingFitsLine(cards: readonly { name: string; minutes: number | null }[], chip: WorkoutTimeChip): string | null {
  if (chip === null || cards.length === 0 || cardsThatFit(cards, chip).length > 0) return null;
  const timed = cards.filter((card): card is { name: string; minutes: number } => card.minutes !== null);
  if (!timed.length) return `Nothing fits in ${chip} minutes.`;
  const shortest = timed.reduce((best, card) => (card.minutes < best.minutes ? card : best));
  return `Nothing fits in ${chip} minutes. The shortest is ${shortest.name}, about ${shortest.minutes} min.`;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayNumber = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y!, m! - 1, d!) / 86_400_000;
};

/**
 * When he last did it, from his lived days (YYYY-MM-DD): "Done tonight" on today's day, "Last done Thu" within the
 * past six days, "Last done Dec 2" before that, "Not done yet" with none.
 */
export function describeLastDone(lastDate: string | null, today: string): { text: string; today: boolean } {
  if (!lastDate) return { text: "Not done yet", today: false };
  const ago = dayNumber(today) - dayNumber(lastDate);
  if (ago <= 0) return { text: "Done tonight", today: true };
  const day = new Date(dayNumber(lastDate) * 86_400_000);
  if (ago < 7) return { text: `Last done ${WEEKDAYS[day.getUTCDay()]}`, today: false };
  return { text: `Last done ${MONTHS[day.getUTCMonth()]} ${day.getUTCDate()}`, today: false };
}
