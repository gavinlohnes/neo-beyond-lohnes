import { TimeBox } from "../../components/TimeBox";
import { Fragment, useEffect, useRef, useState } from "react";
import { getKeyMomentAlerts, lockScreenTimerOn, setKeyMomentAlerts, windowLeadOf } from "../../../application/keyMomentAlerts";
import type { KeyMomentAlertSettings, KeyMomentKind } from "../../../domain/common/types";
import { describeError } from "../../errorMessage";
import { PhoneAlertsCurrency } from "./PhoneAlertsCurrency";
import { handPlanToPhone } from "../../bridgeHandoff";
import { getQuietView, MAX_PER_DAY, nextAlerts, spanWords, type NextAlert, type QuietView } from "../../../application/bridgePlan";
import { customMinutesOf, quietModeOf, sleepMarginOf, taskClockOf } from "../../../application/keyMomentAlerts";
import { KeyMomentAlertEdit, NextLine } from "./KeyMomentAlertEdit";

/**
 * BRIDGE-NOTIFY-001 (Gavin, 2026-11-15; BEYOND-4.0 decision 5): each key-moment kind easy to turn off, and quiet
 * hours. Saved as soon as it's changed; the phone gets them with the plan at the next SYNC GARMIN. Each change applies to
 * the latest settings (not the last render) and saves run one after another, so quick taps never drop a change.
 * FOLLOWUPS-001 (review note N4): each change is a "set" (this kind off, quiet hours on), applied when its save runs to
 * what is actually stored. A failed save is dropped on its own: changes queued after it still save, without it, and
 * the screen goes back to what is stored plus those changes.
 * GRAYSON-PLAN-FRESH-001: on Android each saved change also hands the plan to the phone (when it changed), and the
 * screen says how current the phone's plan is.
 */
const KINDS: { kind: KeyMomentKind; label: string; when: string }[] = [
  { kind: "BEFORE_SHIFT", label: "Before the shift", when: "30 minutes before it starts" },
  { kind: "SHIFT_DONE", label: "Shift's done", when: "At its end; the last of a run says days off start" },
  // GRAYSON-SHIFT-PLAN-001 Part B: the CAFFEINE card's cutoff; allowed during a shift.
  { kind: "CAFFEINE_CUTOFF", label: "Caffeine cutoff", when: "At your caffeine cutoff on work days, once. Its time follows your hours in ROUTE's caffeine card. It can come during a shift; quiet hours still apply" },
  // GRAYSON-SHOT-LOG-001 L15a: only fires once Shot log and its reminder are on.
  { kind: "SHOT_DAY", label: "Shot day", when: "At your shot time on shot day, if Shot log and its reminder are on, until you log the shot" },
  { kind: "TASK_DUE", label: "Task due", when: "16:00 on its day" },
  { kind: "WAKE", label: "Up for the shift", when: "3 hours before it starts" },
  // GRAYSON-ALERT-KINDS-001: once, on the day something he set to show early enters its lead time.
  { kind: "COMING_UP", label: "Coming up", when: "Once, at 16:00 on the day something you set to show early enters its lead time, or the next day with room. Two on one day share one alert" },
  // GRAYSON-WINDOW-ALERT-001: only fires once the Eating Window is on.
  // L16e: a heads-up before it opens, with the protein to go; the lead time is his (below).
  { kind: "WINDOW_OPEN", label: "Eating window opens", when: "Before your eating window opens, with the protein you have to go, if the Eating Window is on. Tap it for meals that fit. Never in your planned sleep. Lowest priority: on a day already holding four alerts, this one waits." },
];
/** L16e (review N3): the description when he picks "When it opens". */
const WINDOW_AT_OPENING = "When your eating window opens, if the Eating Window is on. Never in your planned sleep. Lowest priority: on a day already holding four alerts, this one waits.";
/** L16e: the eating window alert's lead time, 0 to 120 minutes (0 is at the opening). */
const LEADS = [0, 15, 30, 45, 60, 90, 120] as const;
/** L16f: the window-closing alert's lead times; off until he turns it on, then 30 minutes. */
const CLOSE_LEADS = [15, 30, 45, 60, 90, 120] as const;
const CLOSE_DEFAULT = 30;
/** GRAYSON-SHIFT-ENDING-ALERT-001: the heads-up before the shift ends; off until he turns it on, then 15 minutes. */
const ENDING_LEADS = [5, 10, 15, 20, 30, 45, 60] as const;
const ENDING_DEFAULT = 15;
const withoutEnding = ({ shiftEndingMinutes: _drop, ...rest }: KeyMomentAlertSettings): KeyMomentAlertSettings => rest;
const withoutClose = ({ windowCloseMinutes: _drop, ...rest }: KeyMomentAlertSettings): KeyMomentAlertSettings => rest;
const DEFAULT_QUIET = { quietFrom: "08:00", quietTo: "14:00" };
/** GRAYSON-ALERT-QUIET-001: Follow my sleep's margin choices, each side of his sleep. */
const MARGINS = [0, 15, 30, 45, 60, 90] as const;
const withoutSleep = ({ quietMode: _drop, ...rest }: KeyMomentAlertSettings): KeyMomentAlertSettings => rest;
type Update = (current: KeyMomentAlertSettings) => KeyMomentAlertSettings;

