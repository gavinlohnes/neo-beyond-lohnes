import { useEffect, useRef } from "react";
import { nextShiftEdge, settleShiftBySchedule } from "../../application/shiftBySchedule";

/**
 * GRAYSON-SHIFT-TIMELINE-001: the shift runs itself. On open, on every return to the foreground, and at each scheduled edge
 * while the app stays open, record what the schedule says already happened (application/shiftBySchedule.ts). `onSettled`
 * runs only when something was written, so the screens re-read.
 */
export function useShiftBySchedule(onSettled: () => void): void {
  const settled = useRef(onSettled);
  settled.current = onSettled;
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function run() {
      clearTimeout(timer);
      try { if (await settleShiftBySchedule() && live) settled.current(); } catch { /* best effort: the next open tries again */ }
      const edge = await nextShiftEdge().catch(() => null);
      // Re-check at the next edge (and at least hourly: a phone can sleep through a timer).
      // A visibilitychange and a pageshow together run this twice; keep one timer.
      clearTimeout(timer);
      if (live) timer = setTimeout(() => void run(), Math.min(3_600_000, Math.max(1_000, (edge?.getTime() ?? Infinity) - Date.now() + 1_000)));
    }
    function onVisible() { if (document.visibilityState === "visible") void run(); }
    void run();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onVisible);
    return () => { live = false; clearTimeout(timer); document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("pageshow", onVisible); };
  }, []);
}
