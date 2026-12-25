import { livedDayDate } from "../../livedDay";
import { useEffect, useRef, useState } from "react";
import { LogEntrySheet, type LogEntryTarget } from "../../components/LogEntrySheet";
import { RepeatGroupLines } from "../../components/MealRepeat";
import { getHealthDay, getLastFoodDayStart, healthDayStart, type HealthDay } from "../../../application/healthRecordQueries";
import { describeRecord, type HealthRecord } from "./DailyHealthRecord";
import { HealthDayPicker } from "./HealthDayBrowser";
import { NotFullyLoggedRow } from "./NotFullyLoggedRow";
import "./connectedHealth.css";

type FoodRecord = Extract<HealthRecord, { kind: "MEAL" | "PROTEIN" | "WATER" }>;
const isFood = (record: HealthRecord): record is FoodRecord => record.kind === "MEAL" || record.kind === "PROTEIN" || record.kind === "WATER";
const time = (at: string) => new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
/** P-TIME A3: the same night label TODAY uses ("Sat, Dec 12"). */
const dayName = (start: string) => livedDayDate(start);

/**
 * GRAYSON-TAP-FIXES-001 (row D1b): FUEL's own food history. The same lived days, records and controls as YOU's
 * Health history (day strip and date control, the past-day fix sheet, ADD A MEAL TO THIS DAY, Not fully
 * logged), filtered to meals, protein-only entries and water, each one tap from its fix sheet. It opens on the
 * most recent past day with food. Reads only; every change goes through the fix sheet's existing commands.
 */
export function FoodHistory({ openRequest, visible, disabled, refreshKey, onAddMeal, onRecordsChanged, onBack }: {
  openRequest: number; visible: boolean; disabled: boolean; refreshKey: number;
  /** P-FUEL F7: Food history is its own view in FUEL; Back sits on its title row. */
  onBack?: (() => void) | undefined;
  onAddMeal?: ((dayId: string) => void) | undefined;
  onRecordsChanged?: (() => void | Promise<void>) | undefined;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [record, setRecord] = useState<HealthDay | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [fix, setFix] = useState<LogEntryTarget | null>(null);
  const fixRoot = useRef<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const start = selected ?? healthDayStart();

  // Each open starts on the most recent past day with food (today when there is none yet).
  useEffect(() => {
    if (!openRequest) return;
    let live = true;
    setRecord(null);
    void getLastFoodDayStart().then((day) => { if (live) setSelected(day); }).catch(() => { if (live) setSelected(null); })
      .finally(() => requestAnimationFrame(() => {
        const title = heading.current;
        if (!title) return;
        title.focus({ preventScroll: true });
        // Land just below the sticky header, measured now: its presence line (Next:, shift) changes its height.
        // P-FUEL F7: the title row (with Back) is what lands there.
        const header = [...(title.closest("[id^='workspace-']")?.querySelectorAll<HTMLElement>(".field-header") ?? [])].find((el) => el.getClientRects().length);
        const clearance = (header?.getBoundingClientRect().bottom ?? 0) + 8;
        const row = title.closest(".food-history__top") ?? title;
        window.scrollBy({ top: row.getBoundingClientRect().top - clearance, behavior: "instant" });
      }));
    return () => { live = false; };
  }, [openRequest]);

  useEffect(() => {
    if (!openRequest || !visible) return;
    let live = true;
    setError(false);
    void getHealthDay(start).then((data) => { if (live) setRecord(data); }).catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [openRequest, start, visible, refreshKey, retry]);

  if (!openRequest) return null;
  const food = record?.start === start ? [...record.records].filter((source): source is { beyondDayId: string; record: FoodRecord } => isFood(source.record))
    .sort((a, b) => a.record.entry.at.localeCompare(b.record.entry.at)) : [];
  return <section className="health-day-browser food-history" aria-labelledby="food-history-heading">
    {onBack ? <div className="food-history__top">
      <button type="button" className="text-button fuel-back" onClick={onBack}>‹ Back</button>
      <h2 id="food-history-heading" ref={heading} tabIndex={-1} className="section-label">Food history</h2>
    </div> : <h2 id="food-history-heading" ref={heading} tabIndex={-1} className="section-label">Food history</h2>}
    <div className="health-day-controls"><HealthDayPicker selected={selected} onSelect={setSelected} disabled={disabled} /></div>
    <div role="region" aria-label="Selected food day" aria-live="polite">
      {error ? <div role="alert"><p>Could not read this day. It is unavailable, not empty.</p><button disabled={disabled} type="button" className="btn-secondary" onClick={() => setRetry((n) => n + 1)}>RETRY DAY</button></div>
        : !record || record.start !== start ? <p role="status" className="meta">Reading the selected day…</p> : <>
          <p className="meta">{selected ? `${dayName(start)} · tap an entry to fix its amount or time, or remove it.` : "Your current day · tap an entry to fix it."}</p>
          {!food.length && <p className="meta">No food or water recorded on this day.</p>}
          {/* GRAYSON-SAVED-MEALS-001 L18b: last night's extras clear the same way as today's (Today's meals has its own line). */}
          {selected && record.days.map((day) => <RepeatGroupLines key={day.id} beyondDayId={day.id} refreshKey={record} busy={disabled}
            onChanged={() => { setRetry((n) => n + 1); return Promise.resolve(onRecordsChanged?.()).catch(() => {}); }} />)}
          {food.length > 0 && <ul className="food-history__list">{food.map(({ beyondDayId, record: r }) => {
            const label = describeRecord(r);
            const detail = r.kind === "MEAL" ? `${r.entry.effectiveCalories} kcal · ${r.entry.effectiveProteinG} g protein` : "";
            return <li key={r.entry.rootEventId}>
              <button type="button" className="food-history__entry" disabled={disabled} data-fix-root={r.entry.rootEventId} aria-label={`Fix ${label}, ${time(r.entry.at)}`}
                onClick={() => { fixRoot.current = r.entry.rootEventId; setFix({ beyondDayId, rootEventId: r.entry.rootEventId, dayCreatedAt: record.days.find((day) => day.id === beyondDayId)?.createdAt }); }}>
                <span className="food-history__time">{time(r.entry.at)}</span>
                <span className="food-history__name">{label}</span>
                {detail && <span className="meta">{detail}</span>}
                <span className="fuel-fix-label" aria-hidden="true">Fix ›</span>
              </button>
            </li>;
          })}</ul>}
          {record.days.map((day, index) => <div key={day.id}>
            {record.days.length > 1 && <p className="meta">Segment {index + 1}</p>}
            <NotFullyLoggedRow dayId={day.id} disabled={disabled} />
          </div>)}
          {onAddMeal && record.days.length > 0 && <div className="health-past-actions">
            {record.days.map((day, index) => <button key={day.id} type="button" className="btn-secondary" disabled={disabled}
              onClick={() => onAddMeal(day.id)}>
              ADD A MEAL TO THIS DAY{record.days.length > 1 ? ` · SEGMENT ${index + 1}` : ""}
            </button>)}
          </div>}
          {!record.days.length && <p className="meta">Nothing recorded in this lived day. No day has been created.</p>}
        </>}
    </div>
    <LogEntrySheet target={fix} onClose={() => setFix(null)} pastDay
      onChanged={() => { setRetry((n) => n + 1); void Promise.resolve(onRecordsChanged?.()).catch(() => {}); }}
      returnFocusTo={() => Array.from(document.querySelectorAll<HTMLButtonElement>(".food-history [data-fix-root]"))
        .find((button) => button.dataset.fixRoot === fixRoot.current) ?? heading.current} />
  </section>;
}
