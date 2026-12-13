import { getCustomExercises } from "./exerciseLibraryQueries";
import { getCustomTemplates, getRoutineEditEntries } from "./customTemplateQueries";
import { getTrainingProgramme } from "./trainingProgramme";
import { EXERCISE_LIBRARY } from "../domain/workout/exerciseLibrary";
import { TEMPLATE_TO_LIBRARY_ID } from "../domain/workout/exerciseHowTo";
import { describeOpenExercise, OPEN_ID_PREFIX, OPEN_REP_HIGH, OPEN_REP_LOW } from "../domain/workout/openLibrary";
import { deriveIncrementLbs, WORKOUT_TEMPLATE_ORDER, type ExercisePrescription } from "../domain/workout/types";
import { builtInRoutineAt, originalBuiltInExercises, routineEditState, sameRoutine, type RoutineEditEntry } from "../domain/workout/routineEdit";

/** GRAYSON-ROUTINE-EDIT-001: every routine the editor can open, A, B and C first. Reads only. */
export interface RoutineView {
  templateId: string;
  /** "Workout A", or his routine's own name. */
  label: string;
  builtIn: boolean;
  /** His own routine's name (A, B and C have none). */
  name?: string;
  exercises: ExercisePrescription[];
  /** A, B or C differs from the original; his own differs from as first saved. */
  edited: boolean;
  /** The newest change (the one UNDO takes back), if any. */
  latestEditEventId: string | null;
  /** A member (or SHORT / HOME link) of the active A → B → C sequence. */
  inProgramme: boolean;
}

function viewOf(templateId: string, entries: readonly RoutineEditEntry[], custom?: { name: string; exercises: ExercisePrescription[] }, inProgramme = false): RoutineView {
  const { latest, firstSaved } = routineEditState(templateId, entries);
  if (!custom) {
    const exercises = builtInRoutineAt(templateId, entries).exercises;
    return { templateId, label: `Workout ${templateId}`, builtIn: true, exercises, inProgramme,
      edited: JSON.stringify(exercises) !== JSON.stringify(originalBuiltInExercises(templateId)), latestEditEventId: latest?.eventId ?? null };
  }
  return { templateId, label: custom.name, name: custom.name, builtIn: false, exercises: custom.exercises, inProgramme,
    edited: firstSaved !== null && !sameRoutine(firstSaved, custom), latestEditEventId: latest?.eventId ?? null };
}

export async function getRoutineViews(): Promise<RoutineView[]> {
  const [entries, custom, programme] = await Promise.all([getRoutineEditEntries(), getCustomTemplates(), getTrainingProgramme().catch(() => ({ programme: null }))]);
  const linked = new Set(programme.programme?.mode === "SEQUENCE"
    ? programme.programme.members.flatMap((m) => [m.templateId, m.home?.templateId, m.short?.templateId].filter((id): id is string => !!id)) : []);
  return [
    ...WORKOUT_TEMPLATE_ORDER.map((id) => viewOf(id, entries)),
    ...custom.map((t) => viewOf(t.id, entries, { name: t.name, exercises: t.exercises }, linked.has(t.id))),
  ];
}

/** GRAYSON-TRAIN-HOME-001: his archived routines (newest created first), for "Archived" in TRAIN's routines list. */
export async function getArchivedRoutines(): Promise<{ templateId: string; name: string }[]> {
  return (await getCustomTemplates({ includeArchived: true })).filter((t) => t.archivedAt).map((t) => ({ templateId: t.id, name: t.name }));
}

export async function getRoutineView(templateId: string): Promise<RoutineView | null> {
  return (await getRoutineViews()).find((view) => view.templateId === templateId) ?? null;
}

/** One thing ADD EXERCISE or SWAP can put in a routine. */
export interface RoutineExerciseChoice {
  exerciseId: string;
  name: string;
  detail: string;
  repRangeLow: number;
  repRangeHigh: number;
  incrementLbs: number;
  mine: boolean;
  /** GRAYSON-OPEN-LIBRARY-001: from the open exercise set; listed only when he searches. */
  open?: boolean;
  /** GRAYSON-SET-TYPES-001: a timed exercise brings its target with it. */
  measure?: "TIME";
  targetSec?: number;
  /** Its equipment is Bodyweight, so a new set of it starts at 0 lb (0 means bodyweight), not blank. */
  bodyweight?: true;
}

const BODYWEIGHT = "Bodyweight";
const bodyweightOf = (equipment: string | undefined): { bodyweight?: true } => (equipment === BODYWEIGHT ? { bodyweight: true } : {});
const LIBRARY_EQUIPMENT = new Map(EXERCISE_LIBRARY.map((ex) => [ex.id, ex.equipment] as const));
/** A library id, or a built-in template id (A, B, C and HOME's home-glute-bridge, home-plank) through its library twin. */
const equipmentOf = (exerciseId: string): string | undefined =>
  LIBRARY_EQUIPMENT.get(exerciseId) ?? LIBRARY_EQUIPMENT.get(TEMPLATE_TO_LIBRARY_ID[exerciseId] ?? "");

/**
 * The ids whose equipment is Bodyweight: the bundled library's (and the built-in template ids that are its twins), his
 * own (archived too, since a routine may still hold one), and any open-set ids in `among`, read from the open set.
 */
