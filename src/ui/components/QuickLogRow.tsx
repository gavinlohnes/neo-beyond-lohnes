import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { logWater, voidWaterLog } from "../../application/commands";
import { getLoggableDays } from "../../application/loggableDays";
import { getActiveDay, getHydrationEntries } from "../../application/queries";
import { feedback } from "../feel/feedback";
import { clock24 } from "../formatTime";
import { describeLivedDay } from "../livedDay";
import { openFriction } from "../frictionEvent";
import "./quickLogRow.css";

/** P-LOG b: how long a press on +LOG must last to open the quick row instead of the sheet. */
export const LOG_HOLD_MS = 450;
/** Design 1 item 28: a quick log's Undo stays up this long (5 s). */
export const QUICK_UNDO_MS = 5000;
/** Design 1 item 25's default (250 ml, about 8 oz) until he logs water once. */
export const DEFAULT_WATER_OZ = 8;
/** The LOG sheet's foot line shows until he has used the hold once on this device. */
export const LOG_HOLD_SEEN_KEY = "beyond.logHoldSeen";

export function logHoldSeen(): boolean {
  try { return localStorage.getItem(LOG_HOLD_SEEN_KEY) === "1"; } catch { return false; }
}

interface Water { dayId: string; oz: number; night: string }
interface Toast { message: string; undo?: () => Promise<void> }

/**
 * P-LOG b, his Layout B (GRAYSON-POLISH-001, +LOG; Design 1 items 13 and 25 to 28): a tap on +LOG opens the LOG sheet, as
 * it always has; a ~450 ms hold opens a row of quick buttons above the bar instead. Water logs his last amount in one tap
 * with a 5 s UNDO (never a confirm), plus the buzz and the flash; Weigh-in and Delta open their sheets. A hold never also
 * fires the tap; letting go off the button before the hold lands cancels; the scrim or Escape closes the row.
 *
 * Set ✓ (Design 1 item 26) is not here yet: the set's prefill lives inside TRAIN's live screen (Codex's lane), and no
 * application query offers "the next set, as last time" to call from outside it.
 */
export function LogNavButton({ onOpen, onWeighIn, onDelta, onSaved, children }: {
  onOpen: () => void; onWeighIn: () => void; onDelta: () => void;
  /** After a quick log or its UNDO, so the screen under it reads again. */
  onSaved: () => void; children: ReactNode;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);
  const [row, setRow] = useState(false);
  const [water, setWater] = useState<Water | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [bottom, setBottom] = useState(72);
  const writing = useRef(false);

  const cancel = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };
  useEffect(() => cancel, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.undo ? QUICK_UNDO_MS : 2500);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    // A mouse hold lets go on the scrim, so the click that would clear the flag never comes: clear it when the row
    // closes, or the next keyboard press of +LOG would be swallowed (review note on #924).
    if (!row) { held.current = false; return; }
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setRow(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [row]);

  function measure() {
    const nav = document.querySelector(".shell-nav");
    if (nav) setBottom(Math.round(window.innerHeight - nav.getBoundingClientRect().top) + 8);
  }

  async function readWater() {
    const day = await getActiveDay();
    if (!day) { setWater(null); return; }
    let oz = (await getHydrationEntries(day.id)).at(-1)?.effectiveAmountOz;
    if (oz === undefined) {
      // His last amount, from the nights before this one he can still log to; the default until there is one.
      for (const past of (await getLoggableDays()).filter((d) => d.id !== day.id)) {
        oz = (await getHydrationEntries(past.id)).at(-1)?.effectiveAmountOz;
        if (oz !== undefined) break;
      }
    }
    setWater({ dayId: day.id, oz: oz ?? DEFAULT_WATER_OZ, night: capital(describeLivedDay(day)) });
  }

  function arm() {
    held.current = true;
    feedback("ARMED");
    try { localStorage.setItem(LOG_HOLD_SEEN_KEY, "1"); } catch { /* the foot line just stays */ }
    measure();
    setToast(null);
    setRow(true);
    void readWater().catch(() => setWater(null));
  }

  async function logQuickWater(button: HTMLButtonElement) {
    if (!water || writing.current) return;
    writing.current = true;
    try {
      const eventId = await logWater(water.dayId, water.oz);
      feedback("LIGHT", button);
      onSaved();
      setRow(false);
      const { dayId, oz, night } = water;
      setToast({
        message: `Water ${oz} oz · ${clock24(new Date())} · ${night}`,
        undo: async () => { await voidWaterLog(dayId, eventId); onSaved(); setToast({ message: `Water ${oz} oz removed.` }); },
      });
    } catch (error) {
      setRow(false);
      setToast({ message: error instanceof Error ? `Not logged: ${error.message.replace(/^[A-Z_]+: /, "")}` : "Not logged." });
    } finally { writing.current = false; }
  }

  return <>
    <button type="button" className="shell-nav__item shell-nav__log" aria-label="Open LOG" aria-haspopup="dialog"
      onPointerDown={(e) => { if (e.button !== 0) return; held.current = false; cancel(); timer.current = setTimeout(() => { timer.current = null; arm(); }, LOG_HOLD_MS); }}
      onPointerUp={cancel} onPointerLeave={cancel} onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => { if (held.current) { held.current = false; return; } onOpen(); }}>
      {children}
    </button>
    {/* In a portal: the bar is its own stacking context, and the row and toast sit above the whole screen. */}
    {createPortal(<>
    {row && <>
      <button type="button" className="quick-log-scrim" aria-label="Close quick buttons" onClick={() => setRow(false)} />
      <div className="quick-log-row" role="group" aria-label="Quick log" style={{ bottom }}>
        <button type="button" className="quick-log-row__btn" disabled={!water} onClick={(e) => void logQuickWater(e.currentTarget)}>
          Water{water ? <span className="quick-log-row__amount"> +{water.oz} oz</span> : <span className="quick-log-row__amount"> Start your day first</span>}
        </button>
        <button type="button" className="quick-log-row__btn" onClick={() => { setRow(false); onWeighIn(); }}>Weigh-in</button>
        <button type="button" className="quick-log-row__btn" onClick={() => { setRow(false); onDelta(); }}>Delta</button>
        {/* GRAYSON-FRICTION-001: what got in his way, from any tab. */}
        <button type="button" className="quick-log-row__btn" onClick={() => { setRow(false); openFriction(); }}>Friction</button>
      </div>
    </>}
    {toast && <div className="quick-log-toast confirm-banner" role="status" style={{ bottom }}>
      <span>{toast.message}</span>
      {toast.undo && <button type="button" className="quick-log-toast__undo" onClick={() => { const undo = toast.undo!; setToast(null); void undo().catch(() => setToast({ message: "Couldn't undo. Fix it in +LOG › JUST LOGGED." })); }}>UNDO</button>}
    </div>}
    </>, document.body)}
  </>;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
