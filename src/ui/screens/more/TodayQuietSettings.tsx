import { useEffect, useState } from "react";
import { getActiveHabits } from "../../../application/habitQueries";
import { readLadderOff, setLadderHabitOff } from "../../../application/habitLadder";
import "../today/todayQuietLines.css";
import { QUIET_LINE_DEFAULT_ORDER, QUIET_MAX_CHOICES, type QuietLineId, type QuietLineSettings } from "../today/attentionPolicy";
import { readLighterNightSettings, writeLighterNightSettings, type LighterNightSettings } from "../../../application/lighterNightQueries";
import { quietLineOn, readTodayQuietSettings, setQuietLineOn, writeTodayQuietSettings } from "../today/todayQuietStore";
import { readDayOffShapeSettings, writeDayOffShapeSettings, type DayOffShapeSettings } from "../today/dayOffShapeStore";
import { getPeopleNames } from "../../../application/personQueries";

/**
 * GRAYSON-TODAY-CALM-001 ("I should be able to edit and tweak or correct everything in this app"): how many quiet
 * lines TODAY shows at once, their order, which ones show, and whether the after-shift cards come one at a time.
 * Saved on this phone at once and carried by the backup. The logging nudge's switch here is the same switch as in
 * Work schedule → Logging nudge, so there is one switch per line.
 */
export const QUIET_LINE_LABELS: Record<QuietLineId, string> = {
  DRIVE_HOME: "Drive home · hands-free",
  FIRST_AT_HOME: "First at home",
  LOG_NIGHT: "Log the night (after shift down)",
  FLIP_PLAN: "Flip plan (after a run, and before nights)",
  LOG_NUDGE: "Logging nudge (Tell Delta line)",
  PHONE_ALERTS_BEHIND: "Phone alerts out of date",
  ROUTINE: "Routine row",
  EXPERIMENT: "Experiment line",
  REVIEW: "Review",
  HABIT_LADDER: "Habit check-ins (when a habit keeps slipping)",
  WORK_DUE: "Work record due",
};
/** Lines whose own brief hasn't been built yet: they keep their place in the order and show once they exist. */
const NOT_BUILT: ReadonlySet<QuietLineId> = new Set([]);

export function TodayQuietSettings() {
  const [settings, setSettings] = useState<QuietLineSettings>(() => readTodayQuietSettings());
  const [, setTick] = useState(0);
  function save(next: QuietLineSettings) { writeTodayQuietSettings(next); setSettings(next); }
  function move(index: number, by: -1 | 1) {
    const order = [...settings.order];
    const to = index + by;
    if (to < 0 || to >= order.length) return;
    [order[index], order[to]] = [order[to]!, order[index]!];
    save({ ...settings, order });
  }
  const isDefaultOrder = settings.order.every((id, i) => id === QUIET_LINE_DEFAULT_ORDER[i]);

  return <div className="today-quiet-settings">
    <p className="meta">TODAY's quiet one-line notes. Errors and what you just did always show.</p>
    <div role="group" aria-label="Quiet lines at once" className="today-quiet-settings__row">
      <span className="tool-label">Quiet lines at once</span>
      <span className="today-quiet-settings__chips">
        {QUIET_MAX_CHOICES.map((n) => <button type="button" key={n} className={`chip${settings.max === n ? " chip--selected" : ""}`} aria-pressed={settings.max === n}
          onClick={() => save({ ...settings, max: n })}>{n}</button>)}
      </span>
    </div>
    <p className="tool-label">Order</p>
    <ol className="today-quiet-settings__order">
      {settings.order.map((id, i) => {
        const on = quietLineOn(settings, id);
        return <li key={id} className="today-quiet-settings__line">
          <span className="today-quiet-settings__name">{QUIET_LINE_LABELS[id]}{NOT_BUILT.has(id) && <span className="meta"> · coming</span>}</span>
          <span className="today-quiet-settings__controls">
            <button type="button" className="btn-secondary" disabled={i === 0} aria-label={`Move ${QUIET_LINE_LABELS[id]} up`} onClick={() => move(i, -1)}>UP</button>
            <button type="button" className="btn-secondary" disabled={i === settings.order.length - 1} aria-label={`Move ${QUIET_LINE_LABELS[id]} down`} onClick={() => move(i, 1)}>DOWN</button>
            <button type="button" className={`chip${on ? " chip--selected" : ""}`} aria-pressed={on} aria-label={`Show ${QUIET_LINE_LABELS[id]}`}
              onClick={() => { setSettings(setQuietLineOn(settings, id, !on)); setTick((t) => t + 1); }}>{on ? "ON" : "OFF"}</button>
          </span>
        </li>;
      })}
    </ol>
    <button type="button" className="btn-secondary" disabled={isDefaultOrder} onClick={() => save({ ...settings, order: [...QUIET_LINE_DEFAULT_ORDER] })}>RESET ORDER</button>
    <div className="today-quiet-settings__row">
      <span className="tool-label">One after-shift card at a time</span>
      <button type="button" className={`chip${settings.oneAfterShift ? " chip--selected" : ""}`} aria-pressed={settings.oneAfterShift} aria-label="One after-shift card at a time"
        onClick={() => save({ ...settings, oneAfterShift: !settings.oneAfterShift })}>{settings.oneAfterShift ? "ON" : "OFF"}</button>
    </div>
    <p className="meta">On: after SHIFT DOWN, the catch-up comes first and the close after it. Off: both show together.</p>
    <LighterNightSwitches />
    <DayOffShapeSwitches />
    <LadderPausedHabits />
  </div>;
}

