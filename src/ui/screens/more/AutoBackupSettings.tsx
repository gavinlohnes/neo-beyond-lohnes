import { useId, useRef, useState } from "react";
import {
  AUTO_BACKUP_INTERVALS,
  checkBackupFile,
  getAutoBackupPreference,
  getLastRestoreCheckAt,
  runRestoreDrill,
  setAutoBackupPreferenceAndReset,
  setDriveBackupWarningInterval,
  type AutoBackupPreference,
  type RestoreDrillResult,
} from "../../../application/autoBackupQueries";
import { RestoreDrillResultView } from "../../components/RestoreDrillResult";
import { describeError } from "../../errorMessage";
import { describeRestoreCheck } from "../../components/restoreCheckCopy";
import { DriveBackupSettings } from "./DriveBackupSettings";
import { getDriveBackupState } from "../../../application/driveBackup/driveBackupService";

/**
 * BACKUP-AUTO-001 (owner brief 2026-10-04, decision 2A): MORE → Data safety's
 * AUTOMATIC BACKUP row. Off by default. On: when a backup is due, TODAY
 * shows one line and BACK UP NOW opens the phone's share menu, where the
 * destination (Drive, Files, a file share) is picked. CHECK A BACKUP runs
 * the restore check on demand; TODAY also asks for it once a month.
 */
export function AutoBackupSettings({ onChanged }: { onChanged?: () => void } = {}) {
  const [preference, setPreference] = useState<AutoBackupPreference>(() => getAutoBackupPreference());
  const [driveOn, setDriveOn] = useState(() => getDriveBackupState().on);
  const [checkMessage, setCheckMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [drill, setDrill] = useState<RestoreDrillResult | null>(null);
  const [drilling, setDrilling] = useState(false);
  const [lastCheckAt, setLastCheckAt] = useState(() => getLastRestoreCheckAt());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const drillInputRef = useRef<HTMLInputElement>(null);
  const driveIntervalId = useId();

  function save(next: AutoBackupPreference) {
    setAutoBackupPreferenceAndReset(next);
    setPreference(next);
    onChanged?.();
  }

  async function handleCheck(file: File | undefined) {
    if (busy || !file) return;
    setBusy(true);
    try {
      setDrill(null);
      setCheckMessage(describeRestoreCheck(await checkBackupFile(file), file));
    } catch (e) {
      setCheckMessage(describeError(e, "Could not read that file."));
    } finally {
      setBusy(false);
      setLastCheckAt(getLastRestoreCheckAt());
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  /** GRAYSON-RESTORE-DRILL-001: a full trial restore into a scratch copy that is deleted afterwards. */
  async function handleDrill(file: File | undefined) {
    if (busy || !file) return;
    setBusy(true);
    setDrilling(true);
    setCheckMessage(null);
    setDrill(null);
    try {
      setDrill(await runRestoreDrill(file));
    } catch (e) {
      setCheckMessage(describeError(e, "Could not try that backup."));
    } finally {
      setBusy(false);
      setDrilling(false);
      setLastCheckAt(getLastRestoreCheckAt());
      if (drillInputRef.current) drillInputRef.current.value = "";
    }
  }

  return (
    <div className="equipment-row">
      <p className="tool-label" style={{ marginBottom: 4 }}>AUTOMATIC BACKUP</p>
      <p className="card-body" style={{ marginBottom: 8 }}>
        {!preference.enabled ? "Off." : driveOn ? "On, once a day to Google Drive." : `On, every ${describeInterval(preference.everyDays)}.`}
      </p>
      <p className="meta" style={{ marginBottom: 8 }}>
        {driveOn
          ? "When one is due, TODAY asks when you open BEYOND, and it goes to Google Drive, locked. SHARE BACKUP above still works any time."
          : "When one is due, TODAY asks when you open BEYOND. You pick where it goes in your phone's share menu: Drive, Files or a file share."}
      </p>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <button className="btn-secondary" style={{ width: "auto" }} onClick={() => save({ ...preference, enabled: !preference.enabled })}>
          {preference.enabled ? "TURN OFF" : "TURN ON"}
        </button>
        {preference.enabled && !driveOn && (
          <select
            aria-label="Back up every"
            value={preference.everyDays}
            onChange={(e) => save({ ...preference, everyDays: Number(e.target.value) })}
          >
            {AUTO_BACKUP_INTERVALS.map((days) => (
              <option key={days} value={days}>
                Every {describeInterval(days)}
              </option>
            ))}
          </select>
        )}
      </div>
      {driveOn && <div className="field" style={{ marginTop: 12 }}>
        <label htmlFor={driveIntervalId}>Show stale Drive backup warning after</label>
        <select className="input" id={driveIntervalId} value={preference.everyDays} onChange={(e) => {
          const days = AUTO_BACKUP_INTERVALS.find((interval) => String(interval) === e.target.value);
          if (days === undefined) return;
          setPreference(setDriveBackupWarningInterval(days));
          onChanged?.();
        }}>
          {AUTO_BACKUP_INTERVALS.map((days) => <option key={days} value={days}>{days + 1} days</option>)}
        </select>
      </div>}
      <p className="meta" style={{ marginTop: 12, marginBottom: 8 }}>
        Check a backup file reads back correctly, or try a full restore into a trial copy that is deleted afterwards.
        Nothing on this phone changes.{lastCheckAt !== null && ` Last checked ${formatCheckDate(lastCheckAt)}.`}
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button className="btn-secondary" style={{ width: "auto" }} disabled={busy} onClick={() => fileInputRef.current?.click()}>
          CHECK A BACKUP
        </button>
        <button className="btn-secondary" style={{ width: "auto" }} disabled={busy} onClick={() => drillInputRef.current?.click()}>
          {drilling ? "TRYING…" : "TRY A FULL RESTORE"}
        </button>
      </div>
      <input
        ref={fileInputRef}
        type="file"
        hidden
        aria-label="Choose a backup file to check"
        onChange={(e) => void handleCheck(e.target.files?.[0])}
      />
      <input
        ref={drillInputRef}
        type="file"
        hidden
        aria-label="Choose a backup file to try a full restore with"
        onChange={(e) => void handleDrill(e.target.files?.[0])}
      />
      {drill && <RestoreDrillResultView result={drill} />}
      {checkMessage && (
        <p className="meta" role="status" style={{ marginTop: 8, marginBottom: 0 }}>
          {checkMessage}
        </p>
      )}
      <DriveBackupSettings onChanged={() => { setPreference(getAutoBackupPreference()); setDriveOn(getDriveBackupState().on); setLastCheckAt(getLastRestoreCheckAt()); onChanged?.(); }} />
    </div>
  );
}

function formatCheckDate(at: number): string {
  // The same day-month form as the Drive row's "Last backup" beside it.
  return new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function describeInterval(days: number): string {
  return days === 1 ? "day" : `${days} days`;
}
