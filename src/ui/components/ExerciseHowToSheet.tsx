import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { effectiveHowTo, isHttpsUrl, resetHowTo, writeHowToEdit } from "../screens/train/exerciseHowToStore";
import { ExercisePictures } from "./ExercisePictures";
import "./exerciseHowTo.css";
import { describeOpenExercise, isOpenExerciseId, OPEN_STEPS_LABEL, type OpenExercise } from "../../domain/workout/openLibrary";
import type { ExercisePhoto } from "../../domain/workout/exercisePhoto";
import { getExercisePhoto } from "../../application/exercisePhotoQueries";
import { removeExercisePhoto, setExercisePhoto, undoRemoveExercisePhoto } from "../../application/exercisePhotoCommands";

const UNDO_MS = 8000;
const photoDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const PHOTO_FALLBACK = "That photo couldn't be saved. Nothing changed.";
/** Our own PHOTO_ messages read as plain words; anything else (storage full, a browser error) gets the plain fallback. */
const plainError = (e: unknown, fallback = PHOTO_FALLBACK) => {
  const message = e instanceof Error ? e.message : "";
  return /^PHOTO_[A-Z_]+: /.test(message) ? message.replace(/^PHOTO_[A-Z_]+: /, "") : fallback;
};

/**
 * GRAYSON-EXERCISE-PHOTO-001 (Gavin, 2026-12-25): YOUR PHOTO, his own picture of how he sets this up (seat, pin, grip).
 * Re-encoded before it's kept (no location), on this phone and in his own backups only. One per exercise.
 */
