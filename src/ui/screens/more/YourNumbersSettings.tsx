import { useEffect, useRef, useState } from "react";
import {
  getYourNumbersView, resetYourNumbers, setYourNumber, yourNumberConflict, YOUR_NUMBER_GROUPS, YOUR_NUMBERS, yourNumberWords,
  type YourNumberDef, type YourNumberId, type YourNumbersView,
} from "../../../application/yourNumbers";
import { MAX_ABOVE_KCAL, MAX_BELOW_KCAL } from "../../../application/targetProposal";
import { DAY_ROLLOVER_HOUR, DAY_ROLLOVER_MINUTE } from "../../../engine/dayRollover";
import { MAIN_SLEEP_MIN_MINUTES } from "../../../engine/sleepRhythm";
import { BASELINE_DAYS } from "../../../engine/personalBaselines";
import { DeltaSuggests } from "./DeltaSuggests";
import "./yourNumbers.css";

/**
 * GRAYSON-YOUR-NUMBERS-001 parts 1 and 2 (build order rows 6 and 8): MORE › Settings › Your numbers. Each number GRAYSON uses about
 * him, in plain words, with its default, his value and RESET; RESET ALL asks once. A change saves on tap; UNDO shows
 * only after a reset (his Nov 24 pick). Changing a number never sends an alert and changes nothing on TODAY.
 */
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const UNDO_MS = 8000;

/** Numbers he already changes on their own screens: one place for each, so this page only says where. */
const ELSEWHERE: readonly { label: string; where: string; jump?: string }[] = [
  { label: "Calorie floor (1,500 unless you set your own)", where: "Nutrition targets, at the top of Settings", jump: "command-nutrition-targets" },
  { label: "Check-in reminder", where: "Reminders, below in Settings", jump: "reminders-heading" },
  { label: "Weigh-in gap on the evening close", where: "TODAY's evening close card" },
  { label: "Caffeine cut-off", where: "ROUTE's caffeine card" },
  { label: "Rest per exercise", where: "TRAIN, on each exercise's rest timer" },
  { label: "Eating window", where: "FUEL › Eating window" },
  { label: "Standards targets", where: "TRAIN › Progress › Standards" },
];

