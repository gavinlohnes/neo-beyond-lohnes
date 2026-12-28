import type { WeeklyCalendarDestination } from "./WeeklyCheckInScreen";
import { CalendarExportPanel } from "./CalendarExportPanel";
import { useEffect, useId, useRef, useState } from "react";
import { getWeekAhead, getWeekComingUp, getWeekTasks, type WeekAhead, type WeekTasksDay } from "../../../application/weekAheadQueries";
import type { Obligation } from "../../../domain/intent/types";
import "./weekComingUp.css";
import { askAlfred, PLAN_MY_WEEK_ASK } from "../../components/AlfredSheet";
import { readCachedGoogleEvents, type GoogleCalendarEvent } from "../../../application/googleCalendar";
import { GoogleCalendarPanel } from "./GoogleCalendarPanel";
import { FamilyCalendarPanel } from "./FamilyCalendarPanel";
import { ShiftWhatIfPanel } from "./ShiftWhatIfPanel";
import { ConfirmChangeOffer, ConfirmedChangesList } from "./ScheduleExceptionControls";
import type { WhatIfChange } from "../../../application/shiftWhatIf";
import { getWeekEnergyForecast, type WeekEnergyForecast } from "../../../application/weekEnergyForecast";
import { ForecastActions, forecastLine, WeekEnergyForecastSummary } from "./WeekEnergyForecast";
import { createObligation } from "../../../application/intentCommands";
import { getPlanningTrainingConnection, type PlanningTrainingConnection } from "../../../application/planningTrainingConnection";
import { clock24 } from "../../formatTime";


