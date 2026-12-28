import { useEffect, useId, useRef, useState, type InputHTMLAttributes } from "react";
import { readTypedTime, readTypingTime } from "../formatTime";
import "./timeBox.css";

type BoxProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange" | "min" | "max" | "step">;

/**
 * P-TIME FP-T1 (Gavin, 2026-12-13): a 24-hour time box he types into, four digits ("0130" is 01:30), in place of the
 * phone's AM/PM wheel. `value` and `onChange` speak "HH:MM", like the old time input: while what he typed isn't a
 * time yet (or only three digits, which could still become four) it reports "", and on leaving the box it shows the time as 01:30, or turns red and says how to type one.
 */
export function TimeBox({ value, onChange, className = "input", onBlur, allows = () => true, ...rest }: BoxProps & {
  value: string;
  onChange: (hhmm: string) => void;
  /** A screen's own range (Flip's daylight, 06:00 to 18:00): a time outside it is held back and turns the box red. */
  allows?: (hhmm: string) => boolean;
}) {
  const [draft, setDraft] = useState(value);
  const [unread, setUnread] = useState(false);
  const sent = useRef<string | null>(null);
  const hintId = useId();
  const reported = useRef(value);
  useEffect(() => {
    // A change from outside (a reset, a new row) replaces what he typed; his own typing coming back does not.
    if (value !== sent.current) { setDraft(value); setUnread(false); }
    reported.current = value;
    sent.current = null;
  }, [value]);
  return <>
    <input {...rest} type="text" inputMode="numeric" autoComplete="off" maxLength={5} placeholder={rest.placeholder ?? "HH:MM"}
      className={`${className} time-box`.trim()} value={draft} aria-invalid={unread || undefined}
      aria-describedby={[rest["aria-describedby"], unread ? hintId : null].filter(Boolean).join(" ") || undefined}
      onChange={(event) => {
        const text = event.target.value.replace(/[^\d:.]/g, "");
        setDraft(text); setUnread(false);
        const typed = readTypingTime(text);
        const time = typed && allows(typed) ? typed : "";
        sent.current = time;
        reported.current = time;
        onChange(time);
      }}
      onBlur={(event) => {
        const read = readTypedTime(draft);
        const time = read && allows(read) ? read : null;
        if (read) setDraft(read);
        // "130" counts once he leaves the box.
        if (time && time !== reported.current) { sent.current = time; reported.current = time; onChange(time); }
        setUnread(!time && draft.trim() !== "");
        onBlur?.(event);
      }} />
    {/* The box turns red rather than growing a line, so nothing moves under his thumb as he taps the next button.
        The words are its description; inside a label they would otherwise join the box's name. */}
    {unread && <span id={hintId} className="visually-hidden" aria-hidden="true">Type four digits, like 0130 or 1900.</span>}
  </>;
}
