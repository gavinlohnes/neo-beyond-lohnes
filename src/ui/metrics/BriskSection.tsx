import { useEffect, useId, useRef, useState } from "react";
import { getBriskMinutes, type BriskSnapshot } from "../../application/measuredQueries";
import { BRISK_GOAL_STEP, writeBriskSettings } from "../../application/briskPrefs";
import { BRISK_CADENCES } from "../../domain/health/activityImport";
import { BRISK_GOAL_RANGE, coarsePercent, DEFAULT_BRISK_SETTINGS, type BriskCadence } from "../../domain/health/briskMinutes";
import "./brisk.css";

/**
 * GRAYSON-BRISK-001 slice B: the Brisk minutes section of BODY · Steps. Today's brisk minutes against his goal, the
 * last 7 lived days as bars (work days filled, days off outlined, the same split the steps baseline uses) and what
 * they're from. Measured, read only: nothing here changes advice, and a day Health Bridge didn't count is missing,
 * never zero. His goal and pace live here too (Gavin's pick, 2026-12-25): one line under the chart, CHANGE opens both,
 * each with RESET, and the pace choices show what today would count at each.
 */
const day = (t: number) => new Date(t).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const letter = (t: number) => new Date(t).toLocaleDateString("en-US", { weekday: "narrow" });
const minutes = (n: number) => `${n} brisk ${n === 1 ? "minute" : "minutes"}`;
const kindWord = (kind: "WORK" | "OFF" | null) => (kind === "WORK" ? "work day" : kind === "OFF" ? "day off" : "day not set");

export function BriskSection({ refreshKey }: { refreshKey?: unknown }) {
  const [snap, setSnap] = useState<BriskSnapshot | "ERROR" | null>(null);
  const [changed, setChanged] = useState(0);
  const titleId = useId();
  useEffect(() => {
    let live = true;
    void getBriskMinutes().then((s) => { if (live) setSnap(s); }, () => { if (live) setSnap("ERROR"); });
    return () => { live = false; };
  }, [refreshKey, changed]);

  return <section className="md-brisk" aria-labelledby={titleId} data-md-brisk>
    <h3 id={titleId} className="md-split__label">BRISK MINUTES</h3>
    {snap === null ? <p role="status" className="md-meta">Reading brisk minutes…</p>
      : snap === "ERROR" ? <p role="alert" className="md-meta">Couldn't read brisk minutes. Your steps are unchanged.</p>
      : !snap.any ? <p className="md-meta">Update Health Bridge to see brisk minutes.</p>
      : <><BriskBody snap={snap} /><BriskSettingsLine snap={snap} onChanged={() => setChanged((n) => n + 1)} /></>}
  </section>;
}

function BriskBody({ snap }: { snap: BriskSnapshot }) {
  const today = snap.days.at(-1)!;
  const top = Math.max(snap.goal, ...snap.days.map((d) => d.minutes ?? 0));
  const coarse = coarsePercent(today);
  const height = (n: number) => `${Math.max(n > 0 ? 4 : 0, Math.round((100 * n) / top))}%`;
  return <>
    <p className="md-hero" data-md-brisk-hero><b>{today.minutes === null ? "—" : today.minutes}</b> <span>
      {today.minutes === null ? "not counted yet this lived day" : `of ${snap.goal} brisk minutes · this lived day so far`}</span></p>
    <div className="md-brisk__chart">
      <span className="md-brisk__plot" aria-hidden="true"><span className="md-brisk__goal" style={{ bottom: height(snap.goal) }}><span>{snap.goal}</span></span></span>
      <ol className="md-brisk__bars" aria-label={`Brisk minutes, the last ${snap.days.length} lived days`}>
        {snap.days.map((d) => <li key={d.from} className="md-brisk__day" data-kind={d.dayKind ?? "UNSET"}>
          <span className="visually-hidden">{`${day(d.from)}, ${kindWord(d.dayKind)}: ${d.minutes === null ? "not counted" : minutes(d.minutes)}${d.partial ? " so far" : ""}${d.minutes !== null && d.minutes >= snap.goal ? ", goal reached" : ""}${d.ran ? ", includes a run" : ""}`}</span>
          <span className="md-brisk__track" aria-hidden="true">
            {d.minutes !== null && <span className="md-brisk__fill" style={{ height: height(d.minutes) }} />}
          </span>
          <span className="md-brisk__letter" aria-hidden="true">{letter(d.from)}</span>
        </li>)}
      </ol>
    </div>
    <p className="md-brisk__key md-meta" aria-hidden="true"><i className="md-brisk__swatch" data-kind="WORK" />Work day <i className="md-brisk__swatch" data-kind="OFF" />Day off
      {snap.days.some((d) => d.dayKind === null) && <><i className="md-brisk__swatch" data-kind="UNSET" />Not set</>} · dashed line is your goal</p>
    <p className="md-meta" data-md-brisk-source>From Garmin steps at {snap.cadence} a minute or faster.{coarse !== null ? ` ${coarse}% of today's steps couldn't be judged.` : ""}{today.ran ? " Includes your run." : ""}</p>
  </>;
}

