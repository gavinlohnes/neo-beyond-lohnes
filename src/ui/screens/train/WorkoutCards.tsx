import { useEffect, useId, useRef, useState } from "react";
import "./workoutCards.css";
import { getWorkoutCardsData, type WorkoutCardSource, type WorkoutCardsData } from "../../../application/workoutCardsQueries";
import { startStretchSession } from "../../../application/stretchSession";
import { stretchRoutineSeconds } from "../../../domain/workout/stretchLibrary";
import { estimateWorkoutMinutes } from "../../../domain/workout/workoutTime";
import type { ExercisePrescription } from "../../../domain/workout/types";
import type { WorkoutSession } from "../../../domain/common/types";
import {
  WORKOUT_CARD_GROUPS, WORKOUT_TIME_CHIPS, cardsThatFit, describeCardMinutes, describeLastDone, describeWorkedGroups,
  nothingFitsLine, wholeMinutes, type WorkoutCardKind, type WorkoutTimeChip,
} from "../../../domain/workout/workoutCards";
import { TrainBack } from "./TrainList";
import { sendStretchStart } from "./StretchPlayer";
import { describeRunningPosition } from "./trainCopy";

/** What TRAIN's START would run now, with START's own minutes (its variant, light week and rough-week leave-outs). */
export interface SuggestedWorkout { templateId: string; minutes: number | null; onStart: () => void }

interface ShownCard {
  source: WorkoutCardSource;
  name: string;
  minutes: number | null;
  works: string;
  last: { text: string; today: boolean };
  suggested: boolean;
}

const GROUP_LABEL: Record<WorkoutCardKind, string> = { GYM: "GYM", HOME: "HOME", STRETCH: "STRETCH", RUN: "RUN" };

/**
 * GRAYSON-WORKOUT-CARDS-001: every workout he has as a card (GYM, HOME, STRETCH, RUN) with about how long it takes,
 * what it works and when he last did it, and "I have" chips that show only what fits. Read-only: START on a card goes
 * through the start that workout already uses. The chip is a view choice, back to Any each time this opens.
 */
