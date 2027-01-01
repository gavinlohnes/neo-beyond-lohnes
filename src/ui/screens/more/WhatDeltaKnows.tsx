import { useEffect, useState } from "react";
import { getWhatDeltaKnows, type WhatDeltaKnows as Knows } from "../../../application/deltaKnowsQueries";
import type { LifecycleItem } from "../../../application/learningLifecycle";
import { describeLearning } from "../../components/DeltaViews";
import { describeState, LearningAnswer } from "../../components/LearningAnswer";
import { MemoryPanel } from "../../components/MemoryPanel";
import { describeError } from "../../errorMessage";

/**
 * GRAYSON-DELTA-KNOWS-001 (DN-2): YOU › MEMORY as one page of what Delta knows: his standing orders, memories, the
 * learnings he kept or narrowed, and his corrections, in that order, each with the actions its record already has.
 * What he dropped sits in one closed row at the end. Reads only; every change goes through the existing commands.
 */
export function WhatDeltaKnows({ active, focusId = null, onWhatDeltaReads }: { active: boolean; focusId?: string | null; onWhatDeltaReads?: () => void }) {
  const [knows, setKnows] = useState<Knows | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!active) return;
    const update = () => setRefresh((n) => n + 1);
    window.addEventListener("beyond:memory-changed", update);
    return () => window.removeEventListener("beyond:memory-changed", update);
  }, [active]);
  useEffect(() => {
    if (!active) return;
    let alive = true;
    void getWhatDeltaKnows().then((k) => { if (alive) { setKnows(k); setError(null); } })
      .catch((cause: unknown) => { if (alive) setError(describeError(cause, "What Delta knows could not be read.")); });
    return () => { alive = false; };
  }, [active, refresh]);
  // A learning named in a Delta answer's Used line opens here, focused.
  useEffect(() => {
    if (!active || !knows || !focusId) return;
    const frame = requestAnimationFrame(() => {
      const row = document.querySelector<HTMLElement>(`[data-learning-id="${CSS.escape(focusId)}"]`);
      if (!row) return;
      const closed = row.closest("details");
      if (closed && !closed.open) closed.open = true;
      row.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [active, knows, focusId]);
  if (!active) return null;
  const answered = () => { setRefresh((n) => n + 1); window.dispatchEvent(new Event("beyond:memory-changed")); };
  const row = (i: LifecycleItem) => {
    const words = i.learning ? describeLearning(i.learning) : i.statement ?? "";
    return <article className="memory-fact" key={i.learningId} tabIndex={-1} data-learning-id={i.learningId}>
      <p className="memory-statement">{words}</p>
      <p className="meta">Learned from your records · {describeState(i)}</p>
      {i.learning ? <LearningAnswer item={i} statement={words} onAnswered={answered} /> : <p className="meta">Its records no longer support it, so it can't come back.</p>}
    </article>;
  };
  return <div className="what-delta-knows">
    <h2 className="tool-label">WHAT DELTA KNOWS</h2>
    {error && <p role="alert">{error}</p>}
    {knows && <p className="meta" data-knows-count>
      {`Delta can use ${knows.count.now} of these now${knows.count.withPersonal ? `, and ${knows.count.withPersonal} more when you turn personal on in Delta` : ""}. `}
      {onWhatDeltaReads ? <button type="button" className="alfred-link" onClick={onWhatDeltaReads}>What Delta reads</button> : "What Delta reads"} controls the rest.
    </p>}
    <MemoryPanel active={active} focusFactId={focusId} groups={knows ? {
      learnings: knows.kept.length ? <section className="memory-group" aria-label="LEARNINGS YOU KEPT"><h3 className="tool-label">LEARNINGS YOU KEPT ({knows.kept.length})</h3>{knows.kept.map(row)}</section> : null,
      droppedLearnings: knows.dropped.map(row), droppedLearningCount: knows.dropped.length,
    } : {}} />
  </div>;
}
