import { useEffect, useId, useRef, useState } from "react";
import { moveWeekPlanDay, startWeekPlan, undoWeekPlanChange, type WeekPlanChange } from "../../../application/weekPlan";
import {
  getTrainingWeekView, keepRunBesideLegs, leaveRunsOffWeek, moveTrainingWeekAlso, setTrainingWeekDay,
  type BackToBack, type TrainingWeekDay, type TrainingWeekView,
} from "../../../application/trainingWeek";
import type { WeekPlanAlso } from "../../../domain/workout/trainingProgramme";
import { feedback } from "../../feel/feedback";
import { describeError } from "../../errorMessage";
import "./routineEditor.css";
import "./weekPlan.css";
import { BACK_TO_BACK_LINE, describeRunningPosition, describeWeekDay, trainRoutineName, WEEK_ALSO_NAME } from "./trainCopy";

/**
 * GRAYSON-WEEK-PLAN-001 (Gavin, 2026-11-25): THIS WEEK and NEXT WEEK on his saved Week A and Week B. Tap a day to
 * change it: JUST THIS DAY or EVERY WEEK A (B), or MOVE TO another day. Every change has UNDO. The first time, his
 * current setup is laid on the week to look at before USE THIS WEEK; today stays as TRAIN plans it now.
 * TDP-2: a day can also hold a run or a stretch, with the same controls. His runs are laid out the same way, to look at
 * first. "Legs and intervals back to back" is one line he can keep or act on.
 */
const shortDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export function WeekPlan({ onChanged, onClose }: { onChanged: () => Promise<void> | void; onClose: () => void }) {
  const [view, setView] = useState<TrainingWeekView | null>(null);
  const [editing, setEditing] = useState<TrainingWeekDay | null>(null);
  /** Open the day's editor on its move list, for MOVE THE RUN. */
  const [movingRun, setMovingRun] = useState(false);
  /** USE THIS WEEK's first look: his runs on it, unless he unticks them. */
  const [runsIn, setRunsIn] = useState(true);
  /** A week he already has: his runs show on it only while he looks. */
  const [looking, setLooking] = useState(false);
  const [saved, setSaved] = useState<{ text: string; change: WeekPlanChange | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const returnFocus = useRef<string | null>(null);
  const id = useId();
  const reload = async () => setView(await getTrainingWeekView());
  useEffect(() => { void reload().catch((e) => setError(describeError(e, "Your week is unavailable. Please retry."))); }, []);
  // Focus goes back to the day he changed once the save has finished (a busy, disabled button can't take focus).
  useEffect(() => {
    if (editing || busy || !view) return;
    if (returnFocus.current) document.getElementById(returnFocus.current)?.focus(); else headingRef.current?.focus();
    returnFocus.current = null;
  }, [editing, busy, view]);

  const act = async (text: string, fn: () => Promise<WeekPlanChange | null>) => {
    setBusy(true); setError(null);
    try { const change = await fn(); feedback("MEDIUM"); setSaved({ text, change }); setEditing(null); await reload(); await onChanged(); }
    catch (e) { setError(describeError(e, "That didn't save. Nothing changed.")); }
    finally { setBusy(false); }
  };
  const dayId = (date: string) => `${id}-day-${date}`;

  const editDay = (day: TrainingWeekDay, moveRun = false) => { returnFocus.current = dayId(day.date); setSaved(null); setMovingRun(moveRun); setEditing(day); };

  if (view && editing) {
    const letter = view.weeks.find((w) => w.days.some((d) => d.date === editing.date))?.letter;
    return <DayEditor view={view} day={editing} busy={busy} error={error} movingRun={movingRun}
      onCancel={() => { setError(null); setEditing(null); }}
      onSet={(value, also, scope, name) => void act(scope === "DAY" ? `${editing.weekday} ${shortDate(editing.date)}: ${name}, just this day.` : `${name} on every ${editing.weekday}${letter ? ` in Week ${letter}` : ""}.`,
        () => setTrainingWeekDay(editing.date, { value, also }, scope))}
      onMoveLift={(to) => void act(`${trainRoutineName(editing.name)} moved to ${to.weekday}. ${editing.weekday} is ${describeWeekDay("Rest", editing.also)}.`, () => moveWeekPlanDay(editing.date, to.date))}
      onMoveAlso={(to) => void act(`${WEEK_ALSO_NAME[editing.also]} moved to ${to.weekday}. ${editing.weekday} is ${describeWeekDay(editing.name, to.also)}.`, () => moveTrainingWeekAlso(editing.date, to.date))} />;
  }

  const preview = view?.withRuns && (view.plan ? looking : runsIn) ? view.withRuns : null;
  const shown = preview ?? view;
  const runCount = view?.withRuns ? view.withRuns.weeks.map((w) => w.days.filter((d) => d.also === "RUN").length) : [];

  return <section className="card week-plan" aria-labelledby={`${id}-title`} data-week-plan>
    <h3 id={`${id}-title`} ref={headingRef} tabIndex={-1} className="card-title">Your week</h3>
    {view && !view.scheduleSaved && <p className="meta">Save your work schedule (YOU → Plan → Work schedule) to see Week A and Week B. Until then this is a plain Monday to Sunday week.</p>}
    {view?.draft && <div className="week-plan__draft" role="group" aria-label="Your week from what you have now">
      <p className="card-body">{view.draft.from}</p>
      <p className="card-body">Today stays {trainRoutineName(view.weeks.flatMap((w) => w.days).find((d) => d.today)?.name ?? "as it is")}. Your week starts tomorrow.</p>
      {view.withRuns && <RunsToggle runsIn={runsIn} disabled={busy} onChange={setRunsIn} counts={runCount} />}
      <p className="meta">Nothing is saved until you choose. Your current setup stays restorable from MY PROGRAMME.</p>
      <div className="routine-list__acts">
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => void act("Your week is saved.", () => startWeekPlan((preview ?? view.draft!).plan, view.revisionId))}>USE THIS WEEK</button>
        <button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>KEEP MY CURRENT SETUP</button>
      </div>
    </div>}
    {view?.plan && view.withRuns && <div className="week-plan__draft" role="group" aria-label="Your runs on this week">
      {looking ? <>
        <p className="card-body">Your runs, {runsAWeek(runCount)}: on days off from lifting first{view.scheduleSaved ? ", never the night before your shifts start" : ""}.</p>
        <p className="meta">Nothing is saved until you choose. Your lifts stay where they are, and you can move any run after.</p>
        <div className="routine-list__acts">
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => void act("Your week is saved.", async () => { const change = await startWeekPlan(view.withRuns!.plan, view.revisionId); setLooking(false); return change; })}>USE THIS WEEK</button>
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => setLooking(false)}>NOT NOW</button>
        </div>
      </> : <>
        <p className="card-body">Your runs aren't on this week yet.</p>
        <div className="routine-list__acts">
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => { setSaved(null); setLooking(true); }}>SEE THEM ON IT</button>
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => void act("Your week stays lifts only.", leaveRunsOffWeek)}>LEAVE THEM OFF</button>
        </div>
      </>}
    </div>}
    {saved && <p className="routine-saved" role="status">{saved.text}{" "}
      {saved.change && <button type="button" className="btn-secondary routine-inline" disabled={busy}
        onClick={() => void act("Undone.", async () => { await undoWeekPlanChange(saved.change!); return null; })}>UNDO</button>}</p>}
    {error && <p className="meta meta--error" role="alert">{error}</p>}
    {shown?.backToBack && <BackToBackLine pair={shown.backToBack} busy={busy} onKeep={view?.plan && !preview ? (day) => void act("Kept.", () => keepRunBesideLegs(day.date)) : null}
      onMove={(day) => editDay(day, true)} />}
    {!view || !shown ? <p className="meta">Reading your week…</p> : shown.weeks.map((week) => (
      <div key={week.title} className="week-plan__week" role="group" aria-label={`${week.title}${week.letter ? `, Week ${week.letter}` : ""}`}>
        <p className="section-label">{week.title}{week.letter ? ` · WEEK ${week.letter}` : ""}</p>
        <ul className="week-plan__days">
          {week.days.map((day) => <li key={day.date}>
            <button type="button" id={dayId(day.date)} className="week-plan__day" data-today={day.today || undefined} data-rest={(day.value === "REST" && day.also === "NONE") || undefined}
              disabled={busy || !view.plan || !!preview || day.past}
              aria-label={`${day.weekday} ${shortDate(day.date)}${day.today ? ", today" : ""}${day.work === "WORK" ? ", work day" : ""}: ${describeWeekDay(day.name, day.also)}${isOneDay(day) ? ", just this day" : ""}${day.run ? `. ${describeWeekRun(day)}` : ""}${view.plan && !preview && !day.past ? ". Change" : ""}`}
              onClick={() => editDay(day)}>
              <span className="week-plan__when">{day.weekday.slice(0, 3)} {shortDate(day.date)}{day.today && <b>TODAY</b>}</span>
              <span className="week-plan__work">{day.work === "WORK" ? "WORK" : day.work === "OFF" ? "OFF" : ""}</span>
              <span className="week-plan__what">{describeWeekDay(day.name, day.also)}{isOneDay(day) && <span className="meta"> · this day</span>}
                {day.run && <span className="meta week-plan__run">{describeWeekRun(day)}</span>}</span>
            </button>
          </li>)}
        </ul>
      </div>))}
    <div className="routine-list__acts"><button type="button" className="btn-secondary" onClick={onClose}>BACK</button></div>
  </section>;
}

