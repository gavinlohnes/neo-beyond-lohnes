import { ThisWeek } from "./ThisWeek";
import { ShortDaysRow } from "../review/ShortDaysRow";
import { RecoveryComparison } from "./RecoveryComparison";
import { useEffect, useState } from "react";
import { describeError } from "../../errorMessage";
import { getWeeklySummary, type WeeklySummary } from "../../../application/weeklyQueries";
import { describePersonalRecord } from "../../../application/personalRecordQueries";
import { formatShortDate } from "../../../application/bodyTrendQueries";
import { formatUsd } from "../body/quitCopy";
import { dayAfterShotWords } from "../../../domain/body/shotLog";
import { describeExpenditure, describeGarminBurned } from "./weeklyCopy";
import { describeBurdenLine, describeFindings, describeWaitingFindings } from "./weeklyCopy";
import { PersonalBaselines } from "./PersonalBaselines";
import { Ribbon } from "./Ribbon";
import { HeatGrid } from "./HeatGrid";
import { MirrorView } from "./MirrorView";
import { ReportView } from "../report/ReportView";
import { WeekAheadView } from "./WeekAheadView";
import { WeeklyInterviewView } from "./WeeklyInterviewView";
import { FieldDisclosure } from "../../components/FieldDisclosure";
import { InsideThisWeek } from "./InsideThisWeek";

/**
 * Drop 7 (weekly check-in, owner approval 2026-10-01): one quiet, read-only
 * page over the last 7 days — weight, training, quit tracker, protein. Facts
 * and trends only (ROADMAP 1.0 "adherence-neutral" rule): a thin section
 * says "not enough data yet" rather than grading anything, and nothing here
 * compares against a target in a way that reads as pass/fail.
 */
/** Keeps a big week calm: the best PR per exercise, at most this many lines. */
const MAX_RECORD_LINES = 5;

