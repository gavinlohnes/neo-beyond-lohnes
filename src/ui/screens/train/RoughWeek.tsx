import { useEffect, useId, useRef, useState } from "react";
import {
  addRoughDays,
  defaultRoughWeek,
  roughDaysBetween,
  ROUGH_COME_BACKS,
  ROUGH_COME_BACK_LABEL,
  ROUGH_DAY_CHIPS,
  ROUGH_DEFAULTS,
  ROUGH_KEEPS,
  ROUGH_KEEP_LABEL,
  ROUGH_MAX_DAYS,
  ROUGH_REASONS,
  ROUGH_REASON_LABEL,
  lastCoveredDay,
  roughDayName,
  validateRoughWeek,
  type RoughReason,
  type RoughWeek as RoughWeekPlan,
} from "../../../domain/workout/roughWeek";
import { changeRoughWeek, endRoughWeekNow, saveRoughWeek, undoRoughWeek, type RoughWeekUndo } from "../../../application/roughWeekCommands";
import { getEatingWindowSettings, pauseEatingWindowDays, undoPauseChange, type PauseUndo } from "../../../application/eatingWindow";
import { listRoughWeeks, livedToday, type RoughWeekDraft, type RoughWeekToday } from "../../../application/roughWeekQueries";
import { removeRoughWeek } from "../../../application/roughWeekCommands";
import { getBlockView } from "../../../application/trainingBlock";
import { MAP_GROUPS } from "../../../application/exerciseByMuscle";
import { newId } from "../../../application/commands";
import { feedback } from "../../feel/feedback";
import { describeError } from "../../errorMessage";
import "./routineEditor.css";
import "./roughWeek.css";

/**
 * GRAYSON-COMEBACK-001 Part B (L12): TRAIN · Options · ROUGH WEEK. One sheet, four rows (why, which days, how to keep
 * his lifts, how he comes back), each one tap, with the reason's picks already set so SAVE is often the only tap after
 * WHY. Nothing is a failure here: no counts, no red, no "missed".
 */
const AREAS = MAP_GROUPS.filter((g) => g !== "Full Body");

