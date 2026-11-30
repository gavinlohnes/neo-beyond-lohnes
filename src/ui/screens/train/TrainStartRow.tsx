import { useEffect, useRef, useState } from "react";
import { getProgrammeView } from "../../../application/trainingProgrammeQueries";
import { getHomeTwinView } from "../../../application/homeTwin";
import { getStretchSuggestion, type StretchSuggestion } from "../../../application/stretchRoutines";
import { startStretchSession } from "../../../application/stretchSession";
import { stretchRoutineSeconds } from "../../../domain/workout/stretchLibrary";
import type { WorkoutSession } from "../../../domain/common/types";
import { sendStretchStart } from "./StretchPlayer";

/**
 * GRAYSON-TRAIN-LAYOUT-001: "Or start:" under START, one row of small start buttons. Each starts in one tap through
 * the start it always used, with START above remaining larger:
 * - HOME: the picked routine's home twin (X4). A sequence member starts its linked HOME form with the same
 *   programme context HomeStartChoice sends. With no twin yet, HOME opens the HOME setup, one tap deeper.
 * - RUN: the next planned run (RunningPanel's own START RUN).
 * - STRETCH: the routine that fits the hour (the same start as the stretch panel); with none, the stretch routines.
 * - EMPTY: today's EMPTY WORKOUT.
 */
export function TrainStartRow({ pickedTemplateId, busy, startDisabled, refreshKey, run, onStartTemplate, onStartEmpty, onOpenHome, onOpenStretch, onStretchStarted }: {
  pickedTemplateId: string;
  busy: boolean;
  /** A workout is already running. */
  startDisabled: boolean;
  refreshKey: unknown;
  run: { canStart: boolean; onStart: () => void } | null;
  onStartTemplate: (templateId: string, programmeContext?: WorkoutSession["programmeContext"]) => void;
  onStartEmpty: () => void;
  onOpenHome: () => void;
  onOpenStretch: () => void;
  onStretchStarted: () => void | Promise<void>;
}) {
  const [home, setHome] = useState<{ pickedTemplateId: string; templateId: string | null; context?: WorkoutSession["programmeContext"] } | null>(null);
  const [stretch, setStretch] = useState<StretchSuggestion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const writing = useRef(false);

  useEffect(() => {
    let live = true;
    void Promise.all([getProgrammeView(), getHomeTwinView(pickedTemplateId)]).then(([view, twinView]) => {
      if (!live) return;
      const member = view.sequence?.members.find((item) => item.templateId === pickedTemplateId);
      const link = member?.home;
      if (view.sequence?.status === "READY" && view.revision.id && member && !member.issue && link && !link.issue) {
        setHome({ pickedTemplateId, templateId: link.templateId, context: {
          programmeRevisionId: view.revision.id, memberKey: member.key, parentTemplateId: member.templateId, form: "HOME",
        } });
      } else {
        const twin = twinView?.twin;
        setHome({ pickedTemplateId, templateId: twin && !twin.linked && !link ? twin.templateId : null });
      }
    }, () => { if (live) setHome({ pickedTemplateId, templateId: null }); });
    void getStretchSuggestion().then((v) => { if (live) setStretch(v); }, () => { if (live) setStretch(null); });
    return () => { live = false; };
  }, [pickedTemplateId, refreshKey]);

  const disabled = busy || working || startDisabled;

  const pickedHome = home?.pickedTemplateId === pickedTemplateId ? home : null;

  function startHome() {
    if (!pickedHome || disabled) return;
    if (pickedHome.templateId) {
      onStartTemplate(pickedHome.templateId, pickedHome.context);
      return;
    }
    onOpenHome();
  }

  async function startStretch() {
    if (!stretch) { onOpenStretch(); return; }
    if (writing.current || disabled) return;
    writing.current = true; setWorking(true); setError(null);
    try {
      const session = await startStretchSession(stretch.routine);
      await sendStretchStart(session.id);
      await onStretchStarted();
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : "The routine didn't start. Try again.");
    } finally { writing.current = false; setWorking(false); }
  }

  return (
    <div className="train-start-row" role="group" aria-label="Or start">
      <p className="train-start-row__label" aria-hidden="true">Or start:</p>
      <div className="train-start-row__acts">
        <button type="button" className="btn-primary train-launch" disabled={disabled || pickedHome === null}
          aria-label={pickedHome?.templateId ? "Start at home" : "Set up a home workout"} onClick={startHome}>HOME</button>
        {run && <button type="button" className="btn-primary train-launch" disabled={disabled || !run.canStart} aria-label="Start the next run" onClick={run.onStart}>RUN</button>}
        <button type="button" className="btn-primary train-launch" disabled={stretch ? disabled : busy}
          aria-label={stretch ? `Stretch: start ${stretch.routine.name}` : "Stretch routines"} onClick={() => void startStretch()}>STRETCH</button>
        <button type="button" className="btn-primary train-launch" disabled={disabled} aria-label="Start an empty workout" onClick={onStartEmpty}>EMPTY</button>
      </div>
      {stretch && <p className="meta train-start-row__why">{stretch.why} {stretch.routine.name} fits now · {Math.round(stretchRoutineSeconds(stretch.routine) / 60)} min.</p>}
      {error && <p className="meta meta--error" role="alert">{error}</p>}
    </div>
  );
}
