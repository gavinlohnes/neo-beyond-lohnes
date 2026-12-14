import { useRef, useState } from "react";
import { saveNutritionTargets } from "../../../application/nutritionTargetCommands";
import type { CalorieProposal as Proposal } from "../../../application/targetProposal";
import type { WeeklySummary } from "../../../application/weeklyQueries";
import { fixLine, PACE_STEP, stallLine, type PlateauFix } from "../../../engine/plateau";
import { ShortDaysRow } from "../review/ShortDaysRow";
import { CalorieProposal, describeProposal, saveWeeklyCalorieTarget } from "./CalorieProposal";
import { StrengthGuardrailCard } from "./StrengthGuardrailCard";

/**
 * GRAYSON-PLATEAU-001 L6b, section 7: the Weekly check-in's THIS WEEK (it was "CALORIES FOR THIS WEEK"). With no
 * stall it says where the trend stands and the calorie proposal stays below as before; with a stall it shows only
 * the first fix that applies. Red only on ACCEPT. Nothing is stored about the choice, and nothing nags.
 */
export function ThisWeek({ summary, onChanged }: { summary: Pick<WeeklySummary, "plateau" | "calorieProposal" | "strengthGuardrail" | "logging">; onChanged: () => void }) {
  const { state, fix, settings } = summary.plateau;
  if (fix.kind === "GUARDRAIL" && summary.strengthGuardrail) return <StrengthGuardrailCard offer={summary.strengthGuardrail} />;
  if (fix.kind === "SET_PACE") return <PaceFix pace={fix.pacePercent} min={settings.minimumPacePercent} max={settings.maximumPacePercent} />;
  const line = stallLine(state, settings);
  if (fix.kind === "CALORIES" && summary.calorieProposal.kind === "PROPOSAL") {
    return <div data-plateau="CALORIES">
      {line && <p className="meta" style={{ margin: "0 0 4px" }}>{line}</p>}
      <p className="meta" style={{ margin: "0 0 8px" }}>{fixLine(fix)}</p>
      <CalorieFix proposal={summary.calorieProposal} />
    </div>;
  }
  if (fix.kind === "NONE" || fix.kind === "GUARDRAIL" || fix.kind === "CALORIES") {
    return <div data-plateau={state.kind}>
      {line && <p className="recommendation-title" style={{ marginBottom: 6 }}>{line}</p>}
      <CalorieProposal proposal={summary.calorieProposal} />
    </div>;
  }
  return <>
    {line && <p className="recommendation-title" style={{ marginBottom: 6 }}>{line}</p>}
    <AskFix fix={fix} shortDays={summary.logging.short} onChanged={onChanged} />
  </>;
}

type Ask = Extract<PlateauFix, { kind: "DATA" | "PROTEIN" | "RECOVERY" | "STEPS" | "SLEEP" }>;

/** Data, protein, recovery, steps and sleep: GOT IT and KEEP LAST WEEK, and neither writes anything. */
function AskFix({ fix, shortDays, onChanged }: { fix: Ask; shortDays: WeeklySummary["logging"]["short"]; onChanged: () => void }) {
  const [outcome, setOutcome] = useState<string | null>(null);
  const [showDays, setShowDays] = useState(false);
  return <div data-plateau={fix.kind} role="group" aria-label="This week's one fix">
    <p style={{ margin: "0 0 8px" }}>{fixLine(fix)}</p>
    {outcome ? <p className="meta" role="status" style={{ margin: 0 }}>{outcome}</p> : <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      <button type="button" className="btn-secondary" onClick={() => setOutcome("Got it. Nothing changed.")}>GOT IT</button>
      <button type="button" className="btn-secondary" onClick={() => setOutcome("Kept last week as it was. Nothing changed.")}>KEEP LAST WEEK</button>
      {fix.kind === "DATA" && fix.shortLogging && <button type="button" className="btn-secondary" aria-expanded={showDays} onClick={() => setShowDays(!showDays)}>
        {showDays ? "HIDE THE DAYS" : "SHOW THE DAYS"}</button>}
    </div>}
    {fix.kind === "DATA" && fix.shortLogging && showDays && (shortDays.length
      ? <ShortDaysRow days={shortDays} onChanged={onChanged} />
      : <p className="meta">No short logged days to mark here. Days with no food recorded do not count.</p>)}
  </div>;
}

function useSave() {
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  async function run<T>(fn: () => Promise<T>): Promise<T | null> {
    if (working.current) return null;
    working.current = true;
    setBusy(true);
    try { return await fn(); } finally { working.current = false; setBusy(false); }
  }
  return { busy, run };
}

const kcal = (n: number) => n.toLocaleString("en-US");

