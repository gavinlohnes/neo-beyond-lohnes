import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { helperPlanUrl, type BridgePlan } from "../../application/bridgePlan";
import { bridgeUpdateFallback, handTimerToPhone, sendPlanToPhone } from "../bridgeHandoff";
import "../screens/more/phoneAlerts.css";

/**
 * Dry run, Dec 26 (M3): START FAST started BEYOND's own timer, but no timer reached the lock screen. The hand-off runs
 * after the mark is saved, and Chrome may hold an app launch that no recent tap started. When the Bridge doesn't open,
 * this line offers the same plan as a link he taps, which always opens it. `handOff` replaces the plain hand-off call.
 */
export function useTimerHandoff(): { handOff: () => void; line: ReactNode } {
  const [held, setHeld] = useState<BridgePlan | null>(null);
  const live = useRef(true);
  const round = useRef(0);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const handOff = useCallback(() => {
    const mine = ++round.current;
    setHeld(null);
    void handTimerToPhone().then((plan) => { if (live.current && mine === round.current) setHeld(plan); });
  }, []);
  const line = held ? <p className="today-phone-behind" role="status" data-timer-held>
    Health Bridge didn't open, so the lock screen timer isn't updated.
    <a className="phone-alerts__update" href={helperPlanUrl(held, bridgeUpdateFallback())}
      onClick={(e) => { e.preventDefault(); round.current++; sendPlanToPhone(held); setHeld(null); }}>UPDATE TIMER</a>
  </p> : null;
  return { handOff, line };
}
