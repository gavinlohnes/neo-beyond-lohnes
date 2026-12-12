import { useRef, useState } from "react";
import { addHomeItems } from "../../application/homeCommands";
import { alreadyListed, comingSeason, nextSeasonDate, SEASON_JOBS, SEASONS, seasonInputs, type Season } from "../../application/homeSeasons";
import { formatLocalDate } from "../../engine/scheduledContext";
import { captureCommitFeedback } from "../feel/feedback";
import { describeError } from "../errorMessage";

/**
 * GRAYSON-SEASON-PACKS-001 (campaign item C3.5): the spring or fall jobs as a list he ticks. Nothing is ticked
 * to start with; only ticked jobs save, each as an ordinary yearly "Home: …" job from the date he picks.
 * Jobs already on his list show as already there and cannot be added twice.
 */
const SEASON_WORD: Record<Season, string> = { SPRING: "Spring", FALL: "Fall" };
const shortDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export function SeasonPacks({ openTitles, onAdded }: { openTitles: ReadonlySet<string>; onAdded: () => Promise<void> | void }) {
  const today = formatLocalDate(new Date());
  const [season, setSeason] = useState<Season>(() => comingSeason(today));
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [firstDue, setFirstDue] = useState(() => nextSeasonDate(comingSeason(today), today));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const toAdd = seasonInputs(season, ticked, firstDue, openTitles);

  function pick(next: Season) {
    if (next === season) return;
    setSeason(next); setTicked(new Set()); setFirstDue(nextSeasonDate(next, today)); setError(null); setSaved(null);
  }
  function toggle(item: string) {
    setSaved(null);
    setTicked((was) => { const now = new Set(was); if (now.has(item)) now.delete(item); else now.add(item); return now; });
  }
  async function add() {
    if (busy || toAdd.length === 0 || !firstDue) return;
    setBusy(true); setError(null); setSaved(null);
    const acknowledge = captureCommitFeedback();
    try {
      await addHomeItems(toAdd);
      acknowledge("LIGHT");
      setSaved(`Added ${toAdd.length} ${SEASON_WORD[season].toLowerCase()} ${toAdd.length === 1 ? "job" : "jobs"}, every year from ${shortDate(firstDue)}.`);
      setTicked(new Set());
      await onAdded();
      // ADD is disabled now, so focus would fall to the page: land on the line that says what was added.
      requestAnimationFrame(() => status.current?.focus());
    } catch (cause) {
      const m = cause instanceof Error ? cause.message : "";
      setError(m.startsWith("INVALID_") ? "Check the date. Nothing was saved." : describeError(cause, "That didn't save. Nothing changed."));
    } finally { setBusy(false); }
  }

  return <details className="home-presets" data-season-packs>
    <summary>Spring and fall lists</summary>
    <div className="intent-filter" role="group" aria-label="Season">
      {SEASONS.map((s) => <button type="button" key={s} className={`chip ${s === season ? "chip--selected" : ""}`} aria-pressed={s === season} disabled={busy} onClick={() => pick(s)}>{SEASON_WORD[s].toUpperCase()}</button>)}
    </div>
    <fieldset className="season-jobs" disabled={busy}>
      <legend className="meta">Tick the {SEASON_WORD[season].toLowerCase()} jobs you do. Nothing saves until ADD.</legend>
      {SEASON_JOBS[season].map((job) => {
        const listed = alreadyListed(job, openTitles);
        return <label key={job.item} className="season-job">
          <input type="checkbox" checked={listed || ticked.has(job.item)} disabled={listed} onChange={() => toggle(job.item)} />
          <span><strong>{job.item}</strong>{listed ? <span className="meta"> · already on your list</span> : null}<br /><span className="meta">{job.details}</span></span>
        </label>;
      })}
    </fieldset>
    <label className="field">First due<input className="input" type="date" min={today} value={firstDue} disabled={busy} onChange={(e) => setFirstDue(e.target.value)} /></label>
    <p className="meta">Each one repeats every year. They all start on this date; move any of them with NEW DATE once added.</p>
    <button type="button" className="btn-primary" disabled={busy || toAdd.length === 0 || !firstDue} onClick={() => void add()}>{toAdd.length === 0 ? "ADD" : `ADD ${toAdd.length} ${toAdd.length === 1 ? "JOB" : "JOBS"}`}</button>
    {saved && <p ref={status} tabIndex={-1} role="status" className="meta">{saved}</p>}
    {error && <p role="alert">{error}</p>}
  </details>;
}
