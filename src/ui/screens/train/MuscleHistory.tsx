import { MAP_GROUPS } from "../../../application/exerciseByMuscle";
import type { TrainHome } from "../../../application/trainHomeQueries";
import "./MuscleHistory.css";

/** GRAYSON-WEEKLY-SETS-001: a group's working sets this week and last, in words, never a bare 0. */
export function describeWeekSets(sets: { thisWeek: number; lastWeek: number } | undefined): string {
  return weekSetsParts(sets).join(" · ");
}
/** The line's parts; the second ("last week 4") is kept whole when the line wraps. */
function weekSetsParts(sets: { thisWeek: number; lastWeek: number } | undefined): string[] {
  const thisWeek = sets?.thisWeek ?? 0;
  const lastWeek = sets?.lastWeek ?? 0;
  if (thisWeek === 0 && lastWeek === 0) return ["No sets this week or last"];
  const now = thisWeek === 0 ? "No sets yet" : `${thisWeek} ${thisWeek === 1 ? "set" : "sets"}`;
  const before = lastWeek === 0 ? "none last week" : `last week ${lastWeek}`;
  return [now, before];
}

export function MuscleHistory({ muscles, muscleSets = null, muscleParts = null }: Pick<TrainHome, "muscles"> & Partial<Pick<TrainHome, "muscleSets" | "muscleParts">>) {
  return <section className="muscle-history" aria-label="Last trained by muscle">
    <h3>Last trained</h3>
    {muscles === null ? <p className="meta">Muscle history unavailable.</p> : <>
      <dl>{MAP_GROUPS.map(group => {
        const days = muscles.get(group);
        return <div key={group}>
          <dt>{group}</dt>
          <dd>{days === undefined ? "No log" : days === 0 ? "Today" : days === 1 ? "1 day ago" : days + " days ago"}</dd>
          {muscleSets && <dd className="muscle-history__sets" data-week-sets>{weekSetsParts(muscleSets.get(group)).map((part, i) => i === 0 ? <span key={i}>{part}</span> : <span key={i}> · <span className="muscle-history__keep">{part}</span></span>)}</dd>}
          {muscleParts?.get(group) && <dd className="muscle-history__sets muscle-history__parts" data-week-parts>{muscleParts.get(group)!.map((p, i) => <span key={p.part}>{i > 0 && " · "}<span className="muscle-history__keep">{`${p.part} ${p.sets}`}</span></span>)}</dd>}
        </div>;
      })}</dl>
      <p className="meta">Primary muscle of each working set. Warm-ups and swaps by name are excluded.{muscleSets && " Sets: working sets this week (Monday to Sunday) and last week."}{muscleParts?.size ? " Arms and Legs also show this week's sets by part." : ""}</p>
    </>}
  </section>;
}
