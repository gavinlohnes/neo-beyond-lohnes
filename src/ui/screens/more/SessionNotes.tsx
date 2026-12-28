import { useEffect, useRef, useState } from "react";
import { addTalkTopic, getSessionNotes, saveSessionNote, setTopicTalked, undoVoidSessionNote, voidSessionNote } from "../../../application/sessionNoteCommands";
import { searchNotes } from "../../../application/insideNoteSearch";
import { getWordFamilies } from "../../../application/insideSettings";
import { reencodePhoto } from "../../../application/photoEncoding";
import { FIELD_NOTES_REF_MAX, MAX_FEELING_WORDS, SESSION_NOTE_MAX, SESSION_PHOTOS_MAX, fieldNotesLine, type SessionNote, type SessionNotePhoto } from "../../../domain/inside";
import "./toolCards.css";

type DraftPhoto = Omit<SessionNotePhoto, "id"> & { id?: string };
type Draft = {
  id?: string | undefined; sessionOn: string; text: string; photos: DraftPhoto[]; words: string[];
  fromFieldNotes: boolean; book: string; pages: string; bringUp: boolean; aboutUs: boolean; talk: boolean;
};
const blankDraft = (): Draft => ({ sessionOn: today(), text: "", photos: [], words: [], fromFieldNotes: false, book: "", pages: "", bringUp: false, aboutUs: false, talk: false });
const draftFrom = (n: SessionNote): Draft => ({ id: n.id, sessionOn: n.sessionOn, text: n.text, photos: n.photos, words: n.words ?? [],
  fromFieldNotes: !!n.marks?.fieldNotes, book: n.marks?.fieldNotes?.book ?? "", pages: n.marks?.fieldNotes?.pages ?? "",
  bringUp: !!n.marks?.bringUp && !n.marks.bringUp.clearedAt, aboutUs: !!n.marks?.aboutUs, talk: !!n.marks?.talk });
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const dayWords = (key: string) => { const [y, m, d] = key.split("-").map(Number) as [number, number, number]; return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }); };

/** One stored photo shown from its own object URL, released when it leaves the screen. */
function Thumb({ image, label }: { image: Blob; label: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { const u = URL.createObjectURL(image); setUrl(u); return () => URL.revokeObjectURL(u); }, [image]);
  return url ? <img className="session-notes__photo" src={url} alt={label} /> : null;
}

/** INSIDE-011: up to three words from his own list, in two steps like NAME IT. Optional. */
function NoteWords({ value, onChange }: { value: string[]; onChange: (update: (words: string[]) => string[]) => void }) {
  const [families] = useState(() => getWordFamilies());
  const [family, setFamily] = useState<string | null>(null);
  const full = value.length >= MAX_FEELING_WORDS;
  const words = families.find((f) => f.name === family)?.words ?? [];
  return <fieldset className="session-notes__words">
    <legend className="meta">Words (optional, up to {MAX_FEELING_WORDS})</legend>
    <div className="inside-row__chips" role="group" aria-label="Kinds of words">
      {families.map((f) => <button key={f.name} type="button" aria-pressed={family === f.name} className={`chip${family === f.name ? " chip--selected" : ""}`} onClick={() => setFamily(family === f.name ? null : f.name)}>{f.name}</button>)}
    </div>
    {family && <div className="inside-row__chips" role="group" aria-label={`${family} words`}>{words.map((w) => {
      const on = value.includes(w);
      return <button key={w} type="button" aria-pressed={on} disabled={!on && full} className={`chip${on ? " chip--selected" : ""}`} onClick={() => onChange((now) => now.includes(w) ? now.filter((x) => x !== w) : now.length >= MAX_FEELING_WORDS ? now : [...now, w])}>{w}</button>;
    })}</div>}
    <p className="meta" aria-live="polite">{value.length ? `Picked: ${value.join(", ")}.` : "No words picked."}</p>
  </fieldset>;
}

/** A topic's words, or (for a note marked TO TALK ABOUT with no line) its Field Notes page, words or date. */
const topicName = (n: SessionNote) => n.text || (n.marks?.fieldNotes ? fieldNotesLine(n.marks.fieldNotes) : n.words?.length ? n.words.join(", ") : `Note for ${dayWords(n.sessionOn)}`);

/** What a saved note shows under its date: the Field Notes page, its words and its marks, in plain words. */
function NoteMarksLine({ note }: { note: SessionNote }) {
  const parts = [
    note.marks?.fieldNotes ? fieldNotesLine(note.marks.fieldNotes) : "",
    note.words?.length ? `Words: ${note.words.join(", ")}` : "",
    note.marks?.bringUp && !note.marks.bringUp.clearedAt ? "Bring to session" : "",
    note.marks?.aboutUs ? "About us" : "",
    note.marks?.talk ? (note.marks.talk.doneAt ? "Talked about" : "To talk about") : "",
  ].filter(Boolean);
  return parts.length ? <p className="meta">{parts.join(" · ")}</p> : null;
}

