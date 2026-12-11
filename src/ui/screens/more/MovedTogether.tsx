import { useEffect, useId, useState } from "react";
import { getMovedTogether, type MovedTogether } from "../../../application/movedTogether";

/**
 * GRAYSON-DAILY-CHECKS-001 (L16i): "Moved together", patterns, not streaks. At most three lines (plus the after-a-shot
 * line where asked), each with its counts and "could be chance". Nothing shows without enough days (`MovedTogetherList`);
 * the block review's fold says so instead (`MovedTogetherFold`). Read only.
 */
function useMovedTogether(from: string | null, through: string | null, withShot: boolean, refreshKey: unknown): MovedTogether | null {
  const [moved, setMoved] = useState<MovedTogether | null>(null);
  useEffect(() => {
    if (!from || !through) { setMoved(null); return; }
    let live = true;
    void getMovedTogether(from, through, { withShot }).then((m) => { if (live) setMoved(m); }, () => { if (live) setMoved({ lines: [], shot: null }); });
    return () => { live = false; };
  }, [from, through, withShot, refreshKey]);
  return moved;
}

const NOTE = "A pattern, not proof: these lined up on your days, which doesn't say one caused the other.";

/** Daily checks' 4w and 12w views: under the counts, only when a line has the days behind it. */
export function MovedTogetherList({ from, through, withShot, refreshKey }: { from: string | null; through: string | null; withShot: boolean; refreshKey?: unknown }) {
  const id = useId();
  const moved = useMovedTogether(from, through, withShot, refreshKey);
  const lines = moved ? [...moved.lines, ...(moved.shot ? [moved.shot] : [])] : [];
  if (!lines.length) return null;
  return <section className="dc-moved" aria-labelledby={id} data-moved-together>
    <h3 id={id}>Moved together</h3>
    <p className="meta">{NOTE}</p>
    <ul className="dc-moved__lines">{lines.map((l) => <li key={l.id} className="dc-copy">{l.text}</li>)}</ul>
  </section>;
}

/** L8's block review: a collapsed fold with the same lines; with too few days it says so. */
export function MovedTogetherFold({ from, through }: { from: string; through: string }) {
  const moved = useMovedTogether(from, through, true, null);
  const lines = moved ? [...moved.lines, ...(moved.shot ? [moved.shot] : [])] : [];
  return <details className="block-review__moved" data-moved-together-fold>
    <summary>What moved together this block</summary>
    {!moved ? <p className="meta" role="status">Reading your days…</p>
      : lines.length ? <><p className="meta">{NOTE}</p><ul>{lines.map((l) => <li key={l.id} className="card-body">{l.text}</li>)}</ul></>
      : <p className="meta">Not enough days yet to compare: a line needs at least 8 days on each side, work days with work days.</p>}
  </details>;
}