/** L4b: the row's "when", following his own time where he set one. */
function whenFor(kind: KeyMomentKind, base: string, s: KeyMomentAlertSettings): string {
  const m = customMinutesOf(s, kind);
  switch (kind) {
    case "WAKE": return m === 0 ? "When the shift starts" : `${spanWords(m)} before it starts`;
    case "BEFORE_SHIFT": return m === 0 ? "When the shift starts" : `${spanWords(m)} before it starts`;
    // #1017 review note 4: with his own line, the "days off start" wording is his to say.
    case "SHIFT_DONE": { const own = !!s.custom?.SHIFT_DONE?.text; return m === 0 ? (own ? "At its end" : base) : `${spanWords(m)} after its end${own ? "" : "; the last of a run says days off start"}`; }
    case "TASK_DUE": return `${taskClockOf(s)} on its day, or at its own reminder time`;
    case "COMING_UP": return `Once, at ${taskClockOf(s)} on the day something you set to show early enters its lead time, or the next day with room. Two on one day share one alert`;
    case "CAFFEINE_CUTOFF": return m === 0 ? base : `${spanWords(m)} before your caffeine cutoff on work days, once. The cutoff follows your hours in ROUTE's caffeine card. It can come during a shift; quiet hours still apply`;
    default: return base;
  }
}

