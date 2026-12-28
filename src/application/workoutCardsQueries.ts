import { db } from "../persistence/db";
import { formatLocalDate } from "../engine/scheduledContext";
import type { WorkoutSession } from "../domain/common/types";
import type { MuscleGroup } from "../domain/workout/exerciseLibrary";
import type { CardioPlan } from "../domain/workout/cardioSessions";
import type { StretchRoutine } from "../domain/workout/stretchLibrary";
import { isWorkingSet, type ExercisePrescription } from "../domain/workout/types";
import type { WorkoutCardKind } from "../domain/workout/workoutCards";
import { isOpenExerciseId } from "../domain/workout/openLibrary";
import { livedDayStartOf } from "./reflect";
import { getEffectiveWorkoutSessions } from "./effectiveSessions";
import { getPerformedSets } from "./trainQueries";
import { getRoutineViews, type RoutineView } from "./routineEditQueries";
import { getCustomTemplates } from "./customTemplateQueries";
import { getCustomExercises } from "./exerciseLibraryQueries";
import { groupForExercise } from "./exerciseByMuscle";
import { getProgrammeView } from "./trainingProgrammeQueries";
import { getStretchRoutines } from "./stretchRoutines";
import { getRunningHome } from "./runningQueries";
import { twinName } from "./homeTwin";

/**
 * GRAYSON-WORKOUT-CARDS-001: every workout TRAIN already has, read once for the Workouts screen. Read-only: each card
 * starts through the start that workout already uses (TRAIN wires those), and nothing here writes.
 */
export interface WorkoutCardSource {
  /** Unique on the screen: "gym:<templateId>", "home:<templateId>", "stretch:<routineId>", "run" or "cardio:<id>". */
  key: string;
  kind: WorkoutCardKind;
  name: string;
  /** GYM and HOME: the routine the card starts, and its exercises as saved (the STANDARD form). */
  templateId?: string;
  exercises?: ExercisePrescription[];
  /** HOME: a sequence member's linked HOME form starts with the context HOME in "Or start:" sends. */
  programmeContext?: WorkoutSession["programmeContext"];
  /** HOME: a linked twin that can't start right now (A → B → C needs a look); START opens Home workouts instead. */
  needsSetup?: boolean;
  /** STRETCH: the routine. */
  stretch?: StretchRoutine;
  /** RUN: the next run's length and place in his plan. */
  runSeconds?: number;
  runPosition?: { week: number; run: number };
  /** CARDIO: the session as it stands, and whether it's his own version. */
  cardio?: CardioPlan;
  cardioEdited?: boolean;
  /** His lived day (YYYY-MM-DD) he last finished it, or null. */
  lastDate: string | null;
}

export interface WorkoutCardsData {
  cards: WorkoutCardSource[];
  /** Today's lived day (YYYY-MM-DD). */
  today: string;
  /** Each exercise's muscle group (his own and the open library's included), or null. */
  groupOf: (exerciseId: string) => MuscleGroup | null;
}

const isHomeOnly = (exercises: readonly ExercisePrescription[]) => exercises.length > 0 && exercises.every((e) => e.exerciseId.startsWith("home-"));
const routineName = (r: RoutineView) => r.name ?? r.label;
const finished = (s: { status: string }) => s.status === "COMPLETED" || s.status === "PARTIAL";

