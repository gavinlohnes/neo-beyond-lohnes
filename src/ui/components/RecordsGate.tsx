import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { openRecords } from "../../application/openRecords";
import { lookForNewest, reloadNewest } from "../reloadNewest";

/**
 * GRAYSON-DATA-WONT-OPEN-001 (EVOLUTION-BACKLOG R8): when his records can't be opened, say so, instead of a TODAY that
 * looks as if nothing was ever recorded. The app starts as always while the check runs, so a normal start waits for
 * nothing. After a failed try the app is taken down until they open, so it starts fresh and reads everything again.
 * The screen deletes, repairs and clears nothing.
 */
export function RecordsGate({ children }: { children: ReactNode }) {
  const [failed, setFailed] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const mounted = useRef(false);
  const check = useCallback(async () => {
    const result = await openRecords(() => { if (mounted.current) setRetrying(true); });
    if (!mounted.current) return;
    setRetrying(false);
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
    return retrying ? <main className="screen"><p className="eyebrow">BEYOND // SYSTEM</p><p className="card-body" role="status">Opening your records…</p></main> : children;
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
          <button type="button" className="btn-secondary" style={{ flex: 1 }} disabled={retrying} onClick={() => void reloadNewest()}>RELOAD APP</button>
        </div>
        <p className="card-body" style={{ marginBottom: 12 }}>If it still won&apos;t open: close BEYOND and Chrome fully, check the phone has free space, then restart the phone.</p>
        <p className="card-body">Don&apos;t uninstall BEYOND or clear its data or Chrome&apos;s. That can delete your records.</p>
        <p className="meta">What the phone said: {failed}</p>
      </div>
    </main>
  );
}