export function KeyMomentAlerts() {
  const [settings, setSettings] = useState<KeyMomentAlertSettings | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [savedTick, setSavedTick] = useState(0);
  const [next, setNext] = useState<Partial<Record<KeyMomentKind, NextAlert>>>({});
  const [quiet, setQuiet] = useState<QuietView | null>(null);
  // L4b: each row's next real time, from the same plan the phone gets; refreshed after each save.
  useEffect(() => {
    let live = true;
    void nextAlerts().then((n) => { if (live) setNext(n); }).catch(() => undefined);
    void getQuietView().then((q) => { if (live) setQuiet(q); }).catch(() => undefined);
    return () => { live = false; };
  }, [savedTick]);
  const latest = useRef<KeyMomentAlertSettings | null>(null);
  const saved = useRef<KeyMomentAlertSettings | null>(null);
  const saving = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef<Update[]>([]);
  useEffect(() => {
    let live = true;
    void getKeyMomentAlerts().then((s) => { if (live) { latest.current = s; saved.current = s; setSettings(s); } });
    return () => { live = false; };
  }, []);
  if (!settings) return null;

  function change(update: Update) {
    if (!latest.current) return;
    pending.current.push(update);
    latest.current = update(latest.current);
    setSettings(latest.current);
    saving.current = saving.current.then(async () => {
      if (!saved.current) return;
      try {
        // On what is stored, not on the screen's optimistic value: a failed earlier change is not carried along.
        saved.current = await setKeyMomentAlerts(update(saved.current));
        // GRAYSON-PLAN-FRESH-001: on Android, the same tap hands the new plan to the phone when it changed.
        const sent = await handPlanToPhone();
        setStatus(sent ? "Saved. Sent to your phone." : "Saved. Your phone gets it at the next SYNC GARMIN.");
        setSavedTick((n) => n + 1);
        pending.current = pending.current.filter((u) => u !== update);
      } catch (e) {
        pending.current = pending.current.filter((u) => u !== update);
        // Back to what is stored, with the changes still queued on top of it.
        latest.current = pending.current.reduce((s, u) => u(s), saved.current);
        setSettings(latest.current);
        setStatus(describeError(e, "Could not save."));
      }
    });
  }
  const setKind = (kind: KeyMomentKind, on: boolean): Update => (s) =>
    on ? { ...s, off: s.off.filter((k) => k !== kind) } : s.off.includes(kind) ? s : { ...s, off: [...s.off, kind] };
  // ALERT-QUIET-001: Off, Set hours or Follow my sleep. The switch is Off or on; on, he picks how.
  const mode = quietModeOf(settings);
  const quietOn = mode !== "OFF";
  const setHours = settings.quietFrom !== null && settings.quietTo !== null;

  // GRAYSON-SHIFT-ENDING-ALERT-001: the heads-up before the shift ends, off by default; listed where it ranks (after Task due).
  const shiftEndingCard = (
    <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
      <div style={{ flex: "1 1 auto", minWidth: 0 }}>
        <h2 className="card-title">Shift ending</h2>
        <p className="meta">Before the shift ends: tap for WORK ENDED, or STAYING LATE if you're held over. It never pushes out a task or shot reminder. On a work night already holding four alerts, Up for the shift waits; with a task or shot that night, this one waits.</p>
        {settings.shiftEndingMinutes !== undefined && (
          <label style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 8 }}>
            <span className="meta">Alert me</span>
            <select className="input" aria-label="Shift ending alert lead time" value={settings.shiftEndingMinutes}
              onChange={(e) => { const v = Number(e.target.value); change((s) => ({ ...s, shiftEndingMinutes: v })); }}>
              {[...new Set([...ENDING_LEADS, settings.shiftEndingMinutes])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{`${m} min before`}</option>)}
            </select>
          </label>
        )}
        {settings.shiftEndingMinutes !== undefined && <NextLine next={next.SHIFT_ENDING} />}
        {settings.shiftEndingMinutes !== undefined && <KeyMomentAlertEdit kind="SHIFT_ENDING" label="Shift ending" settings={settings} change={change} />}
      </div>
      <button type="button" className={`chip ${settings.shiftEndingMinutes !== undefined ? "chip--selected" : ""}`} style={{ flex: "0 0 auto" }}
        aria-pressed={settings.shiftEndingMinutes !== undefined} aria-label="Shift ending alert"
        onClick={() => { const on = latest.current?.shiftEndingMinutes !== undefined; change((s) => (on ? withoutEnding(s) : { ...s, shiftEndingMinutes: ENDING_DEFAULT })); }}>
        {settings.shiftEndingMinutes !== undefined ? "ON" : "OFF"}
      </button>
    </div>
  );
  return (
    <section aria-label="Key-moment alerts" style={{ marginTop: 24 }}>
      <p className="section-label">Key-moment alerts</p>
      <p className="meta" style={{ marginBottom: 8 }}>
        Health Bridge notifications, at most {MAX_PER_DAY} a day. When a day has more, the earlier kinds in this list win.
        Nothing sounds during a shift of your standing rotation, except the caffeine cutoff and Shift ending (swaps, overtime and
        corrected shift times aren't counted yet).
      </p>
      {KINDS.map(({ kind, label, when }) => {
        const on = !settings.off.includes(kind);
        const after = kind === "TASK_DUE" ? shiftEndingCard : null;
        return (<Fragment key={kind}>
          <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            {/* L4b: the text takes the room, so the switch keeps its size whatever the row says. */}
            <div style={{ flex: "1 1 auto", minWidth: 0 }}>
              <h2 className="card-title">{label}</h2>
              <p className="meta">{kind === "WINDOW_OPEN" && windowLeadOf(settings) === 0 ? WINDOW_AT_OPENING : whenFor(kind, when, settings)}</p>
              <NextLine next={next[kind]} />
              {kind === "WINDOW_OPEN" && on && (
                <label style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 8 }}>
                  <span className="meta">Alert me</span>
                  <select className="input" aria-label="Eating window alert lead time" value={windowLeadOf(settings)}
                    onChange={(e) => { const v = Number(e.target.value); change((s) => ({ ...s, windowLeadMinutes: v })); }}>
                    {[...new Set([...LEADS, windowLeadOf(settings)])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{m === 0 ? "When it opens" : `${m} min before`}</option>)}
                  </select>
                </label>
              )}
              <KeyMomentAlertEdit kind={kind} label={label} settings={settings} change={change} />
            </div>
            <button
              type="button"
              className={`chip ${on ? "chip--selected" : ""}`}
              style={{ flex: "0 0 auto" }}
              aria-pressed={on}
              aria-label={`${label} alert`}
              onClick={() => { if (latest.current) change(setKind(kind, latest.current.off.includes(kind))); }}
            >
              {on ? "ON" : "OFF"}
            </button>
          </div>
          {after}
        </Fragment>);
      })}
      {/* L16f (brief L16f): the window closing, off by default, lowest priority. */}
      <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div>
          <h2 className="card-title">Eating window closes</h2>
          <p className="meta">Before your eating window closes, if the Eating Window is on. Never in your planned sleep or during a shift. It comes last: on a day already holding four alerts, it waits.</p>
          {settings.windowCloseMinutes !== undefined && (
            <label style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 8 }}>
              <span className="meta">Alert me</span>
              <select className="input" aria-label="Eating window closing alert lead time" value={settings.windowCloseMinutes}
                onChange={(e) => { const v = Number(e.target.value); change((s) => ({ ...s, windowCloseMinutes: v })); }}>
                {[...new Set([...CLOSE_LEADS, settings.windowCloseMinutes])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{`${m} min before`}</option>)}
              </select>
            </label>
          )}
          {settings.windowCloseMinutes !== undefined && <NextLine next={next.WINDOW_CLOSE} />}
          {settings.windowCloseMinutes !== undefined && <KeyMomentAlertEdit kind="WINDOW_CLOSE" label="Eating window closes" settings={settings} change={change} />}
        </div>
        <button type="button" className={`chip ${settings.windowCloseMinutes !== undefined ? "chip--selected" : ""}`}
          aria-pressed={settings.windowCloseMinutes !== undefined} aria-label="Eating window closes alert"
          onClick={() => { const on = latest.current?.windowCloseMinutes !== undefined; change((s) => (on ? withoutClose(s) : { ...s, windowCloseMinutes: CLOSE_DEFAULT })); }}>
          {settings.windowCloseMinutes !== undefined ? "ON" : "OFF"}
        </button>
      </div>
      {/* L16f (brief L16f, idea 2): Health Bridge's quiet lock screen timer. Not an alert: it never buzzes and isn't capped. */}
      <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div>
          <h2 className="card-title">Lock screen timer</h2>
          <p className="meta">While a fast or an open window is live, Health Bridge shows a quiet timer on your lock screen with END FAST or CLOSE WINDOW. It never buzzes. A tap there reaches BEYOND the next time you open it from Health Bridge.</p>
        </div>
        <button type="button" className={`chip ${lockScreenTimerOn(settings) ? "chip--selected" : ""}`}
          aria-pressed={lockScreenTimerOn(settings)} aria-label="Lock screen timer"
          onClick={() => { const on = latest.current ? lockScreenTimerOn(latest.current) : true; change((s) => (on ? { ...s, lockScreenTimer: false } : (({ lockScreenTimer: _drop, ...rest }) => rest)(s))); }}>
          {lockScreenTimerOn(settings) ? "ON" : "OFF"}
        </button>
      </div>
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <div>
            <h2 className="card-title">Quiet hours</h2>
            <p className="meta">{mode === "SLEEP" ? "No alerts while you usually sleep, after shifts and on days off." : "No alerts in this window, every day."}</p>
          </div>
          <button
            type="button"
            className={`chip ${quietOn ? "chip--selected" : ""}`}
            aria-pressed={quietOn}
            aria-label="Quiet hours"
            onClick={() => {
              const cur = latest.current;
              if (!cur) return;
              const turnOff = quietModeOf(cur) !== "OFF";
              change((s) => (turnOff ? { ...withoutSleep(s), quietFrom: null, quietTo: null } : { ...s, ...DEFAULT_QUIET }));
            }}
          >
            {quietOn ? "ON" : "OFF"}
          </button>
        </div>
        {quietOn && (
          <fieldset className="quiet-mode" style={{ border: 0, padding: 0, margin: "8px 0 0" }}>
            <legend className="meta">How</legend>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className={`chip ${mode === "SET" ? "chip--selected" : ""}`} aria-pressed={mode === "SET"} style={{ minHeight: 44 }}
                onClick={() => change((s) => ({ ...withoutSleep(s), ...(s.quietFrom === null ? DEFAULT_QUIET : {}) }))}>Set hours</button>
              <button type="button" className={`chip ${mode === "SLEEP" ? "chip--selected" : ""}`} aria-pressed={mode === "SLEEP"} style={{ minHeight: 44 }}
                onClick={() => change((s) => ({ ...s, quietMode: "SLEEP" }))}>Follow my sleep</button>
            </div>
          </fieldset>
        )}
        {mode === "SLEEP" && (
          <div style={{ marginTop: 8 }} data-quiet-sleep>
            {quiet?.lines.map((line) => <p className="meta" key={line}>{line}</p>)}
            <p className="meta">On days that follow your sleep, Up for the shift still comes, since it's meant to wake you.</p>
            {quiet?.next && <p className="meta" data-quiet-next>{quiet.next}</p>}
            <fieldset style={{ border: 0, padding: 0, margin: "8px 0 0" }}>
              <legend className="meta">Margin each side of your sleep</legend>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {MARGINS.map((m) => (
                  <button key={m} type="button" className={`chip ${sleepMarginOf(settings) === m ? "chip--selected" : ""}`} aria-pressed={sleepMarginOf(settings) === m} style={{ minHeight: 44 }}
                    onClick={() => change((s) => ({ ...s, sleepMarginMinutes: m }))}>{m === 0 ? "None" : `${m} min`}</button>
                ))}
              </div>
            </fieldset>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginTop: 8 }}>
              <p className="meta" style={{ margin: 0 }}>On days Garmin hasn't seen enough nights yet, use set hours.</p>
              <button type="button" className={`chip ${setHours ? "chip--selected" : ""}`} aria-pressed={setHours} aria-label="Set hours on those days"
                onClick={() => change((s) => (s.quietFrom !== null ? { ...s, quietFrom: null, quietTo: null } : { ...s, ...DEFAULT_QUIET }))}>{setHours ? "ON" : "OFF"}</button>
            </div>
          </div>
        )}
        {quietOn && setHours && (
          <div style={{ display: "flex", gap: 12, marginTop: 8, flexWrap: "wrap" }}>
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span className="meta">From</span>
              <TimeBox value={settings.quietFrom ?? ""} onChange={(v) => { if (v) change((s) => ({ ...s, quietFrom: v })); }} />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span className="meta">Until</span>
              <TimeBox value={settings.quietTo ?? ""} onChange={(v) => { if (v) change((s) => ({ ...s, quietTo: v })); }} />
            </label>
          </div>
        )}
      </div>
      {/* L4b: every alert back to BEYOND's names, lines and times at once. Switches and quiet hours stay as they are. */}
      {settings.custom && (
        <div className="button-row">
          <button type="button" className="btn-secondary" onClick={() => change(({ custom: _drop, ...rest }) => rest)}>RESET ALL NAMES AND TIMES</button>
        </div>
      )}
      {status && <p className="meta" role="status">{status}</p>}
      <PhoneAlertsCurrency refreshKey={savedTick} />
    </section>
  );
}
