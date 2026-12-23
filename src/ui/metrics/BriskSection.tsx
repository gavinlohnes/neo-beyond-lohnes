import { useEffect, useId, useState } from "react";
import { getBriskMinutes, type BriskSnapshot } from "../../application/measuredQueries";
import { coarsePercent } from "../../domain/health/briskMinutes";
import "./brisk.css";

/**
 * GRAYSON-BRISK-001 slice B: the Brisk minutes section of BODY · Steps. Today's brisk minutes against his goal, the
 * last 7 lived days as bars (work days filled, days off outlined, the same split the steps baseline uses) and what
 * they're from. Measured, read only: nothing here changes advice, and a day Health Bridge didn't count is missing,
 * never zero. His goal and cadence are the defaults (10 minutes at 100 steps a minute) until MORE · Your numbers
 * (YOUR-NUMBERS-001) gives them a home.
 */
const day = (t: number) => new Date(t).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const letter = (t: number) => new Date(t).toLocaleDateString("en-US", { weekday: "narrow" });
const minutes = (n: number) => `${n} brisk ${n === 1 ? "minute" : "minutes"}`;
const kindWord = (kind: "WORK" | "OFF" | null) => (kind === "WORK" ? "work day" : kind === "OFF" ? "day off" : "day not set");

export function BriskSection({ refreshKey }: { refreshKey?: unknown }) {
  const [snap, setSnap] = useState<BriskSnapshot | "ERROR" | null>(null);
  const titleId = useId();
  useEffect(() => {
    let live = true;
    void getBriskMinutes().then((s) => { if (live) setSnap(s); }, () => { if (live) setSnap("ERROR"); });
    return () => { live = false; };
  }, [refreshKey]);

  return <section className="md-brisk" aria-labelledby={titleId} data-md-brisk>
    <h3 id={titleId} className="md-split__label">BRISK MINUTES</h3>
    {snap === null ? <p role="status" className="md-meta">Reading brisk minutes…</p>
      : snap === "ERROR" ? <p role="alert" className="md-meta">Couldn't read brisk minutes. Your steps are unchanged.</p>
      : !snap.any ? <p className="md-meta">Update Health Bridge to see brisk minutes.</p>
      : <BriskBody snap={snap} />}
  </section>;
}

function BriskBody({ snap }: { snap: BriskSnapshot }) {
  const today = snap.days.at(-1)!;
  const top = Math.max(snap.goal, ...snap.days.map((d) => d.minutes ?? 0));
  const coarse = coarsePercent(today);
  const height = (n: number) => `${Math.max(n > 0 ? 4 : 0, Math.round((100 * n) / top))}%`;
  return <>
    <p className="md-hero" data-md-brisk-hero><b>{today.minutes === null ? "—" : today.minutes}</b> <span>
      {today.minutes === null ? "not counted yet this lived day" : `of ${snap.goal} brisk minutes · this lived day so far`}</span></p>
    <div className="md-brisk__chart">
      <span className="md-brisk__plot" aria-hidden="true"><span className="md-brisk__goal" style={{ bottom: height(snap.goal) }}><span>{snap.goal}</span></span></span>
      <ol className="md-brisk__bars" aria-label={`Brisk minutes, the last ${snap.days.length} lived days`}>
        {snap.days.map((d) => <li key={d.from} className="md-brisk__day" data-kind={d.dayKind ?? "UNSET"}>
          <span className="visually-hidden">{`${day(d.from)}, ${kindWord(d.dayKind)}: ${d.minutes === null ? "not counted" : minutes(d.minutes)}${d.partial ? " so far" : ""}${d.minutes !== null && d.minutes >= snap.goal ? ", goal reached" : ""}${d.ran ? ", includes a run" : ""}`}</span>
          <span className="md-brisk__track" aria-hidden="true">
            {d.minutes !== null && <span className="md-brisk__fill" style={{ height: height(d.minutes) }} />}
          </span>
          <span className="md-brisk__letter" aria-hidden="true">{letter(d.from)}</span>
        </li>)}
      </ol>
    </div>
    <p className="md-brisk__key md-meta" aria-hidden="true"><i className="md-brisk__swatch" data-kind="WORK" />Work day <i className="md-brisk__swatch" data-kind="OFF" />Day off
      {snap.days.some((d) => d.dayKind === null) && <><i className="md-brisk__swatch" data-kind="UNSET" />Not set</>} · dashed line is your goal</p>
    <p className="md-meta" data-md-brisk-source>From Garmin steps at {snap.cadence} a minute or faster.{coarse !== null ? ` ${coarse}% of today's steps couldn't be judged.` : ""}{today.ran ? " Includes your run." : ""}</p>
  </>;
}