const clock = (h: number, m: number) => `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
/** Shown, not editable yet, each with why. */
const FIXED: readonly { label: string; why: string }[] = [
  { label: `The day turns at ${clock(DAY_ROLLOVER_HOUR, DAY_ROLLOVER_MINUTE)}`, why: "Moving this changes every past day, so it isn't editable here yet." },
  { label: `Main sleep is at least ${MAIN_SLEEP_MIN_MINUTES / 60} hours`, why: "Changing it would re-sort your past naps and main sleeps, so it isn't editable here yet." },
  { label: `Your usual ranges come from your last ${BASELINE_DAYS / 7} weeks, the middle half`, why: "Each measure shows its own on YOU; they follow your records, not a setting." },
  { label: `A calorie proposal stays within ${MAX_BELOW_KCAL.toLocaleString("en-US")} kcal a day below maintenance and ${MAX_ABOVE_KCAL} above`, why: "These protect losing weight while keeping muscle, so they stay fixed unless you ask to change them." },
];

export function YourNumbersSettings() {
  const [view, setView] = useState<YourNumbersView>(getYourNumbersView);
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ line: string; run: () => boolean } | null>(null);
  const [askAll, setAskAll] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current !== null) window.clearTimeout(timer.current); }, []);
  const refresh = () => setView(getYourNumbersView());
  const offerUndo = (line: string, run: (() => boolean) | null) => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    if (!run) { setError("That didn't save. Try again."); return; }
    setUndo({ line, run });
    timer.current = window.setTimeout(() => setUndo(null), UNDO_MS);
  };
  const step = (d: YourNumberDef, by: number) => {
    const next = view.values[d.id] + by * d.step;
    setError(setYourNumber(d.id, next) ? null : "That didn't save. Try again.");
    setUndo(null);
    refresh();
  };
  const reset = (ids: YourNumberId[], line: string) => { offerUndo(line, resetYourNumbers(ids)); setAskAll(false); refresh(); };
  const anyChanged = view.changed.size > 0;

  return (
    <div className="your-numbers" data-your-numbers>
      <p className="meta">The numbers GRAYSON uses about you. Change one and everything that uses it follows. Changing a number never sends an alert.</p>
      <DeltaSuggests onChanged={refresh} />
      {YOUR_NUMBER_GROUPS.map((group) => {
        const rows = YOUR_NUMBERS.filter((d) => d.group === group);
        if (!rows.length) return null;
        return (
          <section key={group} aria-label={group}>
            <h3 className="tool-label">{group.toUpperCase()}</h3>
            {rows.map((d) => {
              const value = view.values[d.id];
              const changed = view.changed.has(d.id);
              const last = view.lastChange[d.id];
              // A paired number (red sleep below amber) stops at the other one and says why.
              const lessWhy = value - d.step >= d.min ? yourNumberConflict(d.id, value - d.step, view.values) : null;
              const moreWhy = value + d.step <= d.max ? yourNumberConflict(d.id, value + d.step, view.values) : null;
              return (
                <div key={d.id} className="your-number" data-your-number={d.id}>
                  <p className="card-title">{d.label}</p>
                  <p className="meta">{d.what}</p>
                  <div className="your-number-stepper">
                    <button type="button" className="chip" aria-label={`Less: ${d.label}`} disabled={value - d.step < d.min || !!lessWhy} onClick={() => step(d, -1)}>−</button>
                    <output aria-live="polite" aria-label={d.label}>{yourNumberWords(d.id, value)}</output>
                    <button type="button" className="chip" aria-label={`More: ${d.label}`} disabled={value + d.step > d.max || !!moreWhy} onClick={() => step(d, 1)}>+</button>
                  </div>
                  {(lessWhy ?? moreWhy) && <p className="meta" data-your-number-stop>{lessWhy ?? moreWhy}</p>}
                  <p className="meta">Default {yourNumberWords(d.id, d.default)}{changed ? " · yours" : ""}</p>
                  {changed && last && <p className="meta" data-your-number-changed>Changed {shortDate(last.at)} from {yourNumberWords(d.id, last.from)}{last.source === "DELTA" ? ", as Delta suggested" : ""}</p>}
                  {changed && <button type="button" className="btn-secondary" aria-label={`Reset ${d.label}`} onClick={() => reset([d.id], `${d.label}: back to ${yourNumberWords(d.id, d.default)}.`)}>RESET</button>}
                </div>
              );
            })}
          </section>
        );
      })}
      {error && <p role="alert">{error}</p>}
      {undo && <p role="status" className="your-numbers-undo">{undo.line} <button type="button" className="chip" onClick={() => { const ok = undo.run(); setUndo(null); setError(ok ? null : "UNDO didn't save. Try again."); refresh(); }}>UNDO</button></p>}
      {anyChanged && !askAll && <button type="button" className="btn-secondary" onClick={() => setAskAll(true)}>RESET ALL</button>}
      {askAll && <div className="your-numbers-ask" role="group" aria-label="Reset all numbers">
        <p>Put every number back to its default?</p>
        <div className="button-row">
          <button type="button" className="btn-secondary" onClick={() => reset(YOUR_NUMBERS.map((d) => d.id), "Every number is back to its default.")}>YES, RESET ALL</button>
          <button type="button" className="btn-secondary" onClick={() => setAskAll(false)}>KEEP MINE</button>
        </div>
      </div>}

      <section aria-label="Already editable elsewhere">
        <h3 className="tool-label">ALREADY EDITABLE ELSEWHERE</h3>
        <p className="meta">Each has one place to change it.</p>
        <ul className="your-numbers-list">
          {ELSEWHERE.map((e) => (
            <li key={e.label}>
              <span>{e.label}: <span className="meta">{e.where}</span></span>
              {e.jump && <button type="button" className="chip" aria-label={`Go to ${e.label}`} onClick={() => {
                const el = document.getElementById(e.jump!);
                el?.closest("details")?.setAttribute("open", "");
                el?.scrollIntoView({ block: "start" });
                (el as HTMLElement | null)?.focus?.();
              }}>GO</button>}
            </li>
          ))}
        </ul>
      </section>
      <section aria-label="Shown, not editable yet">
        <h3 className="tool-label">SHOWN, NOT EDITABLE YET</h3>
        <ul className="your-numbers-list">
          {FIXED.map((f) => <li key={f.label}><span>{f.label}. <span className="meta">{f.why}</span></span></li>)}
        </ul>
      </section>
    </div>
  );
}