export async function getWorkoutCardsData(now: Date = new Date()): Promise<WorkoutCardsData> {
  const [routines, view, custom, customExercises, stretchList, running, sessions, days] = await Promise.all([
    getRoutineViews(), getProgrammeView(now), getCustomTemplates(), getCustomExercises(), getStretchRoutines(),
    getRunningHome(now).catch(() => null), getEffectiveWorkoutSessions(), db.beyondDays.toArray(),
  ]);

  // ---- When he last did each one, by his lived day ------------------------------------------------------------
  const dayById = new Map(days.map((d) => [d.id, d]));
  const activeDay = [...days].filter((d) => d.status === "ACTIVE").sort((a, b) => a.startedAt.localeCompare(b.startedAt)).at(-1);
  const today = formatLocalDate(activeDay ? new Date(activeDay.startedAt) : livedDayStartOf(now));
  const dateOf = (s: WorkoutSession) => formatLocalDate(new Date(dayById.get(s.beyondDayId)?.startedAt ?? s.startedAt));
  const newestFirst = sessions.filter(finished).sort((a, b) => (b.endedAt ?? b.startedAt).localeCompare(a.endedAt ?? a.startedAt));
  const lastByTemplate = new Map<string, string>();
  const lastByStretch = new Map<string, string>();
  const unknown = new Set<string>();
  for (const s of newestFirst) {
    if (s.sessionType === "RECOVERY") {
      if (s.stretchRoutine && !lastByStretch.has(s.stretchRoutine.id)) lastByStretch.set(s.stretchRoutine.id, dateOf(s));
      continue;
    }
    if (!s.templateId || lastByTemplate.has(s.templateId) || unknown.has(s.id)) continue;
    // REAL-DATA-001: a workout finished with no working set isn't training (LAST's own rule).
    if ((await getPerformedSets(s.id)).some((set) => isWorkingSet(set))) lastByTemplate.set(s.templateId, dateOf(s));
    else unknown.add(s.id);
  }
  const lastRun = running?.history.filter(finished).map((r) => r.dayDate).sort().at(-1) ?? null;

  // ---- GYM and HOME ------------------------------------------------------------------------------------------
  const programme = view.revision.programme?.mode === "SEQUENCE" ? view.revision.programme : null;
  const linkedHomeIds = new Set(programme?.members.map((m) => m.home?.templateId).filter((id): id is string => !!id) ?? []);
  const isTwin = (templateId: string) => {
    if (linkedHomeIds.has(templateId)) return true;
    const t = custom.find((c) => c.id === templateId);
    return Boolean(t?.homeTwinSourceTemplateId);
  };
  const gym = routines.filter((r) => r.builtIn || (!isTwin(r.templateId) && !isHomeOnly(r.exercises)));
  const homeCards: WorkoutCardSource[] = [];
  const shown = new Set<string>();
  for (const r of gym) {
    const member = programme?.members.find((m) => m.templateId === r.templateId);
    const memberView = view.sequence?.members.find((m) => m.templateId === r.templateId);
    let twin: { id: string; name: string; exercises: ExercisePrescription[] } | undefined;
    let context: WorkoutSession["programmeContext"] | undefined;
    let needsSetup = false;
    if (member?.home) {
      twin = custom.find((c) => c.id === member.home!.templateId);
      const link = memberView?.home;
      if (view.sequence?.status === "READY" && view.revision.id && memberView && !memberView.issue && link && !link.issue) {
        context = { programmeRevisionId: view.revision.id, memberKey: memberView.key, parentTemplateId: memberView.templateId, form: "HOME" };
      } else needsSetup = true;
    } else {
      twin = custom.find((c) => c.homeTwinSourceTemplateId === r.templateId)
        // Twins saved before stable provenance (#752): "<name> · HOME", bodyweight only, as getHomeTwinView finds them.
        ?? custom.find((c) => !c.homeTwinSourceTemplateId && c.name === twinName(routineName(r)) && isHomeOnly(c.exercises));
    }
    if (!twin || shown.has(twin.id)) continue;
    shown.add(twin.id);
    homeCards.push({ key: `home:${twin.id}`, kind: "HOME", name: twin.name, templateId: twin.id, exercises: twin.exercises,
      ...(context ? { programmeContext: context } : {}), ...(needsSetup ? { needsSetup } : {}), lastDate: lastByTemplate.get(twin.id) ?? null });
  }
  // A bodyweight routine of his own that isn't any routine's twin is still a home workout.
  for (const r of routines) {
    if (r.builtIn || shown.has(r.templateId) || isTwin(r.templateId) || !isHomeOnly(r.exercises)) continue;
    shown.add(r.templateId);
    homeCards.push({ key: `home:${r.templateId}`, kind: "HOME", name: routineName(r), templateId: r.templateId, exercises: r.exercises,
      lastDate: lastByTemplate.get(r.templateId) ?? null });
  }

  const cards: WorkoutCardSource[] = [
    ...gym.map((r): WorkoutCardSource => ({ key: `gym:${r.templateId}`, kind: "GYM", name: r.label, templateId: r.templateId,
      exercises: r.exercises, lastDate: lastByTemplate.get(r.templateId) ?? null })),
    ...homeCards,
    ...stretchList.routines.map((routine): WorkoutCardSource => ({ key: `stretch:${routine.id}`, kind: "STRETCH", name: routine.name,
      stretch: routine, lastDate: lastByStretch.get(routine.id) ?? null })),
    ...(running?.next && !running.done && !running.active
      ? [{ key: "run", kind: "RUN" as const, name: "Run", runSeconds: running.next.totalSeconds,
        runPosition: { week: running.next.position.week, run: running.next.position.run }, lastDate: lastRun }]
      : []),
    ...(running?.cardio.plans ?? []).map((plan): WorkoutCardSource => ({ key: `cardio:${plan.id}`, kind: "CARDIO", name: plan.name, cardio: plan,
      cardioEdited: running!.cardio.edited.includes(plan.id),
      lastDate: running!.cardio.history.filter((c) => c.cardioId === plan.id && finished(c)).map((c) => c.dayDate).sort().at(-1) ?? null })),
  ];

  // ---- What each exercise works ------------------------------------------------------------------------------
  const ids = cards.flatMap((c) => c.exercises?.map((e) => e.exerciseId) ?? []);
  // The open set loads only when a routine holds one of its exercises (it stays off the first screen).
  const open = ids.some(isOpenExerciseId)
    ? await import("./openLibrary").then(({ getOpenMuscleGroups }) => getOpenMuscleGroups(ids)).catch(() => new Map<string, MuscleGroup>())
    : new Map<string, MuscleGroup>();
  return { cards, today, groupOf: (exerciseId) => groupForExercise(exerciseId, customExercises, undefined, open) };
}
