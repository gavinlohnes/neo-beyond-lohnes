import { useEffect, useState } from "react";
import { BACKUP_RECORDED_EVENT, describeInsideBackup, getInsideBackupLine } from "../../../application/autoBackupQueries";

/**
 * EVOLUTION R6: one calm line under BACKUP when Inside's records haven't been in a backup for over 7 days, or ever. A
 * plain export leaves them out, so only a backup that carries them clears it. Nothing shows when Inside holds nothing
 * or the read fails.
 */
export function InsideBackupLine() {
  const [line, setLine] = useState<{ days: number | null } | null>(null);
  useEffect(() => {
    let live = true;
    const read = () => { void getInsideBackupLine().then((next) => { if (live) setLine(next); }, () => { if (live) setLine(null); }); };
    read();
    window.addEventListener(BACKUP_RECORDED_EVENT, read);
    window.addEventListener("focus", read);
    return () => { live = false; window.removeEventListener(BACKUP_RECORDED_EVENT, read); window.removeEventListener("focus", read); };
  }, []);
  if (!line) return null;
  return <p className="meta" data-inside-backup style={{ marginTop: 8, marginBottom: 0 }}>{describeInsideBackup(line)}</p>;
}
