import { useEffect, useId, useState } from "react";
import { addFrictionNote, removeFrictionNote } from "../../application/friction";
import { FRICTION_WORDS_MAX, type FrictionNote } from "../../domain/friction";
import { OPEN_FRICTION_EVENT } from "../frictionEvent";
import { LogSheet } from "./LogSheet";
import "./quickLogRow.css";
import "./friction.css";

/** How long "Friction noted" keeps its UNDO. */
export const FRICTION_UNDO_MS = 5000;

/**
 * GRAYSON-FRICTION-001: one sheet, opened from +LOG's hold row or the LOG sheet on any tab. A few words, SAVE, and it is
 * on his list with the screen he was on and the time. Nothing is sent anywhere; the list is in YOU › Friction.
 */
export function FrictionSheet({ screen }: { screen: string }) {
  const uid = useId();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(screen);
  const [words, setWords] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ note: FrictionNote | null; message: string } | null>(null);
  useEffect(() => {
    // The screen is the one he was on when he asked, not the one behind the sheet later.
    const onOpen = () => { setFrom(screen); setWords(""); setError(null); setOpen(true); };
    window.addEventListener(OPEN_FRICTION_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_FRICTION_EVENT, onOpen);
  }, [screen]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.note ? FRICTION_UNDO_MS : 2500);
    return () => clearTimeout(t);
  }, [toast]);

  function save() {
    try {
      const note = addFrictionNote(words, from);
      setOpen(false);
      setToast({ note, message: `Friction noted · ${note.screen}` });
    } catch (e) { setError(e instanceof Error ? e.message : "Not saved."); }
  }

  return <>
    <LogSheet open={open} title="FRICTION" onClose={() => setOpen(false)}>
      <form className="friction-sheet" data-friction-sheet onSubmit={(e) => { e.preventDefault(); save(); }}>
        <label className="friction-sheet__label" htmlFor={`${uid}-words`}>What got in your way?</label>
        <textarea id={`${uid}-words`} className="input friction-sheet__words" rows={3} maxLength={FRICTION_WORDS_MAX} value={words}
          aria-describedby={`${uid}-meta`} onChange={(e) => { setWords(e.target.value); setError(null); }} />
        <p className="meta" id={`${uid}-meta`}>On {from} · {words.length}/{FRICTION_WORDS_MAX}. Kept on this phone in YOU › Friction; nothing is sent.</p>
        {error && <p role="alert">{error}</p>}
        <div className="friction-sheet__acts">
          <button type="submit" className="btn-primary" disabled={!words.trim()}>SAVE</button>
          <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>CANCEL</button>
        </div>
      </form>
    </LogSheet>
    {toast && <div className="quick-log-toast confirm-banner friction-toast" role="status">
      <span>{toast.message}</span>
      {toast.note && <button type="button" className="quick-log-toast__undo" onClick={() => {
        const id = toast.note!.id;
        removeFrictionNote(id);
        setToast({ note: null, message: "Friction note removed." });
      }}>UNDO</button>}
    </div>}
  </>;
}

