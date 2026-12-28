import { useState } from "react";
import { unlockBackup } from "../../../application/driveBackup/backupKeys";
import { describeError } from "../../errorMessage";

/**
 * INSIDE-009: an encrypted backup file chosen from the phone. Unlocks it with the passphrase or recovery code, then
 * hands the ordinary backup file to the existing preview-and-confirm restore. Nothing is replaced here.
 */
export function LocalBackupUnlock({ file, onFile, onCancel, disabled }: { file: File; onFile: (file: File) => void; onCancel: () => void; disabled: boolean }) {
  const [kind, setKind] = useState<"passphrase" | "recovery">("passphrase");
  const [secret, setSecret] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function unlock() {
    if (!secret) return;
    setBusy(true); setMessage(null);
    try {
      const plain = await unlockBackup(new Uint8Array(await file.arrayBuffer()), secret, kind, file.name.replace(/\.beyond$/, ".json"));
      setSecret("");
      onFile(plain);
    } catch (e) {
      setMessage(e instanceof Error && e.message === "WRONG_SECRET" ? `That ${kind === "passphrase" ? "passphrase" : "recovery code"} didn't open it. Check it and try again.` : describeError(e, "Couldn't unlock this backup."));
    } finally { setBusy(false); }
  }
  const off = busy || disabled;
  return <form aria-label="Unlock encrypted backup" onSubmit={(e) => { e.preventDefault(); void unlock(); }} style={{ display: "grid", gap: 8, marginTop: 12 }}>
    <p className="meta" style={{ margin: 0 }}>This backup is encrypted. Unlock it to see what it holds before anything is replaced.</p>
    <label className="meta">
      {kind === "passphrase" ? "Passphrase" : "Recovery code"}
      <input className="input" type={kind === "passphrase" ? "password" : "text"} autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} />
    </label>
    <button type="button" className="backup-due__later" style={{ justifySelf: "start" }} onClick={() => { setKind(kind === "passphrase" ? "recovery" : "passphrase"); setSecret(""); }}>
      {kind === "passphrase" ? "USE RECOVERY CODE INSTEAD" : "USE PASSPHRASE INSTEAD"}
    </button>
    <div style={{ display: "flex", gap: 8 }}>
      <button type="submit" className="btn-secondary" style={{ width: "auto" }} disabled={off || !secret}>{busy ? "UNLOCKING…" : "UNLOCK"}</button>
      <button type="button" className="backup-due__later" disabled={busy} onClick={() => { setSecret(""); onCancel(); }}>BACK</button>
    </div>
    {message && <p className="meta" role="status" style={{ margin: 0 }}>{message}</p>}
  </form>;
}
