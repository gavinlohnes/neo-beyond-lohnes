import { useState } from "react";
import { retimeLog } from "../../application/commands";
import { resolveWhen } from "../../application/logTimes";
import { captureCommitFeedback } from "../feel/feedback";
import { describeError } from "../errorMessage";

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

// An early-start lived day can contain the same clock time on two different dates.
export function datesForClock(value: string, startedAt: string, createdAt?: string) {
  const choice = { kind: "AT", hhmm: value } as const;
  const now = new Date();
  const first = resolveWhen(choice, startedAt, now, createdAt);
  const later = createdAt ? resolveWhen(choice, startedAt, now) : undefined;
  return { first, later: later === first ? undefined : later };
}

const dateLabel = (at: string) => new Date(at).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

export function LogClockDate({ first, later, useLater, onChange, disabled }: {
  first: string; later: string; useLater: boolean; onChange: (later: boolean) => void; disabled: boolean;
}) {
  return <select className="input" aria-label="Date for this time" disabled={disabled} value={useLater ? later : first}
    onChange={(event) => onChange(event.target.value === later)}>
    <option value={first}>{dateLabel(first)}</option>
    <option value={later}>{dateLabel(later)}</option>
  </select>;
}

/**
 * LOG-TIME-001: a log's time, and one tap to say when it really happened. Saves a LOG_RETIMED fact;
 * the log and its amount are untouched. Any time inside the same lived day.
 */
export function LogTimeEditor({ dayId, dayStartedAt, dayCreatedAt, rootEventId, at, label, onSaved, onBusyChange, retime, disabled = false, primarySave = false }: {
  dayId: string; dayStartedAt: string; dayCreatedAt?: string | undefined; rootEventId: string; at: string; label: string; onSaved: () => void | Promise<void>;
  /** SHIFT-CORRECT-001: what saving the new time writes, when it isn't a log's LOG_RETIMED (a shift mark's correction). */
  onBusyChange?: ((busy: boolean) => void) | undefined;
  disabled?: boolean;
  primarySave?: boolean;
  retime?: ((at: string) => Promise<boolean>) | undefined;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(hhmm(at));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [laterChoice, setLaterChoice] = useState<boolean | null>(null);
  if (!open) return <span className="log-time">
    <span>{hhmm(at)}</span>
    <button type="button" className="log-time__change" disabled={disabled} aria-label={`Change the time of ${label}, now ${hhmm(at)}`} onClick={() => { setValue(hhmm(at)); setLaterChoice(null); setError(null); setOpen(true); }}>CHANGE TIME</button>
  </span>;
  const { first, later } = datesForClock(value, dayStartedAt, dayCreatedAt);
  const useLater = laterChoice ?? (!!later && new Date(at).toDateString() === new Date(later).toDateString());
  const save = async () => {
    const acknowledge = captureCommitFeedback();
    const next = useLater && later ? later : first;
    if (!next || saving || disabled) return;
    onBusyChange?.(true); setSaving(true); setError(null);
    try {
      const changed = await (retime ? retime(next) : retimeLog(dayId, rootEventId, next));
      if (changed) acknowledge("LIGHT");
      setOpen(false); await onSaved();
    }
    catch (e) { setError(describeError(e, "The time was not changed.")); }
    finally { setSaving(false); onBusyChange?.(false); }
  };
  return <span className="log-time log-time--open">
    <input type="time" className="input" aria-label={`New time for ${label}`} value={value} disabled={saving || disabled} onChange={(e) => setValue(e.target.value)} />
    {first && later && <LogClockDate first={first} later={later} useLater={useLater} onChange={setLaterChoice} disabled={saving || disabled} />}
    <button type="button" className={primarySave ? "btn-primary" : "btn-secondary"} disabled={saving || disabled || !value} onClick={() => void save()}>SAVE TIME</button>
    <button type="button" className="btn-secondary" disabled={saving || disabled} onClick={() => setOpen(false)}>CANCEL</button>
    {error && <span className="meta meta--error" role="alert">{error}</span>}
  </span>;
}
