import { useEffect, useState } from "react";
import { moveNightSleep, undoNightPlan } from "../../../application/nightPlan";
import { getNightDebrief, onNightDebriefRequest, setNightTag, takeNightDebriefRequest, undoNightTag, type NightDebrief as Debrief } from "../../../application/nightDebrief";
import { NIGHT_TAG_LABEL, NIGHT_TAGS, type NightTag } from "../../../domain/nightTag";
import { LogSheet } from "../../components/LogSheet";
import { captureCommitFeedback } from "../../feel/feedback";
import { describeError } from "../../errorMessage";
import "./nightDebrief.css";

/**
 * GRAYSON-NIGHT-DEBRIEF-001 (Night Loop piece 2; Gavin, 2026-12-28: "Build the Night Loop"). WORK ENDED opens one screen,
 * THE NIGHT: the shift in and out, the night against the plan he added (plain facts from his records, never a verdict),
 * his own word for it (CALM / NORMAL / BUSY, nothing preselected, UNDO for 10 s), then shift-down and the sleep plan.
 * On TODAY after the shift, one quiet line reopens it. No red on TODAY: the sheet's START SHIFT DOWN is its one action.
 */
export const NIGHT_TAG_UNDO_MS = 10_000;
const hhmm = (ms: number) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function NightDebriefLine({ dayId, now, refreshKey, busy, canShiftDown, onStartShiftDown, onOpenSleepPlan }: {
  dayId: string; now: Date; refreshKey: string | number; busy: boolean;
  /** Shift-down hasn't started or finished on this lived day. */
  canShiftDown: boolean;
  onStartShiftDown: () => void; onOpenSleepPlan?: (() => void) | undefined;
}) {
  const [debrief, setDebrief] = useState<Debrief | null>(null);
  const [open, setOpen] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    void getNightDebrief(dayId, now).then((d) => { if (live) setDebrief(d); }).catch(() => { if (live) setDebrief(null); });
    return () => { live = false; };
    // `now` moves every minute; the facts only change with a record, so the refresh key drives the read.
  }, [dayId, refreshKey, tick]);
  // WORK ENDED asks for it once; TODAY opens it as soon as this line shows.
  useEffect(() => {
    const take = () => { if (takeNightDebriefRequest(dayId)) setOpen(true); };
    take();
    return onNightDebriefRequest(take);
  }, [dayId]);
  if (!debrief) return null;
  const word = debrief.tag.tag ? NIGHT_TAG_LABEL[debrief.tag.tag].toUpperCase() : null;
  return <div className="night-debrief-line" data-night-debrief-line>
    <button type="button" className="btn-secondary night-debrief-line__open" disabled={busy} onClick={() => setOpen(true)}>
      {word ? `THE NIGHT · ${word} ›` : "THE NIGHT ›"}
    </button>
    <NightDebriefSheet open={open} debrief={debrief} canShiftDown={canShiftDown}
      onClose={() => setOpen(false)} onChanged={() => setTick((n) => n + 1)}
      onStartShiftDown={() => { setOpen(false); onStartShiftDown(); }}
      {...(onOpenSleepPlan ? { onOpenSleepPlan: () => { setOpen(false); onOpenSleepPlan(); } } : {})} />
  </div>;
}

