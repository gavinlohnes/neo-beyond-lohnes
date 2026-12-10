import { useEffect, useId, useRef, useState } from "react";
import {
  canEditPreviousReview, decideBlockSuggestion, getBlockReview, saveReviewAnswers, undoReviewDecision,
  type BlockReviewView, type NextBlockOptions,
} from "../../../application/trainingBlock";
import { listBlockReviews, updateBlockReview, type SavedBlockReview } from "../../../application/blockReviewHistory";
import type { BlockReviewAnswers } from "../../../domain/workout/trainingBlock";
import type { BlockSuggestion } from "../../../engine/blockReview";
import { TRAINING_FOCUS_OPTIONS } from "../../../domain/workout/graysonPlanDraft";
import { describeError } from "../../errorMessage";
import { getPatternsBetween } from "../../../application/checkPatterns";
import { PatternLines } from "../../components/PatternLines";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function ReviewLines({ lines, closing }: Pick<BlockReviewView, "lines" | "closing">) {
  return <>
    <h4 className="section-label">What happened</h4>
    <ul className="block-review__lines">{lines.map((line) => <li key={line.kind}>{line.text}</li>)}</ul>
    {closing && <p className="card-body">{closing}</p>}
  </>;
}

function ReviewQuestion({ label, exercises, value, disabled, onAnswer }: {
  label: string;
  exercises: BlockReviewView["exercises"];
  value?: string[] | undefined;
  disabled: boolean;
  onAnswer: (ids: string[]) => void;
}) {
  const [picking, setPicking] = useState(false);
  return <fieldset className="block-cycle__set">
    <legend>{label}</legend>
    {value && <p className="meta">{value.length ? value.map((id) => exercises.find((row) => row.exerciseId === id)?.name ?? id).join(", ") : "None"}</p>}
    <div className="routine-list__acts">
      <button className="btn-secondary" type="button" disabled={disabled} onClick={() => { onAnswer([]); setPicking(false); }}>NONE</button>
      <button className="btn-secondary" type="button" disabled={disabled || exercises.length === 0} aria-expanded={picking} onClick={() => setPicking(!picking)}>PICK LIFTS</button>
    </div>
    {picking && exercises.map(({ exerciseId, name }) => <label key={exerciseId} className="routine-option">
      <input type="checkbox" disabled={disabled} checked={value?.includes(exerciseId) ?? false}
        onChange={(event) => onAnswer(event.target.checked ? [...(value ?? []), exerciseId] : value!.filter((id) => id !== exerciseId))} /> {name}
    </label>)}
  </fieldset>;
}

