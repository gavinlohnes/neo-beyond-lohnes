import { ExerciseHowToSheet } from "../../components/ExerciseHowToSheet";
import { ExerciseNoteButton, ExerciseNoteLine, useExerciseNote } from "../../components/ExerciseNoteLine";
import { BodyMap } from "../../components/BodyMap";
import { captureCommitFeedback } from "../../feel/feedback";
import { useEffect, useState } from "react";
import type { CustomExercise } from "../../../domain/workout/customExercise";
import { EXERCISE_LIBRARY, searchLibraryExercises, type LibraryExercise, type MuscleGroup } from "../../../domain/workout/exerciseLibrary";
import { getCustomExercises } from "../../../application/exerciseLibraryQueries";
import { archiveCustomExercise, createCustomExercise, updateCustomExercise } from "../../../application/exerciseLibraryCommands";
import { formatHold } from "../../../domain/workout/types";
import { FieldDisclosure } from "../../components/FieldDisclosure";
import "./openLibrary.css";
import {
  copyOpenExerciseToMine, getOpenLibraryPrefs, getOpenLibrarySource, getVisibleOpenExercises, hideOpenExercise, setShowStretches,
  showHiddenOpenExercises, type OpenLibraryPrefs,
} from "../../../application/openLibrary";
import { describeOpenExercise, OPEN_REP_HIGH, OPEN_REP_LOW, searchOpenExercises, type OpenExercise } from "../../../domain/workout/openLibrary";
import { deriveIncrementLbs } from "../../../domain/workout/types";
import { howToFor } from "../../../domain/workout/exerciseHowTo";
import { applyRoutineEdit } from "../../../domain/workout/routineEdit";
import { getRoutineViews, type RoutineView } from "../../../application/routineEditQueries";
import { saveRoutineEdit } from "../../../application/routineEditCommands";
import { LogSheet } from "../../components/LogSheet";
import { describeError } from "../../errorMessage";
import { trainRoutineName } from "../train/trainCopy";

/**
 * TRAIN-CREATE-001 (Personal Exercise Library). The one dedicated
 * management surface, reachable from MORE (same placement pattern as the
 * Decision Journal and Missions & Obligations), not a new primary
 * bottom-nav destination. Every mutation goes through
 * application/exerciseLibraryCommands.ts; EXERCISE_LIBRARY is pure,
 * inert domain data read directly (same precedent TrainScreen.tsx
 * already sets by importing WORKOUT_TEMPLATES/getReducedExercises
 * straight from the domain layer).
 *
 * GRAYSON-TRAIN-LAYOUT-001: one search, one row style. The search box first, the muscle chips under it, the
 * explainer behind "?", then one result list across his exercises, the reference list and the open set, each row
 * tagged MINE, LIBRARY or OPEN. A row opens one exercise sheet. TRAIN's Library and MORE's entry open this screen.
 */

const MUSCLE_GROUPS: MuscleGroup[] = ["Chest", "Back", "Shoulders", "Legs", "Glutes", "Arms", "Core", "Full Body"];

type Entry =
  | { source: "MINE"; id: string; name: string; group: MuscleGroup; detail: string; mine: CustomExercise }
  | { source: "LIBRARY"; id: string; name: string; group: MuscleGroup; detail: string; lib: LibraryExercise }
  | { source: "OPEN"; id: string; name: string; group: MuscleGroup; detail: string; open: OpenExercise };

const SOURCE_TAG: Record<Entry["source"], string> = { MINE: "MINE", LIBRARY: "LIBRARY", OPEN: "OPEN" };

/** GRAYSON-TRAIN-LAYOUT-001: one row style across his exercises, the reference list and the open set. */
function EntryRow({ entry, onOpen }: { entry: Entry; onOpen: () => void }) {
  return (
    <li>
      <button type="button" className="library-row" data-open-exercise={entry.source === "OPEN" ? entry.id : undefined} onClick={onOpen}>
        <span className="library-row__text">
          <span className="library-row__name">{entry.name}</span>
          <span className="library-row__detail">{entry.detail}</span>
        </span>
        <span className="library-row__tag" data-source={entry.source}>{SOURCE_TAG[entry.source]}</span>
      </button>
    </li>
  );
}

