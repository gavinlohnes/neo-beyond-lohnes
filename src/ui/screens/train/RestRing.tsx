import { useEffect, useRef } from "react";

/**
 * GRAYSON-TRAIN-LAYOUT-001: the rest after a set, as a ring that empties. The time is in the middle; −15, +15 and
 * SKIP sit under it. Presentation only: the remaining time comes from the session's own `activeRestEndsAt` (TRAIN
 * computes it), and the buttons call TRAIN's own rest handlers. REST COMPLETE reads as it always has.
 * GRAYSON-POLISH-001 R7: when a rest starts, the ring scrolls just into view (it sits under the logged sets, so it
 * used to start half under the Next bar), and it fills in the text colour, not red.
 */
export function RestRing({ restKey, remainingMs, clock, totalSec, complete, justDone, onMinus, onPlus, onSkip, buzz }: {
  /** The rest's end time: a new rest (or a ± on it) brings the ring into view. */
  restKey: string;
  remainingMs: number;
  /** TRAIN's own rest clock text (formatRestRemaining). */
  clock: string;
  /** The rest it started from, for the ring's fill. Unknown after a reload: the ring then shows full until it ends. */
  totalSec: number | null;
  complete: boolean;
  /** The one-time highlight when he reaches the end (GRAYSON-TRAIN-REST-001). */
  justDone: boolean;
  onMinus: () => void;
  onPlus: () => void;
  onSkip: () => void;
  /** The buzz switch, as today (one tap to silence it mid-workout). */
  buzz: { enabled: boolean; onToggle: () => void };
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    ref.current?.scrollIntoView?.({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  }, [restKey]);
  const r = 52;
  const circumference = 2 * Math.PI * r;
  const fraction = complete ? 0 : totalSec && totalSec > 0 ? Math.min(1, Math.max(0, remainingMs / (totalSec * 1000))) : 1;
  return (
    <section ref={ref} className="rest-ring" aria-label="Rest">
      <p className="visually-hidden" role="status">{justDone ? "Rest complete." : ""}</p>
      <div className={`rest-ring__dial${justDone ? " train-rest-done" : ""}`} data-rest-complete={complete}>
        <svg className="rest-ring__svg" viewBox="0 0 120 120" aria-hidden="true">
          <circle className="rest-ring__track" cx="60" cy="60" r={r} />
          <circle className="rest-ring__fill" cx="60" cy="60" r={r} strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - fraction)} transform="rotate(-90 60 60)" />
        </svg>
        <div className="rest-ring__center">
          <p className="rest-ring__label">{complete ? "REST COMPLETE" : "RESTING"}</p>
          {!complete && <p className="rest-ring__time train-live-rest">{clock}</p>}
        </div>
      </div>
      <div className="rest-ring__acts">
        <button type="button" className="btn-secondary" aria-label="Subtract 15 seconds from rest" onClick={onMinus}>−15</button>
        <button type="button" className="btn-secondary" aria-label="Add 15 seconds to rest" onClick={onPlus}>+15</button>
        <button type="button" className="btn-secondary" onClick={onSkip}>SKIP REST</button>
      </div>
      <button type="button" className="btn-secondary train-rest-buzz" aria-pressed={buzz.enabled} onClick={buzz.onToggle}>
        Buzz on this screen: {buzz.enabled ? "On" : "Off"}
      </button>
    </section>
  );
}