const isOneDay = (day: TrainingWeekDay) => day.source === "OVERRIDE" || day.alsoSource === "OVERRIDE";
const describeWeekRun = (day: TrainingWeekDay) => day.run ? `${describeRunningPosition(day.run.position)}${day.run.type ? `, ${day.run.type}` : ""}` : "";

const runsAWeek = ([a = 0, b = 0]: readonly number[]) => a === b ? `${a} a week` : `${a} this week and ${b} next week`;

function RunsToggle({ runsIn, disabled, counts, onChange }: { runsIn: boolean; disabled: boolean; counts: number[]; onChange: (on: boolean) => void }) {
  return <label className="routine-option">
    <input type="checkbox" checked={runsIn} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    Include my runs, {runsAWeek(counts)}
  </label>;
}

/** TDP-2: one calm line, never a warning: keep it (it stays away for that run), or go straight to the run's move list. */
function BackToBackLine({ pair, busy, onKeep, onMove }: { pair: BackToBack; busy: boolean; onKeep: ((day: TrainingWeekDay) => void) | null; onMove: (day: TrainingWeekDay) => void }) {
  const [first, second] = [pair.run, pair.legs].sort((a, b) => a.date.localeCompare(b.date));
  // With dates: the week shown and the next both have a Friday.
  const on = (day: { date: string; weekday: string }) => `${day.weekday} ${shortDate(day.date)}`;
  const when = first!.date === second!.date ? on(first!) : `${on(first!)} and ${on(second!)}`;
  return <div className="week-plan__together" role="group" aria-label="Legs and intervals back to back">
    <p className="card-body">{when}: {BACK_TO_BACK_LINE}</p>
    {!onKeep && <p className="meta">You can do either once this week is saved.</p>}
    {onKeep && <div className="routine-list__acts">
      <button type="button" className="btn-secondary" disabled={busy} onClick={() => onKeep(pair.run)}>KEEP IT</button>
      <button type="button" className="btn-secondary" disabled={busy} onClick={() => onMove(pair.run)}>MOVE THE RUN</button>
    </div>}
  </div>;
}

const ALSO_CHOICES: readonly WeekPlanAlso[] = ["NONE", "RUN", "STRETCH"];

