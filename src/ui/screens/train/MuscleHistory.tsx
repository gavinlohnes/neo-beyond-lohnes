import { MAP_GROUPS } from "../../../application/exerciseByMuscle";
import type { TrainHome } from "../../../application/trainHomeQueries";
import "./MuscleHistory.css";

export function MuscleHistory({ muscles }: Pick<TrainHome, "muscles">) {
  return <section className="muscle-history" aria-label="Last trained by muscle">
    <h3>Last trained</h3>
    {muscles === null ? <p className="meta">Muscle history unavailable.</p> : <>
      <dl>{MAP_GROUPS.map(group => {
        const days = muscles.get(group);
        return <div key={group}>
          <dt>{group}</dt>
          <dd>{days === undefined ? "No log" : days === 0 ? "Today" : days === 1 ? "1 day ago" : days + " days ago"}</dd>
        </div>;
      })}</dl>
      <p className="meta">Primary muscle of each working set. Warm-ups and swaps by name are excluded.</p>
    </>}
  </section>;
}
