import { useEffect, useState } from "react";
import { ArrowUpRight, CalendarDays, ChevronRight, HardDriveDownload, MessageCircle, Moon, Search, Watch } from "lucide-react";
import { getSystemsOverview, type SystemsOverview } from "../../../application/systemsOverviewQueries";
import { formatDriveBackupAt, type getBackupStatus } from "../../../application/autoBackupQueries";
import { readAlfredKey } from "../../components/AlfredSheet";
import "./systemsHome.css";
import "./moreFoundation.css";
import { CommandBar } from "../../foundation/primitives";

/**
 * MORE-HOME-001 (Gavin, 2026-11-09: "Redo more", in the YOUR LIFE style): MORE opens like YOUR LIFE —
 * the date, YOUR SYSTEMS., two actions, then one card per system saying how it is doing in a line with
 * one action, then a row per area that opens it. Everything below is unchanged; nothing is removed.
 * Status is only what was recorded: unknown reads as unknown, never as fine.
 */
export interface SystemsHomeArea { group: string; hint: string }

export function SystemsHome({ inYou = false, active, refreshKey, areas, busy, backup, backupStatus, onFileFallback, onBackUp, onSearch, onArea, onGarmin, onSchedule, onWorkRecord, onNights, onDriveSettings }: {
  inYou?: boolean;
  active: boolean;
  refreshKey: number;
  areas: readonly SystemsHomeArea[];
  busy: boolean;
  backup: ReturnType<typeof getBackupStatus>;
  backupStatus: string | null;
  onFileFallback?: (() => void) | undefined;
  onBackUp: () => void;
  onSearch: () => void;
  onArea: (group: string) => void;
  onGarmin: () => void;
  onSchedule: () => void;
  /** GRAYSON-WORK-RECORD-001: MORE · Work record, beside Work schedule. */
  onWorkRecord?: () => void;
  /** GRAYSON-SHIFT-TIMELINE-001 slice C: YOU › NIGHTS. */
  onNights?: () => void;
  /** Opens Backup & recovery's automatic backups, where Drive's RECONNECT lives. */
  onDriveSettings: () => void;
}) {
  const [overview, setOverview] = useState<SystemsOverview | null | "ERROR">(null);
  useEffect(() => {
    if (!active) return;
    let live = true;
    void getSystemsOverview().then((next) => { if (live) setOverview(next); }).catch(() => { if (live) setOverview("ERROR"); });
    return () => { live = false; };
  }, [active, refreshKey]);
  const now = new Date();
  const hasAlfredKey = Boolean(readAlfredKey());
  const facts = overview === "ERROR" ? null : overview;
  const backupAction = backup.drive.on && (backup.stale || backup.drive.failure === "FAILED")
    ? { label: "Back up now", onClick: onBackUp, disabled: busy }
    : backup.drive.on && backup.drive.failure === "PAUSED"
      ? { label: "Reconnect Drive", onClick: onDriveSettings, disabled: busy }
      : undefined;

  return (
    <div className={inYou ? "sys-home sys-home--you" : "sys-home"}>
      {/* VISUAL-FOUNDATION-004 (Gavin, 2026-11-14): the hero is the foundation's command bar, as on BODY, TRAIN and TODAY.
          YOUR SYSTEMS. stays the heading for screen readers; the purpose line, both actions and the status stay. */}
      {/* YOU Layout A (Gavin, 2026-12-13, spec items 10-12): on YOU there is no second hero or search button: the header's
          search is the one way to find anything. How things are comes first, then the areas. MORE keeps its own hero. */}
      {inYou ? <h2 id="sys-home-title" className="sys-you-title">YOU // SYSTEMS</h2> : <>
      <section className="bf sys-hero sys-hero--bar" aria-labelledby="sys-home-title">
        <h2 id="sys-home-title" className="visually-hidden">YOUR SYSTEMS.</h2>
        <CommandBar eyebrow={inYou ? "YOU // SYSTEMS" : "MORE // SYSTEMS"} context={<>
          <p className="bf-bar__day" data-more-day><span className="bf-bar__date">{now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).toUpperCase()}</span></p>
          <p className="sys-intro">Everything that keeps BEYOND running, in one place.</p>
        </>} />
        <div className="sys-hero-actions">
          {!inYou && <button type="button" className="sys-primary" disabled={busy} onClick={onBackUp}><HardDriveDownload size={20} aria-hidden="true" />{backup.drive.on ? "Back up to Drive" : "Back up my data"}</button>}
          <button type="button" onClick={onSearch}><Search size={20} aria-hidden="true" />Find anything</button>
        </div>
        {!inYou && backupStatus && <p role="status" className="sys-caption">{backupStatus}</p>}
        {!inYou && onFileFallback && <button type="button" className="btn-secondary sys-backup-fallback" disabled={busy} onClick={onFileFallback}>SAVE A FILE INSTEAD</button>}
      </section>

      </>}
      {inYou && <>
      <section className="bf sys-section sys-section--status" aria-labelledby="sys-status-title">
        <p className="sys-eyebrow">HOW THINGS ARE</p>
        <h3 id="sys-status-title">Status</h3>
        <ul className="sys-cards">
          <li><StatusCard icon={<HardDriveDownload size={22} />} name="Backup" line={describeBackup(backup)} warning={backup.stale} action={backupAction} /></li>
          <li><StatusCard icon={<Watch size={22} />} name="Garmin" line={describeGarmin(overview, now)} action={{ label: "Sync or import", onClick: onGarmin }} /></li>
          <li><StatusCard icon={<CalendarDays size={22} />} name="Work schedule" line={describeSchedule(overview)} action={{ label: "Open schedule", onClick: onSchedule }} /></li>
          {onWorkRecord && <li><StatusCard icon={<CalendarDays size={22} />} name="Work record" line="Training hours, certifications, court and training dates, and milestones." action={{ label: "Open work record", onClick: onWorkRecord }} /></li>}
          {onNights && <li><StatusCard icon={<Moon size={22} />} name="Nights" line="Every work night of the last 8 weeks: in, out, how you named it, and the sleep after." action={{ label: "Open nights", onClick: onNights }} /></li>}
          <li><StatusCard icon={<MessageCircle size={22} />} name="Delta" line={hasAlfredKey ? "Your Claude key is on this phone." : "No Claude key on this phone. BEYOND works without it."} /></li>
          {facts?.calendar.connected && <li><StatusCard icon={<CalendarDays size={22} />} name="Google Calendar" line={facts.calendar.lastSyncAt ? `Connected · synced ${since(Date.parse(facts.calendar.lastSyncAt), now)}.` : "Connected · not synced yet."} /></li>}
        </ul>
      </section>

      <nav className="sys-area-nav" aria-label={inYou ? "YOU areas" : "MORE areas"}>
        {areas.map((area) => (
          <button type="button" key={area.group} title={area.hint} onClick={() => onArea(area.group)}>
            <span>{area.group}</span><ChevronRight size={18} aria-hidden="true" />
          </button>
        ))}
      </nav>

      </>}
      {!inYou && <>
      <nav className="sys-area-nav" aria-label={inYou ? "YOU areas" : "MORE areas"}>
        {areas.map((area) => (
          <button type="button" key={area.group} title={area.hint} onClick={() => onArea(area.group)}>
            <span>{area.group}</span><ChevronRight size={18} aria-hidden="true" />
          </button>
        ))}
      </nav>

      <section className="bf sys-section sys-section--status" aria-labelledby="sys-status-title">
        <p className="sys-eyebrow">HOW THINGS ARE</p>
        <h3 id="sys-status-title">Status</h3>
        <ul className="sys-cards">
          <li><StatusCard icon={<HardDriveDownload size={22} />} name="Backup" line={describeBackup(backup)} warning={backup.stale} action={backupAction} /></li>
          <li><StatusCard icon={<Watch size={22} />} name="Garmin" line={describeGarmin(overview, now)} action={{ label: "Sync or import", onClick: onGarmin }} /></li>
          <li><StatusCard icon={<CalendarDays size={22} />} name="Work schedule" line={describeSchedule(overview)} action={{ label: "Open schedule", onClick: onSchedule }} /></li>
          {onWorkRecord && <li><StatusCard icon={<CalendarDays size={22} />} name="Work record" line="Training hours, certifications, court and training dates, and milestones." action={{ label: "Open work record", onClick: onWorkRecord }} /></li>}
          {onNights && <li><StatusCard icon={<Moon size={22} />} name="Nights" line="Every work night of the last 8 weeks: in, out, how you named it, and the sleep after." action={{ label: "Open nights", onClick: onNights }} /></li>}
          <li><StatusCard icon={<MessageCircle size={22} />} name="Delta" line={hasAlfredKey ? "Your Claude key is on this phone." : "No Claude key on this phone. BEYOND works without it."} /></li>
          {facts?.calendar.connected && <li><StatusCard icon={<CalendarDays size={22} />} name="Google Calendar" line={facts.calendar.lastSyncAt ? `Connected · synced ${since(Date.parse(facts.calendar.lastSyncAt), now)}.` : "Connected · not synced yet."} /></li>}
        </ul>
      </section>

      </>}
    </div>
  );
}

