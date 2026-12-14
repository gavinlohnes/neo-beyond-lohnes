import { useCallback, useEffect, useId, useRef, useState } from "react";
import { RunCuePayloadTooLarge, runCueUrl, type RunCuePayload } from "../../../application/runCueBridge";
import { runCueSwitchDefault } from "../../../application/runCuePrefs";
import {
  holdCuePayload,
  readRestAlertPrefs,
  REST_ALERT_HEADS_UP,
  resetRestAlertPrefs,
  restAlertOn,
  restCuePayload,
  writeRestAlertPrefs,
  type RestAlertHeadsUp,
  type RestAlertPrefs,
  type RestAlertVoice,
  type RestNextSet,
} from "../../../application/restAlert";
import { runCueOpener, watchBridgeOpened } from "./runCueLink";
import {
  REST_ALERT_BRIDGE_MISSING,
  REST_ALERT_EXAMPLE,
  REST_ALERT_INSTALL,
  REST_ALERT_LOCK_SCREEN_DONE,
  REST_ALERT_NOT_ANDROID,
  REST_ALERT_SWITCH,
  REST_ALERT_VOICE,
} from "./trainCopy";

/**
 * GRAYSON-REST-ALERT-001 (Gavin, 2026-11-27, row L2): the end of a rest buzzed and spoken by Health Bridge with the
 * phone locked. TRAIN calls `rest`, `hold` and `end` inside its DONE, ±, SKIP REST, timed-set START and END handlers
 * (Chrome opens the Bridge link only from his tap), never on load: a reload mid-rest sends nothing, and the Bridge
 * already holds the timeline. With the switch off, or on a phone without the Bridge, nothing is opened and TRAIN's own
 * buzz works as before.
 */

/** The Bridge keeps a rest this long past its end (RUN_CUES_FINISH_GRACE_MS), then stops itself. */
const BRIDGE_GRACE_MS = 10_000;

export interface RestAlert {
  prefs: RestAlertPrefs;
  /** True once Health Bridge has sent BEYOND data; null while that's being read. */
  bridgeSeen: boolean | null;
  on: boolean;
  missing: "NOT_OPENED" | "NOT_ANDROID" | null;
  update: (next: RestAlertPrefs) => void;
  /** A rest started or changed: hand the Bridge its end. A rest already over ends it instead. */
  rest: (sessionId: string, restEndsAt: string, next: RestNextSet | null) => void;
  /** A timed set started: its target is said. */
  hold: (sessionId: string, exerciseName: string, setNumber: number, targetSec: number, startedAtMs: number) => void;
  /** The rest ended early (SKIP REST, a removed set) or the workout ended: stop the Bridge if it's holding one. */
  end: () => void;
  /** Whether the Bridge holds a rest or timed set now (sent from this page, not yet over). */
  live: () => boolean;
}

export function useRestAlert(): RestAlert {
  const [prefs, setPrefs] = useState(readRestAlertPrefs);
  const [bridgeSeen, setBridgeSeen] = useState<boolean | null>(null);
  const [missing, setMissing] = useState<RestAlert["missing"]>(null);
  const liveUntil = useRef(0);
  const lastPayload = useRef<RunCuePayload | null>(null);
  const stopWatch = useRef<(() => void) | null>(null);
  useEffect(() => {
    let alive = true;
    void runCueSwitchDefault().then((seen) => { if (alive) setBridgeSeen(seen); });
    return () => { alive = false; stopWatch.current?.(); };
  }, []);
  const on = restAlertOn(prefs, bridgeSeen ?? false);

  const open = useCallback((op: "start" | "end", payload: RunCuePayload) => {
    let url: string;
    try { url = runCueUrl(op, payload); } catch (e) { if (e instanceof RunCuePayloadTooLarge) return false; throw e; }
    if (!runCueOpener.open(url)) { setMissing((m) => m ?? "NOT_ANDROID"); return false; }
    stopWatch.current?.();
    stopWatch.current = watchBridgeOpened(() => setMissing((m) => m ?? "NOT_OPENED"));
    return true;
  }, []);

  const end = useCallback(() => {
    const last = lastPayload.current;
    if (!last || Date.now() > liveUntil.current) return;
    liveUntil.current = 0;
    lastPayload.current = null;
    open("end", last);
  }, [open]);

  const send = useCallback((payload: RunCuePayload) => {
    const lastAt = payload.cues.at(-1)!.at;
    if (open("start", payload)) {
      lastPayload.current = payload;
      liveUntil.current = payload.startedAt + lastAt * 1000 + BRIDGE_GRACE_MS;
    }
  }, [open]);

  const rest = useCallback((sessionId: string, restEndsAt: string, next: RestNextSet | null) => {
    if (!on) return;
    const now = Date.now();
    if (!(Date.parse(restEndsAt) > now)) { end(); return; }
    send(restCuePayload(sessionId, restEndsAt, next, prefs, now));
  }, [on, prefs, send, end]);

  const hold = useCallback((sessionId: string, exerciseName: string, setNumber: number, targetSec: number, startedAtMs: number) => {
    if (!on || !prefs.timed) return;
    send(holdCuePayload(sessionId, exerciseName, setNumber, targetSec, startedAtMs, prefs));
  }, [on, prefs, send]);

  const update = useCallback((next: RestAlertPrefs) => {
    writeRestAlertPrefs(next);
    setPrefs(next);
    // Turned off mid-rest: the Bridge stops now rather than alert once more.
    if (!restAlertOn(next, bridgeSeen ?? false)) end();
  }, [bridgeSeen, end]);

  const live = useCallback(() => lastPayload.current !== null && Date.now() <= liveUntil.current, []);

  return { prefs, bridgeSeen, on, missing, update, rest, hold, end, live };
}

