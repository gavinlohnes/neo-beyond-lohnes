import { useEffect, useRef, useState } from "react";
import { getSessionNotes, saveSessionNote, undoVoidSessionNote, voidSessionNote } from "../../../application/sessionNoteCommands";
import { reencodePhoto } from "../../../application/photoEncoding";
import { SESSION_NOTE_MAX, SESSION_PHOTOS_MAX, type SessionNote, type SessionNotePhoto } from "../../../domain/inside";
import "./toolCards.css";

type DraftPhoto = Omit<SessionNotePhoto, "id"> & { id?: string };
type Draft = { id?: string | undefined; sessionOn: string; text: string; photos: DraftPhoto[] };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const dayWords = (key: string) => { const [y, m, d] = key.split("-").map(Number) as [number, number, number]; return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }); };

/** One stored photo shown from its own object URL, released when it leaves the screen. */
function Thumb({ image, label }: { image: Blob; label: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { const u = URL.createObjectURL(image); setUrl(u); return () => URL.revokeObjectURL(u); }, [image]);
  return url ? <img className="session-notes__photo" src={url} alt={label} /> : null;
}

/**
 * INSIDE-005: BETWEEN SESSIONS on YOU · INSIDE. A blank page dated by the session it belongs to, in his words, with up
 * to four optional photos. No prompts, no templates, nothing counted or summarised. The list stays closed until he
 * opens it.
 */