/** REFLECT-001: openInterviewKey opens the interview straight away (a new key opens it again); onOpenDelta shows all of DELTA. */
export type WeeklyCalendarDestination = "Calendar export" | "Google Calendar sync" | "Family calendar";
export function WeeklyCheckInScreen({ now, openInterviewKey, calendarRequest, onOpenDelta, onOpenPatterns, onOpenPlanItem, onOpenPlans, onOpenWeekPlanner }: { now?: Date; openInterviewKey?: number | undefined; calendarRequest?: { key: number; panel: WeeklyCalendarDestination } | null; onOpenDelta?: () => void; onOpenPatterns?: () => void; onOpenPlanItem?: (obligationId: string) => void; onOpenPlans?: () => void; onOpenWeekPlanner?: () => void } = {}) {
  const [summary, setSummary] = useState<WeeklySummary | null>(null);
  const [showDays, setShowDays] = useState(false);
  const [shownDays, setShownDays] = useState<WeeklySummary["logging"]["short"]>([]);
  const [readError, setReadError] = useState<string | null>(null);
  const [readKey, setReadKey] = useState(0);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [gridOpen, setGridOpen] = useState(false);
  const [mirrorOpen, setMirrorOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [weekAheadOpen, setWeekAheadOpen] = useState(false);
  const [calendarPanel, setCalendarPanel] = useState<{ key: number; panel: WeeklyCalendarDestination } | null>(null);
  function openCalendar(panel: WeeklyCalendarDestination) {
    setWeekAheadOpen(true);
    setCalendarPanel((previous) => ({ key: (previous?.key ?? 0) + 1, panel }));
  }
  useEffect(() => {
    if (calendarRequest) openCalendar(calendarRequest.panel);
  }, [calendarRequest?.key]);
  const [interviewOpen, setInterviewOpen] = useState(openInterviewKey !== undefined);
  useEffect(() => { if (openInterviewKey !== undefined) setInterviewOpen(true); }, [openInterviewKey]);

  useEffect(() => {
    let current = true;
    // A previous window's figures are not evidence for an in-flight or failed read.
    setSummary(null);
    setReadError(null);
    void getWeeklySummary(now)
      .then((next) => {
        if (current) setSummary(next);
      })
      .catch((error) => {
        if (current) setReadError(describeError(error, "Could not read the weekly summary."));
      });
    return () => {
      current = false;
    };
  }, [now, readKey]);

  return (
    <div className="screen">
      <h1 className="eyebrow">YOU // WEEKLY CHECK-IN</h1>
      <p className="meta" style={{ marginBottom: 16 }}>The last 7 days. Some sections, like LAST 28 DAYS, look further back.</p>
      {readError && <div><p role="alert">{readError} Weekly information is unavailable.</p><button type="button" className="btn-secondary" onClick={() => { setReadError(null); setReadKey((key) => key + 1); }}>RETRY WEEKLY</button></div>}
      {!summary ? (
        !readError && <p className="empty-state" role="status">Loading…</p>
      ) : (
        <>
          <Section label="FOOD LOGGING">
            <p className="meta">Food is logged on {summary.logging.logged} of the last 7 days{summary.logging.enough
              ? ". That's enough for the numbers."
              : ", so the burn estimate is working from less. Fill in or mark the short days and it firms up."}</p>
            {(!summary.logging.enough || showDays) && <FieldDisclosure summary={showDays ? "HIDE THE DAYS" : "SHOW THE DAYS"} open={showDays} onToggle={(open) => { setShowDays(open); if (open) setShownDays(summary.logging.short); }}>
              {showDays && (shownDays.length
                ? <ShortDaysRow days={shownDays} onChanged={() => { void getWeeklySummary(now).then(setSummary).catch(() => {}); }} />
                : <p className="meta">No short logged days to mark here. Days with no food recorded do not count.</p>)}
            </FieldDisclosure>}
          </Section>
          {/* BIG-IDEAS-001 item 5: the week as recorded and a short interview; saves only on CONFIRM. */}
          <Section label="WEEKLY INTERVIEW">
            <p className="meta" style={{ margin: "0 0 8px" }}>Your week as recorded, then a few short questions. Nothing saves until you confirm.</p>
            <FieldDisclosure summary={interviewOpen ? "HIDE INTERVIEW" : "OPEN WEEKLY INTERVIEW"} open={interviewOpen} onToggle={setInterviewOpen}>
              {interviewOpen && <WeeklyInterviewView now={now} {...(onOpenDelta ? { onOpenDelta } : {})} {...(onOpenPatterns ? { onOpenPatterns } : {})} {...(onOpenPlanItem ? { onOpenPlanItem } : {})} />}
            </FieldDisclosure>
          </Section>

          {/* The Ribbon (2026-10-03): the last 28 lived days at a glance, above the week's numbers. */}
          <Section label="LAST 28 DAYS">
            <Ribbon days={summary.ribbon.days} templateLabels={summary.ribbon.templateLabels} proteinTargetG={summary.ribbon.proteinTargetG} />
            {/* VIEWS-001: the 12-week training grid, one tap down. */}
            <FieldDisclosure summary={gridOpen ? "HIDE 12 WEEKS" : "SHOW 12 WEEKS"} open={gridOpen} onToggle={setGridOpen}>
              {gridOpen && <HeatGrid now={now} />}
            </FieldDisclosure>
          </Section>

          {/* INSIDE round 2, pick 4 (Gavin, 2026-12-26): what he recorded in INSIDE this week, folded and read only when opened. */}
          <Section label="INSIDE THIS WEEK">
            <InsideThisWeek now={now} />
          </Section>

          {/* MIRROR-001: you now vs 30 and 90 days ago, one tap down. */}
          <Section label="MIRROR">
            <FieldDisclosure summary={mirrorOpen ? "HIDE MIRROR" : "SHOW MIRROR"} open={mirrorOpen} onToggle={setMirrorOpen}>
              {mirrorOpen && <MirrorView now={now} />}
            </FieldDisclosure>
          </Section>

          {/* REPORT-001: the Briefing / After Action Report, any time, one tap down. */}
          <Section label="REPORT">
            <FieldDisclosure summary={reportOpen ? "HIDE REPORT" : "SHOW REPORT"} open={reportOpen} onToggle={setReportOpen}>
              {reportOpen && <ReportView now={now} />}
            </FieldDisclosure>
          </Section>

          {/* WEEKAHEAD-001: read-only suggestions from the saved schedule and locked rotation. */}
          <Section label="WEEK AHEAD">
            <div role="group" aria-label="Week ahead tools">
              {onOpenWeekPlanner && <button type="button" className="btn-secondary" onClick={onOpenWeekPlanner}>Week planner</button>}
              <button type="button" className="btn-secondary" onClick={() => openCalendar("Calendar export")}>Calendar export</button>
              <button type="button" className="btn-secondary" onClick={() => openCalendar("Google Calendar sync")}>Google Calendar</button>
              <button type="button" className="btn-secondary" onClick={() => openCalendar("Family calendar")}>Family calendar</button>
            </div>
            <FieldDisclosure summary={weekAheadOpen ? "HIDE WEEK AHEAD" : "SHOW WEEK AHEAD"} open={weekAheadOpen} onToggle={setWeekAheadOpen}>
              {weekAheadOpen && <WeekAheadView now={now} panelRequest={calendarPanel} {...(onOpenWeekPlanner ? { onOpenWeekPlanner } : {})} {...(onOpenPlanItem ? { onOpenPlanItem } : {})} {...(onOpenPlans ? { onOpenPlans } : {})} />}
            </FieldDisclosure>
          </Section>

          {/* Read-only findings (2026-10-03): counts over longer windows, never a cause or a rule. */}
          <Section label="FINDINGS">
            {describeFindings(summary.findings.findings, summary.findings.exerciseNames).map((copy) => (
              <div key={copy.key} data-finding={copy.key} style={{ marginBottom: 12 }}>
                <p className="meta-strong" style={{ margin: 0, color: "var(--text-1)" }}>{copy.title}</p>
                {copy.lines.map((line) => (
                  <p key={line} className="meta" style={{ margin: 0, color: "var(--text-2)" }}>{line}</p>
                ))}
                {copy.basis && <p className="meta" style={{ margin: "2px 0 0" }}>{copy.basis}</p>}
              </div>
            ))}
            {describeWaitingFindings(summary.findings.waiting) && (
              <p className="meta" style={{ margin: 0 }}>{describeWaitingFindings(summary.findings.waiting)}</p>
            )}
          </Section>

          {/* FOUNDATION-A-F1: the last 7 finished lived days against Gavin's own usual — read-only, neutral words, no color. */}
          <Section label="YOUR USUAL">
            <PersonalBaselines baselines={summary.baselines} />
          </Section>

          <Section label="WEIGHT">
            {summary.weight.avgLbs === undefined ? (
              <p className="meta">Not enough data yet — no weigh-ins this week.</p>
            ) : (
              <>
                <p className="recommendation-title" style={{ marginBottom: 2 }}>
                  Avg {summary.weight.avgLbs.toFixed(1)} lb
                  {summary.weight.changeLbs !== undefined && Math.abs(summary.weight.changeLbs) >= 0.05
                    ? ` · ${summary.weight.changeLbs < 0 ? "down" : "up"} ${Math.abs(summary.weight.changeLbs).toFixed(1)}`
                    : summary.weight.changeLbs !== undefined
                      ? " · same as last week"
                      : ""}
                </p>
                <p className="meta" style={{ margin: 0 }}>
                  {summary.weight.weighIns} {summary.weight.weighIns === 1 ? "weigh-in" : "weigh-ins"}
                  {summary.weight.changeLbs === undefined ? " · no weigh-ins the week before to compare" : " · vs the week before"}
                </p>
                {summary.weight.projection.kind === "DATE" && (
                  <p className="meta" style={{ margin: "4px 0 0" }}>
                    Goal {summary.weight.goalWeightLbs} lb — at this pace, about {formatShortDate(summary.weight.projection.date)}
                  </p>
                )}
                {summary.weight.projection.kind === "REACHED" && (
                  <p className="meta" style={{ margin: "4px 0 0" }}>At or past your goal of {summary.weight.goalWeightLbs} lb</p>
                )}
              </>
            )}
          </Section>

          <Section label="TRAINING">
            {/* DENSITY-001: an empty week reads in words, like WEIGHT and PROTEIN, not as "0 workouts". */}
            {summary.training.workouts === 0 && summary.training.records.length === 0 ? <p className="meta">No workouts this week.</p> :
            <p className="recommendation-title" style={{ marginBottom: 2 }}>
              {summary.training.workouts} {summary.training.workouts === 1 ? "workout" : "workouts"}
              {summary.training.records.length > 0
                ? ` · ${summary.training.records.length} ${summary.training.records.length === 1 ? "PR" : "PRs"}`
                : ""}
            </p>}
            {summary.training.records.slice(0, MAX_RECORD_LINES).map((r) => (
              <p key={r.exerciseName} className="meta" style={{ margin: 0 }}>
                {r.exerciseName}: {describePersonalRecord(r.record).replace("NEW PR — ", "")}
              </p>
            ))}
            {summary.training.records.length > MAX_RECORD_LINES && (
              <p className="meta" style={{ margin: 0 }}>and {summary.training.records.length - MAX_RECORD_LINES} more</p>
            )}
            <FieldDisclosure summary={recoveryOpen ? "HIDE TRAINING AND RECOVERY" : "COMPARE TRAINING AND RECOVERY"} open={recoveryOpen} onToggle={setRecoveryOpen}>
              {recoveryOpen && <RecoveryComparison now={now} />}
            </FieldDisclosure>
          </Section>

          {summary.quit && (
            <Section label={`QUIT: ${summary.quit.habitName.toUpperCase()}`}>
              <p className="recommendation-title" style={{ marginBottom: 2 }}>
                {summary.quit.cleanDays} of 7 days clean
              </p>
              {summary.quit.savedUsd !== undefined && (
                <p className="meta" style={{ margin: 0 }}>{formatUsd(summary.quit.savedUsd)} saved</p>
              )}
            </Section>
          )}

          {/* GRAYSON-SHOT-LOG-001 L15b: only while Shot log is on. Facts from his own logs; no grade. */}
          {summary.shots && (
            <Section label="SHOTS">
              <p className="recommendation-title" style={{ marginBottom: 2 }}>
                {summary.shots.shots.length
                  ? summary.shots.shots.map((s) => `${formatShortDate(s.takenAt)} · ${s.dose}`).join("; ")
                  : "No shot logged this week"}
              </p>
              {summary.shots.top.map((r) => (
                <p key={r.id} className="meta" style={{ margin: 0 }}>
                  {r.name}: highest {r.highest}, average {r.average}{r.highestDay !== null ? ` · ran highest on ${dayAfterShotWords(r.highestDay)}` : ""}
                </p>
              ))}
              {!summary.shots.top.length && <p className="meta" style={{ margin: 0 }}>No side effects rated this week</p>}
              {summary.shots.foodNoiseAverage !== null && <p className="meta" style={{ margin: 0 }}>Food noise: average {summary.shots.foodNoiseAverage} of 10</p>}
            </Section>
          )}

          <Section label="PROTEIN">
            {summary.protein.avgGrams === undefined ? (
              <p className="meta">Not enough data yet — no protein logged this week.</p>
            ) : (
              <>
                <p className="recommendation-title" style={{ marginBottom: 2 }}>
                  Avg {Math.round(summary.protein.avgGrams)} g a day
                </p>
                <p className="meta" style={{ margin: 0 }}>
                  Over {summary.protein.daysLogged} logged {summary.protein.daysLogged === 1 ? "day" : "days"}
                  {summary.protein.targetGrams !== undefined ? ` · target ${summary.protein.targetGrams} g` : ""}
                </p>
              </>
            )}
          </Section>

          {/* Drop 6: a read-only estimated range. Only the calorie proposal below reads it (TARGET-PROPOSAL-001). */}
          <Section label="EXPENDITURE">
            {(() => {
              const copy = describeExpenditure(summary.expenditure);
              return (
                <>
                  {copy.headline && <p className="recommendation-title" style={{ marginBottom: 2 }}>{copy.headline}</p>}
                  <p className="meta" style={{ margin: 0 }}>{copy.detail}</p>
                  {summary.garminBurned && <p className="meta" data-garmin-burned style={{ margin: "6px 0 0" }}>{describeGarminBurned(summary.garminBurned)}</p>}
                </>
              );
            })()}
          </Section>

          {/* GRAYSON-PLATEAU-001 L6b: THIS WEEK (was CALORIES FOR THIS WEEK): the stall check's one fix, else the calorie proposal. */}
          <Section label="THIS WEEK">
            <ThisWeek summary={summary} onChanged={() => { void getWeeklySummary(now).then(setSummary).catch(() => {}); }} />
          </Section>

          {/* Drop 1 (Burden Meter): one neutral, read-only line. */}
          <Section label="BURDEN">
            <p className="meta" style={{ margin: 0 }}>{describeBurdenLine(summary.burden)}</p>
          </Section>
        </>
      )}
    </div>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="equipment-row" aria-label={label}>
      <p className="tool-label" style={{ marginBottom: 6 }}>{label}</p>
      {children}
    </section>
  );
}
