import { useEffect, useState } from "react";
import { encryptedBackupFile, hasBackupKey, markEncryptedBackupSaved } from "../../../application/driveBackup/backupKeys";
import { describeError } from "../../errorMessage";

/**
 * INSIDE-009 (wellbeing plan, P5): a plain backup file leaves Inside records out. This row is the one way to take
 * them in a file: the whole backup, locked with his Drive backup key, so only his passphrase or recovery code opens
 * it. Shown only once that key exists. BEYOND sends it nowhere; the phone's share menu or a download hands it to him.
 */
export function EncryptedBackupRow({ disabled }: { disabled: boolean }) {
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  useEffect(() => { let live = true; void hasBackupKey().then((k) => { if (live) setHasKey(k); }, () => { if (live) setHasKey(false); }); return () => { live = false; }; }, []);
  if (hasKey === null) return null;
  if (!hasKey) return <p className="meta" style={{ marginTop: 8, marginBottom: 0 }}>Inside records stay out of these files. Set up Google Drive backup to also save them in a file locked with your passphrase.</p>;

  async function go() {
    setBusy(true); setSaid(null);
    try {
      const file = await encryptedBackupFile();
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean; share?: (d: { files: File[]; title?: string }) => Promise<void> };
      if (nav.canShare?.({ files: [file] }) && nav.share) {
        await nav.share({ files: [file], title: "BEYOND encrypted backup" });
        setSaid("Sent to your share menu. Your passphrase or recovery code opens it.");
      } else {
        const url = URL.createObjectURL(file);
        const a = document.createElement("a"); a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
        // EVOLUTION R7: revoking at once can cut the download short; the link lives a minute.
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
        setSaid("Encrypted backup downloaded. Your passphrase or recovery code opens it.");
      }
      markEncryptedBackupSaved();
    } catch (e) {
      if (e instanceof Error && e.message === "BACKUP_KEY_NOT_SET_UP") { setHasKey(false); return; }
      if ((e as { name?: string } | null)?.name !== "AbortError") setSaid(describeError(e, "Couldn't make the encrypted backup. Try again."));
    } finally { setBusy(false); }
  }

  return <div style={{ marginTop: 8 }}>
    <button className="btn-secondary" style={{ width: "100%" }} disabled={disabled || busy} onClick={() => void go()}>{busy ? "LOCKING…" : "BACKUP WITH INSIDE, ENCRYPTED"}</button>
    <p className="meta" style={{ marginTop: 4, marginBottom: 0 }}>Everything, Inside records and notes included, locked with your Drive backup passphrase.</p>
    {said && <p className="meta" role="status" style={{ marginTop: 4, marginBottom: 0 }}>{said}</p>}
  </div>;
}
