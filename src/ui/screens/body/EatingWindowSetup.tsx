import { useEffect, useState } from "react";
import {
  DEFAULT_EATING_HOURS, DEFAULT_OPENS_AT, EATING_HOURS_MAX, EATING_HOURS_MIN, SAFETY_QUESTIONS,
  getEatingWindowSettings, getEatingWindowView, livedDateOf, pauseEatingWindow, presetLabel, resumeEatingWindow, saveEatingWindowSettings, sleepClashes, undoPauseChange,
  type EatingWindowView, type PauseUndo,
} from "../../../application/eatingWindow";
import { getSleepBlocks } from "../../../application/eatingPlanQueries";
import { getSavedMeals } from "../../../application/nutritionQueries";
import {
  ALLOWED_MAX, ALLOWED_NAME_MAX, BREAKS_FAST_LINES, DEFAULT_BREAKS_FAST, DEFAULT_LIFT_RULE, LIFT_HOURS_MAX, MEDICATION_FIRST, PAUSE_DAYS_MAX, TEMPLATES,
  WINDOW_KINDS, WINDOW_KIND_LABEL, applyTemplate, currentPause, hoursFor, isPausedOn, oneLength, opensFor, pauseLine,
  type BreaksFastMode, type BreaksFastRule, type LiftDayRule, type SleepBlock, type TemplateId, type WindowKind,
} from "../../../domain/body/eatingPlan";
import type { EatingWindowSettings } from "../../../domain/common/types";
import { describeError } from "../../errorMessage";
import { span } from "../today/EatingWindowCard";
import { EatingWindowReview } from "./EatingWindowReview";
import "./eatingWindow.css";
import { TimeBox } from "../../components/TimeBox";

type ByKind<T> = Record<WindowKind, T>;
const fromSettings = (s: EatingWindowSettings | null) => ({
  opens: Object.fromEntries(WINDOW_KINDS.map((k) => [k, s ? opensFor(s, k) : k === "FLIP" ? DEFAULT_OPENS_AT.OFF : DEFAULT_OPENS_AT[k]])) as ByKind<string>,
  hours: Object.fromEntries(WINDOW_KINDS.map((k) => [k, s ? hoursFor(s, k) : DEFAULT_EATING_HOURS])) as ByKind<number>,
  lift: { ...(s?.liftDay ?? DEFAULT_LIFT_RULE) },
  breaks: { mode: s?.breaksFast?.mode ?? DEFAULT_BREAKS_FAST.mode, allowed: [...(s?.breaksFast?.allowed ?? [])] } as BreaksFastRule,
});
const clampHours = (v: string) => Math.max(EATING_HOURS_MIN, Math.min(EATING_HOURS_MAX, Math.round(Number(v) || DEFAULT_EATING_HOURS)));
const clampLift = (v: string) => Math.max(0, Math.min(LIFT_HOURS_MAX, Math.round((Number(v) || 0) * 2) / 2));

/**
 * GRAYSON C4.8a: setting up the Eating Window, on FUEL. Off until he turns it on. Turning it on first asks the safety
 * questions privately; any "yes" points him to a clinician and nothing is turned on. Only the fact that he completed
 * the check is kept, never his answers.
 * L16d: each kind of day (work night, recovery day, day off, flip day) has its own opening and length; templates fill
 * every kind; a window that would open or close inside his planned sleep is shown with the time that fits and refused;
 * the lift-day rule, what breaks a fast, and PAUSE / RESUME (the plan kept exactly), each with UNDO where it writes.
 */
/** P-FUEL F8: where the window stands now, in one short line (a length, then the clock). */
export function windowStatusLine(view: EatingWindowView | null): string | null {
  if (!view) return null;
  const st = view.state;
  const today = `today ${view.plan.opensAt} to ${view.plan.closesAt}`;
  switch (st.kind) {
    case "OPEN": return `Open · ${span(st.leftMinutes)} left · closes ${st.closesAt}`;
    case "FASTING": return `Fasting ${span(st.elapsedMinutes)}${st.opensAt ? ` · opens ${st.opensAt}` : ""}`;
    case "PLANNED": return `Opens ${st.opensAt} · closes ${st.closesAt}`;
    case "PAUSED": return st.line;
    case "SKIPPED": return `Skipped today · ${today}`;
  }
}