function StatusCard({ icon, name, line, action, warning = false }: { icon: React.ReactNode; name: string; line: string; warning?: boolean; action?: { label: string; onClick: () => void; disabled?: boolean } | undefined }) {
  return (
    <article className="sys-card" aria-label={name}>
      <span className="sys-card__icon" aria-hidden="true">{icon}</span>
      <div>
        <h4>{name}</h4>
        <p className={warning ? "sys-card__warning" : undefined}>{line}</p>
        {action && <button type="button" disabled={action.disabled} onClick={action.onClick}>{action.label}<ArrowUpRight size={18} aria-hidden="true" /></button>}
      </div>
    </article>
  );
}

/** "2h ago", "3 days ago". */
export function since(at: number, now: Date): string {
  const minutes = Math.max(0, Math.round((now.getTime() - at) / 60_000));
  if (minutes < 60) return minutes <= 1 ? "just now" : `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 36) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days} days ago`;
}

type Overview = SystemsOverview | null | "ERROR";
const UNREAD = "Couldn't read status. Your records are unchanged.";

function describeBackup({ drive, daysSinceLastBackup }: ReturnType<typeof getBackupStatus>): string {
  if (drive.on) {
    const last = drive.lastSuccessAt ? `last backup ${formatDriveBackupAt(drive.lastSuccessAt, true)}` : "no backup yet";
    const attempt = drive.failure === "PAUSED" ? " · paused until you reconnect"
      : drive.failure === "FAILED" ? " · last attempt didn't finish" : "";
    return `Google Drive, locked · ${last}${attempt}.`;
  }
  if (daysSinceLastBackup === null) return "No backup on record yet.";
  return daysSinceLastBackup === 0 ? "Last backup today." : `Last backup ${daysSinceLastBackup === 1 ? "1 day" : `${daysSinceLastBackup} days`} ago.`;
}

export function describeSchedule(overview: Overview): string {
  if (overview === "ERROR") return UNREAD;
  if (!overview) return "Reading…";
  if (overview.scheduleSaved === undefined) return "Couldn't read your schedule.";
  return overview.scheduleSaved ? "Your saved shifts decide work days and days off." : "Not saved yet. BEYOND won't decide your work days from a schedule until you save yours.";
}

export function describeGarmin(overview: Overview, now: Date): string {
  if (overview === "ERROR") return UNREAD;
  if (!overview) return "Reading…";
  if (overview.garminAsOf === undefined) return "Couldn't read Garmin data.";
  if (overview.garminAsOf === null) return "No Garmin data imported yet.";
  return `Last Garmin data from ${since(overview.garminAsOf, now)}.`;
}