const MISSING_LINE: Record<NonNullable<RestAlert["missing"]>, string> = {
  NOT_OPENED: REST_ALERT_BRIDGE_MISSING,
  NOT_ANDROID: REST_ALERT_NOT_ANDROID,
};

const HEADS_UP_LABEL = (s: RestAlertHeadsUp) => s === 0 ? "Off" : `${s} seconds before`;

/** REST ALERT under the rest ring: the switch, then his choices behind CHANGE, with RESET. */
export function RestAlertSettings({ alert }: { alert: RestAlert }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const { prefs, on, bridgeSeen, missing, update } = alert;
  const summary = `${REST_ALERT_VOICE[prefs.voice]} · heads-up ${prefs.headsUp === 0 ? "off" : `${prefs.headsUp} s`} · timed sets ${prefs.timed ? "too" : "off"}`;
  return <fieldset className="rest-alert" aria-labelledby={`${id}-legend`} data-rest-alert>
    <legend id={`${id}-legend`} className="section-label">REST ALERT</legend>
    <label className="rest-alert__option"><input type="checkbox" role="switch" checked={on} disabled={bridgeSeen === null}
      onChange={(e) => update({ ...prefs, on: e.target.checked })} />{REST_ALERT_SWITCH}</label>
    {!on && bridgeSeen === false && <p className="meta">{REST_ALERT_INSTALL}</p>}
    {on && !open && <p className="meta">{summary}</p>}
    {on && open && <div className="rest-alert__options">
      <label className="rest-alert__field">What you hear
        <select value={prefs.voice} onChange={(e) => update({ ...prefs, voice: e.target.value as RestAlertVoice })}>
          {(Object.keys(REST_ALERT_VOICE) as RestAlertVoice[]).map((v) => <option key={v} value={v}>{REST_ALERT_VOICE[v]}</option>)}
        </select>
      </label>
      {prefs.voice === "FULL" && <p className="meta">{REST_ALERT_EXAMPLE}</p>}
      <label className="rest-alert__field">Heads-up buzz
        <select value={prefs.headsUp} onChange={(e) => update({ ...prefs, headsUp: Number(e.target.value) as RestAlertHeadsUp })}>
          {REST_ALERT_HEADS_UP.map((s) => <option key={s} value={s}>{HEADS_UP_LABEL(s)}</option>)}
        </select>
      </label>
      <label className="rest-alert__option"><input type="checkbox" checked={prefs.timed} onChange={(e) => update({ ...prefs, timed: e.target.checked })} />
        Timed sets too (says "Time" at a plank's target)</label>
      <p className="meta">{REST_ALERT_LOCK_SCREEN_DONE}</p>
    </div>}
    {on && <div className="rest-alert__acts">
      <button type="button" className="btn-secondary" aria-expanded={open} onClick={() => setOpen((o) => !o)}>{open ? "DONE CHANGING" : "CHANGE"}</button>
      {open && <button type="button" className="btn-secondary" onClick={() => update(resetRestAlertPrefs(prefs))}>RESET</button>}
    </div>}
    {missing && <p className="meta" role="status">{MISSING_LINE[missing]}</p>}
  </fieldset>;
}