export function WorkoutCards({ refreshKey, busy, workoutRunning, suggested, lightWeek, restSecondsFor, run, onClose,
  onStartTemplate, onOpenHome, onStretchStarted }: {
  refreshKey: unknown;
  busy: boolean;
  /** A workout is running: the cards show, and START is off. */
  workoutRunning: boolean;
  suggested: SuggestedWorkout | null;
  /** The light week's fewer sets on a light-week day; unchanged otherwise. */
  lightWeek: (exercises: readonly ExercisePrescription[]) => ExercisePrescription[];
  restSecondsFor: (exerciseId: string) => number;
  /** The running plan's own START RUN, while one can start. */
  run: { canStart: boolean; onStart: () => void } | null;
  onClose: () => void;
  onStartTemplate: (templateId: string, programmeContext?: WorkoutSession["programmeContext"]) => void;
  onOpenHome: () => void;
  onStretchStarted: () => void | Promise<void>;
}) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const writing = useRef(false);
  const [data, setData] = useState<WorkoutCardsData | null>(null);
  const [readError, setReadError] = useState(false);
  const [chip, setChip] = useState<WorkoutTimeChip>(null);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => {
    let live = true;
    void getWorkoutCardsData().then((next) => { if (live) { setData(next); setReadError(false); } },
      () => { if (live) setReadError(true); });
    return () => { live = false; };
  }, [refreshKey]);

  const cards: ShownCard[] = (data?.cards ?? []).map((source) => {
    const isSuggested = source.kind === "GYM" && suggested !== null && source.templateId === suggested.templateId;
    const minutes = isSuggested ? suggested!.minutes
      : source.stretch ? wholeMinutes(stretchRoutineSeconds(source.stretch))
        : source.runSeconds !== undefined ? wholeMinutes(source.runSeconds)
          : estimateWorkoutMinutes(lightWeek(source.exercises ?? []), restSecondsFor);
    const works = source.kind === "STRETCH" ? "Stretch" : source.kind === "RUN" ? "Run"
      : describeWorkedGroups(source.exercises ?? [], data!.groupOf);
    const name = source.runPosition ? `Run · ${describeRunningPosition(source.runPosition)}` : source.name;
    return { source, name, minutes, works, last: describeLastDone(source.lastDate, data!.today), suggested: isSuggested };
  });
  const shown = cardsThatFit(cards, chip);
  const nothing = nothingFitsLine(cards, chip);
  const disabled = busy || working || workoutRunning;

  async function start(card: ShownCard) {
    if (disabled || writing.current) return;
    const { source } = card;
    if (card.suggested) { suggested!.onStart(); return; }
    if (source.kind === "RUN") { run?.onStart(); return; }
    if (source.kind === "HOME" && source.needsSetup) { onOpenHome(); return; }
    if (source.stretch) {
      writing.current = true; setWorking(true); setError(null);
      try {
        const session = await startStretchSession(source.stretch);
        await sendStretchStart(session.id);
        await onStretchStarted();
      } catch (cause) {
        setError(cause instanceof Error && cause.message ? cause.message : "The routine didn't start. Try again.");
      } finally { writing.current = false; setWorking(false); }
      return;
    }
    if (source.templateId) onStartTemplate(source.templateId, source.programmeContext);
  }

  return (
    <section className="workout-cards" aria-labelledby={`${id}-title`} data-workout-cards>
      <TrainBack onBack={onClose} />
      <h3 id={`${id}-title`} ref={heading} tabIndex={-1} className="workout-cards__title">Workouts</h3>
      <div className="workout-cards__chips" role="group" aria-label="I have">
        <span className="workout-cards__chips-label" aria-hidden="true">I have</span>
        {[null, ...WORKOUT_TIME_CHIPS].map((value) => (
          <button key={value ?? "any"} type="button" className={`chip ${chip === value ? "chip--selected" : ""}`}
            aria-pressed={chip === value} aria-label={value === null ? "Any time" : `${value} minutes`}
            onClick={() => setChip(value as WorkoutTimeChip)}>{value === null ? "Any" : `${value}`}</button>
        ))}
      </div>
      {workoutRunning && <p className="meta workout-cards__note">A workout is running.</p>}
      {readError && <p className="meta meta--error" role="alert">Your workouts couldn't be read. Nothing changed.</p>}
      {!data && !readError && <p className="meta" role="status">Reading your workouts…</p>}
      <p className="meta workout-cards__note" role="status">{nothing ?? ""}</p>
      {error && <p className="meta meta--error" role="alert">{error}</p>}
      {WORKOUT_CARD_GROUPS.map((group) => {
        const inGroup = shown.filter((card) => card.source.kind === group);
        if (!inGroup.length) return null;
        return (
          <div key={group} className="workout-cards__group">
            <h4 className="workout-cards__label">{GROUP_LABEL[group]}</h4>
            <ul className="workout-cards__list">
              {inGroup.map((card) => (
                <li key={card.source.key} className="workout-card" data-workout-card={card.source.key}>
                  <div className="workout-card__text">
                    <p className="workout-card__name">
                      <span>{card.name}</span>
                      {card.suggested && <span className="workout-card__tag">Suggested</span>}
                    </p>
                    <p className="workout-card__line">{describeCardMinutes(card.minutes)}</p>
                    <p className="workout-card__line">{card.works}</p>
                    <p className={`workout-card__line${card.last.today ? " workout-card__line--done" : ""}`}>{card.last.text}</p>
                  </div>
                  <button type="button" className="btn-primary workout-card__start"
                    disabled={disabled || (card.source.kind === "RUN" && !run?.canStart)}
                    aria-label={`Start ${card.name}`} onClick={() => void start(card)}>START</button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
