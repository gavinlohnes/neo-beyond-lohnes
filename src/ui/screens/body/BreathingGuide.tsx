import { useEffect, useRef, useState } from "react";
import { ensureActiveDay } from "../../../application/commands";
import { logBreathing } from "../../../application/quitCommands";
import { BREATHING_MIN_SECONDS } from "../../../application/quitQueries";
import { LogSheet } from "../../components/LogSheet";
import { describeError } from "../../errorMessage";
import {
  breathingAt, circleScale, doneLine, MINUTES, NHS_PACE, PHASE_SECONDS, PHASE_WORDS, readBreathingSettings, timeLeft,
  writeBreathingSettings, type BreathingSettings,
} from "./breathingPace";
import "./breathingGuide.css";

/**
 * GRAYSON-QUIT-BREATHE-001: BREATHE, a paced breathing guide inside the quit tracker. One circle grows while he
 * breathes in and shrinks while he breathes out, with the count; with reduced motion the circle stays still and the
 * words and count carry the pace. The screen stays on while it runs. Finishing, or STOP after 30 seconds or more,
 * keeps one breathing note; under 30 seconds nothing is kept. No claim about what it does.
 */
type WakeLockSentinelLike = { release: () => Promise<void> };
type WakeLockNavigator = Navigator & { wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> } };

/** Keeps the screen awake while `on`, re-acquiring after the tab comes back (the running screen's pattern). */
function useScreenAwake(on: boolean) {
  useEffect(() => {
    const nav = navigator as WakeLockNavigator;
    if (!on || !nav.wakeLock) return;
    let sentinel: WakeLockSentinelLike | null = null;
    let live = true;
    const acquire = () => {
      if (document.visibilityState !== "visible") return;
      void nav.wakeLock!.request("screen").then((s) => {
        if (!live) { void s.release(); return; }
        void sentinel?.release().catch(() => {});
        sentinel = s;
      }).catch(() => {});
    };
    acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => { live = false; document.removeEventListener("visibilitychange", acquire); void sentinel?.release().catch(() => {}); };
  }, [on]);
}

const range = (lo: number, hi: number) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
const canBuzz = () => typeof navigator !== "undefined" && typeof navigator.vibrate === "function";