export function RoughWeekSheet({ existing, draft, blockRunning, onSaved, onCancel, now = new Date() }: {
  /** CHANGE: the plan as it stands. */
  existing?: RoughWeekPlan | null;
  /** Delta's card: what he said, filled in. Nothing saves until SAVE. */
  draft?: RoughWeekDraft | null;
  blockRunning: boolean;
  /** L16d: `days` are the covered lived days, for the eating window offer. */
  onSaved: (undo: RoughWeekUndo, text: string, days?: { from: string; until: string }) => void;
  onCancel: () => void;
  now?: Date;
}) {
  const today = livedToday(now);
  const [plan, setPlan] = useState<RoughWeekPlan | null>(() => {
    if (existing) return existing;
    if (!draft) return null;
    const base = defaultRoughWeek(newId(), draft.reason, today);
    return { ...base, ...(draft.days ? { endDate: addRoughDays(today, Math.min(draft.days, ROUGH_MAX_DAYS) - 1) } : {}), areas: draft.reason === "SORE" ? draft.areas ?? [] : [] };
  });
  const [pickDates, setPickDates] = useState(() => !!existing && !(ROUGH_DAY_CHIPS as readonly number[]).includes(roughDaysBetween(existing.startDate, existing.endDate) + 1) || (!!existing && existing.startDate !== today) || (!existing && !!draft && ROUGH_DEFAULTS[draft.reason].pickDates));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const id = useId();
  useEffect(() => { headingRef.current?.focus(); }, []);

  const pickReason = (reason: RoughReason) => {
    // A new reason brings its own picks; CHANGE keeps his dates.
    const fresh = defaultRoughWeek(plan?.id ?? newId(), reason, today);
    setPlan(existing ? { ...existing, ...plan, reason, keep: fresh.keep, comeBack: fresh.comeBack, areas: reason === "SORE" ? plan?.areas ?? [] : [] }
      : { ...fresh, pushBlockEnd: plan?.pushBlockEnd ?? false, areas: reason === "SORE" ? plan?.areas ?? [] : [] });
    if (!existing) setPickDates(ROUGH_DEFAULTS[reason].pickDates);
    setError(null);
  };
  const days = plan ? roughDaysBetween(plan.startDate, plan.endDate) + 1 : null;
  const problem = plan ? validateRoughWeek(plan) : "Pick why first.";

  const save = async () => {
    if (!plan || problem) { setError(problem); return; }
    setBusy(true); setError(null);
    try {
      const undo = existing ? await changeRoughWeek(plan) : await saveRoughWeek(plan, now);
      feedback("MEDIUM");
      onSaved(undo, existing ? "Rough week changed." : "Rough week saved.", { from: plan.startDate, until: plan.endDate });
    } catch (e) { setError(describeError(e, "That didn't save. Nothing changed.")); }
    finally { setBusy(false); }
  };

  const chip = (on: boolean, label: string, onClick: () => void, disabled = false) =>
    <button key={label} type="button" className={`chip ${on ? "chip--selected" : ""}`} aria-pressed={on} disabled={busy || disabled} onClick={onClick}>{label}</button>;

  return <section className="card block-cycle rough-week" aria-labelledby={`${id}-title`} data-rough-week-sheet>
    <h3 id={`${id}-title`} ref={headingRef} tabIndex={-1} className="card-title">{existing ? "Change your rough week" : "Rough week"}</h3>
    <p className="meta">Plan the days ahead. TRAIN plans around them, at your normal weights.</p>
    <fieldset className="block-cycle__set"><legend className="section-label">Why</legend>
      <div className="block-cycle__chips">{ROUGH_REASONS.map((r) => chip(plan?.reason === r, ROUGH_REASON_LABEL[r], () => pickReason(r)))}</div>
    </fieldset>
    {plan?.reason === "SORE" && <fieldset className="block-cycle__set"><legend className="section-label">Where (one or more)</legend>
      <div className="block-cycle__chips">{AREAS.map((area) => { const on = plan.areas.includes(area); return chip(on, area.toUpperCase(), () => setPlan({ ...plan, areas: on ? plan.areas.filter((a) => a !== area) : [...plan.areas, area] })); })}</div>
    </fieldset>}
    {plan && <>
      <fieldset className="block-cycle__set"><legend className="section-label">Which days</legend>
        <div className="block-cycle__chips">
          {ROUGH_DAY_CHIPS.map((n) => chip(!pickDates && plan.startDate === today && days === n, n === 7 ? "A WEEK" : `${n} DAYS`, () => { setPickDates(false); setPlan({ ...plan, startDate: existing && existing.startDate < today ? existing.startDate : today, endDate: addRoughDays(existing && existing.startDate < today ? existing.startDate : today, n - 1) }); }))}
          {chip(pickDates, "PICK DATES", () => setPickDates(true))}
        </div>
        {pickDates && <div className="rough-week__dates">
          <label className="routine-field">From<input type="date" className="input" value={plan.startDate} min={existing ? undefined : today} disabled={busy}
            onChange={(e) => { const start = e.target.value; if (start) setPlan({ ...plan, startDate: start, endDate: plan.endDate < start ? start : plan.endDate }); }} /></label>
          <label className="routine-field">Through<input type="date" className="input" value={plan.endDate} min={plan.startDate} max={addRoughDays(plan.startDate, ROUGH_MAX_DAYS - 1)} disabled={busy}
            onChange={(e) => { if (e.target.value) setPlan({ ...plan, endDate: e.target.value }); }} /></label>
        </div>}
        <p className="meta">Lived days, 16:30 to 16:30. Up to {ROUGH_MAX_DAYS} days.</p>
      </fieldset>
      <fieldset className="block-cycle__set"><legend className="section-label">Keep my lifts</legend>
        <div className="block-cycle__chips">{ROUGH_KEEPS.map((k) => chip(plan.keep === k, ROUGH_KEEP_LABEL[k], () => setPlan({ ...plan, keep: k })))}</div>
        <p className="meta">{KEEP_HELP[plan.keep]}</p>
      </fieldset>
      <fieldset className="block-cycle__set"><legend className="section-label">How I come back</legend>
        <div className="block-cycle__chips">{ROUGH_COME_BACKS.map((c) => chip(plan.comeBack === c, ROUGH_COME_BACK_LABEL[c], () => setPlan({ ...plan, comeBack: c })))}</div>
        <p className="meta">{COME_BACK_HELP[plan.comeBack]}</p>
      </fieldset>
      {blockRunning && <label className="routine-option"><input type="checkbox" checked={plan.pushBlockEnd} disabled={busy} onChange={(e) => setPlan({ ...plan, pushBlockEnd: e.target.checked })} />
        {" "}PUSH THE BLOCK END BACK: the block's end and review move by these days</label>}
    </>}
    {error && <p className="meta meta--error" role="alert">{error}</p>}
    <div className="routine-list__acts">
      <button type="button" className="btn-secondary" disabled={busy || !plan} onClick={() => void save()}>SAVE</button>
      <button type="button" className="btn-secondary" disabled={busy} onClick={onCancel}>CANCEL</button>
    </div>
  </section>;
}

const KEEP_HELP: Record<RoughWeekPlan["keep"], string> = {
  REST: "No workouts planned. TRAIN shows when it ends.",
  SHORT: "Short forms: each routine's first two exercises at full weight, up to 2 sessions.",
  HOME: "Your home forms of your routines.",
  AROUND: "Full workouts with the sore area left out; the rest at full weight.",
};
const COME_BACK_HELP: Record<RoughWeekPlan["comeBack"], string> = {
  PICK_UP: "The next workout as if nothing changed.",
  EASE_BACK: "The first session back starts a little lighter, then on as before.",
  REPEAT: "Last full week's routines again, in the same order, then on.",
};

/** The one line while it runs (or before it starts), with CHANGE and END IT NOW. Its UNDO lives with TRAIN's status. */
export function RoughWeekLine({ today, busy, onChange, onChanged }: {
  today: RoughWeekToday | null;
  busy: boolean;
  onChange: () => void;
  onChanged: (saved: { text: string; undo: RoughWeekUndo }) => void;
}) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!today) return null;
  const end = async () => {
    setWorking(true); setError(null);
    try { const undo = await endRoughWeekNow(today.roughWeek.id); feedback("MEDIUM"); onChanged({ text: "Rough week ended today.", undo }); }
    catch (e) { setError(describeError(e, "That didn't save. Nothing changed.")); }
    finally { setWorking(false); }
  };
  return <div className="rough-week-line" data-rough-week-line>
    <p className="meta train-block-line">{today.line}</p>
    {today.why && <p className="meta">{today.why}</p>}
    {error && <p className="meta meta--error" role="alert">{error}</p>}
    <div className="routine-list__acts">
      <button type="button" className="btn-secondary" disabled={busy || working} onClick={onChange}>CHANGE</button>
      {today.plan && <button type="button" className="btn-secondary" disabled={busy || working} onClick={() => void end()}>END IT NOW</button>}
    </div>
  </div>;
}

