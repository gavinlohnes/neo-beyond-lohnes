import { useState } from "react";
import { handPlanToPhone } from "../../bridgeHandoff";

/** GRAYSON-SHOT-LOG-001: what the shot log's screens share (the section, the mover, the doctor page, settings). */
export const CHANGED = "grayson:shot-log-changed";
export function notifyShotLogChanged(): void { window.dispatchEvent(new Event(CHANGED)); }
/**
 * After a write that changes when the shot-day alert is due (a shot logged, fixed or removed, a move, his settings):
 * re-read everywhere, then hand the rebuilt plan to the phone in the same tap, the way other saves do (#800 review: a
 * shot logged before the reminder time drops that week's alert at once). Android only, his setting decides.
 */
export function shotAlertChanged(): void { notifyShotLogChanged(); void handPlanToPhone(); }

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const two = (n: number) => String(n).padStart(2, "0");
/** "Sun Nov 29". */
export function dayWords(d: Date): string { return `${WEEKDAYS[d.getDay()]} ${MONTHS[d.getMonth()]} ${d.getDate()}`; }
/** "Sun Nov 29, 17:10". */
export function shotWhen(iso: string): string { const d = new Date(iso); return `${dayWords(d)}, ${two(d.getHours())}:${two(d.getMinutes())}`; }
/** The status line with UNDO after a write. */
export function Receipt({ text, undo, onDone, alert = false }: { text: string; undo?: (() => Promise<boolean>) | undefined; onDone: () => void; alert?: boolean }) {
  const [state, setState] = useState<"ready" | "busy" | "undone" | "stale">("ready");
  return <p className="meta shot-log__receipt" role="status">
    {state === "undone" ? "Undone." : state === "stale" ? "Changed since; nothing undone." : text}
    {undo && state === "ready" && <> <button type="button" className="chip" onClick={() => {
      setState("busy");
      void undo().then((ok) => { setState(ok ? "undone" : "stale"); if (alert && ok) shotAlertChanged(); else notifyShotLogChanged(); onDone(); }, () => setState("stale"));
    }}>UNDO</button></>}
  </p>;
}

