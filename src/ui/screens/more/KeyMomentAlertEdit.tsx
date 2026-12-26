import { useEffect, useState } from "react";
import type { KeyMomentAlertSettings, KeyMomentCustom, KeyMomentKind } from "../../../domain/common/types";
import {
  CUSTOM_TEXT_MAX, CUSTOM_TIMING, CUSTOM_TITLE_MAX, customMinutesOf, customTextAllowed, taskClockOf,
} from "../../../application/keyMomentAlerts";
import { describeNextAlert, spanWords, type NextAlert } from "../../../application/bridgePlan";
import { TimeBox } from "../../components/TimeBox";

/**
 * GRAYSON-SHIFT-PLAN-001 Part C (L4b, Gavin 2026-11-29: "I want them to be adjustable and customisable. Like I can
 * change the name and times."): one alert's name, line and time, and RESET back to BEYOND's. Name and line save on
 * SAVE; a time saves when picked. Each row says its next real time and whether it will come.
 */
type Update = (current: KeyMomentAlertSettings) => KeyMomentAlertSettings;

/** BEYOND's own name for each alert, shown when he hasn't set one. */
export const DEFAULT_TITLES: Record<KeyMomentKind, string> = {
  WAKE: "Up for the shift?",
  BEFORE_SHIFT: "Shift in 30 minutes",
  SHIFT_DONE: "Shift's done",
  CAFFEINE_CUTOFF: "Caffeine cutoff",
  SHOT_DAY: "Shot day",
  TASK_DUE: "Due today (Reminder for a timed task)",
  WINDOW_OPEN: "Eating window soon",
  WINDOW_CLOSE: "Window closes in 30 minutes",
};

const BEFORE_START = [0, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 300, 360, 420, 480];
const UP_TO_HOUR = [0, 5, 10, 15, 20, 30, 45, 60];

/** In words, what his time for this alert means. */
function timingWords(kind: KeyMomentKind, m: number): string {
  const t = CUSTOM_TIMING[kind];
  if (!t || t.kind === "clock") return "";
  if (m === 0) return t.kind === "before-start" ? "When the shift starts" : t.kind === "after-end" ? "When the shift ends" : "At the cutoff";
  return t.kind === "before-start" ? `${spanWords(m)} before the shift starts` : t.kind === "after-end" ? `${spanWords(m)} after the shift ends` : `${spanWords(m)} before the cutoff`;
}

/** Where an alert's time is set when it isn't set here. */
const TIME_ELSEWHERE: Partial<Record<KeyMomentKind, string>> = {
  WINDOW_OPEN: "Its time is the lead time above; the window itself is set in the Eating Window.",
  WINDOW_CLOSE: "Its time is the lead time above; the window itself is set in the Eating Window.",
  SHOT_DAY: "Its time is your shot time in Shot log.",
  CAFFEINE_CUTOFF: "The cutoff itself follows your hours in ROUTE's caffeine card.",
};

export function NextLine({ next }: { next: NextAlert | null | undefined }) {
  return <p className="meta" data-next-alert>{describeNextAlert(next)}</p>;
}

export function KeyMomentAlertEdit({ kind, label, settings, change }: {
  kind: KeyMomentKind;
  label: string;
  settings: KeyMomentAlertSettings;
  change: (update: Update) => void;
}) {
  const own = settings.custom?.[kind];
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(own?.title ?? "");
  const [text, setText] = useState(own?.text ?? "");
  useEffect(() => { setTitle(own?.title ?? ""); setText(own?.text ?? ""); }, [own?.title, own?.text]);
  const timing = CUSTOM_TIMING[kind];
  const setOwn = (next: (c: KeyMomentCustom) => KeyMomentCustom): Update => (s) => {
    const entry = next({ ...(s.custom?.[kind] ?? {}) });
    const custom = { ...(s.custom ?? {}) };
    if (Object.keys(entry).length) custom[kind] = entry; else delete custom[kind];
    const { custom: _drop, ...rest } = s;
    return Object.keys(custom).length ? { ...rest, custom } : rest;
  };
  const without = (c: KeyMomentCustom, key: keyof KeyMomentCustom): KeyMomentCustom => { const { [key]: _drop, ...rest } = c; return rest; };
  const titleOk = title.trim().length <= CUSTOM_TITLE_MAX;
  const textOk = text.trim().length <= CUSTOM_TEXT_MAX;
  const customised = !!own;

  return (
    <div style={{ marginTop: 8 }}>
      <button type="button" className="chip" aria-expanded={open} aria-label={`Edit ${label} alert`} onClick={() => setOpen((o) => !o)}>
        {open ? "DONE" : "EDIT"}
      </button>
      {customised && !open && <span className="meta" style={{ marginLeft: 8 }}>Yours: {own?.title ?? DEFAULT_TITLES[kind]}</span>}
      {open && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span className="meta">Name (what the notification says), up to {CUSTOM_TITLE_MAX}</span>
            <input className="input" aria-label={`${label} alert name`} value={title} maxLength={CUSTOM_TITLE_MAX} placeholder={DEFAULT_TITLES[kind]}
              onChange={(e) => setTitle(e.target.value)} />
          </label>
          {customTextAllowed(kind) ? (
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span className="meta">Line under it, up to {CUSTOM_TEXT_MAX}. Empty: BEYOND's line, with its times.</span>
              <input className="input" aria-label={`${label} alert line`} value={text} maxLength={CUSTOM_TEXT_MAX} placeholder="BEYOND's line"
                onChange={(e) => setText(e.target.value)} />
            </label>
          ) : <p className="meta">Its line is the task's own name.</p>}
          <div className="button-row">
            <button type="button" className="btn-secondary" disabled={!titleOk || !textOk} onClick={() => {
              const t = title.trim(), x = text.trim();
              change(setOwn((c) => {
                let out = t ? { ...c, title: t } : without(c, "title");
                out = x && customTextAllowed(kind) ? { ...out, text: x } : without(out, "text");
                return out;
              }));
            }}>SAVE NAME AND LINE</button>
          </div>
          {timing && timing.kind !== "clock" && (
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span className="meta">Time</span>
              <select className="input" aria-label={`${label} alert time`} value={customMinutesOf(settings, kind)}
                onChange={(e) => { const v = Number(e.target.value); change(setOwn((c) => (v === timing.default ? without(c, "minutes") : { ...c, minutes: v }))); }}>
                {[...new Set([...(timing.kind === "before-start" ? BEFORE_START : UP_TO_HOUR), customMinutesOf(settings, kind)])]
                  .filter((m) => m >= timing.min && m <= timing.max).sort((a, b) => a - b)
                  .map((m) => <option key={m} value={m}>{timingWords(kind, m)}{m === timing.default ? " (BEYOND's)" : ""}</option>)}
              </select>
            </label>
          )}
          {timing?.kind === "clock" && (
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span className="meta">Time on its day, for a task with no reminder time (a task's own reminder time still wins)</span>
              <TimeBox aria-label={`${label} alert time`} value={taskClockOf(settings)}
                onChange={(v) => { if (v) change(setOwn((c) => (v === "16:00" ? without(c, "clock") : { ...c, clock: v }))); }} />
            </label>
          )}
          {TIME_ELSEWHERE[kind] && <p className="meta">{TIME_ELSEWHERE[kind]}</p>}
          {customised && (
            <div className="button-row">
              <button type="button" className="btn-secondary" aria-label={`Reset ${label} alert`} onClick={() => change(setOwn(() => ({})))}>RESET</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