/** After the sheet's SAVE: the line's UNDO for that save. */
export function RoughWeekSaved({ saved, busy, onUndone }: { saved: { text: string; undo: RoughWeekUndo; days?: { from: string; until: string } | undefined }; busy: boolean; onUndone: () => void }) {
  const [error, setError] = useState<string | null>(null);
  return <>
    <p className="routine-saved" role="status"><span>{saved.text}</span>{" "}
      <button type="button" className="btn-secondary routine-inline" disabled={busy}
        onClick={() => void undoRoughWeek(saved.undo).then(() => { feedback("MEDIUM"); onUndone(); }).catch((e) => setError(describeError(e, "That didn't undo.")))}>UNDO</button>
      {error && <span className="meta meta--error" role="alert"> {error}</span>}</p>
    {saved.days && <RoughWeekWindowOffer days={saved.days} busy={busy} />}
  </>;
}

/**
 * GRAYSON-DAILY-CHECKS-001 L16d (idea 12): with the Eating Window on, a rough week offers to pause it for the same
 * days, on his yes only. The plan is kept exactly; UNDO takes the pause back.
 */
function RoughWeekWindowOffer({ days, busy }: { days: { from: string; until: string }; busy: boolean }) {
  const [state, setState] = useState<"ASK" | "DONE" | "NO" | null>(null);
  const [undo, setUndo] = useState<PauseUndo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void getEatingWindowSettings().then((s) => { if (!cancelled) setState(s?.enabled ? "ASK" : null); }, () => undefined);
    return () => { cancelled = true; };
  }, [days.from, days.until]);
  if (!state || state === "NO") return null;
  const run = async (write: () => Promise<void>) => {
    setWorking(true); setError(null);
    try { await write(); } catch (e) { setError(describeError(e, "That didn't save. Nothing changed.")); } finally { setWorking(false); }
  };
  return <div className="routine-saved" role="group" aria-label="Eating window on these days">
    {state === "ASK" ? <>
      <span>Pause the eating window for these days too? Your plan stays as it is.</span>{" "}
      <button type="button" className="btn-secondary routine-inline" disabled={busy || working}
        onClick={() => void run(async () => { setUndo(await pauseEatingWindowDays(days.from, days.until)); setState("DONE"); })}>PAUSE IT</button>{" "}
      <button type="button" className="btn-secondary routine-inline" disabled={working} onClick={() => setState("NO")}>NO THANKS</button>
    </> : <>
      <span role="status">Eating window paused for those days.</span>{" "}
      {undo && <button type="button" className="btn-secondary routine-inline" disabled={busy || working}
        onClick={() => void run(async () => { if (!(await undoPauseChange(undo))) throw new Error("It changed again since, so nothing was undone."); setUndo(null); setState("ASK"); })}>UNDO</button>}
    </>}
    {error && <span className="meta meta--error" role="alert"> {error}</span>}
  </div>;
}