function SuggestionEdit({ suggestion, busy, onSave, onClose }: {
  suggestion: BlockSuggestion;
  busy: boolean;
  onSave: (suggestion: BlockSuggestion) => void;
  onClose: () => void;
}) {
  const s = suggestion;
  const moves = s.kind === "SWAP" ? s.moves ?? [s.to] : s.kind === "JOINT" || s.kind === "DISLIKE" ? s.moves : [];
  const [lighter, setLighter] = useState(false);
  const swap = moves.length > 0 && !lighter;
  const [value, setValue] = useState(swap ? moves[0]!.exerciseId : s.kind === "PACE" ? String(s.pace)
    : s.kind === "DROP" || s.kind === "JOINT" ? String(s.percent) : s.kind === "FEWER_DAYS" ? s.weekday : "1");
  const [drop, setDrop] = useState(s.kind === "JOINT" ? String(s.percent) : "");
  const numericValue = lighter ? drop : value;
  const number = Number(numericValue);
  const min = s.kind === "PACE" ? 0.5 : s.kind === "ADD_SET" ? 1 : 5;
  const max = s.kind === "PACE" ? 1 : s.kind === "ADD_SET" ? s.maxCount ?? 3 : 20;
  const field = s.kind === "PACE" ? "Pace (% per week)" : s.kind === "ADD_SET" ? "Sets to add" : "Lighter by (%)";
  const valid = swap || s.kind === "FEWER_DAYS" || (numericValue !== "" && number >= min && number <= max && (s.kind !== "ADD_SET" || Number.isInteger(number)));
  const edited = (): BlockSuggestion => {
    if (s.kind === "SWAP") {
      const to = moves.find((move) => move.exerciseId === value)!;
      return { ...s, to, text: s.text.replace(s.to.name, to.name) };
    }
    if (s.kind === "JOINT" || s.kind === "DISLIKE") {
      const to = lighter ? undefined : moves.find((move) => move.exerciseId === value);
      return to ? { ...s, moves: [to], text: `Swap ${s.liftName} for ${to.name}.` } : { ...s, lighter: true, percent: number, text: `Start ${s.liftName} ${number}% lighter next block.` };
    }
    if (s.kind === "PACE") return { ...s, pace: number, text: `Set your pace to ${number}% a week.` };
    if (s.kind === "FEWER_DAYS") return { ...s, weekday: value, text: `Make ${WEEKDAYS[number]} a rest day.` };
    if (s.kind === "ADD_SET") return { ...s, count: number, text: s.text.replace("Add one set", `Add ${number} ${number === 1 ? "set" : "sets"}`) };
    return { ...s, percent: number, text: s.text.replace(`${s.percent}%`, `${number}%`) };
  };
  return <div className="block-cycle__set">
    {s.kind === "JOINT" && moves.length > 0 && <label className="routine-field">Change
      <select className="input" value={lighter ? "lighter" : "swap"} disabled={busy} onChange={(event) => setLighter(event.target.value === "lighter")}>
        <option value="swap">Swap lift</option><option value="lighter">Start lighter</option>
      </select>
    </label>}
    {swap || s.kind === "FEWER_DAYS" ? <label className="routine-field">{swap ? "Replacement lift" : "Rest day"}
      <select className="input" value={value} disabled={busy} onChange={(event) => setValue(event.target.value)}>
        {swap ? moves.map((move) => <option key={move.exerciseId} value={move.exerciseId}>{move.name}</option>)
          : WEEKDAYS.map((day, index) => <option key={day} value={index}>{day}</option>)}
      </select>
    </label> : <label className="routine-field">{field}
      <input className="input" type="number" inputMode="decimal" value={numericValue} min={min} max={max} step={s.kind === "PACE" ? 0.01 : 1}
        disabled={busy} onChange={(event) => lighter ? setDrop(event.target.value) : setValue(event.target.value)} />
    </label>}
    <div className="routine-list__acts">
      <button className="btn-primary" type="button" disabled={busy || !valid} onClick={() => onSave(edited())}>SAVE</button>
      <button className="btn-secondary" type="button" disabled={busy} onClick={onClose}>CANCEL</button>
    </div>
  </div>;
}

function NextBlock({ block, busy, onNext }: { block: BlockReviewView["block"]; busy: boolean; onNext: (input: NextBlockOptions) => void }) {
  const [weeks, setWeeks] = useState(block.weeks);
  const [lightLastWeek, setLight] = useState(block.lightLastWeek);
  const [focus, setFocus] = useState(block.focus);
  const [weekLater, setWeekLater] = useState(false);
  return <fieldset className="block-cycle__set">
    <legend className="section-label">Next block</legend>
    <label className="routine-field">Length
      <select className="input" value={weeks} disabled={busy} onChange={(event) => setWeeks(Number(event.target.value))}>
        {[4, 5, 6].map((week) => <option key={week} value={week}>{week} weeks</option>)}
      </select>
    </label>
    <label className="routine-option"><input type="checkbox" checked={lightLastWeek} disabled={busy} onChange={(event) => setLight(event.target.checked)} /> Lighter last week</label>
    <fieldset className="block-cycle__set">
      <legend>Focus (up to 3)</legend>
      <div className="block-cycle__chips">{TRAINING_FOCUS_OPTIONS.map((area) => {
        const selected = focus.includes(area);
        return <button key={area} className={`chip ${selected ? "chip--selected" : ""}`} type="button" aria-pressed={selected}
          disabled={busy || (!selected && focus.length >= 3)} onClick={() => setFocus(selected ? focus.filter((value) => value !== area) : [...focus, area])}>{area}</button>;
      })}</div>
    </fieldset>
    <label className="routine-field">Start
      <select className="input" value={weekLater ? "later" : "next"} disabled={busy} onChange={(event) => setWeekLater(event.target.value === "later")}>
        <option value="next">Next Monday</option><option value="later">A week later</option>
      </select>
    </label>
    {weekLater && <p className="meta">A full week off cost strength in the one trial that tested it (Coleman 2024). A lighter week keeps the weights.</p>}
    <button className="btn-primary" type="button" disabled={busy} onClick={() => onNext({ weeks, lightLastWeek, focus, weekLater })}>START NEXT BLOCK</button>
  </fieldset>;
}

