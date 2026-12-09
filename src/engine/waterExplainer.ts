export interface WaterDay {
  carbs?: number;
  sodium?: number;
  sleepMinutes?: number;
}

function aboveUsual(value: number | undefined, typical: readonly (number | undefined)[]): boolean {
  if (value === undefined) return false;
  const sorted = typical.filter((n): n is number => n !== undefined).sort((a, b) => a - b);
  const upperQuarter = sorted[Math.ceil(sorted.length * 0.75) - 1];
  return upperQuarter !== undefined && value > upperQuarter;
}

export function waterExplanation(jump: number, swing: number | undefined, multiplier: number, yesterday: WaterDay, typical: readonly WaterDay[]): string | null {
  if (jump <= (swing === undefined ? 2 : swing * multiplier)) return null;
  if (aboveUsual(yesterday.carbs, typical.map((d) => d.carbs))) return "Yesterday's carbs were higher than usual. Each gram of stored carbs holds about 3 to 4 g of water, so the scale jumps for a day or two.";
  if (aboveUsual(yesterday.sodium, typical.map((d) => d.sodium))) return "Yesterday was saltier than usual. Salt holds water for a day or two.";
  if (yesterday.sleepMinutes !== undefined && yesterday.sleepMinutes < 390) return "Short sleep can hold water for a day.";
  return "One weigh-in moves with water and food. Your trend barely moved.";
}