function NightDebriefSheet({ open, debrief, canShiftDown, onClose, onChanged, onStartShiftDown, onOpenSleepPlan }: {
  open: boolean; debrief: Debrief; canShiftDown: boolean; onClose: () => void; onChanged: () => void;
  onStartShiftDown: () => void; onOpenSleepPlan?: (() => void) | undefined;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ eventId: string; words: string } | null>(null);
  useEffect(() => { if (!open) { setUndo(null); setError(null); } }, [open]);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), NIGHT_TAG_UNDO_MS);
    return () => clearTimeout(t);
  }, [undo]);
  const current = debrief.tag.tag;
  const pick = async (tag: NightTag) => {
    if (saving) return;
    const next = current === tag ? null : tag;
    const acknowledge = captureCommitFeedback();
    setSaving(true); setError(null);
    try {
      const saved = await setNightTag(debrief.dayId, next);
      if (saved) { acknowledge("LIGHT"); setUndo({ eventId: saved.eventId, words: next ? `Tagged ${NIGHT_TAG_LABEL[next].toLowerCase()}.` : "Tag taken off." }); }
      onChanged();
    } catch (e) { setError(describeError(e, "The tag wasn't saved.")); }
    finally { setSaving(false); }
  };
  const takeBack = async () => {
    if (!undo || saving) return;
    setSaving(true);
    try { if (await undoNightTag(debrief.dayId, undo.eventId)) captureCommitFeedback()("LIGHT"); }
    catch (e) { setError(describeError(e, "Nothing changed.")); }
    finally { setUndo(null); setSaving(false); onChanged(); }
  };
  // GRAYSON-SHIFT-TIMELINE-001 slice C part 2: MOVE SLEEP (his tap only), with the plan's own UNDO.
  const [planUndo, setPlanUndo] = useState<{ eventId: string; words: string } | null>(null);
  useEffect(() => { if (!open) setPlanUndo(null); }, [open]);
  useEffect(() => {
    if (!planUndo) return;
    const t = setTimeout(() => setPlanUndo(null), NIGHT_TAG_UNDO_MS);
    return () => clearTimeout(t);
  }, [planUndo]);
  const moveSleep = async (minutes: number) => {
    if (saving) return;
    const acknowledge = captureCommitFeedback();
    setSaving(true); setError(null);
    try {
      const moved = await moveNightSleep(debrief.dayId, minutes);
      if (moved) { acknowledge("LIGHT"); setPlanUndo({ eventId: moved.eventId, words: `Sleep moved to ${hhmm(Date.parse(moved.start))}.` }); }
      onChanged();
    } catch (e) { setError(describeError(e, "Your sleep wasn't moved.")); }
    finally { setSaving(false); }
  };
  const takeBackMove = async () => {
    if (!planUndo || saving) return;
    setSaving(true);
    try { if (await undoNightPlan(debrief.dayId, planUndo.eventId)) captureCommitFeedback()("LIGHT"); }
    catch (e) { setError(describeError(e, "Nothing changed.")); }
    finally { setPlanUndo(null); setSaving(false); onChanged(); }
  };
  const sleep = debrief.sleep;
  // Review of #1105 (5): the first stop is the night's fact, not a CALM / NORMAL / BUSY choice.
  return <LogSheet open={open} title="THE NIGHT" onClose={onClose} canClose={() => !saving} firstFocus=".night-debrief__first">
    <div className="night-debrief">
      {debrief.shift && <p className="night-debrief__shift night-debrief__first" tabIndex={-1}>{debrief.shift}</p>}
      <section aria-labelledby="night-debrief-plan">
        <h3 id="night-debrief-plan" className="cc-lbl">AGAINST YOUR PLAN</h3>
        {debrief.rows.length > 0
          ? <ol className="night-debrief__rows" aria-label="Tonight's plan against the night">
            {debrief.rows.map((r) => <li key={r.id} className="night-debrief__row">
              <span className="night-debrief__name">{r.name}</span>
              <span className="night-debrief__when">Planned {r.planned}</span>
              <span className="night-debrief__fact">{r.fact}</span>
            </li>)}
          </ol>
          : <p className="meta">{debrief.planned ? "Only the shift and sleep were on tonight's plan." : "No plan was added tonight."}</p>}
      </section>
      <section aria-labelledby="night-debrief-tag">
        <h3 id="night-debrief-tag" className="cc-lbl">YOUR WORD FOR IT</h3>
        <div className="night-debrief__tags" role="group" aria-labelledby="night-debrief-tag">
          {NIGHT_TAGS.map((t) => <button key={t} type="button" className="btn-secondary night-debrief__tag" aria-pressed={current === t} disabled={saving}
            onClick={() => void pick(t)}>{NIGHT_TAG_LABEL[t].toUpperCase()}</button>)}
        </div>
        <p className="meta night-debrief__hint">Optional. Only you pick it; tap it again to take it off.</p>
        {undo && <p role="status" className="night-debrief__undo"><span>{undo.words}</span> <button type="button" className="btn-secondary" disabled={saving} onClick={() => void takeBack()}>UNDO</button></p>}
        {error && <p className="meta meta--error" role="alert">{error}</p>}
      </section>
      <section aria-labelledby="night-debrief-next">
        <h3 id="night-debrief-next" className="cc-lbl">NEXT</h3>
        {sleep && <p className="night-debrief__sleep">Sleep {hhmm(Date.parse(sleep.start))}–{hhmm(Date.parse(sleep.start) + sleep.minutes * 60_000)} <span className="meta">({sleep.source})</span></p>}
        {debrief.sleepMove && <p className="night-debrief__move" data-sleep-move>
          <span className="meta">You were out {debrief.sleepMove.minutes} min after the scheduled end.</span>{" "}
          <button type="button" className="btn-secondary" disabled={saving} onClick={() => void moveSleep(debrief.sleepMove!.minutes)}>MOVE SLEEP TO {hhmm(Date.parse(debrief.sleepMove.to))}</button>
        </p>}
        {planUndo && <p role="status" className="night-debrief__undo"><span>{planUndo.words}</span> <button type="button" className="btn-secondary" disabled={saving} onClick={() => void takeBackMove()}>UNDO</button></p>}
        <div className="night-debrief__actions">
          {canShiftDown && <button type="button" className="btn-primary" onClick={onStartShiftDown}>START SHIFT DOWN</button>}
          {onOpenSleepPlan && <button type="button" className="btn-secondary" onClick={onOpenSleepPlan}>SLEEP PLAN ›</button>}
        </div>
      </section>
    </div>
  </LogSheet>;
}
