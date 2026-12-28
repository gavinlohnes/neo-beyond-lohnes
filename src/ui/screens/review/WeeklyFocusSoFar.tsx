import { useEffect, useState } from "react";
import { getWeeklyFocusSoFar } from "../../../application/weeklyReviewQueries";

/**
 * GRAYSON-WEEKLY-ACTION-001: the top of REVIEW says how this week's focus is going, from the same count next week's
 * review uses: "This week's focus: Train 4 times. 2 so far." A written focus shows only its words. Never a verdict.
 */
export function WeeklyFocusSoFar({ active = true }: { active?: boolean }) {
  const [line, setLine] = useState<string | null>(null);
  useEffect(() => {
    if (!active) return;
    let alive = true;
    const read = () => void getWeeklyFocusSoFar().then((so) => {
      if (!alive) return;
      setLine(!so ? null : so.count === undefined ? `This week's focus: ${so.focus.text}.` : `This week's focus: ${so.focus.text}. ${so.count} so far.`);
    }).catch(() => { if (alive) setLine(null); });
    read();
    window.addEventListener("beyond:weekly-review-saved", read);
    return () => { alive = false; window.removeEventListener("beyond:weekly-review-saved", read); };
  }, [active]);
  return line ? <p className="card-body weekly-focus-so-far" data-weekly-focus-so-far>{line}</p> : null;
}
