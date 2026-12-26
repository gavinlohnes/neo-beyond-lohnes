import { useId, useState } from "react";
import { describeLead, isValidLeadDays, LEAD_CHOICES, LEAD_DAYS_MAX, LEAD_DAYS_MIN } from "../../domain/intent/leadDays";
import "./showEarly.css";

/**
 * GRAYSON-COMING-UP-001: "Show it early" on the home job and people date forms. None, 3 days, 1 week, 2 weeks, or his
 * own whole number of days in Other (3 to 60). `onChange` gets the lead time (null for None) and whether it can be
 * saved, so a half-typed Other never saves. Calm: no colour beyond the chosen chip's outline.
 */
export function ShowEarly({ value, disabled, onChange, legend = "Show it early", hint }: {
  value: number | null; disabled?: boolean; onChange: (days: number | null, valid: boolean) => void;
  /** Part 2: the People starting value reuses the chips under its own name and line. */
  legend?: string; hint?: (days: number | null) => string;
}) {
  const id = useId();
  const preset = value === null || LEAD_CHOICES.some((c) => c.days === value);
  const [other, setOther] = useState(!preset);
  const [typed, setTyped] = useState(preset || value === null ? "" : String(value));
  const typedDays = Number(typed);
  const typedOk = /^\d+$/.test(typed.trim()) && isValidLeadDays(typedDays);
  return <fieldset className="show-early">
    <legend>{legend}</legend>
    <div className="show-early__chips">
      {LEAD_CHOICES.map((choice) => <button type="button" key={choice.label} className="chip" disabled={disabled}
        aria-pressed={!other && value === choice.days} onClick={() => { setOther(false); onChange(choice.days, true); }}>{choice.label}</button>)}
      <button type="button" className="chip" disabled={disabled} aria-pressed={other}
        onClick={() => { setOther(true); onChange(typedOk ? typedDays : null, typedOk); }}>Other</button>
    </div>
    {other && <label className="field" htmlFor={`${id}-days`}>Days early ({LEAD_DAYS_MIN} to {LEAD_DAYS_MAX})
      <input id={`${id}-days`} className="input" type="number" inputMode="numeric" min={LEAD_DAYS_MIN} max={LEAD_DAYS_MAX} value={typed} disabled={disabled}
        onChange={(e) => { const next = e.target.value; setTyped(next); const n = Number(next); const ok = /^\d+$/.test(next.trim()) && isValidLeadDays(n); onChange(ok ? n : null, ok); }} /></label>}
    {other && typed.trim() !== "" && !typedOk && <p className="meta" role="status">Use a whole number of days, {LEAD_DAYS_MIN} to {LEAD_DAYS_MAX}.</p>}
    {/* While Other is half-typed, the hint keeps saying what's saved now (the parent keeps its last good value). */}
    <p className="meta">{hint ? hint(other && !typedOk ? value : value !== null && (!other || typedOk) ? value : null) : value !== null && (!other || typedOk)
      ? `It shows on TODAY ${describeLead(value)}, reading “Coming up”. The due date stays the same.`
      : "It shows on TODAY two days before it's due."}</p>
  </fieldset>;
}
