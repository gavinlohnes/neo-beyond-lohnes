import { useEffect, useRef, useState } from "react";
import { getGarminNights, getSleepRevisionHistory, getUnfiledGarminSleep, type GarminNight } from "../../../application/externalSleepQueries";
import { setGarminSleepOverride, undoGarminSleepOverride, type GarminSleepOverrideUndo } from "../../../application/externalSleepCommands";
import { ownTimesProblem, sleepDurations, type ExternalSleepRevision, type GarminSleepMark, type GarminSleepOverrideMode, type GarminSleepUnfiled } from "../../../domain/health/sleepImport";
import { hoursMinutes, localDayTime, localTime } from "./healthFormat";
import { TimeBox } from "../../components/TimeBox";

/** GRAYSON-SLEEP-WRONG-001: what a mark says on the night. */
export function markLine(mark: GarminSleepMark): string {
  if (mark.mode === "SET_ASIDE" || !mark.own) return "Set aside by you.";
  return `Your times: ${localTime(mark.own.startTime)} → ${localTime(mark.own.endTime)}, ${hoursMinutes(mark.own.asleepMinutes)} asleep.`;
}

export function SleepEvidence({ revision, unfiled, night, onChanged }: {
  revision: ExternalSleepRevision; unfiled?: GarminSleepUnfiled | undefined;
  /** With these, the night offers NOT RIGHT? (GRAYSON-SLEEP-WRONG-001). */
  night?: GarminNight | undefined; onChanged?: (() => void) | undefined;
}) {
  const [history, setHistory] = useState<ExternalSleepRevision[] | null>(null);
  const [error, setError] = useState(false);
  const r = revision.evidence, duration = sleepDurations(r);
  const mark = night?.mark ?? null;
  return <article aria-label="Imported Garmin sleep">
    <h3>{new Date(r.startTime).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</h3>
    <p>{duration.asleepMinutes === null ? `${hoursMinutes(duration.spanMinutes)} session · asleep unavailable` : `${hoursMinutes(duration.asleepMinutes)} asleep`} · {revision.ownerTimes ? "your times" : "Garmin"}</p>
    {mark && <p className="meta" data-mark={mark.mode}>{markLine(mark)}</p>}
    {night && onChanged && <NotRight night={night} onChanged={onChanged} />}
    {/* SLEEP-FILING-001: say when a Garmin "sleep" isn't counted, instead of leaving it silently out. */}
    {unfiled?.reason === "DURING_SHIFT" && <p className="meta" data-unfiled="DURING_SHIFT">During your shift, so BEYOND didn't count it as sleep. If you did sleep, log it in +LOG → Sleep.</p>}
    {unfiled?.reason === "NO_DAY" && <p className="meta" data-unfiled="NO_DAY">No BEYOND day was open then, so it isn't counted as sleep.</p>}
    <details><summary>Source details and revisions</summary>
      <p>{localDayTime(r.startTime)} → {localTime(r.endTime)}</p>
      <p>{revision.associatedDayId ? "Matched to your BEYOND day." : "Garmin measurement without a matching BEYOND day."}</p>
      <p>Source times (UTC): {r.startTime} → {r.endTime}</p>
      <p>Source: {r.dataOriginPackage}</p><p>Record: {r.id}</p>
      <p>Source modified: {r.lastModifiedTime}</p><p>Imported: {revision.importedAt}</p>
      <p>Source UTC offsets (seconds): start {r.startZoneOffsetSeconds ?? "unavailable"}, end {r.endZoneOffsetSeconds ?? "unavailable"}.</p>
      <p>{r.stages.length} source stages. Session intervals and stage evidence are preserved.</p>
      <button type="button" onClick={() => { setError(false); void getSleepRevisionHistory(revision.recordKey).then(setHistory).catch(() => setError(true)); }}>SHOW REVISION HISTORY</button>
      {error && <p role="alert">History could not be loaded. Try again.</p>}
      {history && <ul>{history.map((r) => <li key={r.id}>{r.sourceVersion} · imported {r.importedAt} · {r.evidence.startTime} → {r.evidence.endTime}</li>)}</ul>}
    </details>
  </article>;
}

const pad = (n: number) => String(n).padStart(2, "0");
/**
 * P-TIME FP-T1: a day box and the shared 24-hour time box he types four digits into, in place of the phone's
 * date-and-AM/PM wheel. `value` is "YYYY-MM-DDTHH:MM"; while the time isn't a time yet it reads "YYYY-MM-DDT", which
 * SAVE refuses as "Enter a start and an end."
 */
function DayAndTime({ label, dayLabel, value, onChange }: { label: string; dayLabel: string; value: string; onChange: (next: string) => void }) {
  const day = value.slice(0, 10), time = value.slice(11);
  // No group name: the time box carries the label, so "Woke up" finds exactly one field (review of #976).
  return <div style={{ display: "grid", gap: 4 }}>
    <span>{label}</span>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8 }}>
      <input className="input" type="date" aria-label={dayLabel} value={day} onChange={(e) => { if (e.target.value) onChange(`${e.target.value}T${time}`); }} />
      <TimeBox aria-label={label} value={time} onChange={(hhmm) => onChange(`${day}T${hhmm}`)} />
    </div>
  </div>;
}

/** An instant as a datetime-local value on this device. */
function localInput(at: string): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** NOT RIGHT? on one Garmin night: set it aside, use his own times, or use Garmin's again. Each saves at once with UNDO. */
function NotRight({ night, onChanged }: { night: GarminNight; onChanged: () => void }) {
  const r = night.revision.evidence, garmin = sleepDurations(r);
  const [open, setOpen] = useState(false), [form, setForm] = useState(false);
  const [start, setStart] = useState(() => localInput(night.mark?.own?.startTime ?? r.startTime));
  const [end, setEnd] = useState(() => localInput(night.mark?.own?.endTime ?? r.endTime));
  const [asleep, setAsleep] = useState(() => String(night.mark?.own?.asleepMinutes ?? Math.round(garmin.asleepMinutes ?? garmin.spanMinutes)));
  const [problem, setProblem] = useState<string | null>(null);
  /** The form opens filled with his times if the night has them, else Garmin's. */
  function fill() {
    setStart(localInput(night.mark?.own?.startTime ?? r.startTime));
    setEnd(localInput(night.mark?.own?.endTime ?? r.endTime));
    setAsleep(String(night.mark?.own?.asleepMinutes ?? Math.round(garmin.asleepMinutes ?? garmin.spanMinutes)));
  }
  const [undo, setUndo] = useState<{ undo: GarminSleepOverrideUndo; words: string } | null>(null);
  const busy = useRef(false);
  async function run(fn: () => Promise<GarminSleepOverrideUndo>, words: string | null) {
    if (busy.current) return;
    busy.current = true;
    try {
      const done = await fn();
      setUndo(words ? { undo: done, words } : null);
      setOpen(false); setForm(false); setProblem(null);
      onChanged();
    } catch (e) {
      setProblem(e instanceof Error ? e.message.replace(/^[A-Z_]+: /, "") : "That didn't save. Try again.");
    } finally { busy.current = false; }
  }
  const mark = (mode: GarminSleepOverrideMode, words: string, own?: { startTime: string; endTime: string; asleepMinutes: number }) =>
    void run(() => setGarminSleepOverride(night.revision.recordKey, mode, own), words);
  function save() {
    const from = Date.parse(start), to = Date.parse(end);
    if (!Number.isFinite(from) || !Number.isFinite(to)) { setProblem("Enter a start and an end."); return; }
    if (asleep.trim() === "") { setProblem("Enter the minutes asleep."); return; }
    const own = { startTime: new Date(from).toISOString(), endTime: new Date(to).toISOString(), asleepMinutes: Number(asleep) };
    const why = ownTimesProblem(own);
    if (why) { setProblem(why); return; }
    mark("OWN_TIMES", "Your times saved.", own);
  }
  return <div className="sleep-not-right">
    {night.changedSinceMark && <p className="meta">Garmin changed this night after you marked it.</p>}
    {undo && <p role="status" className="meta">{undo.words} <button type="button" className="btn-secondary" onClick={() => void run(() => undoGarminSleepOverride(undo.undo), null)}>UNDO</button></p>}
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      {night.mark && <button type="button" className="btn-secondary" onClick={() => mark("GARMIN", "Garmin's times used again.")}>USE GARMIN AGAIN</button>}
      <button type="button" className="btn-secondary" aria-expanded={open} onClick={() => { setOpen(!open); setForm(false); setProblem(null); }}>NOT RIGHT?</button>
    </div>
    {open && <div role="group" aria-label="What's not right about this night" style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
      {night.mark?.mode !== "SET_ASIDE" && <button type="button" className="btn-secondary" onClick={() => mark("SET_ASIDE", "Set aside.")}>I DIDN'T SLEEP THEN</button>}
      <button type="button" className="btn-secondary" aria-expanded={form} onClick={() => { if (!form) fill(); setForm(!form); }}>USE MY TIMES</button>
    </div>}
    {open && form && <form aria-label="Your times for this night" onSubmit={(e) => { e.preventDefault(); save(); }} style={{ display: "grid", gap: 8, marginTop: 8 }}>
      <DayAndTime label="Fell asleep" dayLabel="Sleep day" value={start} onChange={setStart} />
      <DayAndTime label="Woke up" dayLabel="Wake day" value={end} onChange={setEnd} />
      <label style={{ display: "grid", gap: 4 }}>Minutes asleep <input className="input" type="number" inputMode="numeric" min={0} step={1} value={asleep} onChange={(e) => setAsleep(e.target.value)} /></label>
      <button type="submit" className="btn-primary">SAVE</button>
    </form>}
    {problem && <p role="alert" className="meta">{problem}</p>}
  </div>;
}

export function ImportedSleepEvidence({ active = true, refreshKey = 0 }: { active?: boolean; refreshKey?: number }) {
  const [rows, setRows] = useState<GarminNight[]>([]), [error, setError] = useState(false);
  const [unfiled, setUnfiled] = useState<Map<string, GarminSleepUnfiled>>(new Map());
  const [attempt, setAttempt] = useState(0), [limit, setLimit] = useState(10);
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    // The notes are extra: if they can't be read, the list still shows.
    void Promise.all([getGarminNights(), getUnfiledGarminSleep().catch(() => new Map<string, GarminSleepUnfiled>())]).then(([next, notCounted]) => { if (!cancelled) { setRows(next); setUnfiled(notCounted); setError(false); } }).catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [active, refreshKey, attempt]);
  const reload = () => setAttempt((n) => n + 1);
  if (!error && !rows.length) return null;
  return <section aria-label="Imported sleep evidence" className="health-import">
    <h2>GARMIN SLEEP</h2><p>Recent watch measurements. Select a night for source detail, or tap NOT RIGHT? to fix it.</p>
    {error ? <><p role="alert">Imported sleep could not be loaded.</p><button type="button" onClick={() => setAttempt((n) => n + 1)}>RETRY</button></> : rows.slice(0, limit).map((row) => <SleepEvidence key={row.revision.id} revision={row.revision} unfiled={unfiled.get(row.revision.recordKey)} night={row} onChanged={reload} />)}
    {rows.length > limit && <button type="button" onClick={() => setLimit((n) => n + 10)}>SHOW MORE SLEEP RECORDS</button>}
  </section>;
}