/**
 * L16i: a collapsed fold with Daily checks' "moved together" lines over the block's days. Read only when he opens
 * it; it changes nothing in the review's lines or suggestions.
 */
function MovedTogether({ from, through }: { from: string; through: string }) {
  const [open, setOpen] = useState(false);
  return <details className="block-review__patterns" onToggle={(e) => setOpen(e.currentTarget.open)}>
    <summary>What moved together this block</summary>
    {open && <PatternLines heading={false} load={() => getPatternsBetween(from, through, { withShot: true })} reload={`${from}:${through}`} />}
  </details>;
}

export function BlockReviewScreen({ onClose, onNext, blockStartDate, busy: outerBusy, error: outerError }: {
  onClose: () => void;
  onNext?: (review: BlockReviewView, options: NextBlockOptions) => void;
  blockStartDate?: string;
  busy: boolean;
  error?: string | null;
}) {
  const [review, setReview] = useState<BlockReviewView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const id = useId();
  useEffect(() => {
    let active = true;
    void getBlockReview(undefined, blockStartDate).then((value) => { if (active) setReview(value); })
      .catch((cause) => { if (active) setError(describeError(cause, "The review is unavailable.")); });
    return () => { active = false; };
  }, [blockStartDate]);
  const ready = review !== null;
  useEffect(() => { if (ready) headingRef.current?.focus(); }, [ready]);
  const run = async (action: () => Promise<SavedBlockReview>, refresh = false) => {
    setBusy(true);
    setError(null);
    try {
      const saved = await action();
      setReview((current) => current ? { ...current, saved } : null);
      setEditing(null);
      if (refresh) setReview(await getBlockReview(undefined, blockStartDate));
    } catch (cause) {
      setError(describeError(cause, "The review could not be updated."));
    } finally {
      setBusy(false);
    }
  };
  if (!review) return <section className="card"><p role={error ? "alert" : "status"}>{error ?? "Preparing your block review…"}</p>
    <button className="btn-secondary" type="button" onClick={onClose}>BACK</button></section>;
  const disabled = busy || outerBusy;
  const answers = review.saved?.payload.removed ? {} : review.saved?.payload.answers ?? {};
  const decisions = review.saved?.payload.decisions ?? [];
  const answer = (patch: BlockReviewAnswers) => void run(() => saveReviewAnswers(review, patch), true);
  const waiting = (review.settings.askJoint && !answers.joint) || (review.settings.askDislike && !answers.dislike);
  const keptIds = new Set(decisions.filter((decision) => decision.decision === "KEPT").map((decision) => decision.suggestionId));
  const savedIds = new Set(decisions.map((decision) => decision.suggestionId));
  const newRows = review.suggestions.filter((suggestion) => !savedIds.has(suggestion.id)).slice(0, Math.max(0, 3 - decisions.length));
  const rows = review.suggestions.filter((suggestion) => keptIds.has(suggestion.id) || newRows.includes(suggestion));
  return <section className="card block-cycle block-review" aria-labelledby={id} data-block-review>
    <h3 id={id} ref={headingRef} tabIndex={-1} className="card-title">Your block review</h3>
    {review.settings.askJoint && <ReviewQuestion label="Any lift bother a joint?" value={answers.joint} exercises={review.exercises} disabled={disabled} onAnswer={(joint) => answer({ joint })} />}
    {review.settings.askDislike && <ReviewQuestion label="Any lift you'd rather not do?" value={answers.dislike} exercises={review.exercises} disabled={disabled} onAnswer={(dislike) => answer({ dislike })} />}
    {waiting && <button className="btn-secondary" type="button" disabled={disabled} onClick={() => answer({
      ...(review.settings.askJoint && !answers.joint ? { joint: [] } : {}),
      ...(review.settings.askDislike && !answers.dislike ? { dislike: [] } : {}),
    })}>SKIP QUESTIONS</button>}
    {!waiting && <>
      <ReviewLines lines={review.lines} closing={review.closing} />
      <MovedTogether from={review.block.startDate} through={review.through} />
      {(rows.length > 0 || decisions.length > 0) && <h4 className="section-label">What I'd change</h4>}
      {rows.length > 0 && <ol className="block-review__suggestions" aria-label="Suggested changes">{rows.map((s) => {
        const kept = decisions.some((decision) => decision.suggestionId === s.id && decision.decision === "KEPT");
        return <li className="block-review__suggestion" key={s.id}>
          <p className="card-body">{s.text}</p><p className="meta">{s.why}</p>
          {kept && <p className="routine-saved" role="status">Kept as is.</p>}
          {editing === s.id ? <SuggestionEdit suggestion={s} busy={disabled} onClose={() => setEditing(null)}
            onSave={(edited) => void run(() => decideBlockSuggestion(review, edited, "EDITED"))} />
            : <div className="routine-list__acts">
              <button className="btn-primary" type="button" disabled={disabled} aria-label={`Accept: ${s.text}`} onClick={() => void run(() => decideBlockSuggestion(review, s, "ACCEPTED"))}>ACCEPT</button>
              <button className="btn-secondary" type="button" disabled={disabled} aria-label={`Edit: ${s.text}`} onClick={() => setEditing(s.id)}>EDIT</button>
              {!kept && <button className="btn-secondary" type="button" disabled={disabled} aria-label={`Keep as is: ${s.text}`} onClick={() => void run(() => decideBlockSuggestion(review, s, "KEPT"))}>KEEP AS IS</button>}
            </div>}
        </li>;
      })}</ol>}
      {decisions.filter((decision) => !rows.some((row) => row.id === decision.suggestionId)).map((decision) =>
        <div className="block-review__suggestion" key={decision.suggestionId}>
          <p>{decision.text}</p><p className="routine-saved" role="status">{decision.decision === "KEPT" ? "Kept as is." : decision.decision === "EDITED" ? "Edited and saved." : "Accepted."}</p>
          <button className="btn-secondary" type="button" disabled={disabled} aria-label={`Undo: ${decision.text}`}
            onClick={() => void run(() => undoReviewDecision(review, decision.suggestionId), true)}>UNDO</button>
        </div>)}
      {onNext && <NextBlock block={review.block} busy={disabled} onNext={(options) => onNext(review, options)} />}
    </>}
    {(error || outerError) && <p role="alert" className="meta meta--error">{error ?? outerError}</p>}
    <button type="button" className="btn-secondary" disabled={disabled} onClick={onClose}>BACK</button>
  </section>;
}

const dateLabel = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export function PastBlockReviews({ onClose }: { onClose: () => void }) {
  const [reviews, setReviews] = useState<SavedBlockReview[]>([]);
  const [selected, setSelected] = useState<SavedBlockReview | null>(null);
  const [editingBlock, setEditingBlock] = useState<string | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [removed, setRemoved] = useState<SavedBlockReview | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  useEffect(() => {
    heading.current?.focus();
    void listBlockReviews().then(setReviews).catch((cause) => setError(describeError(cause, "Past reviews could not be loaded.")));
  }, []);
  const open = async (review: SavedBlockReview) => {
    setCanEdit(false);
    setSelected(review);
    setNote(review.payload.note ?? "");
    try {
      setCanEdit(await canEditPreviousReview(review.payload.blockStartDate));
    } catch (cause) {
      setError(describeError(cause, "Decision editing could not be checked."));
    }
  };
  const save = async (review: SavedBlockReview, patch: { note?: string; removed?: boolean }) => {
    setBusy(true);
    setError(null);
    try {
      const saved = await updateBlockReview(review.payload, review.eventId, (current) => ({
        ...current, ...patch, undoesEventId: patch.removed === false ? review.eventId : undefined,
      }));
      if (patch.removed) {
        setRemoved(saved);
        setSelected(null);
      } else if (patch.removed === false) {
        setRemoved(null);
      } else {
        setSelected(saved);
      }
      setReviews(await listBlockReviews());
    } catch (cause) {
      setError(describeError(cause, "Your review could not be saved."));
    } finally {
      setBusy(false);
    }
  };
  if (editingBlock) return <BlockReviewScreen busy={false} blockStartDate={editingBlock} onClose={() => {
    setEditingBlock(null);
    setSelected(null);
    void listBlockReviews().then(setReviews).catch((cause) => setError(describeError(cause, "Past reviews could not be loaded.")));
  }} />;
  return <section className="card block-cycle block-review" aria-labelledby={id} data-past-block-reviews>
    <h3 className="card-title" id={id} ref={heading} tabIndex={-1}>{selected ? `${dateLabel(selected.payload.blockStartDate)} – ${dateLabel(selected.payload.through)}` : "Past reviews"}</h3>
    {selected ? <>
      {(["joint", "dislike"] as const).map((key) => <p key={key}>{key === "joint" ? "Joint concerns" : "Lifts you'd rather skip"}{ " · "}{selected.payload.answers[key]?.map((exerciseId) => selected.payload.exerciseNames[exerciseId] ?? "Saved lift").join(", ") || "None"}</p>)}
      <ReviewLines lines={selected.payload.lines} closing={selected.payload.closing} />
      {selected.payload.decisions.length > 0 && <ul>{selected.payload.decisions.map((decision) => <li key={decision.suggestionId}>
        {decision.text} {decision.decision === "KEPT" ? "Kept as is." : decision.decision === "EDITED" ? "Edited and saved." : "Accepted."}
      </li>)}</ul>}
      <label className="routine-field">For next block
        <textarea className="input" value={note} maxLength={1000} disabled={busy} onChange={(event) => setNote(event.target.value)} />
      </label>
      <div className="routine-list__acts">
        {canEdit && <button type="button" className="btn-secondary" disabled={busy} onClick={() => setEditingBlock(selected.payload.blockStartDate)}>EDIT DECISIONS</button>}
        <button type="button" className="btn-primary" disabled={busy || note === (selected.payload.note ?? "")} onClick={() => void save(selected, { note })}>SAVE NOTE</button>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => void save(selected, { removed: true })}>REMOVE REVIEW</button>
      </div>
    </> : <>
      {removed && <p role="status">Review removed. <button type="button" className="btn-secondary" disabled={busy} onClick={() => void save(removed, { removed: false })}>UNDO</button></p>}
      {!reviews.length && <p className="meta">No past reviews yet.</p>}
      {reviews.map((review) => {
        const { payload } = review;
        const kept = payload.decisions.filter((decision) => decision.decision === "KEPT").length;
        return <button type="button" key={payload.blockStartDate} className="btn-secondary" disabled={busy}
          onClick={() => void open(review)}>
          {dateLabel(payload.blockStartDate)} – {dateLabel(payload.through)} · {payload.decisions.length - kept} accepted, {kept} kept
        </button>;
      })}
    </>}
    {error && <p role="alert" className="meta meta--error">{error}</p>}
    <div className="routine-list__acts"><button type="button" className="btn-secondary" disabled={busy} onClick={() => selected ? setSelected(null) : onClose()}>BACK</button></div>
  </section>;
}