const paceWord = (c: number) => `${c} steps a minute`;
const todayWord = (n: number | null) => (n === null ? "not counted today" : `${n} ${n === 1 ? "minute" : "minutes"} today`);

/** "Goal 10 min · pace 100 steps a minute" with CHANGE; CHANGE opens the goal (5 to 60, in fives) and the pace, each with RESET. */
function BriskSettingsLine({ snap, onChanged }: { snap: BriskSnapshot; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const changeRef = useRef<HTMLButtonElement>(null);
  const firstRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (open) firstRef.current?.focus(); }, [open]);
  const save = (change: { goal?: number | null; cadence?: BriskCadence | null }) => {
    try { writeBriskSettings(change); setError(null); onChanged(); }
    catch { setError("That didn't save. Your goal and pace are as they were."); }
  };
  const close = () => { setOpen(false); requestAnimationFrame(() => changeRef.current?.focus()); };
  const { goal, cadence } = snap;
  return <div className="md-brisk__settings" data-md-brisk-settings>
    <p className="md-brisk__now"><span>Goal {goal} min · pace {paceWord(cadence)}</span>
      <button ref={changeRef} type="button" className="btn-secondary md-brisk__change" aria-expanded={open} aria-controls={`${id}-edit`}
        aria-label="Change your brisk goal and pace" onClick={() => (open ? close() : setOpen(true))}>{open ? "DONE" : "CHANGE"}</button></p>
    {open && <div id={`${id}-edit`} className="md-brisk__edit">
      <div role="group" aria-labelledby={`${id}-goal`} className="md-brisk__field">
        <p id={`${id}-goal`} className="md-meta">BRISK GOAL, MINUTES A LIVED DAY</p>
        <div className="md-brisk__stepper">
          <button ref={firstRef} type="button" className="btn-secondary" disabled={goal <= BRISK_GOAL_RANGE.min} aria-label={`Lower the goal to ${Math.max(BRISK_GOAL_RANGE.min, goal - BRISK_GOAL_STEP)} minutes`}
            onClick={() => save({ goal: Math.max(BRISK_GOAL_RANGE.min, goal - BRISK_GOAL_STEP) })}>−</button>
          <output aria-live="polite">{goal} min</output>
          <button type="button" className="btn-secondary" disabled={goal >= BRISK_GOAL_RANGE.max} aria-label={`Raise the goal to ${Math.min(BRISK_GOAL_RANGE.max, goal + BRISK_GOAL_STEP)} minutes`}
            onClick={() => save({ goal: Math.min(BRISK_GOAL_RANGE.max, goal + BRISK_GOAL_STEP) })}>+</button>
          <button type="button" className="btn-secondary" disabled={goal === DEFAULT_BRISK_SETTINGS.goal}
            aria-label={`Reset the goal to ${DEFAULT_BRISK_SETTINGS.goal} minutes`} onClick={() => save({ goal: null })}>RESET</button>
        </div>
      </div>
      <fieldset className="md-brisk__field md-brisk__paces">
        <legend className="md-meta">PACE THAT COUNTS AS BRISK</legend>
        {BRISK_CADENCES.map((c, i) => <label key={c} className="md-brisk__pace">
          <input type="radio" name={`${id}-pace`} checked={c === cadence} onChange={() => save({ cadence: c })} />
          <span>{c}+ a minute{c === DEFAULT_BRISK_SETTINGS.cadence ? " (usual)" : ""}</span>
          <span className="md-meta">{todayWord(snap.todayAt[i] ?? null)}</span>
        </label>)}
        <button type="button" className="btn-secondary md-brisk__reset" disabled={cadence === DEFAULT_BRISK_SETTINGS.cadence}
          aria-label={`Reset the pace to ${paceWord(DEFAULT_BRISK_SETTINGS.cadence)}`} onClick={() => save({ cadence: null })}>RESET</button>
      </fieldset>
      <p className="md-meta">Changes how brisk minutes are counted here, on your STEPS card and in the weekly review. Your steps don't change.</p>
    </div>}
    {error && <p role="alert" className="md-meta">{error}</p>}
  </div>;
}