const LIGHTER_PARTS = [["on", "Lighter last night card"], ["lift", "Lift part (SHORT form)"], ["food", "Food part (usuals first)"], ["home", "Home part (to first day off)"]] as const;

/** GRAYSON-LIGHTER-NIGHT-001: the card on or off, and each of its three parts. Nothing changes until he taps TAKE IT. */
function LighterNightSwitches() {
  const [settings, setSettings] = useState<LighterNightSettings>(() => readLighterNightSettings());
  return <div role="group" aria-label="Lighter last night">
    <p className="tool-label">Lighter last night</p>
    <p className="meta">On the last night of a run, before the shift: one card to take the SHORT lift, your usuals and move tonight's home jobs. It changes nothing until you tap TAKE IT.</p>
    {LIGHTER_PARTS.filter(([key]) => key === "on" || settings.on).map(([key, label]) => {
      const on = settings[key];
      return <div key={key} className="today-quiet-settings__row">
        <span>{label}</span>
        <button type="button" className={`chip${on ? " chip--selected" : ""}`} aria-pressed={on} aria-label={label}
          onClick={() => { const next = { ...settings, [key]: !on }; writeLighterNightSettings(next); setSettings(next); }}>{on ? "ON" : "OFF"}</button>
      </div>;
    })}
  </div>;
}

/**
 * GRAYSON-DAY-OFF-SHAPE-001: Shape today? on days off (on by default; off for good here), and the person row, off by
 * default. The person is picked from People; the row reads nothing about them.
 */
function DayOffShapeSwitches() {
  const [settings, setSettings] = useState<DayOffShapeSettings>(() => readDayOffShapeSettings());
  const [names, setNames] = useState<string[] | null>(null);
  useEffect(() => { if (settings.on && settings.personOn) void getPeopleNames().then(setNames, () => setNames([])); }, [settings.on, settings.personOn]);
  const save = (next: DayOffShapeSettings) => { writeDayOffShapeSettings(next); setSettings(next); };
  return <div role="group" aria-label="Shape today on days off">
    <p className="tool-label">Shape today? on days off</p>
    <p className="meta">One card on a day off with a rough shape: recovery when you need it, one house thing, your next workout, and the open time left. Nothing is planned until you tap KEEP THIS.</p>
    <div className="today-quiet-settings__row">
      <span>Shape today?</span>
      <button type="button" className={`chip${settings.on ? " chip--selected" : ""}`} aria-pressed={settings.on} aria-label="Shape today on days off"
        onClick={() => save({ ...settings, on: !settings.on })}>{settings.on ? "ON" : "OFF"}</button>
    </div>
    {settings.on && <div className="today-quiet-settings__row">
      <span>Something with someone</span>
      <button type="button" className={`chip${settings.personOn ? " chip--selected" : ""}`} aria-pressed={settings.personOn} aria-label="Something with someone"
        onClick={() => save({ ...settings, personOn: !settings.personOn })}>{settings.personOn ? "ON" : "OFF"}</button>
    </div>}
    {settings.on && settings.personOn && <label className="today-quiet-settings__row" style={{ alignItems: "center" }}>
      <span>Who</span>
      <select aria-label="Who" value={settings.person ?? ""} style={{ minHeight: 44, maxWidth: "60%" }} onChange={(e) => save({ ...settings, person: e.target.value || null })}>
        <option value="">Pick someone</option>
        {[...new Set([...(names ?? []), ...(settings.person ? [settings.person] : [])])].map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
    </label>}
    {settings.on && settings.personOn && names !== null && names.length === 0 && !settings.person && <p className="meta">No one in People yet. Add someone in MORE → People and they'll show here.</p>}
  </div>;
}

/** GRAYSON-CHALLENGE-LADDER-001: habits he told Delta to stop asking about, each one tap to turn back on. */
function LadderPausedHabits() {
  const [paused, setPaused] = useState<{ id: string; name: string }[]>([]);
  const load = () => { const off = readLadderOff(); void getActiveHabits().then((all) => setPaused(all.filter((h) => off.has(h.id)).map((h) => ({ id: h.id, name: h.name }))), () => setPaused([])); };
  useEffect(load, []);
  if (!paused.length) return null;
  return <div role="group" aria-label="Habit check-ins turned off">
    <p className="tool-label">Habit check-ins turned off</p>
    {paused.map((h) => <div key={h.id} className="today-quiet-settings__row">
      <span>{h.name}</span>
      <button type="button" className="btn-secondary" aria-label={`Ask about ${h.name} again`} onClick={() => { setLadderHabitOff(h.id, false); load(); }}>ASK AGAIN</button>
    </div>)}
  </div>;
}