/**
 * Tapping a row opens one exercise sheet. His own: HOW TO, NOTE, timed, ADD TO ROUTINE, ARCHIVE. The reference list:
 * HOW TO, NOTE, ADD TO MY EXERCISES, ADD TO ROUTINE. The open set: HOW TO, EDIT (a copy in his exercises), HIDE,
 * ADD TO ROUTINE. Every action is the one the old rows had, plus ADD TO ROUTINE through the routine editor's own save.
 */
function EntrySheet({ entry, customs, busy, onClose, onHowTo, onArchive, onTimed, onAddMine, onCopyOpen, onHideOpen }: {
  entry: Entry; customs: readonly CustomExercise[]; busy: boolean; onClose: () => void; onHowTo: () => void;
  onArchive: (id: string) => void; onTimed: (id: string, timed: boolean) => void; onAddMine: (lib: LibraryExercise) => void;
  onCopyOpen: (ex: OpenExercise) => void; onHideOpen: (ex: OpenExercise) => void;
}) {
  const noteId = entry.source === "MINE" ? entry.mine.id : entry.id;
  const note = useExerciseNote(noteId, entry.source === "MINE" ? customs : undefined);
  const hasHowTo = entry.source === "OPEN" || howToFor(entry.source === "MINE" ? entry.mine.libraryExerciseId ?? entry.mine.id : entry.id) !== null;
  return (
    <LogSheet open title={entry.name.toUpperCase()} onClose={onClose}>
      <div className="library-sheet">
        <p className="meta">{entry.detail} · {SOURCE_TAG[entry.source]}</p>
        <ExerciseNoteLine name={entry.name} state={note} returnFocusTo={`note-${noteId}`} />
        <div className="library-sheet__acts">
          {hasHowTo && <button type="button" className="btn-secondary" aria-label={`How to do ${entry.name}`} onClick={onHowTo}>HOW TO</button>}
          {entry.source !== "OPEN" && <ExerciseNoteButton id={`note-${noteId}`} name={entry.name} state={note} />}
          {entry.source === "LIBRARY" && <button type="button" className="btn-secondary" disabled={busy} onClick={() => onAddMine(entry.lib)}>ADD TO MY EXERCISES</button>}
          {entry.source === "OPEN" && <button type="button" className="btn-secondary" aria-label={`Copy ${entry.name} into my exercises to edit it`} disabled={busy} onClick={() => onCopyOpen(entry.open)}>EDIT</button>}
          {entry.source === "OPEN" && <button type="button" className="btn-secondary" aria-label={`Hide ${entry.name} from search`} disabled={busy} onClick={() => onHideOpen(entry.open)}>HIDE</button>}
          {entry.source === "MINE" && <button type="button" className="btn-secondary" disabled={busy} onClick={() => onArchive(entry.mine.id)}>ARCHIVE</button>}
        </div>
        {/* GRAYSON-SET-TYPES-001: his own exercise can be held for time. New routine picks carry it. */}
        {entry.source === "MINE" && <label className="routine-option"><input type="checkbox" checked={entry.mine.measure === "TIME"}
          aria-label={`${entry.name}: timed`} disabled={busy} onChange={(e) => onTimed(entry.mine.id, e.target.checked)} /> Timed</label>}
        <AddToRoutine entry={entry} disabled={busy} />
      </div>
    </LogSheet>
  );
}

