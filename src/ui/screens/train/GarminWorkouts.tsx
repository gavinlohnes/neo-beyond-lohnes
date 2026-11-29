import { getGarminTraining } from "../../../application/garminTrainingQueries";
import { useCallback, useEffect, useState } from "react";
import { editExternalWorkout, type GarminWorkoutSettings } from "../../../application/externalWorkouts";
import { countGarminRun, undoCountGarminRun } from "../../../application/runningCommands";
import { GARMIN_WORKOUT_KINDS, type ExternalWorkout } from "../../../domain/health/workoutImport";
import { describeError } from "../../errorMessage";

export const garminKind = (row: ExternalWorkout) => row.edit?.kind ?? row.kind;
const meterPerMile = 1609.344;
const elapsed = (row: ExternalWorkout) => (Date.parse(row.endTime) - Date.parse(row.startTime)) / 1000;
const clock = (seconds: number) => {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};
const pace = (row: ExternalWorkout) => row.distanceMeters && row.distanceMeters > 0
  ? elapsed(row) / row.distanceMeters : null;

export function garminNumbers(row: ExternalWorkout, units: GarminWorkoutSettings["units"], strength = false) {
  const scale = units === "mi" ? meterPerMile : 1000;
  const secondsPerMeter = pace(row);
  const kind = garminKind(row);
  return [
    !strength && row.distanceMeters ? `${(row.distanceMeters / scale).toFixed(2)} ${units}` : null,
    !strength && secondsPerMeter ? `${clock(secondsPerMeter * scale)} /${units}` : null,
    !secondsPerMeter && (kind === "RUN" || kind === "WALK") ? "Distance and pace unavailable" : null,
    row.heartRateAvgBpm === null ? null : `${row.heartRateAvgBpm} bpm average`,
    row.heartRateMaxBpm === null ? null : `${row.heartRateMaxBpm} bpm max`,
  ].filter(Boolean).join(" · ");
}

export function useGarminTraining(active: boolean) {
  const [data, setData] = useState<Awaited<ReturnType<typeof getGarminTraining>> | null>(null);
  const [error, setError] = useState("");
  const [undo, setUndo] = useState<{ run: () => Promise<void> } | null>(null);
  const refresh = useCallback(async () => {
    try { setData(await getGarminTraining()); setError(""); }
    catch (cause) { setError(describeError(cause, "Garmin workout history couldn't be read.")); }
  }, []);
  useEffect(() => { if (active) void refresh(); }, [active, refresh]);
  async function undoEdit() {
    if (!undo) return;
    try { await undo.run(); setUndo(null); await refresh(); }
    catch (cause) { setError(describeError(cause, "That edit couldn't be undone.")); }
  }
  return { data, error, refresh, undo, setUndo, undoEdit };
}