/**
 * INSIDE-005, INSIDE-011: NOTES on YOU · INSIDE. A short private note in his words, or a pointer to a page of his paper
 * journal, with optional marks he sets (Field Notes page, bring to session, about us, to talk about), up to three
 * feeling words and up to four photos. No prompts, no templates, nothing counted, scored or summarised. The list stays
 * closed until he opens it; a search finds a note by its words or its Field Notes page.
 */
export function SessionNotes({ active, refresh = 0, onChanged, openNote, onOpened }: {
  active: boolean; refresh?: number; onChanged?: () => void; openNote?: string | null; onOpened?: () => void;
}) {
  const [notes, setNotes] = useState<SessionNote[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [undo, setUndo] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState("");
  const [undoTalked, setUndoTalked] = useState<string | null>(null);
  const busy = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const newRef = useRef<HTMLButtonElement>(null);
  const load = async () => { try { setNotes(await getSessionNotes()); } catch { setError("Your notes couldn't be read. Try again."); } };
  useEffect(() => { if (active) void load(); }, [active, refresh]);
  // INSIDE-012: BRING TO SESSION opens a note here: YOUR NOTES opens, the search clears and focus goes to the note.
  const listRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!openNote || !notes) return;
    // An open form keeps his words: the note opens once he saves or cancels.
    if (draft) { setSaid("Save or cancel this note first, and that note opens."); return; }
    setQuery(""); setSaid("");
    if (listRef.current) listRef.current.open = true;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (listRef.current) listRef.current.open = true;
      const el = document.getElementById(`session-note-${openNote}`);
      if (el) { el.scrollIntoView({ block: "start" }); el.focus({ preventScroll: true }); }
      onOpened?.();
    }));
  }, [openNote, notes, !!draft]);
  // Focus follows the work: the note field when a form opens, NEW NOTE when it closes or a note is taken out.
  const [focusTo, setFocusTo] = useState<"text" | "new" | "add" | "topic" | null>(null);
  const topicRef = useRef<HTMLInputElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (focusTo === "text" && draft) { textRef.current?.focus(); setFocusTo(null); }
    else if (focusTo === "new" && !draft) { newRef.current?.focus(); setFocusTo(null); }
    else if (focusTo === "add" && draft) { addRef.current?.focus(); setFocusTo(null); }
    else if (focusTo === "topic" && !draft) { topicRef.current?.focus(); setFocusTo(null); }
  }, [focusTo, draft]);
  const run = async (fn: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    try { await fn(); setError(null); await load(); onChanged?.(); }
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
    const note = await saveSessionNote({ sessionOn: draft.sessionOn, text: draft.text, photos: draft.photos, words: draft.words,
      marks: { fieldNotes: draft.fromFieldNotes ? { book: draft.book, pages: draft.pages } : null, bringUp: draft.bringUp, aboutUs: draft.aboutUs, talk: draft.talk } }, draft.id);
    setDraft(null); setUndo(null); setSaid(`Saved your note for ${dayWords(note.sessionOn)}.`); setFocusTo("new");
  }); };

  const open = (notes ?? []).filter((n) => n.marks?.talk && !n.marks.talk.doneAt).sort((a, b) => String(a.marks?.talk?.at ?? "").localeCompare(String(b.marks?.talk?.at ?? "")));
  const talked = (notes ?? []).filter((n) => n.marks?.talk?.doneAt);
  const shown = searchNotes(notes ?? [], query);

  return <section className="session-notes tool-cards" aria-labelledby="session-notes-heading">
    <h2 id="session-notes-heading" className="section-label">NOTES</h2>
    <p className="meta">A short note in your words, or where to find it in your Field Notes. Kept on this phone and in your encrypted Drive backup, and left out of a backup you export or share. Delta never reads them, and BEYOND doesn't count or sum them up.</p>
    <div role="status" className="meta">{said}{undo && <> <button type="button" className="btn-secondary" onClick={() => void run(async () => { await undoVoidSessionNote(undo); setUndo(null); setUndoTalked(null); setSaid("Put back."); setFocusTo("new"); })}>UNDO</button></>}
      {undoTalked && <> <button type="button" className="btn-secondary" onClick={() => void run(async () => { await setTopicTalked(undoTalked, false); setUndoTalked(null); setSaid("Back on the list."); setFocusTo("topic"); })}>UNDO</button></>}</div>
    {error && <p role="alert" className="meta">{error}</p>}

    {!draft && <section className="session-notes__talk" aria-labelledby="session-notes-talk-heading">
      <h3 id="session-notes-talk-heading" className="section-label">TO TALK ABOUT</h3>
      <p className="meta">Your words only. Nothing about anyone else is rated or kept.</p>
      {open.length > 0 && <ul className="session-notes__topics">{open.map((n) => <li key={n.id}>
        <span className="session-notes__text">{topicName(n)}</span>
        <button type="button" className="btn-secondary" aria-label={`Talked about: ${topicName(n)}`} onClick={() => void run(async () => { await setTopicTalked(n.id, true); setUndo(null); setUndoTalked(n.id); setSaid("Folded away."); setFocusTo("topic"); })}>TALKED</button>
      </li>)}</ul>}
      <form className="session-notes__add-topic" aria-label="Add a topic" onSubmit={(e) => { e.preventDefault(); void run(async () => { await addTalkTopic(topic, today()); setTopic(""); setUndo(null); setUndoTalked(null); setSaid("Topic added."); setFocusTo("topic"); }); }}>
        <label>Topic<input ref={topicRef} className="input" maxLength={SESSION_NOTE_MAX} value={topic} onChange={(e) => setTopic(e.target.value)} /></label>
        <button type="submit" className="btn-secondary" disabled={!topic.trim()}>ADD TOPIC</button>
      </form>
      {talked.length > 0 && <details className="session-notes__list"><summary>TALKED ABOUT</summary>
        {talked.map((n) => <p key={n.id}>{topicName(n)} <button type="button" className="btn-secondary" aria-label={`Put back: ${topicName(n)}`} onClick={() => void run(async () => { await setTopicTalked(n.id, false); setUndoTalked(null); setSaid("Back on the list."); setFocusTo("topic"); })}>PUT BACK</button></p>)}
      </details>}
    </section>}

    {!draft && <>
      <button type="button" className="btn-secondary" ref={newRef} onClick={() => { setDraft(blankDraft()); setSaid(""); setUndo(null); setUndoTalked(null); setError(null); setFocusTo("text"); }}>NEW NOTE</button>
      {notes && notes.length > 0 && <details className="session-notes__list" ref={listRef}>
        <summary>YOUR NOTES</summary>
        <label className="session-notes__search">Search your notes<input className="input" type="search" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
        {shown.length === 0 && <p className="meta">No note has all of those words.</p>}
        {shown.map((n) => <article key={n.id} id={`session-note-${n.id}`} tabIndex={-1} className="inside-screen__entry" aria-label={`Note for ${dayWords(n.sessionOn)}`}>
          <p className="section-label">{dayWords(n.sessionOn)}</p>
          {n.text && <p className="session-notes__text">{n.text}</p>}
          <NoteMarksLine note={n} />
          {n.photos.length > 0 && <div className="session-notes__photos">{n.photos.map((p, i) => <Thumb key={p.id} image={p.image} label={`Photo ${i + 1} of ${n.photos.length}`} />)}</div>}
          <div className="tool-card__acts">
            <button type="button" className="btn-secondary" aria-label={`Edit the note for ${dayWords(n.sessionOn)}`} onClick={() => { setDraft(draftFrom(n)); setSaid(""); setUndo(null); setUndoTalked(null); setError(null); setFocusTo("text"); }}>EDIT</button>
            <button type="button" className="btn-secondary" aria-label={`Take out the note for ${dayWords(n.sessionOn)}`} onClick={() => void run(async () => { await voidSessionNote(n.id); setUndo(n.id); setUndoTalked(null); setSaid(`Note for ${dayWords(n.sessionOn)} taken out.`); setFocusTo("new"); })}>TAKE OUT</button>
          </div>
        </article>)}
      </details>}
    </>}

    {draft && <form className="tool-cards__form" aria-label={draft.id ? "Edit note" : "New note"} onSubmit={(e) => { e.preventDefault(); save(); }}>
      <label>Date<input className="input" type="date" required value={draft.sessionOn} onChange={(e) => setDraft({ ...draft, sessionOn: e.target.value })} /></label>
      <label>Note<textarea ref={textRef} className="input" rows={6} maxLength={SESSION_NOTE_MAX} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} /></label>
      <NoteWords value={draft.words} onChange={(update) => setDraft((d) => d && { ...d, words: update(d.words) })} />
      <fieldset className="session-notes__marks">
        <legend className="meta">Marks (optional)</legend>
        <label className="session-notes__mark"><input type="checkbox" checked={draft.fromFieldNotes} onChange={(e) => setDraft({ ...draft, fromFieldNotes: e.target.checked })} /> From Field Notes</label>
        {draft.fromFieldNotes && <div className="session-notes__ref">
          <label>Book<input className="input" maxLength={FIELD_NOTES_REF_MAX} value={draft.book} onChange={(e) => setDraft({ ...draft, book: e.target.value })} /></label>
          <label>Page or pages<input className="input" maxLength={FIELD_NOTES_REF_MAX} value={draft.pages} onChange={(e) => setDraft({ ...draft, pages: e.target.value })} /></label>
        </div>}
        <label className="session-notes__mark"><input type="checkbox" checked={draft.bringUp} onChange={(e) => setDraft({ ...draft, bringUp: e.target.checked })} /> Bring to session</label>
        <label className="session-notes__mark"><input type="checkbox" checked={draft.aboutUs} onChange={(e) => setDraft({ ...draft, aboutUs: e.target.checked })} /> About us</label>
        <label className="session-notes__mark"><input type="checkbox" checked={draft.talk} onChange={(e) => setDraft({ ...draft, talk: e.target.checked })} /> To talk about</label>
      </fieldset>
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
