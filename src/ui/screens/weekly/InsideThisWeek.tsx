import { useEffect, useState } from "react";
import { getInsideWeek, type InsideWeek } from "../../../application/insideWeek";
import { FieldDisclosure } from "../../components/FieldDisclosure";
import "./insideThisWeek.css";

const dayOf = (iso: string) => new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

/**
 * INSIDE round 2, pick 4: INSIDE THIS WEEK, folded on the Weekly check-in. Closed until he opens it, and read only then,
 * so nothing from INSIDE shows on the page by itself. His own words and ranges of the rows' own words: no scores,
 * counts, trends or arrows.
 */
export function InsideThisWeek({ now }: { now?: Date | undefined }) {
  const [open, setOpen] = useState(false);
  const [week, setWeek] = useState<InsideWeek | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!open) { setWeek(null); setFailed(false); return; }
    let current = true;
    void getInsideWeek(now).then((w) => { if (current) setWeek(w); }, () => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [open, now?.getTime()]);
  return <FieldDisclosure summary={open ? "HIDE INSIDE THIS WEEK" : "SHOW INSIDE THIS WEEK"} open={open} onToggle={setOpen}>
    {open && <div className="inside-week">
      <p className="meta">What you recorded in INSIDE over the last 7 days, in your words. Only you see it here.</p>
      {failed ? <p role="alert" className="meta">INSIDE couldn't be read just now. Nothing was changed.</p>
        : !week ? <p className="meta" role="status">Reading INSIDE…</p>
        : week.empty ? <p className="meta">Nothing recorded in INSIDE in the last 7 days.</p>
        : <>
          {week.rows.length > 0 && <dl className="inside-week__rows" aria-label="Your answers this week">
            {week.rows.map((row) => <div key={row.id}><dt>{row.label}</dt><dd>{row.range}</dd></div>)}
          </dl>}
          {week.words.length > 0 && <p className="inside-week__words"><span className="inside-week__key">Your words</span> {week.words.join(", ")}</p>}
          {week.lines.length > 0 && <ul className="inside-week__lines" aria-label="What you wrote">
            {week.lines.map((line) => <li key={line.id}><span className="inside-week__key">{dayOf(line.at)}{line.kind === "good" ? " · a good moment" : ""}</span> {line.text}</li>)}
          </ul>}
        </>}
    </div>}
  </FieldDisclosure>;
}
