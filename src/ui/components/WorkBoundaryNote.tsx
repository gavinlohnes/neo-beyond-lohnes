import { useEffect, useState } from "react";
import { boundaryNoteDue, getShiftNow, type ShiftNow } from "../../application/workBoundary";
import "./workBoundary.css";

/**
 * GRAYSON-WORK-BOUNDARY-001 (campaign item C2.6): one quiet line on capture and the journal while he is on shift, once
 * per run of shifts. It never blocks typing and reads nothing he writes. The "seen" mark is this device's preference
 * (the end of the last shift he saw it on), not one of his records, so it is not in backup.
 */
export const WORK_BOUNDARY_SEEN_KEY = "beyond.workBoundarySeen";
const readSeen = () => { try { return localStorage.getItem(WORK_BOUNDARY_SEEN_KEY); } catch { return null; } };
const writeSeen = (end: string) => { try { localStorage.setItem(WORK_BOUNDARY_SEEN_KEY, end); } catch { /* not kept: it shows again */ } };

export function WorkBoundaryNote({ active = true }: { active?: boolean }) {
  const [shift, setShift] = useState<ShiftNow | null>(null);
  useEffect(() => {
    if (!active) return;
    let live = true;
    void getShiftNow().then((now) => {
      if (!live) return;
      // Off shift now: a note left from an earlier shift goes (the sheet can stay mounted overnight).
      if (!now) { setShift(null); return; }
      // Seen earlier in this run: carry the run on to this shift and stay quiet.
      if (!boundaryNoteDue(readSeen(), now)) { writeSeen(now.end); setShift(null); return; }
      setShift(now);
    }).catch(() => { /* no note rather than a wrong one */ });
    return () => { live = false; };
  }, [active]);
  if (!shift) return null;
  return <div className="work-boundary" role="note" aria-label="On shift">
    <p className="meta"><strong>On shift:</strong> keep case details out of BEYOND. Write what it means for you, not who or what the case was.</p>
    <button type="button" className="text-button" onClick={() => { writeSeen(shift.end); setShift(null); }}>GOT IT</button>
  </div>;
}
