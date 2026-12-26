import { useEffect, useId, useState } from "react";
import { NOTE_MAX } from "../../../domain/inside";
import "./sayIt.css";

/** "a", "a and b", "a, b and c": his words, in his list's spelling. */
export function joinWords(words: readonly string[]): string {
  if (words.length <= 1) return words[0] ?? "";
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

/**
 * INSIDE round 2, pick 5 (Gavin, 2026-12-26): SAY IT on NAME IT. The words he picked, shaped into "I feel …", with an
 * optional "I need …" he types, shown large on screen so he can say it or show it. Shown only: nothing here is saved,
 * sent, kept after DONE or read by Delta, and it never changes what SAVE stores.
 */
export function SayIt({ words }: { words: readonly string[] }) {
  const [open, setOpen] = useState(false);
  const [need, setNeed] = useState("");
  const panelId = useId();
  useEffect(() => { if (!words.length) { setOpen(false); setNeed(""); } }, [words.length]);
  if (!words.length) return null;
  const close = () => { setOpen(false); setNeed(""); };
  return <div className="say-it">
    {!open && <button type="button" className="btn-secondary" aria-expanded={false} aria-controls={panelId} onClick={() => setOpen(true)}>SAY IT</button>}
    {open && <div id={panelId} className="say-it__panel" role="region" aria-label="Say it">
      <p className="say-it__line">I feel {joinWords(words)}.</p>
      {need.trim() && <p className="say-it__line">I need {need.trim()}.</p>}
      <label className="say-it__need">I need… (optional)
        <input className="input" maxLength={NOTE_MAX} value={need} onChange={(e) => setNeed(e.target.value)} autoComplete="off" /></label>
      <p className="meta">Only on this screen. Nothing here is saved or sent.</p>
      <button type="button" className="btn-secondary" onClick={close}>DONE</button>
    </div>}
  </div>;
}
