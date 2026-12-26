import { useEffect, useRef, useState } from "react";
import { ensureActiveDay } from "../../../application/commands";
import { getRecentWords, insideDayId, recordInside, voidInside } from "../../../application/insideCommands";
import { getWordFamilies, resetWordFamilies, setWordFamilies } from "../../../application/insideSettings";
import { MAX_FEELING_WORDS, NOTE_MAX, type WordFamily } from "../../../domain/inside";
import { SayIt } from "./SayIt";

const toText = (families: WordFamily[]) => families.map((f) => `${f.name}: ${f.words.join(", ")}`).join("\n");
const fromText = (text: string): WordFamily[] => text.split("\n").map((line) => {
  const at = line.indexOf(":");
  return at < 0 ? { name: "", words: [] } : { name: line.slice(0, at), words: line.slice(at + 1).split(",") };
});

/**
 * INSIDE-003: NAME IT on YOU · INSIDE. Pick a family, then a word in it, up to three words, plus one optional line.
 * Nothing is prefilled except his own recent words as a shortcut, nothing is judged, and the list is his to change.
 */
export function FeelingWords({ active, onSaved }: { active: boolean; onSaved?: () => void }) {
  const [families, setFamilies] = useState<WordFamily[]>(() => getWordFamilies());
  const [recent, setRecent] = useState<string[]>([]);
  const [family, setFamily] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [said, setSaid] = useState("");
  const [undo, setUndo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const busy = useRef(false);
  useEffect(() => { if (active) { setFamilies(getWordFamilies()); void getRecentWords().then(setRecent, () => setRecent([])); } }, [active]);
  const toggle = (word: string) => {
    setSaid(""); setUndo(null);
    setPicked((p) => p.some((w) => w.toLowerCase() === word.toLowerCase()) ? p.filter((w) => w.toLowerCase() !== word.toLowerCase())
      : p.length >= MAX_FEELING_WORDS ? p : [...p, word]);
  };
  const isPicked = (w: string) => picked.some((p) => p.toLowerCase() === w.toLowerCase());
  const save = async () => {
    if (busy.current || (!picked.length && !note.trim())) return;
    busy.current = true;
    let saved = false;
    try {
      // A day is started only if BEYOND has none at all; otherwise the entry joins the active or latest lived day.
      const dayId = (await insideDayId()) ?? (await ensureActiveDay()).id;
      const entry = await recordInside("ANYTIME", {}, dayId, { words: picked, note });
      setPicked([]); setNote(""); setFamily(null); setError(null);
      if (entry) { setUndo(entry.id); setSaid("Saved."); }
      saved = true;
    } catch { setError("That didn't save. Your words are still here; try again."); }
    finally { busy.current = false; }
    if (saved) { onSaved?.(); setRecent(await getRecentWords().catch(() => recent)); }
  };
  const takeBack = async () => {
    if (!undo) return;
    try { await voidInside(undo); setUndo(null); setSaid("Taken out."); setRecent(await getRecentWords()); onSaved?.(); }
    catch { setError("That didn't change. Try again."); }
  };
  const words = families.find((f) => f.name === family)?.words ?? [];
  const chip = (w: string) => <button key={w} type="button" aria-pressed={isPicked(w)} disabled={!isPicked(w) && picked.length >= MAX_FEELING_WORDS}
    className={`chip inside-chip${isPicked(w) ? " chip--selected" : ""}`} onClick={() => toggle(w)}>{w}</button>;

  return <section className="feeling-words" aria-labelledby="feeling-words-heading">
    <h2 id="feeling-words-heading" className="section-label">NAME IT</h2>
    <p className="meta">Pick up to {MAX_FEELING_WORDS} words for what you feel right now. Any words are fine; none of them is wrong.</p>
    {recent.length > 0 && <div className="inside-row__chips" role="group" aria-label="Your recent words">{recent.map(chip)}</div>}
    <div className="inside-row__chips feeling-words__families" role="group" aria-label="Kinds of feeling">
      {families.map((f) => <button key={f.name} type="button" aria-expanded={family === f.name}
        className={`chip${family === f.name ? " chip--selected" : ""}`} onClick={() => setFamily(family === f.name ? null : f.name)}>{f.name}</button>)}
    </div>
    {family && <div className="inside-row__chips" role="group" aria-label={`${family} words`}>{words.map(chip)}</div>}
    <p className="meta" aria-live="polite">{picked.length ? `Picked: ${picked.join(", ")}.${picked.length >= MAX_FEELING_WORDS ? ` That's ${MAX_FEELING_WORDS}; tap one to take it off.` : ""}` : "Nothing picked yet."}</p>
    {/* INSIDE round 2, pick 5: SAY IT shapes the picked words into "I feel …" on screen; it saves and sends nothing. */}
    <SayIt words={picked} />
    <label className="feeling-words__note">Anything to add? (optional)
      <input className="input" maxLength={NOTE_MAX} value={note} onChange={(e) => { setNote(e.target.value); setSaid(""); setUndo(null); }} /></label>
    <div className="tool-card__acts">
      <button type="button" className="btn-secondary" disabled={!picked.length && !note.trim()} onClick={() => void save()}>SAVE</button>
      {(picked.length > 0 || note) && <button type="button" className="btn-secondary" onClick={() => { setPicked([]); setNote(""); setFamily(null); }}>CLEAR</button>}
    </div>
    <div role="status" className="meta">{said}{undo && <> <button type="button" className="btn-secondary" onClick={() => void takeBack()}>UNDO</button></>}</div>
    {error && <p role="alert" className="meta">{error}</p>}
    <details onToggle={(e) => { if (e.currentTarget.open) setEditing(toText(families)); else setEditing(null); }}>
      <summary>CHANGE THE WORD LIST</summary>
      <p className="meta">One kind per line: the kind, a colon, then its words separated by commas. Swap in any list you prefer.</p>
      {editing !== null && <>
        <label>Word list<textarea className="input" rows={10} value={editing} onChange={(e) => setEditing(e.target.value)} /></label>
        <div className="tool-card__acts">
          <button type="button" className="btn-secondary" onClick={() => {
            const dropped = editing.split("\n").filter((l) => l.trim() && !l.includes(":")).length;
            if (setWordFamilies(fromText(editing))) {
              const f = getWordFamilies(); setFamilies(f); setFamily(null); setEditing(toText(f)); setError(null);
              setSaid(`Word list saved: ${f.length} kind${f.length === 1 ? "" : "s"}, ${f.reduce((n, k) => n + k.words.length, 0)} words.${dropped ? ` ${dropped} line${dropped === 1 ? "" : "s"} without a colon left out.` : ""}`);
            }
            else setError("Nothing in that list could be used. Write a kind, a colon, then words.");
          }}>SAVE LIST</button>
          <button type="button" className="btn-secondary" onClick={() => { resetWordFamilies(); const f = getWordFamilies(); setFamilies(f); setEditing(toText(f)); setFamily(null); setSaid("Starter list back."); }}>USE THE STARTER LIST</button>
        </div>
      </>}
    </details>
  </section>;
}
