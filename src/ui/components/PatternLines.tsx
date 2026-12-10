import { useEffect, useState } from "react";
import { MIN_PATTERN_DAYS, type CheckPatterns } from "../../application/checkPatterns";
import "./patternLines.css";

/**
 * GRAYSON-DAILY-CHECKS-001 (L16i): the "moved together" lines, shared by Daily checks' 4w and 12w views and the block
 * review's fold. Plain words with counts, always "pattern, not proof"; nothing to tap, nothing saved. `reload` is any
 * value that changes when the lines should be read again (a new view, a new answer).
 */
export function PatternLines({ load, reload, heading = true }: {
  load: () => Promise<CheckPatterns>;
  reload: unknown;
  heading?: boolean;
}) {
  const [patterns, setPatterns] = useState<CheckPatterns | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setFailed(false);
    load().then((p) => { if (live) setPatterns(p); }, () => { if (live) { setPatterns(null); setFailed(true); } });
    return () => { live = false; };
    // `load` is a fresh closure each render; `reload` says when to read again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload]);
  const lines = patterns ? [...patterns.lines, ...(patterns.shot ? [patterns.shot] : [])] : [];
  return <div className="pattern-lines" data-pattern-lines>
    {heading && <h3 className="section-label">MOVED TOGETHER</h3>}
    {failed ? <p className="meta">The patterns couldn't be read just now.</p>
      : !patterns ? <p className="meta" role="status">Reading your days…</p>
        : lines.length === 0
          ? <p className="meta">Nothing has moved together clearly yet. A pattern needs {MIN_PATTERN_DAYS} answered days on each side, work days with work days and days off with days off.</p>
          : <>
            <ul className="pattern-lines__list">{lines.map((l) => <li key={l.id}>{l.text}</li>)}</ul>
            <p className="meta">A pattern, not proof: these moved together on your days, which doesn't say one caused the other.</p>
          </>}
  </div>;
}