/** The calorie fix: ACCEPT (the one red action), KEEP LAST WEEK, or SET MY OWN, prefilled. Saves with UNDO. */
function CalorieFix({ proposal }: { proposal: Extract<Proposal, { kind: "PROPOSAL" }> }) {
  const { busy, run } = useSave();
  const [editing, setEditing] = useState(false);
  const [own, setOwn] = useState(String(proposal.kcal));
  const [outcome, setOutcome] = useState<{ text: string; undo?: () => Promise<boolean> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const save = (value: number) => void run(async () => {
    if (!Number.isFinite(value) || value < proposal.floorKcal) { setError(`Choose ${kcal(proposal.floorKcal)} kcal or more, your floor.`); return; }
    setError(null);
    try {
      const result = await saveWeeklyCalorieTarget(value);
      setOutcome({ text: `Saved. Your calorie target is now ${kcal(value)} kcal a day.`, undo: result.undo });
    } catch { setError("Couldn't save the target. Nothing changed."); }
  });
  const undo = (fn: () => Promise<boolean>) => void run(async () => {
    try { setOutcome({ text: (await fn()) ? "Undone. Your target is back as it was." : "The target was changed again since, so UNDO did nothing." }); }
    catch { setError("Couldn't undo. Your target is as saved."); }
  });
  return <div data-calorie-proposal="proposal">
    <p className="recommendation-title" style={{ marginBottom: 2 }}>About {kcal(proposal.kcal)} kcal a day</p>
    <p className="meta" style={{ margin: 0 }}>{describeProposal(proposal)}</p>
    {outcome ? <p className="meta" role="status" style={{ marginTop: 10 }}>{outcome.text}{" "}
      {outcome.undo && <button type="button" className="btn-secondary" disabled={busy} onClick={() => undo(outcome.undo!)}>UNDO</button>}</p>
      : <>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
          <button type="button" className="btn-primary" disabled={busy} onClick={() => save(proposal.kcal)}>ACCEPT</button>
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => setOutcome({ text: proposal.currentKcal !== undefined ? `Kept ${kcal(proposal.currentKcal)} kcal a day. Nothing changed.` : "Kept as it was. Nothing changed." })}>KEEP LAST WEEK</button>
          <button type="button" className="btn-secondary" disabled={busy} aria-expanded={editing} onClick={() => setEditing(!editing)}>SET MY OWN</button>
        </div>
        {editing && <form style={{ marginTop: 8 }} onSubmit={(event) => { event.preventDefault(); save(Number(own)); }}>
          <label className="field">Calories (kcal a day)<input className="input" type="number" required value={own} step="50" min={proposal.floorKcal} onChange={(event) => setOwn(event.target.value)} /></label>
          <button type="submit" className="btn-secondary" disabled={busy}>SAVE TARGET</button>
        </form>}
      </>}
    {error && <p className="meta" role="alert">{error}</p>}
  </div>;
}

/** Section 9: no pace saved, so the first fix is setting one. ACCEPT (red) or SET MY OWN within his pace bounds. */
function PaceFix({ pace, min, max }: { pace: number; min: number; max: number }) {
  const { busy, run } = useSave();
  const choices: number[] = [];
  for (let p = Math.ceil(min / PACE_STEP - 1e-9) * PACE_STEP; p <= Math.max(min, max) + 1e-9; p += PACE_STEP) choices.push(Number(p.toFixed(2)));
  if (!choices.includes(pace)) choices.push(pace), choices.sort((a, b) => a - b);
  const [editing, setEditing] = useState(false);
  const [own, setOwn] = useState(choices.includes(pace) ? pace : choices[0] ?? pace);
  const [outcome, setOutcome] = useState<{ text: string; undo?: () => Promise<boolean> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const save = (value: number) => void run(async () => {
    setError(null);
    try {
      const result = await saveNutritionTargets({ weightChangeTargetPercentPerWeek: value });
      setOutcome({ text: `Saved. Your pace is ${value}% of your body weight a week.`, undo: result.undo });
    } catch { setError("Couldn't save your pace. Nothing changed."); }
  });
  const undo = (fn: () => Promise<boolean>) => void run(async () => {
    try { setOutcome({ text: (await fn()) ? "Undone. No pace is set." : "Your pace changed again since, so UNDO did nothing." }); }
    catch { setError("Couldn't undo. Your pace is as saved."); }
  });
  return <div data-plateau="SET_PACE" role="group" aria-label="Set your pace">
    <p style={{ margin: "0 0 8px" }}>{fixLine({ kind: "SET_PACE", pacePercent: pace })}</p>
    {outcome ? <p className="meta" role="status" style={{ margin: 0 }}>{outcome.text}{" "}
      {outcome.undo && <button type="button" className="btn-secondary" disabled={busy} onClick={() => undo(outcome.undo!)}>UNDO</button>}</p>
      : <>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button type="button" className="btn-primary" disabled={busy} onClick={() => save(pace)}>ACCEPT</button>
          <button type="button" className="btn-secondary" disabled={busy} aria-expanded={editing} onClick={() => setEditing(!editing)}>SET MY OWN</button>
        </div>
        {editing && <form style={{ marginTop: 8 }} onSubmit={(event) => { event.preventDefault(); save(own); }}>
          <label className="field">Pace (% of body weight a week)
            <select className="input" value={own} onChange={(event) => setOwn(Number(event.target.value))}>
              {choices.map((choice) => <option key={choice} value={choice}>{choice}%</option>)}
            </select>
          </label>
          <button type="submit" className="btn-secondary" disabled={busy}>SAVE PACE</button>
        </form>}
      </>}
    {error && <p className="meta" role="alert">{error}</p>}
  </div>;
}
