import { useEffect, useState } from "react";
import { getWorkoutNotesBetween, type DatedWorkoutNote } from "../../../application/workoutNoteQueries";
import { getCustomTemplates } from "../../../application/customTemplateQueries";
import { getExerciseNames } from "../../../application/exerciseLibraryQueries";
import type { CustomWorkoutTemplate } from "../../../domain/workout/customTemplate";
import type { WorkoutTemplateId } from "../../../domain/workout/types";
import { trainTemplateLabel } from "./trainCopy";

/**
 * GRAYSON-WORKOUT-NOTES-001 (L14): L8's block review lists his notes from the block's workouts, collapsed, only when he
 * opens it. Never a finding, never counted; nothing shows when the block has no notes. Read only (History edits them).
 */
export function WorkoutNotesFold({ from, through }: { from: string; through: string }) {
  const [state, setState] = useState<{ notes: DatedWorkoutNote[]; customs: CustomWorkoutTemplate[]; names: Record<string, string> } | null>(null);
  useEffect(() => {
    let live = true;
    void Promise.all([getWorkoutNotesBetween(from, through), getCustomTemplates({ includeArchived: true }), getExerciseNames()])
      .then(([notes, customs, names]) => { if (live) setState({ notes, customs, names }); }, () => { if (live) setState(null); });
    return () => { live = false; };
  }, [from, through]);
  if (!state?.notes.length) return null;
  const day = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  return <details className="block-review__moved" data-workout-notes-fold>
    <summary>Your notes this block</summary>
    <ul>{state.notes.map((n) => <li key={n.eventId} className="card-body">
      {day(n.date)} · {n.templateId ? `Workout ${trainTemplateLabel(n.templateId as WorkoutTemplateId, state.customs)}` : "Workout"}
      {n.exerciseId ? ` · ${state.names[n.exerciseId] ?? "an exercise"}` : ""}: {n.text}
    </li>)}</ul>
  </details>;
}