export function EatingWindowSetup({ active }: { active: boolean }) {
  const [saved, setSaved] = useState<EatingWindowSettings | null | undefined>(undefined);
  const [opens, setOpens] = useState<ByKind<string>>(() => fromSettings(null).opens);
  const [hours, setHours] = useState<ByKind<number>>(() => fromSettings(null).hours);
  const [lift, setLift] = useState<LiftDayRule>({ ...DEFAULT_LIFT_RULE });
  const [breaks, setBreaks] = useState<BreaksFastRule>({ ...DEFAULT_BREAKS_FAST, allowed: [] });
  const [allowedDraft, setAllowedDraft] = useState("");
  const [savedFoods, setSavedFoods] = useState<string[]>([]);
  const [blocks, setBlocks] = useState<ByKind<SleepBlock | null> | null>(null);
  const [checking, setChecking] = useState(false);
  const [answers, setAnswers] = useState<(boolean | null)[]>(SAFETY_QUESTIONS.map(() => null));
  const [message, setMessage] = useState<string | null>(null);
  const [pauseUndo, setPauseUndo] = useState<PauseUndo | null>(null);
  const [pauseDays, setPauseDays] = useState(3);
  const [saving, setSaving] = useState(false);
  // FUEL stays free of entry forms until he opens this (numbers, progress and history first).
  const [open, setOpen] = useState(false);
  // P-FUEL F8: once on, the line under the name says where today's window stands.
  const [view, setView] = useState<EatingWindowView | null>(null);

  const apply = (s: EatingWindowSettings | null) => {
    const f = fromSettings(s);
    setOpens(f.opens); setHours(f.hours); setLift(f.lift); setBreaks(f.breaks);
  };
  useEffect(() => {
    if (!active) return;
    void getEatingWindowSettings().then((s) => { setSaved(s); if (s) apply(s); }, () => setSaved(null));
  }, [active]);
  useEffect(() => {
    if (!active || !saved?.enabled) { setView(null); return; }
    let cancelled = false;
    const read = () => void getEatingWindowView().then((v) => { if (!cancelled) setView(v); }, () => { if (!cancelled) setView(null); });
    read();
    const timer = setInterval(read, 60_000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [active, saved]);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void getSleepBlocks().then((b) => { if (!cancelled) setBlocks(b); }, () => { if (!cancelled) setBlocks(null); });
    void getSavedMeals().then((m) => { if (!cancelled) setSavedFoods(m.map((x) => x.name)); }, () => undefined);
    return () => { cancelled = true; };
  }, [open]);
  if (saved === undefined) return null;

  const draft = { opensAt: { WORK: opens.WORK, RECOVERY: opens.RECOVERY, OFF: opens.OFF, FLIP: opens.FLIP }, eatingHours: hours.WORK, hoursByKind: { ...hours } };
  const clashes = blocks ? sleepClashes(draft, blocks) : [];
  const save = async (enabled: boolean, safetyCheckedAt: string) => {
    setSaving(true); setMessage(null); setPauseUndo(null);
    try {
      const s = await saveEatingWindowSettings({
        enabled, ...draft, liftDay: lift, breaksFast: breaks, safetyCheckedAt,
      });
      setSaved(s); setChecking(false); setMessage(enabled ? "Eating window is on. It shows on TODAY." : "Eating window is off.");
    } catch (e) { setMessage(describeError(e, "That didn't save. Check the times and try again.")); }
    finally { setSaving(false); }
  };
  const turnOn = () => {
    if (saved?.safetyCheckedAt) void save(true, saved.safetyCheckedAt);
    else { setAnswers(SAFETY_QUESTIONS.map(() => null)); setChecking(true); }
  };
  const fill = (id: TemplateId) => {
    const t = applyTemplate({ eatingHours: hours.WORK, opensAt: draft.opensAt, hoursByKind: hours }, id);
    setOpens({ WORK: t.opensAt.WORK, RECOVERY: t.opensAt.RECOVERY, OFF: t.opensAt.OFF, FLIP: t.opensAt.FLIP ?? t.opensAt.OFF });
    setHours({ ...t.hoursByKind }); setPauseUndo(null);
    setMessage(`${TEMPLATES.find((x) => x.id === id)!.label} filled in. Nothing is saved until you tap ${saved?.enabled ? "SAVE CHANGES" : "TURN ON"}.`);
  };
  const addAllowed = (name: string) => {
    const n = name.trim().slice(0, ALLOWED_NAME_MAX);
    if (!n || breaks.allowed.some((a) => a.toLowerCase() === n.toLowerCase()) || breaks.allowed.length >= ALLOWED_MAX) return;
    setBreaks({ ...breaks, allowed: [...breaks.allowed, n] }); setAllowedDraft("");
  };
  const pauseWrite = async (write: () => Promise<PauseUndo>, text: string) => {
    setSaving(true); setMessage(null);
    try { const u = await write(); setPauseUndo(u); setSaved(await getEatingWindowSettings()); setMessage(text); }
    catch (e) { setMessage(describeError(e, "That didn't save. Nothing changed.")); }
    finally { setSaving(false); }
  };
  const anyYes = answers.some((a) => a === true);
  const allAnswered = answers.every((a) => a !== null);
  const today = livedDateOf(new Date());
  const pause = saved ? currentPause(saved.pauses, today) : null;
  const pausedToday = saved ? isPausedOn(saved.pauses, today) : false;
  const length = saved ? oneLength(saved) : null;
  const status = saved?.enabled ? windowStatusLine(view) : null;
  // P-FUEL F8: "Turn on" on the off line opens the form; it never turns anything on by itself. Without a safety check on
  // record, the private questions come first, as TURN ON inside the form already does.
  const startTurnOn = () => {
    setOpen(true);
    if (!saved?.safetyCheckedAt) { setAnswers(SAFETY_QUESTIONS.map(() => null)); setChecking(true); }
  };

  return (
    <div className="eating-head">
    <details className="eating-setup" open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary className="disclosure-row"><span className="eating-head__name">EATING WINDOW</span><span className="eating-head__sep"> · </span><span className="eating-head__state">{saved?.enabled ? `ON · ${pausedToday ? "PAUSED" : length !== null ? presetLabel(length) : "YOUR PLAN"}` : "OFF"}</span>
        {status && <span className="eating-head__status" data-eating-status>{status}</span>}</summary>
      {open && <>
      <p className="meta">A time to eat and a time not to, set around your shifts. It's a tool, not a test: ending a fast early is fine, and there are no levels.</p>
      <fieldset className="eating-setup__group">
        <legend>Start from a template</legend>
        <div className="eating-setup__presets">
          {TEMPLATES.map((t) => <button key={t.id} type="button" className="btn-secondary" onClick={() => fill(t.id)} aria-describedby={`eating-template-${t.id}`}>{t.label.toUpperCase()}</button>)}
        </div>
        {TEMPLATES.map((t) => <p key={t.id} id={`eating-template-${t.id}`} className="meta eating-setup__line"><b>{t.label}:</b> {t.line}</p>)}
      </fieldset>
      <fieldset className="eating-setup__group">
        <legend>Each kind of day</legend>
        {WINDOW_KINDS.map((kind) => (
          <div key={kind} className="eating-setup__kind">
            <span className="eating-setup__kind-name" id={`eating-kind-${kind}`}>{WINDOW_KIND_LABEL[kind]}</span>
            <label className="eating-setup__row">Opens at
              <TimeBox className="" id={`eating-opens-${kind}`} aria-label={WINDOW_KIND_LABEL[kind]} aria-describedby={`eating-kind-${kind}`} value={opens[kind]} onChange={(hhmm) => { if (hhmm) setOpens((o) => ({ ...o, [kind]: hhmm })); }} />
            </label>
            <label className="eating-setup__row">Hours open
              <input type="number" id={kind === "WORK" ? "eating-hours" : `eating-hours-${kind}`} aria-describedby={`eating-kind-${kind}`} min={EATING_HOURS_MIN} max={EATING_HOURS_MAX} value={hours[kind]}
                onChange={(e) => setHours((h) => ({ ...h, [kind]: clampHours(e.target.value) }))} />
            </label>
          </div>
        ))}
        {blocks && !WINDOW_KINDS.some((k) => blocks[k]) && <p className="meta">Your sleep times show here after a few Garmin-timed days; until then nothing is checked against sleep.</p>}
        {clashes.map((c) => <div key={c.kind} className="eating-setup__clash" role="alert">
          <p>{c.line}</p>
          {c.fit && <button type="button" className="btn-secondary" onClick={() => setOpens((o) => ({ ...o, [c.kind]: c.fit! }))}>USE {c.fit}</button>}
        </div>)}
      </fieldset>
      <fieldset className="eating-setup__group">
        <legend>Lift days</legend>
        <label className="eating-setup__row eating-setup__check">
          <input type="checkbox" checked={lift.on} onChange={(e) => setLift({ ...lift, on: e.target.checked })} />
          <span>On lift days, open around the workout</span>
        </label>
        {lift.on && <>
          <label className="eating-setup__row">Hours before the workout
            <input type="number" min={0} max={LIFT_HOURS_MAX} step={0.5} value={lift.beforeHours} onChange={(e) => setLift({ ...lift, beforeHours: clampLift(e.target.value) })} />
          </label>
          <label className="eating-setup__row">At least this long after
            <input type="number" min={0} max={LIFT_HOURS_MAX} step={0.5} value={lift.afterHours} onChange={(e) => setLift({ ...lift, afterHours: clampLift(e.target.value) })} />
          </label>
          <p className="meta">It uses TRAIN's planned lift and the time before your shift. You can turn it off for one day on TODAY.</p>
        </>}
      </fieldset>
      <fieldset className="eating-setup__group">
        <legend>What breaks a fast</legend>
        <div className="eating-setup__presets" role="radiogroup" aria-label="What breaks a fast">
          {(["PRACTICAL", "STRICT", "CUSTOM"] as BreaksFastMode[]).map((m) => <button key={m} type="button" role="radio" className="btn-secondary" aria-checked={breaks.mode === m}
            onClick={() => setBreaks({ ...breaks, mode: m })}>{m}</button>)}
        </div>
        <p className="meta">{BREAKS_FAST_LINES[breaks.mode]} Anything else you log offers END FAST.</p>
        {breaks.mode === "CUSTOM" && <>
          {breaks.allowed.length > 0 && <ul className="eating-setup__allowed" aria-label="Allowed during a fast">
            {breaks.allowed.map((a) => <li key={a}><span>{a}</span>
              <button type="button" className="btn-secondary" aria-label={`Remove ${a}`} onClick={() => setBreaks({ ...breaks, allowed: breaks.allowed.filter((x) => x !== a) })}>REMOVE</button></li>)}
          </ul>}
          <label className="eating-setup__field">Add an item by name
            <input type="text" maxLength={ALLOWED_NAME_MAX} value={allowedDraft} onChange={(e) => setAllowedDraft(e.target.value)} />
          </label>
          <button type="button" className="btn-secondary" disabled={!allowedDraft.trim() || breaks.allowed.length >= ALLOWED_MAX} onClick={() => addAllowed(allowedDraft)}>ADD</button>
          {savedFoods.length > 0 && <label className="eating-setup__field">Or one of your saved meals
            <select value="" onChange={(e) => addAllowed(e.target.value)}>
              <option value="">Pick one</option>
              {savedFoods.filter((f) => !breaks.allowed.includes(f)).map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </label>}
        </>}
        <p className="meta">{MEDICATION_FIRST}</p>
      </fieldset>
      {checking ? (
        <fieldset className="eating-setup__group" aria-label="Before you start">
          <legend>Before you start. Your answers aren't saved.</legend>
          {SAFETY_QUESTIONS.map((q, i) => (
            <div key={q} className="eating-setup__question">
              <p>{q}</p>
              <div className="eating-setup__presets">
                <button type="button" className="btn-secondary" aria-pressed={answers[i] === false} onClick={() => setAnswers((a) => a.map((v, j) => (j === i ? false : v)))}>NO</button>
                <button type="button" className="btn-secondary" aria-pressed={answers[i] === true} onClick={() => setAnswers((a) => a.map((v, j) => (j === i ? true : v)))}>YES</button>
              </div>
            </div>
          ))}
          {anyYes
            ? <p className="meta" role="status">Talk with your doctor before starting an eating window. Nothing has been turned on.</p>
            : <button type="button" className="btn-secondary" disabled={!allAnswered || saving} onClick={() => void save(true, new Date().toISOString())}>TURN ON</button>}
        </fieldset>
      ) : (
        <div className="eating-setup__presets">
          {saved?.enabled
            ? <><button type="button" className="btn-secondary" disabled={saving} onClick={() => void save(true, saved.safetyCheckedAt)}>SAVE CHANGES</button>
                <button type="button" className="btn-secondary" disabled={saving} onClick={() => void save(false, saved.safetyCheckedAt)}>TURN OFF</button></>
            : <button type="button" className="btn-secondary" disabled={saving} onClick={turnOn}>TURN ON</button>}
        </div>
      )}
      {/* L16d (idea 12): pause without losing the plan. */}
      {saved?.enabled && <fieldset className="eating-setup__group">
        <legend>Pause</legend>
        {pause && pausedToday ? <div className="eating-setup__presets">
          <p className="meta">{pauseLine(pause, today)} No timer or window alerts, and these days stay out of the review.</p>
          <button type="button" className="btn-secondary" disabled={saving} onClick={() => void pauseWrite(() => resumeEatingWindow(), "Resumed. Your plan is back exactly as it was.")}>RESUME</button>
        </div> : <div className="eating-setup__presets">
          {/* L16e (L16d review): a pause set for later days doesn't hide pausing today; it can be called off here. */}
          {pause && <><p className="meta">{pauseLine(pause, today)}</p>
            <button type="button" className="btn-secondary" disabled={saving} onClick={() => void pauseWrite(() => resumeEatingWindow(), "That pause is off. Your plan stays as it is.")}>CANCEL THAT PAUSE</button></>}
          <button type="button" className="btn-secondary" disabled={saving} onClick={() => void pauseWrite(() => pauseEatingWindow(1), "Paused for today.")}>TODAY</button>
          <label className="eating-setup__row">Days
            <input type="number" min={1} max={PAUSE_DAYS_MAX} value={pauseDays} onChange={(e) => setPauseDays(Math.max(1, Math.min(PAUSE_DAYS_MAX, Math.round(Number(e.target.value) || 1))))} />
          </label>
          <button type="button" className="btn-secondary" disabled={saving} onClick={() => void pauseWrite(() => pauseEatingWindow(pauseDays), `Paused for ${pauseDays} ${pauseDays === 1 ? "day" : "days"}.`)}>PAUSE {pauseDays} {pauseDays === 1 ? "DAY" : "DAYS"}</button>
          <button type="button" className="btn-secondary" disabled={saving} onClick={() => void pauseWrite(() => pauseEatingWindow(null), "Paused until you resume.")}>UNTIL I RESUME</button>
        </div>}
      </fieldset>}
      {message && <p className="meta" role="status">{message}{pauseUndo && <>{" "}
        <button type="button" className="btn-secondary" disabled={saving} onClick={() => void (async () => {
          setSaving(true);
          try { const ok = await undoPauseChange(pauseUndo); setPauseUndo(null); setSaved(await getEatingWindowSettings()); setMessage(ok ? "Undone." : "It changed again since, so nothing was undone."); }
          catch (e) { setMessage(describeError(e, "That didn't undo.")); }
          finally { setSaving(false); }
        })()}>UNDO</button></>}</p>}
      {/* GRAYSON-WINDOW-REVIEW-001 (C4.8c): what he actually does, how it's going, and why, once the window is on. */}
      {saved?.enabled && <EatingWindowReview refreshKey={saved.setAt}
        onSettings={(s) => { setSaved(s); apply(s); }}
        onAdjust={() => document.getElementById("eating-hours")?.focus()} />}
      </>}
    </details>
    {!saved?.enabled && !open && <button type="button" className="btn-secondary eating-head__turn-on" onClick={startTurnOn}>Turn on</button>}
    </div>
  );
}
