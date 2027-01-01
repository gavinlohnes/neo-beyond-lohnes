import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { openRecords } from "../../application/openRecords";
import { lookForNewest, reloadNewest } from "../reloadNewest";

/** An open that hasn't answered by now gets a way out. */
const STUCK_AFTER_MS = 8_000;

function OpeningRecords() {
  const [stuck, setStuck] = useState(false);
  useEffect(() => { const timer = window.setTimeout(() => setStuck(true), STUCK_AFTER_MS); return () => window.clearTimeout(timer); }, []);
  return (
    <main className="screen">
      <p className="eyebrow">BEYOND // SYSTEM</p>
      <p className="card-body" role="status">Opening your records…</p>
      {stuck && <button type="button" className="btn-secondary" onClick={() => void reloadNewest()}>RELOAD APP</button>}
    </main>
  );
}

/**
 * GRAYSON-DATA-WONT-OPEN-001 (EVOLUTION-BACKLOG R8): when his records can't be opened, say so, instead of a TODAY that
 * looks as if nothing was ever recorded. The app starts as always while the check runs, so a normal start waits for
 * nothing. After a failed try the app is taken down until they open, so it starts fresh and reads everything again.
 * A launch that carries something (a shortcut, a share, a lock screen tap) starts the app only once they are open: the
 * app reads the address and the shared file once, so starting it too early would lose them.
 * The screen deletes, repairs and clears nothing.
 */
export function RecordsGate({ children }: { children: ReactNode }) {
  const [failed, setFailed] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [waiting, setWaiting] = useState(() => window.location.search !== "");
  const mounted = useRef(false);
  const check = useCallback(async () => {
    const result = await openRecords(() => { if (mounted.current) setRetrying(true); });
    if (!mounted.current) return;
    setRetrying(false);
    setWaiting(false);
    setFailed(result.open ? null : result.reason);
  }, []);
  useEffect(() => {
    mounted.current = true;
    void check();
    return () => { mounted.current = false; };
  }, [check]);
  const isFailed = failed !== null;
  useEffect(() => { if (isFailed) lookForNewest(); }, [isFailed]);

  if (failed === null) {
    return retrying || waiting ? <OpeningRecords /> : children;
  }
  return (
    <main className="screen fade-in">
      <p className="eyebrow">BEYOND // SYSTEM</p>
      <div role="alert">
        <h1 className="title">Your records didn&apos;t open</h1>
        <p className="card-body" style={{ marginBottom: 16 }}>BEYOND couldn&apos;t open the records saved on this phone. It hasn&apos;t deleted anything.</p>
      </div>
      <div className="card" style={{ borderColor: "var(--border-strong)" }}>
        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          <button type="button" className="btn-primary" style={{ flex: 1 }} disabled={retrying} onClick={() => { setRetrying(true); void check(); }}>{retrying ? "TRYING…" : "TRY AGAIN"}</button>
          <button type="button" className="btn-secondary" style={{ flex: 1 }} onClick={() => void reloadNewest()}>RELOAD APP</button>
        </div>
        <p className="card-body" style={{ marginBottom: 12 }}>If it still won&apos;t open: close BEYOND and Chrome fully, check the phone has free space, then restart the phone.</p>
        <p className="card-body">Don&apos;t uninstall BEYOND or clear its data or Chrome&apos;s. That can delete your records.</p>
        <p className="meta">What the phone said: {failed}</p>
      </div>
    </main>
  );
}
