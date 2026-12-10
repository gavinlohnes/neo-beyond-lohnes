import { useEffect, useState } from "react";
import { useReportPresence } from "../../components/usePresence";
import { getNightChecks, type NightChecks } from "../../../application/dailyChecks";
import "../more/workRecord.css";

/** "Log the night: 3 checks." / "Log the night: 1 check." */
export function logNightText(unanswered: number): string {
  return `Log the night: ${unanswered} ${unanswered === 1 ? "check" : "checks"}.`;
}

/**
 * GRAYSON-DAILY-CHECKS-001 (L16h): TODAY's LOG_NIGHT quiet line. After COMPLETE SHIFT DOWN, while a daily check is
 * still unanswered on the lived day that is ending (his BEYOND day's), one muted line: "Log the night: 3 checks."
 * Tapping opens YOU › Daily checks on that day, so the night's answers land there even after 06:00 or the 16:30
 * rollover. No alert, no red, never above NEXT (it sits with the other quiet lines). It reads again each time TODAY
 * comes back into view and each minute, and tells TODAY whether it has something, staying out of sight while tucked.
 */
export function LogNightLine({ dayId, dayStartedAt, now, active, tucked = false, onPresence, onOpen }: {
  dayId: string;
  dayStartedAt: string;
  now: Date;
  /** TODAY in view: coming back from Daily checks reads the count again. */
  active: boolean;
  tucked?: boolean;
  onPresence?: (shown: boolean) => void;
  onOpen?: ((dayId: string) => void) | undefined;
}) {
  const [night, setNight] = useState<NightChecks | null>(null);
  const minute = Math.floor(now.getTime() / 60_000);
  useEffect(() => {
    // L16i (L16h review N1): while TODAY is out of view the count may go stale (he answers on Daily checks), so it is
    // dropped and read afresh on return rather than showing the old number until the read lands.
    if (!active) { setNight(null); return; }
    let live = true;
    void getNightChecks(dayId, dayStartedAt, new Date(minute * 60_000))
      .then((n) => { if (live) setNight(n); }, () => { if (live) setNight(null); });
    return () => { live = false; };
  }, [dayId, dayStartedAt, minute, active]);
  const due = !!night && night.unanswered > 0;
  useReportPresence(due, onPresence);
  if (!due || tucked) return null;
  const text = logNightText(night.unanswered);
  return <p className="today-work-due" data-log-night>
    {onOpen
      ? <button type="button" className="today-work-due__open" aria-label={`${text} Open Daily checks on that day`} onClick={() => onOpen(night.dayId)}>{text}</button>
      : <span>{text}</span>}
  </p>;
}