export function SessionNotes({ active }: { active: boolean }) {
  const [notes, setNotes] = useState<SessionNote[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [undo, setUndo] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const busy = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const newRef = useRef<HTMLButtonElement>(null);
  const load = async () => { try { setNotes(await getSessionNotes()); } catch { setError("Your notes couldn't be read. Try again."); } };
  useEffect(() => { if (active) void load(); }, [active]);
  // Focus follows the work: the note field when a form opens, NEW NOTE when it closes or a note is taken out.
  const [focusTo, setFocusTo] = useState<"text" | "new" | "add" | null>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (focusTo === "text" && draft) { textRef.current?.focus(); setFocusTo(null); }
    else if (focusTo === "new" && !draft) { newRef.current?.focus(); setFocusTo(null); }
    else if (focusTo === "add" && draft) { addRef.current?.focus(); setFocusTo(null); }
  }, [focusTo, draft]);
  const run = async (fn: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    try { await fn(); setError(null); await load(); }
    catch (e) { const m = e instanceof Error ? e.message : ""; setError(/^SESSION_NOTE_(INVALID|EMPTY): /.test(m) ? m.replace(/^[A-Z_]+: /, "") : "That didn't save. Try again."); }
    finally { busy.current = false; }
  };
  const addPhoto = async (file: File | undefined) => {
    if (!file || !draft) return;
    setAdding(true); setError(null);
    try { const p = await reencodePhoto(file); setDraft((d) => d && { ...d, photos: [...d.photos, p].slice(0, SESSION_PHOTOS_MAX) }); }
    catch (e) { setError(e instanceof Error && e.message.includes(": ") ? e.message.replace(/^[A-Z_]+: /, "") : "That photo couldn't be added."); }
    finally { setAdding(false); if (fileRef.current) fileRef.current.value = ""; }
  };
  const save = () => { if (!draft) return; void run(async () => {
    const note = await saveSessionNote({ sessionOn: draft.sessionOn, text: draft.text, photos: draft.photos }, draft.id);
    setDraft(null); setUndo(null); setSaid(`Saved your note for ${dayWords(note.sessionOn)}.`); setFocusTo("new");
  }); };

  return <section className="session-notes tool-cards" aria-labelledby="session-notes-heading">
    <h2 id="session-notes-heading" className="section-label">BETWEEN SESSIONS</h2>
    <p className="meta">Your own notes, dated by the session they belong to. Kept on this phone and in your encrypted Drive backup, and left out of a backup you export or share. Delta never reads them, and BEYOND doesn't count or sum them up.</p>
    <div role="status" className="meta">{said}{undo && <> <button type="button" className="btn-secondary" onClick={() => void run(async () => { await undoVoidSessionNote(undo); setUndo(null); setSaid("Put back."); setFocusTo("new"); })}>UNDO</button></>}</div>
    {error && <p role="alert" className="meta">{error}</p>}

    {!draft && <>
      <button type="button" className="btn-secondary" ref={newRef} onClick={() => { setDraft({ sessionOn: today(), text: "", photos: [] }); setSaid(""); setUndo(null); setError(null); setFocusTo("text"); }}>NEW NOTE</button>
      {notes && notes.length > 0 && <details className="session-notes__list">
        <summary>YOUR NOTES</summary>
        {notes.map((n) => <article key={n.id} className="inside-screen__entry" aria-label={`Note for ${dayWords(n.sessionOn)}`}>
          <p className="section-label">{dayWords(n.sessionOn)}</p>
          {n.text && <p className="session-notes__text">{n.text}</p>}
          {n.photos.length > 0 && <div className="session-notes__photos">{n.photos.map((p, i) => <Thumb key={p.id} image={p.image} label={`Photo ${i + 1} of ${n.photos.length}`} />)}</div>}
          <div className="tool-card__acts">
            <button type="button" className="btn-secondary" aria-label={`Edit the note for ${dayWords(n.sessionOn)}`} onClick={() => { setDraft({ id: n.id, sessionOn: n.sessionOn, text: n.text, photos: n.photos }); setSaid(""); setUndo(null); setError(null); setFocusTo("text"); }}>EDIT</button>
            <button type="button" className="btn-secondary" aria-label={`Take out the note for ${dayWords(n.sessionOn)}`} onClick={() => void run(async () => { await voidSessionNote(n.id); setUndo(n.id); setSaid(`Note for ${dayWords(n.sessionOn)} taken out.`); setFocusTo("new"); })}>TAKE OUT</button>
          </div>
        </article>)}
      </details>}
    </>}

    {draft && <form className="tool-cards__form" aria-label={draft.id ? "Edit note" : "New note"} onSubmit={(e) => { e.preventDefault(); save(); }}>
      <label>Session date<input className="input" type="date" required value={draft.sessionOn} onChange={(e) => setDraft({ ...draft, sessionOn: e.target.value })} /></label>
      <label>Note<textarea ref={textRef} className="input" rows={8} maxLength={SESSION_NOTE_MAX} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} /></label>
      {draft.photos.length > 0 && <div className="session-notes__photos">{draft.photos.map((p, i) => <div key={p.id ?? i} className="session-notes__draft-photo">
        <Thumb image={p.image} label={`Photo ${i + 1} of ${draft.photos.length}`} />
        <button type="button" className="btn-secondary" aria-label={`Remove photo ${i + 1}`} onClick={() => { setDraft({ ...draft, photos: draft.photos.filter((_, j) => j !== i) }); setFocusTo("add"); }}>REMOVE</button>
      </div>)}</div>}
      <input ref={fileRef} type="file" accept="image/*" hidden aria-label="Choose a photo" onChange={(e) => void addPhoto(e.target.files?.[0])} />
      {draft.photos.length < SESSION_PHOTOS_MAX
        ? <button type="button" className="btn-secondary" ref={addRef} disabled={adding} onClick={() => fileRef.current?.click()}>{adding ? "ADDING…" : "ADD PHOTO (OPTIONAL)"}</button>
        : <p className="meta">That's {SESSION_PHOTOS_MAX} photos, the most a note holds.</p>}
      <p className="meta">Photos are redrawn when added, so where and when they were taken isn't kept.</p>
      <div className="tool-card__acts">
        <button type="submit" className="btn-primary" disabled={adding}>SAVE NOTE</button>
        <button type="button" className="btn-secondary" onClick={() => { setDraft(null); setError(null); setFocusTo("new"); }}>CANCEL</button>
      </div>
    </form>}
  </section>;
}
