import { useState } from "react";
import { MEAL_REPEAT_WINDOWS, readMealRepeatWindow, writeMealRepeatWindow, type MealRepeatWindow } from "../../../application/mealRepeat";

const windowWords = (minutes: number) => minutes < 60 ? `${minutes} minutes` : minutes === 60 ? "1 hour" : `${minutes / 60} hours`;

/**
 * GRAYSON-SAVED-MEALS-001 L18b: how long after a saved meal is logged a second Log of it asks first ("Logged at 7:42 PM,
 * 6 minutes ago. Log it again?"). 1 hour by default, 15 minutes to 4 hours, or Off. Saved as soon as it changes, on this
 * phone; it travels with backups.
 */
export function MealRepeatSetting() {
  const [minutes, setMinutes] = useState<MealRepeatWindow | null>(readMealRepeatWindow);
  return <label className="meta" style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between", minHeight: 44 }} data-meal-repeat-setting>
    Ask before logging a meal again within
    <select className="input" style={{ width: "auto" }} aria-label="Ask before logging a meal again within" value={minutes ?? "off"} onChange={(e) => {
      const next = e.target.value === "off" ? null : Number(e.target.value) as MealRepeatWindow;
      writeMealRepeatWindow(next);
      setMinutes(next);
    }}>
      {MEAL_REPEAT_WINDOWS.map((m) => <option key={m} value={m}>{windowWords(m)}</option>)}
      <option value="off">Off (never ask)</option>
    </select>
  </label>;
}