export function GarminWorkoutCard({ row, settings, linked, next, refresh, setUndo }: {
  row: ExternalWorkout;
  settings: GarminWorkoutSettings;
  linked: boolean;
  next?: { week: number; run: number } | undefined;
  refresh: () => Promise<void>;
  setUndo: (undo: { run: () => Promise<void> }) => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const kind = garminKind(row);
  const label = kind === "OTHER" ? "workout" : kind.toLowerCase();
  async function act(action: () => Promise<void>, reread = true) {
    setBusy(true);
    setError("");
    try { await action(); if (reread) await refresh(); }
    catch (cause) { setError(describeError(cause, "That Garmin workout couldn't be updated.")); }
    finally { setBusy(false); }
  }
  function edit(change: NonNullable<ExternalWorkout["edit"]>) {
    void act(async () => setUndo({ run: await editExternalWorkout(row.id, change) }));
  }
  return <article className="card record-card">
    <h4 className="card-title">{linked ? "With Garmin" : `Garmin ${label}`}</h4>
    {error && <p role="alert">{error}</p>}
    {row.edit?.removed ? <p className="meta">Removed.</p> : <>
      {!linked && !row.edit?.hidden && <p className="meta">{new Date(row.startTime).toLocaleDateString()} · {clock(elapsed(row))}
        {row.title ? ` · ${row.title}` : ""}</p>}
      {!row.edit?.hidden && <p className="card-body">{garminNumbers(row, settings.units, linked && kind === "STRENGTH") ||
        (kind === "RUN" || kind === "WALK" ? "Distance and pace unavailable." : "No heart rate available.")}</p>}
      {!linked && !row.edit?.hidden && row.activeCaloriesKcal !== null && <p className="meta">{row.activeCaloriesKcal} active kcal reported by Garmin</p>}
      {next && kind === "RUN" && !linked && !row.edit?.hidden && !row.counted && <button type="button" className="btn-secondary" disabled={busy}
        onClick={() => void act(async () => {
          const eventId = await countGarminRun(row.id, next);
          setUndo({ run: () => undoCountGarminRun(row.id, eventId) });
        })}>COUNT AS WEEK {next.week}, RUN {next.run}</button>}
      {row.counted && <p className="meta">Counted toward your running plan.</p>}
      <details>
        <summary>{row.edit?.hidden ? "Hidden Garmin workout" : "Edit Garmin workout"}</summary>
        <label>Kind <select value={kind} disabled={busy} onChange={(e) => edit({ kind: e.currentTarget.value as typeof kind })}>
          {GARMIN_WORKOUT_KINDS.map((option) => <option key={option} value={option}>{option.toLowerCase()}</option>)}
        </select></label>
        <button type="button" className="chip" disabled={busy} onClick={() => edit({ hidden: !row.edit?.hidden })}>{row.edit?.hidden ? "Show" : "Hide"}</button>
        {linked && <button type="button" className="chip" disabled={busy} onClick={() => edit({ unlinked: true })}>Unlink</button>}
        {row.edit?.unlinked && <button type="button" className="chip" disabled={busy} onClick={() => edit({ unlinked: false })}>Allow matching</button>}
        <button type="button" className="chip" disabled={busy} onClick={() => edit({ removed: true })}>Remove</button>
      </details>
    </>}
  </article>;
}

export function useGarminRunsProgress(active: boolean) {
  const { data, error } = useGarminTraining(active);
  const cutoff = data ? Date.now() - data.settings.weeks * 7 * 86400000 : 0;
  const garmin = data?.workouts.filter((row) => !row.edit?.hidden && !row.edit?.removed && garminKind(row) === "RUN") ?? [];
  const bySession = new Map(garmin.flatMap((row) => {
    const id = data?.matches.get(row.id);
    return id ? [[id, row] as const] : [];
  }));
  const rows = [
    ...garmin.filter((row) => !data?.matches.has(row.id)).map((row) => ({
      id: row.id, date: row.startTime, time: elapsed(row), garmin: row, source: "Garmin run",
    })),
    ...(data?.running.history ?? []).map((row) => ({
      id: row.id, date: row.startedAt, time: row.completedSeconds, garmin: bySession.get(row.id),
      source: bySession.has(row.id) ? "Run with Garmin" : "Run",
    })),
  ].filter((row) => Date.parse(row.date) >= cutoff).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const best = rows.reduce<typeof rows[number] | null>((current, row) => {
    const rate = row.garmin && pace(row.garmin);
    if (!rate || (row.garmin?.distanceMeters ?? 0) < 1.5 * meterPerMile) return current;
    return !current?.garmin || rate < (pace(current.garmin) ?? Infinity) ? row : current;
  }, null);
  const bestPace = best?.garmin ? pace(best.garmin) : null;
  const standardTime = data?.settings.standard && bestPace !== null ? clock(bestPace * 1.5 * meterPerMile) : null;
  return { data, error, rows, best, standardTime };
}

export function GarminRunsProgress({ progress }: { progress: ReturnType<typeof useGarminRunsProgress> }) {
  const { data, error, rows, best } = progress;
  return <section className="card" aria-labelledby="garmin-runs-heading">
    <h2 id="garmin-runs-heading" className="section-label">RUNS</h2>
    {error ? <p role="alert">{error}</p> : !data ? <p className="meta">Loading runs…</p> :
      rows.length === 0 ? <p className="meta">No runs in the last {data.settings.weeks} weeks.</p> :
      <ul className="record-cards">{rows.map((row) => <li key={row.id} className="record-card">
        <p className="card-title">{new Date(row.date).toLocaleDateString()} · {row.source}{best?.id === row.id ? " · best" : ""}</p>
        <p className="meta">{clock(row.time)} · {row.garmin && garminNumbers(row.garmin, data.settings.units) || "Distance and pace unavailable"}</p>
      </li>)}</ul>}
  </section>;
}