export async function getBodyweightExerciseIds(among: Iterable<string> = []): Promise<Set<string>> {
  const ids = new Set(EXERCISE_LIBRARY.filter((ex) => ex.equipment === BODYWEIGHT).map((ex) => ex.id));
  for (const [templateId, libraryId] of Object.entries(TEMPLATE_TO_LIBRARY_ID)) if (ids.has(libraryId)) ids.add(templateId);
  for (const ex of await getCustomExercises({ includeArchived: true })) if (ex.equipment === BODYWEIGHT) ids.add(ex.id);
  const open = [...among].filter((id) => id.startsWith(OPEN_ID_PREFIX));
  if (open.length) {
    try {
      const { getOpenExercise } = await import("./openLibrary");
      for (const id of open) if ((await getOpenExercise(id))?.equipment === BODYWEIGHT) ids.add(id);
    } catch { /* The open set couldn't load (offline before its first load): those weights start blank, as before. */ }
  }
  return ids;
}

const timedOf = (ex: { measure?: string | undefined; targetSec?: number | undefined }): { measure?: "TIME"; targetSec?: number } =>
  ex.measure === "TIME" ? { measure: "TIME", targetSec: ex.targetSec ?? 30 } : {};

/**
 * His own exercises first, then A, B and C's own movements (their ids, so a lift swapped out and back keeps its
 * history), then the bundled library. A library entry he already saved, or one with the same name as an entry above,
 * isn't listed twice.
 */
export async function getRoutineExerciseChoices(options: { open?: boolean } = {}): Promise<RoutineExerciseChoice[]> {
  const mine = await getCustomExercises();
  const seeded = new Set(mine.flatMap((ex) => (ex.libraryExerciseId ? [ex.libraryExerciseId] : [])));
  const choices: RoutineExerciseChoice[] = mine.map((ex) => ({ exerciseId: ex.id, name: ex.name, detail: `${ex.muscleGroup} · ${ex.equipment} · yours`,
    repRangeLow: ex.repRangeLow, repRangeHigh: ex.repRangeHigh, incrementLbs: deriveIncrementLbs(ex.equipment, ex.muscleGroup), mine: true, ...timedOf(ex), ...bodyweightOf(ex.equipment) }));
  const named = new Set(choices.map((c) => c.name.trim().toLowerCase()));
  const seen = new Set<string>();
  for (const id of WORKOUT_TEMPLATE_ORDER) {
    for (const ex of originalBuiltInExercises(id) ?? []) {
      if (seen.has(ex.exerciseId) || named.has(ex.name.toLowerCase())) continue;
      seen.add(ex.exerciseId);
      choices.push({ exerciseId: ex.exerciseId, name: ex.name, detail: `In Workout ${id}`, repRangeLow: ex.repRangeLow, repRangeHigh: ex.repRangeHigh, incrementLbs: ex.incrementLbs, mine: false, ...timedOf(ex), ...bodyweightOf(equipmentOf(ex.exerciseId)) });
    }
  }
  for (const c of choices) named.add(c.name.trim().toLowerCase());
  for (const ex of EXERCISE_LIBRARY) {
    if (seeded.has(ex.id) || named.has(ex.name.toLowerCase())) continue;
    choices.push({ exerciseId: ex.id, name: ex.name, detail: `${ex.muscleGroup} · ${ex.equipment}`, repRangeLow: ex.repRangeLow,
      repRangeHigh: ex.repRangeHigh, incrementLbs: deriveIncrementLbs(ex.equipment, ex.muscleGroup), mine: false, ...timedOf(ex), ...bodyweightOf(ex.equipment) });
  }
  // GRAYSON-OPEN-LIBRARY-001: the open set last, when the picker asks (it loads the bundled file). His names win.
  if (options.open) {
    try {
      for (const c of choices) named.add(c.name.trim().toLowerCase());
      const { getVisibleOpenExercises } = await import("./openLibrary");
      const open = (await getVisibleOpenExercises()).filter((ex) => !named.has(ex.name.trim().toLowerCase()));
      for (const ex of open) {
        choices.push({ exerciseId: ex.id, name: ex.name, detail: `${describeOpenExercise(ex)} · open set`, repRangeLow: OPEN_REP_LOW, repRangeHigh: OPEN_REP_HIGH,
          incrementLbs: deriveIncrementLbs(ex.equipment, ex.muscleGroup), mine: false, open: true, ...bodyweightOf(ex.equipment) });
      }
    } catch { /* The open set couldn't load (offline before its first load): his own and the library still list. */ }
  }
  return choices;
}

/** GRAYSON-OPEN-LIBRARY-001: at most this many open matches at once; typing more narrows them. */
export const OPEN_CHOICES_SHOWN = 40;

/**
 * Case-insensitive on name and detail; an empty query lists everything but the open set, which only shows when he
 * searches (his own first, then at most OPEN_CHOICES_SHOWN open matches).
 */
export function filterRoutineExerciseChoices(choices: readonly RoutineExerciseChoice[], query: string): RoutineExerciseChoice[] {
  const q = query.trim().toLowerCase();
  if (!q) return choices.filter((c) => !c.open);
  const found = choices.filter((c) => c.name.toLowerCase().includes(q) || c.detail.toLowerCase().includes(q));
  return [...found.filter((c) => !c.open), ...found.filter((c) => c.open).slice(0, OPEN_CHOICES_SHOWN)];
}

/** How many open matches a search has in all (to say "showing 40 of 120"). */
export function countOpenMatches(choices: readonly RoutineExerciseChoice[], query: string): number {
  const q = query.trim().toLowerCase();
  return q ? choices.filter((c) => c.open && (c.name.toLowerCase().includes(q) || c.detail.toLowerCase().includes(q))).length : 0;
}