function YourPhoto({ exerciseId, name }: { exerciseId: string; name: string }) {
  const [photo, setPhoto] = useState<ExercisePhoto | null | undefined>(undefined);
  const [url, setUrl] = useState<string | null>(null);
  const [removed, setRemoved] = useState<ExercisePhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const main = useRef<HTMLButtonElement>(null);
  // After REMOVE or UNDO the pressed button is gone: keep focus inside the sheet, on ADD PHOTO or REPLACE.
  const [refocus, setRefocus] = useState(0);
  useEffect(() => { if (refocus) main.current?.focus(); }, [refocus]);
  useEffect(() => { let live = true; void getExercisePhoto(exerciseId).then((p) => { if (live) setPhoto(p); }, () => { if (live) setPhoto(null); }); return () => { live = false; }; }, [exerciseId]);
  useEffect(() => {
    if (!photo) { setUrl(null); return; }
    const next = URL.createObjectURL(photo.image);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [photo]);
  useEffect(() => {
    if (!removed) return;
    const timer = window.setTimeout(() => {
      // UNDO leaves with its 8 seconds: if he was on it, keep focus in the sheet, on ADD PHOTO.
      const onUndo = document.activeElement instanceof HTMLElement && document.activeElement.dataset.photoUndo !== undefined;
      setRemoved(null);
      if (onUndo) setRefocus((n) => n + 1);
    }, UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [removed]);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true); setNote(null);
    try { setPhoto(await setExercisePhoto(exerciseId, file)); setRemoved(null); setNote("Photo saved."); }
    catch (e) { setNote(plainError(e)); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  };
  const remove = async () => {
    setBusy(true); setNote(null);
    try { const gone = await removeExercisePhoto(exerciseId); setPhoto(null); setRemoved(gone); setRefocus((n) => n + 1); }
    catch (e) { setNote(plainError(e, "That photo couldn't be removed. It's still here.")); }
    finally { setBusy(false); }
  };
  const undo = async () => {
    if (!removed) return;
    setBusy(true);
    try {
      const back = await undoRemoveExercisePhoto(removed);
      if (back) setPhoto(removed); else setPhoto(await getExercisePhoto(exerciseId));
      setRemoved(null); setNote(back ? "Photo back." : "A newer photo is already here, so it stays."); setRefocus((n) => n + 1);
    }
    catch (e) { setNote(plainError(e, "That photo couldn't be put back.")); }
    finally { setBusy(false); }
  };

  // TDP-4: his own photo comes first; with none, the library's pictures do. Keyed, so neither starts over when they swap.
  const pictures = <ExercisePictures key="pictures" exerciseId={exerciseId} name={name} />;
  if (photo === undefined) return <>{[pictures]}</>;
  const mine = <section key="mine" className="howto-sheet__body howto-photo" aria-label="Your photo" data-exercise-photo>
    <h3>Your photo</h3>
    {photo && url
      ? <figure className="howto-photo__figure">
          <img src={url} width={photo.width} height={photo.height} alt={`Your photo of ${name}`} />
          <figcaption className="meta">Added {photoDate(photo.addedAt)}</figcaption>
        </figure>
      : <p className="meta">Your seat, pin or grip: take one or pick one from your photos. Kept on this phone and in your backups.</p>}
    <input ref={input} type="file" accept="image/*" className="visually-hidden" tabIndex={-1}
      aria-hidden="true" onChange={(e) => void choose(e.target.files?.[0])} data-exercise-photo-input />
    <div className="howto-sheet__acts">
      <button ref={main} type="button" className="btn-secondary" disabled={busy} onClick={() => input.current?.click()}>{photo ? "REPLACE" : "ADD PHOTO"}</button>
      {photo && <button type="button" className="btn-secondary" disabled={busy} onClick={() => void remove()}>REMOVE</button>}
    </div>
    {removed && <p className="meta" role="status">Photo removed.{" "}
      <button type="button" className="btn-secondary howto-photo__undo" data-photo-undo disabled={busy} onClick={() => void undo()}>UNDO</button></p>}
    {note && <p className="meta" role="status">{note}</p>}
  </section>;
  return <>{photo ? [mine, pictures] : [pictures, mine]}</>;
}

/** GRAYSON-OPEN-LIBRARY-001: an open exercise's own steps, said where they come from. His how-to wins where one exists. */
function OpenSteps({ exerciseId }: { exerciseId: string }) {
  const [ex, setEx] = useState<OpenExercise | null | undefined>(undefined);
  useEffect(() => { let live = true; void import("../../application/openLibrary").then(({ getOpenExercise }) => getOpenExercise(exerciseId)).then((found) => { if (live) setEx(found ?? null); }).catch(() => { if (live) setEx(null); }); return () => { live = false; }; }, [exerciseId]);
  if (ex === undefined) return <section className="howto-sheet__body"><p className="meta" role="status">Loading…</p></section>;
  if (ex === null || ex.steps.length === 0) return <section className="howto-sheet__body"><p>No steps for this one in the open exercise set.</p></section>;
  return <section className="howto-sheet__body" data-open-steps>
    <p className="meta-strong">{OPEN_STEPS_LABEL}</p>
    <p className="meta">{describeOpenExercise(ex)} · {ex.level}</p>
    <h3>Steps</h3>
    <ol className="howto-sheet__list">{ex.steps.map((step, i) => <li key={i}>{step}</li>)}</ol>
  </section>;
}

/**
 * GRAYSON-TRAIN-HOWTO-001 (Gavin, 2026-11-24): "how do I do this?" for any library exercise, offline, with one tap
 * out to a free ACE demonstration. Opens over the library or the live workout (rest keeps counting behind it).
 * EDIT changes the setup, cues, mistakes and link for this exercise; his version wins; RESET brings the bundled text
 * back. A sheet he opens: nothing appears unasked.
 */
export function ExerciseHowToSheet({ exerciseId, name, onClose }: { exerciseId: string; name: string; onClose: () => void }) {
  const [version, setVersion] = useState(0);
  const guide = effectiveHowTo(exerciseId);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const root = useRef<HTMLDialogElement>(null);
  const titleId = `howto-${exerciseId}`;
  // The caller re-renders often (TRAIN's rest tick); the open/close effect must run once, not on every new onClose.

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const dialog = root.current!;
    dialog.showModal();
    dialog.focus();
    return () => {
      dialog.close();
      previous?.focus();
    };
  }, []);

  function containFocus(event: React.KeyboardEvent<HTMLDialogElement>) {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onClose(); return; }
    if (event.key !== "Tab") return;
    event.stopPropagation();
    const focusable = [...(root.current?.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), summary') ?? [])];
    if (!focusable.length) return;
    const first = focusable[0]!, last = focusable.at(-1)!;
    if (event.shiftKey && (document.activeElement === first || document.activeElement === root.current)) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  // A native modal opens above the exercise sheet as well as the ordinary library.
  return createPortal(<dialog ref={root} tabIndex={-1} className="howto-sheet" aria-labelledby={titleId}
    onCancel={(event) => { event.preventDefault(); onClose(); }} onKeyDown={containFocus} data-howto-sheet data-version={version}>
    <header className="howto-sheet__head">
      <div><p className="tool-label">HOW TO</p><h2 id={titleId}>{name}</h2></div>
      <button type="button" className="btn-secondary howto-sheet__close" onClick={onClose}>CLOSE</button>
    </header>
    {!editing && (guide || isOpenExerciseId(exerciseId)) && <YourPhoto exerciseId={exerciseId} name={name} />}
    {!guide ? (isOpenExerciseId(exerciseId) ? <OpenSteps exerciseId={exerciseId} />
        : <section className="howto-sheet__body"><p>Your own exercise: its note is the guide. Library exercises have a full how-to.</p></section>)
      : editing ? <HowToEditor exerciseId={exerciseId} guide={guide}
          onDone={(text) => { setEditing(false); setNotice(text); setVersion((n) => n + 1); }} onCancel={() => setEditing(false)} />
      : <section className="howto-sheet__body">
          <p className="meta-strong">{guide.role}{guide.edited ? " · your version" : ""}</p>
          {notice && <p className="meta" role="status">{notice}</p>}
          <h3>Setup</h3>
          <p>{guide.setup}</p>
          <h3>Cues</h3>
          <ol className="howto-sheet__list">{guide.cues.map((c) => <li key={c}>{c}</li>)}</ol>
          <h3>Common mistakes</h3>
          <ul className="howto-sheet__list">{guide.mistakes.map((m) => <li key={m}>{m}</li>)}</ul>
          <h3>Alternative</h3>
          <p>{guide.alternatives}</p>
          <div className="howto-sheet__acts">
            {guide.videoUrl
              ? <a className="btn-primary howto-sheet__watch" href={guide.videoUrl} target="_blank" rel="noopener noreferrer">
                  {guide.bundledVideo ? "WATCH ON ACE" : "WATCH"}<span className="visually-hidden"> (opens in a new tab, needs internet)</span></a>
              : <p className="meta">No video link for this one yet. EDIT to add one.</p>}
            <button type="button" className="btn-secondary" onClick={() => { setNotice(null); setEditing(true); }}>EDIT</button>
            {guide.edited && <button type="button" className="btn-secondary" onClick={() => {
              setNotice(resetHowTo(exerciseId) ? "Back to the original guide." : "Couldn't reset on this device.");
              setVersion((n) => n + 1);
              root.current?.focus();
            }}>RESET</button>}
          </div>
          {guide.bundledVideo && <p className="meta">Video on the American Council on Exercise's free library. Opens in your browser.</p>}
        </section>}
  </dialog>, document.body);
}

function HowToEditor({ exerciseId, guide, onDone, onCancel }: {
  exerciseId: string;
  guide: { setup: string; cues: string[]; mistakes: string[]; videoUrl?: string };
  onDone: (text: string) => void;
  onCancel: () => void;
}) {
  const [setup, setSetup] = useState(guide.setup);
  const [cues, setCues] = useState<string[]>([0, 1, 2].map((i) => guide.cues[i] ?? ""));
  const [mistakes, setMistakes] = useState<string[]>([0, 1].map((i) => guide.mistakes[i] ?? ""));
  const [videoUrl, setVideoUrl] = useState(guide.videoUrl ?? "");
  const [error, setError] = useState<string | null>(null);
  const first = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { first.current?.focus(); }, []);

  const save = () => {
    if (!setup.trim()) { setError("Setup can't be empty."); return; }
    if (cues.filter((c) => c.trim()).length === 0) { setError("Keep at least one cue."); return; }
    if (videoUrl.trim() && !isHttpsUrl(videoUrl.trim())) { setError("The link needs to start with https://, or leave it empty for no link."); return; }
    const ok = writeHowToEdit(exerciseId, { setup, cues, mistakes, videoUrl });
    if (!ok) { setError("Couldn't save on this device. Nothing changed."); return; }
    onDone("Saved as your version.");
  };

  return <section className="howto-sheet__body howto-edit" aria-label="Edit this guide">
    <label className="howto-edit__field">Setup<textarea ref={first} rows={3} value={setup} onChange={(e) => setSetup(e.target.value)} /></label>
    {cues.map((c, i) => <label key={`c${i}`} className="howto-edit__field">Cue {i + 1}<input type="text" value={c} onChange={(e) => setCues((all) => all.map((x, j) => (j === i ? e.target.value : x)))} /></label>)}
    {mistakes.map((m, i) => <label key={`m${i}`} className="howto-edit__field">Mistake {i + 1}<input type="text" value={m} onChange={(e) => setMistakes((all) => all.map((x, j) => (j === i ? e.target.value : x)))} /></label>)}
    <label className="howto-edit__field">Video link (empty for none)<input type="url" inputMode="url" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} /></label>
    {error && <p className="meta" role="alert">{error}</p>}
    <div className="howto-sheet__acts">
      <button type="button" className="btn-primary" onClick={save}>SAVE</button>
      <button type="button" className="btn-secondary" onClick={onCancel}>CANCEL</button>
    </div>
  </section>;
}