function DayEditor({ view, day, busy, error, movingRun, onCancel, onSet, onMoveLift, onMoveAlso }: {
  view: TrainingWeekView; day: TrainingWeekDay; busy: boolean; error: string | null; movingRun: boolean;
  onCancel: () => void; onSet: (value: string, also: WeekPlanAlso, scope: "DAY" | "EVERY_WEEK", name: string) => void;
  onMoveLift: (to: TrainingWeekDay) => void; onMoveAlso: (to: TrainingWeekDay) => void;
}) {
  const [value, setValue] = useState(day.value);
  const [also, setAlso] = useState<WeekPlanAlso>(day.also);
  const [moving, setMoving] = useState<"LIFT" | "ALSO" | null>(movingRun ? "ALSO" : null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const id = useId();
  useEffect(() => { headingRef.current?.focus(); }, []);
  const week = view.weeks.find((w) => w.days.some((d) => d.date === day.date))!;
  const letter = week.letter;
  const liftName = view.choices.find((c) => c.value === value)?.name ?? day.name;
  const name = describeWeekDay(liftName, also);
  // EVERY WEEK saves only the half he changed, so its message names only that half.
  const liftChanged = value !== day.value, alsoChanged = also !== day.also;
  const everyName = liftChanged === alsoChanged ? name : liftChanged ? describeWeekDay(liftName, "NONE")
    : also === "NONE" ? `No ${WEEK_ALSO_NAME[day.also].toLowerCase()}` : WEEK_ALSO_NAME[also];
  const targets = week.days.filter((d) => d.date !== day.date && !d.past && (moving !== "ALSO" || d.also !== day.also));
  const canMove = week.days.some((d) => d.date !== day.date && !d.past);
  const hasLift = day.value !== "REST", hasAlso = day.also !== "NONE";
  const alsoName = WEEK_ALSO_NAME[day.also];

  return <section className="card week-plan" aria-labelledby={`${id}-title`} data-week-day>
    <h3 id={`${id}-title`} ref={headingRef} tabIndex={-1} className="card-title">{day.weekday} {shortDate(day.date)}{day.work === "WORK" ? " · work day" : ""}</h3>
    {moving ? <>
      <p className="card-body">Move {moving === "LIFT" ? trainRoutineName(day.name) : `the ${alsoName.toLowerCase()}`} to…</p>
      {targets.length === 0 && <p className="meta">No other day left this week.</p>}
      <ul className="week-plan__days">{targets.map((t) => <li key={t.date}>
        <button type="button" className="week-plan__day" disabled={busy} onClick={() => (moving === "LIFT" ? onMoveLift : onMoveAlso)(t)}>
          <span className="week-plan__when">{t.weekday.slice(0, 3)} {shortDate(t.date)}</span>
          <span className="week-plan__work">{t.work === "WORK" ? "WORK" : t.work === "OFF" ? "OFF" : ""}</span>
          <span className="week-plan__what">now {describeWeekDay(t.name, t.also)}</span>
        </button></li>)}</ul>
      {error && <p className="meta meta--error" role="alert">{error}</p>}
      <div className="routine-list__acts"><button type="button" className="btn-secondary" disabled={busy} onClick={() => movingRun ? onCancel() : setMoving(null)}>BACK</button></div>
    </> : <>
      <fieldset className="week-plan__choices">
        <legend className="section-label">What's on</legend>
        {view.choices.map((c) => <label key={c.value} className="routine-option">
          <input type="radio" name={`${id}-choice`} value={c.value} checked={value === c.value} disabled={busy} onChange={() => setValue(c.value)} />{trainRoutineName(c.name)}
        </label>)}
      </fieldset>
      <fieldset className="week-plan__choices">
        <legend className="section-label">Also that day</legend>
        {ALSO_CHOICES.map((c) => <label key={c} className="routine-option">
          <input type="radio" name={`${id}-also`} value={c} checked={also === c} disabled={busy} onChange={() => setAlso(c)} />{WEEK_ALSO_NAME[c]}
        </label>)}
      </fieldset>
      {error && <p className="meta meta--error" role="alert">{error}</p>}
      <div className="routine-list__acts">
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => onSet(value, also, "DAY", name)}>JUST THIS DAY</button>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => onSet(value, also, "EVERY_WEEK", everyName)}>{letter ? `EVERY WEEK ${letter}` : "EVERY WEEK"}</button>
        {hasLift && canMove && <button type="button" className="btn-secondary" disabled={busy} onClick={() => setMoving("LIFT")}>{hasAlso ? "MOVE THE LIFT TO…" : "MOVE TO…"}</button>}
        {hasAlso && canMove && <button type="button" className="btn-secondary" disabled={busy} onClick={() => setMoving("ALSO")}>{hasLift ? `MOVE THE ${alsoName.toUpperCase()} TO…` : "MOVE TO…"}</button>}
        <button type="button" className="btn-secondary" disabled={busy} onClick={onCancel}>CANCEL</button>
      </div>
    </>}
  </section>;
}
