import { useEffect, useId, useState } from "react";
import { readGarminWorkoutSettings, saveGarminWorkoutSettings, type GarminWorkoutSettings as Settings } from "../../../application/externalWorkouts";
import { GARMIN_WORKOUT_KINDS } from "../../../domain/health/workoutImport";

export function GarminWorkoutSettings({ active = true, onChanged }: { active?: boolean; onChanged?: () => void } = {}) {
  const headingId = useId();
  const [settings, setSettings] = useState(readGarminWorkoutSettings);
  const [status, setStatus] = useState("");
  useEffect(() => { if (active) setSettings(readGarminWorkoutSettings()); }, [active]);
  function save(patch: Partial<Settings> | null) {
    try {
      saveGarminWorkoutSettings(patch ? { ...readGarminWorkoutSettings(), ...patch } : null);
      setSettings(readGarminWorkoutSettings());
      onChanged?.();
      setStatus(patch ? "Garmin workout settings saved." : "Garmin workout settings reset.");
    } catch {
      setStatus("Garmin workout settings couldn't be saved.");
    }
  }
  // 360 px sweep, Dec 25: the four selects use the shared input style, so each is 44 px tall and 16 px text (they were 19 px).
  return <section className="card" aria-labelledby={headingId}>
    <h3 id={headingId}>GARMIN WORKOUTS</h3>
    <label><input type="checkbox" checked={settings.sync} onChange={(e) => save({ sync: e.currentTarget.checked })} /> Include workouts in SYNC GARMIN</label>
    <p><label>Workout history to sync <select className="input" value={settings.historyDays} onChange={(e) => save({ historyDays: Number(e.currentTarget.value) })}>
      {[30, 90, 365].map((days) => <option key={days} value={days}>{days} days</option>)}
    </select></label></p>
    <fieldset><legend>Workout kinds</legend>
      {GARMIN_WORKOUT_KINDS.map((kind) => <div key={kind}><label>
        <input type="checkbox" checked={settings.kinds.includes(kind)} onChange={(e) =>
          save({ kinds: e.currentTarget.checked ? [...settings.kinds, kind] : settings.kinds.filter((option) => option !== kind) })} /> {kind.toLowerCase()}
      </label></div>)}
    </fieldset>
    <p><label>Match sessions with <select className="input" value={settings.overlap} onChange={(e) => save({ overlap: e.currentTarget.value === "any" ? "any" : "half" })}>
      <option value="half">At least half overlap</option><option value="any">Any overlap</option>
    </select></label></p>
    <p><label>Distance and pace <select className="input" value={settings.units} onChange={(e) => save({ units: e.currentTarget.value === "km" ? "km" : "mi" })}>
      <option value="mi">Miles</option><option value="km">Kilometers</option>
    </select></label></p>
    <p><label>Weeks shown in RUNS <select className="input" value={settings.weeks} onChange={(e) => save({ weeks: Number(e.currentTarget.value) })}>
      {Array.from({ length: 52 }, (_, index) => index + 1).map((week) => <option key={week} value={week}>{week}</option>)}
    </select></label></p>
    <p><label><input type="checkbox" checked={settings.standard} onChange={(e) => save({ standard: e.currentTarget.checked })} /> Show the 1.5-mile estimate from Garmin pace</label></p>
    <button type="button" className="btn-secondary" onClick={() => save(null)}>RESET GARMIN WORKOUT SETTINGS</button>
    <p role="status">{status}</p>
  </section>;
}
