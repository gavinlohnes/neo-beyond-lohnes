import { useState } from "react";
import { describeProgressionRule, getProgressionRule, setProgressionRule, STEP_MAX_LBS, STEP_MIN_LBS, type ProgressionRuleChoice } from "../../../application/progressionRule";
import type { ExercisePrescription } from "../../../domain/workout/types";

/**
 * GRAYSON-PROGRESSION-RULE-001 (Gavin, 2026-12-25: "All your picks"): the live exercise sheet's Progression row. His
 * step changes only what TRAIN suggests; the ± buttons keep the exercise's own step. Saved on a tap (a preference on
 * this phone, in backups); RESET TO DEFAULT shows UNDO. `onChange` lets TRAIN re-read this lift's suggestion.
 */
export function ProgressionRuleRow({ exercise, onChange }: { exercise: ExercisePrescription; onChange: () => void }) {
  const [choice, setChoice] = useState<ProgressionRuleChoice | null>(() => getProgressionRule(exercise.exerciseId));
  const [open, setOpen] = useState(false);
  const [other, setOther] = useState("");
  const [otherOpen, setOtherOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<ProgressionRuleChoice | null>(null);
  const defaultStep = exercise.incrementLbs;

  function save(next: ProgressionRuleChoice | null) {
    try {
      setProgressionRule(exercise.exerciseId, next);
      setChoice(getProgressionRule(exercise.exerciseId));
      setError(null);
      onChange();
    } catch (e) {
      setError(e instanceof Error ? e.message.replace(/^[A-Z_]+: /, "") : "That couldn't be saved.");
    }
  }
  const step = choice?.stepLbs;
  const twoInARow = choice?.sessionsAtTop === 2;
  const steps = [2.5, 5, 10].filter((n) => n !== defaultStep);

  return (
    <div className="train-progression-rule">
      <button type="button" className="btn-secondary train-progression-rule__open" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="tool-label">PROGRESSION</span>
        <span className="train-progression-rule__words">{describeProgressionRule(choice, defaultStep, exercise.repRangeLow, exercise.repRangeHigh)}</span>
      </button>
      {open && (
        <div className="train-progression-rule__panel">
          <p className="tool-label" id={`step-${exercise.exerciseId}`}>STEP UP BY</p>
          <div className="live-sheet__chips" role="group" aria-labelledby={`step-${exercise.exerciseId}`}>
            <button type="button" className={`chip ${step === undefined ? "chip--selected" : ""}`} aria-pressed={step === undefined}
              onClick={() => save({ ...(twoInARow ? { sessionsAtTop: 2 as const } : {}) })}>DEFAULT ({defaultStep} LB)</button>
            {steps.map((n) => (
              <button key={n} type="button" className={`chip ${step === n ? "chip--selected" : ""}`} aria-pressed={step === n}
                onClick={() => save({ stepLbs: n, ...(twoInARow ? { sessionsAtTop: 2 as const } : {}) })}>{n} LB</button>
            ))}
            <button type="button" className={`chip ${step !== undefined && !steps.includes(step) ? "chip--selected" : ""}`}
              aria-expanded={otherOpen} onClick={() => setOtherOpen((v) => !v)}>
              {step !== undefined && !steps.includes(step) ? `${step} LB` : "OTHER"}
            </button>
          </div>
          {otherOpen && (
            <div className="train-progression-rule__other">
              <input className="input" type="number" inputMode="decimal" min={STEP_MIN_LBS} max={STEP_MAX_LBS} step={0.5}
                aria-label="Your step, in pounds" placeholder={`${STEP_MIN_LBS} to ${STEP_MAX_LBS} lb`} value={other} onChange={(e) => setOther(e.target.value)} />
              <button type="button" className="btn-secondary" onClick={() => {
                // His own number equal to the default is the default.
                const n = Number(other);
                save({ ...(n !== defaultStep ? { stepLbs: n } : {}), ...(twoInARow ? { sessionsAtTop: 2 as const } : {}) });
                setOtherOpen(false);
              }}>SAVE STEP</button>
            </div>
          )}
          <p className="tool-label" id={`when-${exercise.exerciseId}`}>WHEN</p>
          {/* Two buttons, pressed or not, like STEP UP BY: tab and Enter work, with no radio arrow keys to promise. */}
          <div className="train-progression-rule__when" role="group" aria-labelledby={`when-${exercise.exerciseId}`}>
            {([[false, "After one session at the top"], [true, "After two sessions in a row at the top"]] as const).map(([two, label]) => (
              <button key={label} type="button" aria-pressed={twoInARow === two} className={`chip ${twoInARow === two ? "chip--selected" : ""}`}
                onClick={() => save({ ...(step !== undefined ? { stepLbs: step } : {}), ...(two ? { sessionsAtTop: 2 as const } : {}) })}>{label}</button>
            ))}
          </div>
          <p className="meta">Your step is used both ways, up and down, in what TRAIN suggests. The − and + buttons keep the exercise's own step.</p>
          {error && <p className="meta" role="alert">{error}</p>}
          {choice && <button type="button" className="btn-secondary" onClick={() => { setUndo(choice); save(null); }}>RESET TO DEFAULT</button>}
          {undo && !choice && (
            <p className="meta" role="status">Back to the default rule.{" "}
              <button type="button" className="btn-secondary" onClick={() => { save(undo); setUndo(null); }}>UNDO</button>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