/** TRAIN · History: his rough weeks, each one he can change or remove, with UNDO. */
export function RoughWeekHistory({ refreshKey = 0 }: { refreshKey?: number }) {
  const [rows, setRows] = useState<RoughWeekPlan[] | null>(null);
  const [editing, setEditing] = useState<RoughWeekPlan | null>(null);
  const [blockRunning, setBlockRunning] = useState(false);
  const [saved, setSaved] = useState<{ text: string; undo: RoughWeekUndo; days?: { from: string; until: string } | undefined } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reload = async () => {
    setRows((await listRoughWeeks()).map(({ roughWeek }) => roughWeek));
    const view = await getBlockView().catch(() => null);
    setBlockRunning(!!view?.block && !view.block.endedOn && view.line !== "Block finished");
  };
  useEffect(() => { void reload().catch((e) => setError(describeError(e, "Your rough weeks are unavailable."))); }, [refreshKey]);
  if (!rows || (!rows.length && !saved)) return null;
  if (editing) return <RoughWeekSheet existing={editing} blockRunning={blockRunning} onCancel={() => setEditing(null)}
    onSaved={(undo, text, days) => { setEditing(null); setSaved({ text, undo, days }); void reload(); }} />;
  const today = livedToday(new Date());
  const span = (rw: RoughWeekPlan) => { const last = lastCoveredDay(rw) ?? rw.startDate; return rw.startDate === last ? roughDayName(rw.startDate, addRoughDays(today, 400)) : `${roughDayName(rw.startDate, addRoughDays(today, 400))} to ${roughDayName(last, addRoughDays(today, 400))}`; };
  return <section className="rough-week-history" aria-label="Rough weeks" data-rough-week-history>
    <h3 className="tool-label">ROUGH WEEKS</h3>
    {saved && <p className="routine-saved" role="status"><span>{saved.text}</span>{" "}
      <button type="button" className="btn-secondary routine-inline" disabled={busy}
        onClick={() => { setBusy(true); void undoRoughWeek(saved.undo).then(() => { feedback("MEDIUM"); setSaved(null); return reload(); })
          .catch((e) => setError(describeError(e, "That didn't undo."))).finally(() => setBusy(false)); }}>UNDO</button></p>}
    {error && <p className="meta meta--error" role="alert">{error}</p>}
    <ul className="record-cards">{rows.map((rw) => <li key={rw.id} className="card record-card">
      <p className="card-title">{ROUGH_REASON_LABEL[rw.reason]} · {span(rw)}</p>
      <p className="meta">{ROUGH_KEEP_LABEL[rw.keep]}, then {ROUGH_COME_BACK_LABEL[rw.comeBack]}{rw.areas.length ? ` · ${rw.areas.join(", ")}` : ""}{rw.pushBlockEnd ? " · block end pushed back" : ""}</p>
      <div className="routine-list__acts">
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => { setSaved(null); setEditing(rw); }}>CHANGE</button>
        <button type="button" className="btn-secondary" disabled={busy}
          onClick={() => { setBusy(true); setError(null); void removeRoughWeek(rw.id).then((undo) => { feedback("MEDIUM"); setSaved({ text: "Rough week removed.", undo }); return reload(); })
            .catch((e) => setError(describeError(e, "That didn't save. Nothing changed."))).finally(() => setBusy(false)); }}>REMOVE</button>
      </div>
    </li>)}</ul>
  </section>;
}