function dayLabel(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function shiftLabel(hour: number): string {
  return `${String(hour).padStart(2, "0")}00 SHIFT`;
}

/** FORECAST-DECIDE-001: onOpenPlanItem / onOpenPlans let the forecast's suggestions open your plans; left out without them. */
/** OPERATOR-EXPERIENCE-001: onScheduleChanged tells a host (TODAY) that a confirmed change was saved, moved or cancelled. */
export function WeekAheadView({ now, panelRequest, onOpenPlanItem, onOpenPlans, onScheduleChanged, onOpenWeekPlanner }: { now?: Date | undefined; panelRequest?: { key: number; panel: WeeklyCalendarDestination } | null; onOpenPlanItem?: (id: string) => void; onOpenPlans?: () => void; onScheduleChanged?: () => void; onOpenWeekPlanner?: () => void }) {
  const [week, setWeek] = useState<WeekAhead | null>(null);
  const [tasks, setTasks] = useState<WeekTasksDay[] | null>(null);
  const [tasksFailed, setTasksFailed] = useState(false);
  const [comingUp, setComingUp] = useState<Obligation[]>([]);
  const comingUpTitle = useId();
  const [calendarEvents, setCalendarEvents] = useState<GoogleCalendarEvent[]>(() => readCachedGoogleEvents());
  const [whatIf, setWhatIf] = useState<WhatIfChange | null>(null);
  const [forecast, setForecast] = useState<WeekEnergyForecast | null>(null);
  const [trainingConnection, setTrainingConnection] = useState<PlanningTrainingConnection | null>(null);
  // SCHEDULE-EXCEPTIONS-001: bumped after a confirmed change, so the week, forecast and list re-read.
  const [changes, setChanges] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const focusedPanel = useRef(0);
  useEffect(() => {
    if (!week || !panelRequest || focusedPanel.current === panelRequest.key) return;
    const selector = panelRequest.panel === "Family calendar" ? "[data-family-calendar]" : `[aria-label="${panelRequest.panel}"]`;
    const panel = rootRef.current?.querySelector<HTMLElement>(selector);
    if (!panel) return;
    focusedPanel.current = panelRequest.key;
    panel.tabIndex = -1;
    panel.focus({ preventScroll: true });
    panel.scrollIntoView({ block: "start" });
  }, [week, panelRequest]);
  // Review of #474: after CLOSE, focus returns to that day's WHAT IF button.
  const [returnTo, setReturnTo] = useState<string | null>(null);
  useEffect(() => {
    if (whatIf || !returnTo) return;
    rootRef.current?.querySelector<HTMLButtonElement>(`[data-week-ahead-day="${returnTo}"] [data-what-if]`)?.focus();
    setReturnTo(null);
  }, [whatIf, returnTo]);

  useEffect(() => {
    let current = true;
    void Promise.all([getWeekAhead(now), getPlanningTrainingConnection(now)])
      .then(([next, connection]) => {
        if (current) { setWeek(next); setTrainingConnection(connection); }
      })
      .catch(() => {});
    // A forecast that can't be read simply isn't shown; Week Ahead still works.
    void getWeekEnergyForecast(now).then((next) => { if (current) setForecast(next); }).catch(() => {});
    void getWeekTasks(now)
      .then((next) => { if (current) { setTasks(next); setTasksFailed(false); } })
      .catch(() => { if (current) setTasksFailed(true); });
    // GRAYSON-COMING-UP-001: a list that can't be read isn't shown; the days still say what's due on them.
    void getWeekComingUp(now).then((next) => { if (current) setComingUp(next); }).catch(() => { if (current) setComingUp([]); });
    return () => {
      current = false;
    };
  }, [now, changes]);

  if (!week) return <p className="meta">Loading…</p>;

  return (
    <div data-week-ahead ref={rootRef}>
      {onOpenWeekPlanner && <button type="button" className="btn-secondary" onClick={onOpenWeekPlanner}>OPEN WEEK PLANNER</button>}
      <p className="meta" style={{ margin: "0 0 10px" }}>Suggestions only. Move or skip anything.</p>
      {trainingConnection && <div className="equipment-row" data-training-connection style={{ marginBottom: 10, padding: "10px 12px" }}>
        <p className="meta-strong" style={{ margin: 0, color: "var(--text-1)" }}>ACTIVE SEQUENCE</p>
        {trainingConnection.status === "READY" ? <>
          <p className="card-body" style={{ margin: "4px 0 0" }}>NEXT · {trainingConnection.key} — {trainingConnection.name}</p>
          <p className="meta" style={{ margin: "4px 0 0" }}>{trainingConnection.why}</p>
          <p className="meta" style={{ margin: "4px 0 0" }}>Eligible days below are opportunities, not bookings. Moving or skipping one does not advance the programme.</p>
        </> : <>
          <p className="card-body" style={{ margin: "4px 0 0" }}>NEXT SESSION NEEDS REVIEW IN TRAIN</p>
          <p className="meta" style={{ margin: "4px 0 0" }}>{trainingConnection.why}</p>
        </>}
      </div>}
      <ConfirmedChangesList now={now} refreshKey={changes} onChanged={() => { setChanges((n) => n + 1); onScheduleChanged?.(); }} />
      {forecast && <WeekEnergyForecastSummary forecast={forecast} />}
      {forecast?.scheduled && <ForecastActions forecast={forecast} onOpenPlanItem={onOpenPlanItem} onOpenPlans={onOpenPlans}
        plannedOn={(date) => { const t = tasks?.find((d) => d.date === date); return t ? [...t.planned, ...t.due].map((o) => ({ id: o.id, title: o.title })) : []; }}
        onCreate={async (draft) => {
          await createObligation({ title: draft.title, plannedAt: draft.plannedAt, description: draft.description });
          // The new item shows under its day straight away.
          setTasks(await getWeekTasks(now));
        }} />}
      {comingUp.length > 0 && <section className="equipment-row week-coming-up" data-week-coming-up aria-labelledby={comingUpTitle} style={{ marginBottom: 10, padding: "10px 12px" }}>
        <p className="meta-strong" id={comingUpTitle} style={{ margin: 0, color: "var(--text-1)" }}>COMING UP AFTER THIS WEEK</p>
        <p className="meta" style={{ margin: "2px 0 0" }}>Showing early, as you set them.</p>
        <ul className="week-coming-up__list">
          {comingUp.map((o) => <li key={o.id} className="week-coming-up__item">
            <span className="card-body">{o.title} · due {dayLabel(o.dueAt!)}</span>
            {onOpenPlanItem && <button type="button" className="btn-secondary" aria-label={`Open ${o.title}`} onClick={() => onOpenPlanItem(o.id)}>OPEN</button>}
          </li>)}
        </ul>
      </section>}
      {week.days.map((day) => (
        <div
          key={day.date}
          data-week-ahead-day={day.date}
          className="equipment-row"
          style={{ marginBottom: 6, padding: "10px 12px" }}
        >
          <p className="meta-strong" style={{ margin: 0, color: "var(--text-1)" }}>{dayLabel(day.date)}</p>
          <p className="meta" style={{ margin: "2px 0 0" }}>
            {/* CONTEXT-INTEGRATION-001: an unknown day says so; a recorded day says it was recorded, not forecast. */}
            {day.basis === "UNKNOWN" ? "Work or off not known · no saved schedule"
              : <>{day.work === "WORK" ? (day.shiftStartHour === null ? "SHIFT" : shiftLabel(day.shiftStartHour)) : "OFF"}{day.basis === "RECORDED" ? " · recorded" : day.basis === "CONFIRMED" ? " · confirmed change" : ""}
                {day.suggestedTemplate
                  ? trainingConnection?.status === "READY"
                    ? ` · Training opportunity · Next ${trainingConnection.key}${day.afterShift ? " after shift" : ""}`
                    : trainingConnection
                      ? " · Training opportunity · Review sequence in TRAIN"
                      : ` · Suggested workout ${day.suggestedTemplate}${day.afterShift ? " after shift" : ""}`
                  : " · Rest"}</>}
          </p>
          {(() => {
            const f = forecast?.days.find((d) => d.date === day.date);
            return f ? <p className="meta" data-energy-forecast-day style={{ margin: "2px 0 0" }}>{forecastLine(f)}</p> : null;
          })()}
          {(() => {
            const t = tasks?.find((d) => d.date === day.date);
            if (!t || (t.planned.length === 0 && t.due.length === 0)) return null;
            return <ul className="meta" style={{ margin: "4px 0 0", paddingLeft: 18 }}>
              {t.planned.map((o) => <li key={o.id}>Planned: {o.title}</li>)}
              {t.due.map((o) => <li key={o.id}>Due: {o.title}</li>)}
            </ul>;
          })()}
          {calendarEvents.filter((event) => event.start.slice(0, 10) === day.date).map((event) => (
            <p className="meta" style={{ margin: "4px 0 0" }} key={event.id}>Google · {event.title}{event.allDay ? " · all day" : ` · ${clock24(event.start)}`}</p>
          ))}
          {/* What-If is about the plan: not for an unknown day, nor for a day already recorded. */}
          {/* A confirmed day is changed or cancelled in CONFIRMED CHANGES above, not through What-If. */}
          {day.basis === "UNKNOWN" || day.basis === "RECORDED" || day.basis === "CONFIRMED" ? null : whatIf?.date === day.date
            ? <><ShiftWhatIfPanel change={whatIf} events={calendarEvents} now={now} onClose={() => { setReturnTo(whatIf.date); setWhatIf(null); }} />
              <ConfirmChangeOffer date={whatIf.date} to={whatIf.to}
                swapWith={week.days.filter((d) => d.basis === "PREDICTED" && d.date !== whatIf.date && d.work === whatIf.to && new Date(`${d.date}T16:30:00`) > (now ?? new Date())).map((d) => d.date)}
                onConfirmed={() => { setWhatIf(null); setChanges((n) => n + 1); onScheduleChanged?.(); }} /></>
            : <button type="button" data-what-if className="btn-secondary" style={{ marginTop: 6 }} aria-label={`What if ${dayLabel(day.date)} were ${day.work === "WORK" ? "a day off" : "a shift"}?`}
                onClick={() => setWhatIf({ date: day.date, to: day.work === "WORK" ? "OFF" : "WORK" })}>{day.work === "WORK" ? "WHAT IF I'M OFF?" : "WHAT IF I WORK?"}</button>}
        </div>
      ))}
      {tasksFailed && <p role="alert" className="meta">Commitments couldn't be read, so days may show fewer than you have. Nothing changed.</p>}
      <CalendarExportPanel now={now} />
      <GoogleCalendarPanel now={now} onEventsChanged={() => setCalendarEvents(readCachedGoogleEvents())} />
      {/* BIG-IDEAS-001 item 8: a family calendar with only shifts, usual sleep and days off. */}
      <FamilyCalendarPanel now={now} />
      <button type="button" className="btn-secondary" style={{ marginTop: 8 }} onClick={() => askAlfred(PLAN_MY_WEEK_ASK)}>PLAN MY WEEK WITH DELTA</button>
      <p className="meta">He offers each placement as a card. Only the ones you SAVE change a task's planned day.</p>
    </div>
  );
}