/** ADD TO ROUTINE: the routine editor's own ADD (applyRoutineEdit) and SAVE (saveRoutineEdit). */
function AddToRoutine({ entry, disabled }: { entry: Entry; disabled: boolean }) {
  const [routines, setRoutines] = useState<RoutineView[] | null>(null);
  const [target, setTarget] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  useEffect(() => {
    let live = true;
    void getRoutineViews().then((list) => { if (live) { setRoutines(list); setTarget(list[0]?.templateId ?? ""); } }).catch(() => { if (live) setRoutines([]); });
    return () => { live = false; };
  }, []);
  if (!routines?.length) return null;
  async function add() {
    if (!target || working || disabled) return;
    setWorking(true); setNote(null);
    try {
      const routine = (await getRoutineViews()).find((row) => row.templateId === target);
      if (!routine) throw new Error("That routine is no longer available.");
      const choice = choiceOf(entry);
      const exercises = applyRoutineEdit(routine.exercises, { kind: "ADD", exercise: choice });
      await saveRoutineEdit(routine.templateId, { exercises, ...(routine.builtIn ? {} : { name: routine.name ?? routine.label }) });
      setNote(`${entry.name} added to ${trainRoutineName(routine.label)}.`);
    } catch (e) {
      setNote(describeError(e, "That didn't save. Nothing changed."));
    } finally { setWorking(false); }
  }
  return (
    <div className="library-sheet__routine">
      <label className="meta" htmlFor="library-add-routine">Add to routine</label>
      <div className="library-sheet__routine-row">
        <select id="library-add-routine" className="input" value={target} disabled={working} onChange={(e) => setTarget(e.target.value)}>
          {routines.map((r) => <option key={r.templateId} value={r.templateId}>{trainRoutineName(r.label)}</option>)}
        </select>
        <button type="button" className="btn-secondary" disabled={disabled || working || !target} onClick={() => void add()}>ADD TO ROUTINE</button>
      </div>
      {note && <p className="meta" role="status">{note}</p>}
    </div>
  );
}

function choiceOf(entry: Entry) {
  if (entry.source === "MINE") {
    const ex = entry.mine;
    return { exerciseId: ex.id, name: ex.name, repRangeLow: ex.repRangeLow, repRangeHigh: ex.repRangeHigh, incrementLbs: deriveIncrementLbs(ex.equipment, ex.muscleGroup),
      ...(ex.measure === "TIME" ? { measure: "TIME" as const, targetSec: ex.targetSec ?? 30 } : {}) };
  }
  if (entry.source === "LIBRARY") {
    const lib = entry.lib;
    return { exerciseId: lib.id, name: lib.name, repRangeLow: lib.repRangeLow, repRangeHigh: lib.repRangeHigh, incrementLbs: deriveIncrementLbs(lib.equipment, lib.muscleGroup),
      ...(lib.measure === "TIME" ? { measure: "TIME" as const, targetSec: lib.targetSec ?? 30 } : {}) };
  }
  const ex = entry.open;
  return { exerciseId: ex.id, name: ex.name, repRangeLow: OPEN_REP_LOW, repRangeHigh: OPEN_REP_HIGH, incrementLbs: deriveIncrementLbs(ex.equipment, ex.muscleGroup) };
}