export function BreathingGuide({ open, urgeEventId, onClose }: { open: boolean; urgeEventId?: string | undefined; onClose: (saved: boolean) => void }) {
  const [settings, setSettings] = useState<BreathingSettings>(readBreathingSettings);
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [finished, setFinished] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const kept = useRef(false), closing = useRef(false), lastPhase = useRef<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const t = Date.now();
    setStartedAt(t); setNow(t); setFinished(false); setError(null); setAdjusting(false);
    kept.current = false; closing.current = false; lastPhase.current = null;
  }, [open]);
  useEffect(() => {
    if (!open || finished) return;
    const timer = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(timer);
  }, [open, finished]);
  useScreenAwake(open && !finished);

  const moment = breathingAt(now - startedAt, settings);

  /** Keeps one note for `seconds` (once per run); true when a note was written. */
  async function keep(seconds: number): Promise<boolean> {
    if (kept.current || seconds < BREATHING_MIN_SECONDS) return false;
    kept.current = true;
    try {
      const day = await ensureActiveDay();
      return (await logBreathing(day.id, seconds, urgeEventId)) !== null;
    } catch (e) {
      setError(describeError(e, "That breathing note couldn't be saved."));
      return false;
    }
  }

  // The run's end: keep the note and show DONE.
  useEffect(() => {
    if (!open || finished || !moment.done) return;
    setFinished(true);
    void keep(settings.minutes * 60);
  }, [open, finished, moment.done]);

  // A short buzz at each switch between in and out, only when he turned it on.
  useEffect(() => {
    if (!open || finished) return;
    if (lastPhase.current !== null && lastPhase.current !== moment.phase && settings.buzz) {
      try { navigator.vibrate?.(40); } catch { /* best effort */ }
    }
    lastPhase.current = moment.phase;
  }, [open, finished, moment.phase, settings.buzz]);

  async function stop() {
    if (closing.current) return;
    closing.current = true;
    const saved = finished ? kept.current : await keep(Math.min(settings.minutes * 60, (Date.now() - startedAt) / 1000));
    onClose(saved);
  }

  function change(patch: Partial<BreathingSettings>) {
    const next = { ...settings, ...patch };
    setSettings(next);
    writeBreathingSettings(next);
    // A new pace or length starts the run again; the buzz and show-first switches don't.
    if ("inSeconds" in patch || "outSeconds" in patch || "minutes" in patch) {
      const t = Date.now();
      setStartedAt(t); setNow(t); setFinished(false); kept.current = false; lastPhase.current = null;
    }
  }

  const buzzable = canBuzz();
  return (
    <LogSheet open={open} title={open ? "BREATHE" : ""} onClose={() => void stop()}>
      {open && <div className="breathing-guide">
        {finished ? <>
          <p className="breathing-guide__done" role="status">{doneLine(settings.minutes)}</p>
          {error && <p className="meta" role="alert">{error}</p>}
          <button type="button" className="btn-primary" onClick={() => void stop()}>DONE</button>
        </> : <>
          <div className="breathing-guide__stage" aria-hidden="true">
            <div className="breathing-guide__circle" data-phase={moment.phase} style={{ transform: `scale(${circleScale(moment)})` }} />
            <span className="breathing-guide__count">{moment.count}</span>
          </div>
          <p className="breathing-guide__words" aria-live="polite">{PHASE_WORDS[moment.phase]}</p>
          <p className="breathing-guide__line">In through your nose, out through your mouth.</p>
          <p className="meta breathing-guide__left">{timeLeft(moment.secondsLeft)}</p>
          {error && <p className="meta" role="alert">{error}</p>}
          <button type="button" className="btn-secondary" onClick={() => void stop()}>STOP</button>
          <button type="button" className="breathing-guide__adjust" aria-expanded={adjusting} onClick={() => setAdjusting(!adjusting)}>ADJUST</button>
          {adjusting && <div className="breathing-guide__settings" role="group" aria-label="Breathing pace">
            <p className="meta">The NHS pace is breathe in for 5, out for 5, for 5 minutes. Change any of it.</p>
            <label className="field"><span>Breathe in (seconds)</span><select className="input" value={settings.inSeconds} onChange={(e) => change({ inSeconds: Number(e.target.value) })}>
              {range(PHASE_SECONDS.min, PHASE_SECONDS.max).map((n) => <option key={n} value={n}>{n}</option>)}
            </select></label>
            <label className="field"><span>Breathe out (seconds)</span><select className="input" value={settings.outSeconds} onChange={(e) => change({ outSeconds: Number(e.target.value) })}>
              {range(PHASE_SECONDS.min, PHASE_SECONDS.max).map((n) => <option key={n} value={n}>{n}</option>)}
            </select></label>
            <label className="field"><span>How long (minutes)</span><select className="input" value={settings.minutes} onChange={(e) => change({ minutes: Number(e.target.value) })}>
              {range(MINUTES.min, MINUTES.max).map((n) => <option key={n} value={n}>{n}</option>)}
            </select></label>
            <button type="button" className="btn-secondary" onClick={() => change({ ...NHS_PACE })}>RESET TO THE NHS PACE</button>
            <label className="breathing-guide__switch"><input type="checkbox" checked={settings.buzz} onChange={(e) => change({ buzz: e.target.checked })} /><span>Buzz when it switches</span></label>
            {!buzzable && <p className="meta">This phone can't buzz from here.</p>}
            <label className="breathing-guide__switch"><input type="checkbox" checked={settings.showFirst} onChange={(e) => change({ showFirst: e.target.checked })} /><span>Show BREATHE first after an urge</span></label>
          </div>}
        </>}
      </div>}
    </LogSheet>
  );
}