export function ExerciseLibraryScreen() {
  const [howTo, setHowTo] = useState<{ id: string; name: string } | null>(null);
  const [byMuscle, setByMuscle] = useState(false);
  const [exercises, setExercises] = useState<CustomExercise[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [group, setGroup] = useState<MuscleGroup | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [sheet, setSheet] = useState<Entry | null>(null);

  const [query, setQuery] = useState("");
  const [libraryResults, setLibraryResults] = useState<LibraryExercise[]>(EXERCISE_LIBRARY);

  const [customName, setCustomName] = useState("");
  const [customMuscleGroup, setCustomMuscleGroup] = useState<MuscleGroup>("Chest");
  const [customEquipment, setCustomEquipment] = useState("");
  const [customRepLow, setCustomRepLow] = useState("8");
  const [customRepHigh, setCustomRepHigh] = useState("12");
  const [customNotes, setCustomNotes] = useState("");

  useEffect(() => {
    void refresh();
  }, []);

  useEffect(() => {
    setLibraryResults(searchLibraryExercises(query));
  }, [query]);

  // GRAYSON-OPEN-LIBRARY-001: the open set loads the first time he searches, and shows after his own matches.
  const [openVisible, setOpenVisible] = useState<OpenExercise[] | null>(null);
  const [openPrefs, setOpenPrefs] = useState<OpenLibraryPrefs>(() => getOpenLibraryPrefs());
  const [openNotice, setOpenNotice] = useState<string | null>(null);
  const [openSource, setOpenSource] = useState<{ commit: string; licence: string } | null>(null);
  const searching = query.trim().length > 0;
  useEffect(() => {
    if (!searching) return;
    let live = true;
    void getVisibleOpenExercises().then((list) => { if (live) setOpenVisible(list); }).catch(() => { if (live) setOpenVisible([]); });
    if (!openSource) void getOpenLibrarySource().then((src) => { if (live) setOpenSource(src); }).catch(() => {});
    return () => { live = false; };
    // Reload when his choices or his own exercises change.
  }, [searching, openPrefs, exercises]); // eslint-disable-line react-hooks/exhaustive-deps
  // His hide list applies at once, before the reload finishes.
  const openMatches = searching && openVisible ? searchOpenExercises(openVisible, query).filter((ex) => !openPrefs.hidden.includes(ex.id)) : [];
  const OPEN_SHOWN = 40;

  function updateOpenPrefs(change: () => void, notice: string) {
    change();
    setOpenPrefs(getOpenLibraryPrefs());
    setOpenNotice(notice);
  }

  async function refresh() {
    setExercises(await getCustomExercises());
  }

  async function withBusy(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(describeError(e, "Something went wrong."));
    } finally {
      setBusy(false);
    }
  }

  async function handleAddFromLibrary(lib: LibraryExercise) {
    await withBusy(async () => {
    const acknowledge = captureCommitFeedback();
      await createCustomExercise({
        name: lib.name,
        muscleGroup: lib.muscleGroup,
        equipment: lib.equipment,
        repRangeLow: lib.repRangeLow,
        repRangeHigh: lib.repRangeHigh,
        libraryExerciseId: lib.id,
        ...(lib.measure === "TIME" ? { measure: "TIME" as const, targetSec: lib.targetSec ?? 30 } : {}),
      });
      acknowledge("LIGHT");
      await refresh();
    });
  }

  async function handleAddCustom() {
    if (!customName.trim() || !customEquipment.trim()) return;
    await withBusy(async () => {
    const acknowledge = captureCommitFeedback();
      await createCustomExercise({
        name: customName.trim(),
        muscleGroup: customMuscleGroup,
        equipment: customEquipment.trim(),
        repRangeLow: Number(customRepLow) || 1,
        repRangeHigh: Number(customRepHigh) || 1,
        ...(customNotes.trim() ? { notes: customNotes.trim() } : {}),
      });
      acknowledge("LIGHT");
      setCustomName("");
      setCustomEquipment("");
      setCustomRepLow("8");
      setCustomRepHigh("12");
      setCustomNotes("");
      setAddOpen(false);
      await refresh();
    });
  }

  async function handleArchive(id: string) {
    await withBusy(async () => {
    const acknowledge = captureCommitFeedback();
      if (await archiveCustomExercise(id)) acknowledge("HEAVY");
      await refresh();
    });
  }

  // GRAYSON-TRAIN-LAYOUT-001: one result list across his exercises, the reference list and the open set (the open set
  // shows once he searches, after the others, as before). The muscle chips narrow all three.
  const q = query.trim().toLowerCase();
  const inGroup = (g: MuscleGroup) => group === null || g === group;
  const mineEntries: Entry[] = exercises.filter((ex) => inGroup(ex.muscleGroup) && (!q || `${ex.name} ${ex.muscleGroup} ${ex.equipment}`.toLowerCase().includes(q)))
    .map((ex) => ({ source: "MINE", id: ex.id, name: ex.name, group: ex.muscleGroup, mine: ex,
      detail: `${ex.muscleGroup} · ${ex.equipment} · ${ex.measure === "TIME" ? `timed, ${formatHold(ex.targetSec ?? 30)}` : `${ex.repRangeLow}-${ex.repRangeHigh} reps`}` }));
  const saved = new Set(exercises.flatMap((ex) => [ex.libraryExerciseId ?? "", ex.name.trim().toLowerCase()]));
  const libEntries: Entry[] = libraryResults.filter((lib) => inGroup(lib.muscleGroup) && !saved.has(lib.id) && !saved.has(lib.name.trim().toLowerCase()))
    .map((lib) => ({ source: "LIBRARY", id: lib.id, name: lib.name, group: lib.muscleGroup, lib,
      detail: `${lib.muscleGroup} · ${lib.equipment} · ${lib.measure === "TIME" ? `timed, ${formatHold(lib.targetSec ?? 30)}` : `${lib.repRangeLow}-${lib.repRangeHigh} reps`}` }));
  const openFiltered = openMatches.filter((ex) => inGroup(ex.muscleGroup));
  const openEntries: Entry[] = openFiltered.slice(0, OPEN_SHOWN).map((ex) => ({ source: "OPEN", id: ex.id, name: ex.name, group: ex.muscleGroup, open: ex, detail: describeOpenExercise(ex) }));
  const entries = [...mineEntries, ...libEntries, ...openEntries];
  const currentSheet = sheet && (entries.find((entry) => entry.id === sheet.id && entry.source === sheet.source) ?? sheet);

  return (
    <div className="intent-field library">
      {howTo && <ExerciseHowToSheet exerciseId={howTo.id} name={howTo.name} onClose={() => setHowTo(null)} />}
      {currentSheet && <EntrySheet entry={currentSheet} customs={exercises} busy={busy} onClose={() => setSheet(null)}
        onHowTo={() => setHowTo({ id: currentSheet.source === "MINE" ? currentSheet.mine.libraryExerciseId ?? currentSheet.mine.id : currentSheet.id, name: currentSheet.name })}
        onArchive={(id) => { setSheet(null); void handleArchive(id); }}
        onTimed={(id, timed) => void withBusy(async () => { await updateCustomExercise(id, { measure: timed ? "TIME" : "REPS" }); await refresh(); })}
        onAddMine={(lib) => { setSheet(null); void handleAddFromLibrary(lib); }}
        onCopyOpen={(ex) => { setSheet(null); void withBusy(async () => {
          const acknowledge = captureCommitFeedback();
          await copyOpenExerciseToMine(ex.id);
          acknowledge("LIGHT");
          setOpenPrefs(getOpenLibraryPrefs());
          setOpenNotice(`${ex.name} is in your exercises now. Change it there.`);
          await refresh();
        }); }}
        onHideOpen={(ex) => { setSheet(null); updateOpenPrefs(() => hideOpenExercise(ex.id), `${ex.name} is hidden from search.`); }} />}
      <header className="library__head">
        <p className="tool-label">EXERCISE LIBRARY</p>
        <button type="button" className="btn-secondary library__help" aria-expanded={helpOpen} aria-label="What is the exercise library?" onClick={() => setHelpOpen((v) => !v)}>?</button>
      </header>
      {helpOpen && <p className="card-body">
        Your own exercises, the reference list and about 800 more from the open exercise set, in one search. Tap one for how to do it, your note, and to add it to a routine.
      </p>}

      <input type="search" className="input library__search" aria-label="Search exercises" placeholder="Search by name, muscle or equipment"
        value={query} onChange={(e) => setQuery(e.target.value)} />
      {/* BY MUSCLE: chips narrow the list; the body map (GRAYSON-TRAIN-BODYMAP-001) is the last chip. */}
      <div className="library__chips" role="group" aria-label="By muscle">
        <button type="button" className="chip" aria-pressed={group === null} onClick={() => setGroup(null)}>ALL</button>
        {MUSCLE_GROUPS.map((g) => <button key={g} type="button" className="chip" aria-pressed={group === g} onClick={() => setGroup(group === g ? null : g)}>{g}</button>)}
        <button type="button" className="chip" aria-expanded={byMuscle} onClick={() => setByMuscle((v) => !v)}>BY MUSCLE</button>
      </div>
      {byMuscle && <BodyMap onHowTo={(entry) => setHowTo({ id: entry.howToId ?? entry.id, name: entry.name })} />}

      <section aria-labelledby="exercise-library-heading" className="library__results">
        <h2 id="exercise-library-heading" className="visually-hidden">Exercises</h2>
        {!searching && <p className="meta">Search to find more in the open exercise set.</p>}
        {searching && openVisible === null && <p className="meta" role="status">Loading the open exercise set…</p>}
        {openFiltered.length > OPEN_SHOWN && <p className="meta" role="status">Showing {OPEN_SHOWN} of {openFiltered.length} from the open set. Type more to narrow it.</p>}
        {openNotice && <p className="meta" role="status">{openNotice}</p>}
        {entries.length === 0
          ? <p className="empty-state">{exercises.length === 0 && !searching && group === null ? "No exercises saved yet." : searching && openVisible !== null ? "No matches, including the open set." : "No matches."}</p>
          : <ul className="library__list" aria-label="Exercises">{entries.map((entry) => <EntryRow key={`${entry.source}-${entry.id}`} entry={entry} onOpen={() => setSheet(entry)} />)}</ul>}

        <div className="library__prefs">
          <label className="routine-option">
            <input type="checkbox" checked={openPrefs.showStretches}
              onChange={(e) => { const show = e.target.checked; updateOpenPrefs(() => setShowStretches(show), show ? "Stretches show in search." : "Stretches are hidden."); }} />
            Show stretches
          </label>
          {openPrefs.hidden.length > 0 && (
            <p className="meta library__hidden">
              {openPrefs.hidden.length} hidden
              <button type="button" className="btn-secondary open-row__act" onClick={() => updateOpenPrefs(() => showHiddenOpenExercises(), "Hidden open exercises show again.")}>SHOW HIDDEN</button>
            </p>
          )}
          {openSource && <p className="meta">Open set from free-exercise-db ({openSource.licence}), pinned at {openSource.commit.slice(0, 8)}.</p>}
        </div>

        <div className="intent-create">
          <FieldDisclosure summary="ADD EXERCISE" open={addOpen} onToggle={setAddOpen}>
            <p className="meta" style={{ marginBottom: 8 }}>A FULLY CUSTOM EXERCISE</p>
            <input
              type="text"
              className="input"
              style={{ marginBottom: 8 }}
              aria-label="Exercise name"
              placeholder="Exercise name"
              value={customName}
              disabled={busy}
              onChange={(e) => setCustomName(e.target.value)}
            />
            <label htmlFor="exercise-muscle-group" className="meta" style={{ display: "block", marginBottom: 4 }}>Muscle group</label>
            <select
              id="exercise-muscle-group"
              className="input"
              style={{ marginBottom: 8 }}
              value={customMuscleGroup}
              disabled={busy}
              onChange={(e) => setCustomMuscleGroup(e.target.value as MuscleGroup)}
            >
              {MUSCLE_GROUPS.map((mg) => (
                <option key={mg} value={mg}>{mg}</option>
              ))}
            </select>
            <input
              type="text"
              className="input"
              style={{ marginBottom: 8 }}
              aria-label="Equipment"
              placeholder="Equipment (e.g. Barbell, Bodyweight)"
              value={customEquipment}
              disabled={busy}
              onChange={(e) => setCustomEquipment(e.target.value)}
            />
            <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
              <input
                type="number"
                inputMode="numeric"
                className="input"
                style={{ flex: 1 }}
                aria-label="Rep range low"
                placeholder="Reps low"
                value={customRepLow}
                disabled={busy}
                onChange={(e) => setCustomRepLow(e.target.value)}
              />
              <input
                type="number"
                inputMode="numeric"
                className="input"
                style={{ flex: 1 }}
                aria-label="Rep range high"
                placeholder="Reps high"
                value={customRepHigh}
                disabled={busy}
                onChange={(e) => setCustomRepHigh(e.target.value)}
              />
            </div>
            <label htmlFor="exercise-notes" className="meta" style={{ display: "block", marginBottom: 4 }}>Notes (optional)</label>
            <textarea
              id="exercise-notes"
              className="input"
              style={{ marginBottom: 12, minHeight: 50 }}
              placeholder="Setup, cues, anything worth remembering"
              value={customNotes}
              disabled={busy}
              onChange={(e) => setCustomNotes(e.target.value)}
            />
            <button
              className="btn-primary"
              disabled={busy || !customName.trim() || !customEquipment.trim()}
              onClick={() => void handleAddCustom()}
            >
              ADD EXERCISE
            </button>
          </FieldDisclosure>
        </div>
      </section>
      {error && <p className="meta meta--error">{error}</p>}
    </div>
  );
}
