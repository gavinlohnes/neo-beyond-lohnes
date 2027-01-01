import { useContext, useEffect, useState } from "react";
import { Beef, Droplet, Flame, ListChecks, Moon, Scale, StickyNote, Syringe, Utensils, type LucideIcon } from "lucide-react";
import type { BeyondDay } from "../../domain/common/types";
import { getDayLogEntries, type DayLogEntry } from "../../application/logEntries";
import { getLoggableDays } from "../../application/loggableDays";
import { getActiveDay } from "../../application/queries";
import { LineIcon } from "../icons/LineIcon";
import { clock24 } from "../formatTime";
import { describeLivedDay, livedDayDate } from "../livedDay";
import { PresenceContext } from "../presence";
import { LogEntrySheet, type LogEntryTarget } from "./LogEntrySheet";
import { logHoldSeen } from "./QuickLogRow";
import { openFriction } from "../frictionEvent";
import { useCaffeineDrinks } from "./CaffeineDrinks";
import { getCaffeineOnDay } from "../../application/caffeine";
import "./logHome.css";

/** The sheets a grid tile opens: the same ones +LOG's list opened before Layout B. */
export type LogHomeTarget = "meal" | "water" | "weight" | "protein" | "sleep" | "note" | "urge" | "shot" | "caffeine";

/**
 * P-LOG, his Layout B (Gavin, 2026-12-13: "+LOG layout B"): the LOG sheet as a night line, one red SAY IT TO DELTA, a 3 by 3
 * grid of icon tiles in order of use (L1), and JUST LOGGED, the last three fixable entries of this night with a visible
 * Fix (A2). Each tile opens the sheet it opened before; the words stay today's until he picks the renames (Craving,
 * Weigh-in, Daily checks wait on his call). Protein takes Workout's tile, and Workout is the quiet link under the grid
 * (the builder's default the spec names; he can swap it in a word). Shot keeps its slot and greys out while the shot
 * log is off, so the grid never reorders.
 */
export function LogHome({ open, close, onAlfred, onWorkout, onChecks, onSaved, shotOn, now = () => new Date() }: {
  open: (target: LogHomeTarget) => void; close: () => void; onSaved?: (() => void) | undefined;
  onAlfred?: (() => void) | undefined; onWorkout: () => void; onChecks?: (() => void) | undefined;
  shotOn: boolean; now?: () => Date;
}) {
  const presence = useContext(PresenceContext);
  // GRAYSON-CAFFEINE-LOG-001: CAFFEINE beside the workout link while his switch is on (on by default). A tenth tile
  // would add a grid row and push JUST LOGGED off the first screen, so the 3 by 3 grid he picked stays as it is.
  const caffeine = useCaffeineDrinks().showInLog;
  const [day, setDay] = useState<BeyondDay | null>(null);
  const [onShift, setOnShift] = useState(false);
  const [entries, setEntries] = useState<JustRow[] | null>(null);
  const [fix, setFix] = useState<LogEntryTarget | null>(null);
  const [reads, setReads] = useState(0);
  // The foot line, until he has used the hold once on this device (P-LOG b).
  const [foot] = useState(() => !logHoldSeen());
  useEffect(() => {
    let live = true;
    void (async () => {
      const [active, days] = await Promise.all([getActiveDay(), getLoggableDays(now())]);
      const [logs, drinks] = active ? await Promise.all([getDayLogEntries(active.id), getCaffeineOnDay(active.id)]) : [[], []];
      // GRAYSON-CAFFEINE-LOG-001: a drink he logged shows here too; its Fix opens the CAFFEINE sheet's night list.
      const list: JustRow[] = [
        ...logs.map((entry): JustRow => ({ key: entry.rootEventId, at: entry.at, name: entry.name, amount: amountOf(entry), entry })),
        ...drinks.map((d): JustRow => ({ key: d.eventId, at: d.at, name: d.drink, amount: "caffeine" })),
      ];
      if (!live) return;
      const shift = days.find((d) => d.isToday)?.shift ?? null;
      const at = now().getTime();
      setDay(active ?? null);
      setOnShift(!!shift && at >= shift.start.getTime() && at < shift.end.getTime());
      setEntries([...list].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 3));
    })().catch(() => { if (live) setEntries([]); });
    return () => { live = false; };
  }, [reads]);
  const clock = clock24(now());
  const night = day ? capital(describeLivedDay(day)) : livedDayDate(now());

  const tiles: { key: string; label: string; icon: LucideIcon; run?: () => void; note?: string }[] = [
    { key: "meal", label: "MEAL", icon: Utensils, run: () => open("meal") },
    { key: "water", label: "WATER", icon: Droplet, run: () => open("water") },
    { key: "weight", label: "BODYWEIGHT", icon: Scale, run: () => open("weight") },
    { key: "protein", label: "PROTEIN", icon: Beef, run: () => open("protein") },
    { key: "sleep", label: "SLEEP", icon: Moon, run: () => open("sleep") },
    { key: "note", label: "NOTE", icon: StickyNote, run: () => open("note") },
    { key: "urge", label: "URGE", icon: Flame, run: () => open("urge") },
    shotOn ? { key: "shot", label: "SHOT", icon: Syringe, run: () => open("shot") } : { key: "shot", label: "SHOT", icon: Syringe, note: "Turn on in YOU" },
    ...(onChecks ? [{ key: "checks", label: "CHECKS", icon: ListChecks, run: onChecks }] : []),
  ];

  return <div className="log-home">
    {/* Each piece keeps its separator, so a wrap never strands a "·" (review note on #924). */}
    <p className="log-home__night meta" data-log-night><span>{night}</span> <span>· {clock}</span>{onShift && <> <span>· on shift</span></>}</p>
    {onAlfred && <button type="button" className="btn-primary log-home__delta" onClick={() => { close(); onAlfred(); }}>SAY IT TO DELTA</button>}
    <div className="log-home__grid" role="group" aria-label="Log">
      {tiles.map((tile) => <button type="button" key={tile.key} className="log-tile" disabled={!tile.run} onClick={tile.run}
        data-log-tile={tile.key}>
        <LineIcon icon={tile.icon} size={24} />
        {/* A long word breaks at its seam on narrow phones ("BODY / WEIGHT"), never mid-letter. */}
        <span className="log-tile__label">{tile.label === "BODYWEIGHT" ? <>BODY<wbr />WEIGHT</> : tile.label}</span>
        {tile.note && <span className="log-tile__note">{tile.note}</span>}
      </button>)}
    </div>
    <div className="log-home__links">
      <button type="button" className="log-home__link" onClick={onWorkout}>Log a workout in TRAIN ›</button>
      {caffeine && <button type="button" className="log-home__link" data-log-caffeine onClick={() => open("caffeine")}>CAFFEINE ›</button>}
    </div>
    {/* Above JUST LOGGED, so the one hint that the hold exists is on the first screen (review note on #924). */}
    {foot && <p className="log-home__foot meta">Hold +LOG on any tab for quick buttons.</p>}
    <section className="log-home__just" aria-labelledby="log-just-title">
      <h3 id="log-just-title">JUST LOGGED</h3>
      {entries === null ? <p className="meta" role="status">Reading this night…</p>
        : entries.length === 0 ? <p className="meta">Nothing logged this night yet.</p>
        : <ul className="log-just">
          {entries.map((row) => <li key={row.key}>
            <button type="button" className="log-just__row" aria-label={`Fix ${row.name}, ${row.amount}, ${clock24(new Date(row.at))}`}
              onClick={() => row.entry ? setFix({ beyondDayId: row.entry.beyondDayId, rootEventId: row.entry.rootEventId }) : open("caffeine")}>
              <span className="log-just__clock">{clock24(new Date(row.at))}</span>
              <span className="log-just__what"><span className="log-just__name">{row.name}</span><span className="meta">{row.amount}</span></span>
              <span className="log-just__fix" aria-hidden="true">Fix</span>
            </button>
          </li>)}
        </ul>}
      {presence && <button type="button" className="log-home__link" onClick={() => { close(); presence.openToday(); }}>All of this night on TODAY ›</button>}
    </section>
    {/* GRAYSON-FRICTION-001: a quiet way to say what got in the way, kept for the builders. */}
    <button type="button" className="log-home__link" onClick={() => { close(); openFriction(); }}>Something in your way? Note friction ›</button>
    {fix && <LogEntrySheet target={fix} onClose={() => setFix(null)} onChanged={() => { setReads((n) => n + 1); onSaved?.(); }} />}
  </div>;
}

/** A JUST LOGGED row: a meal, water or protein entry (its fix sheet), or a caffeine drink (the CAFFEINE sheet). */
type JustRow = { key: string; at: string; name: string; amount: string; entry?: DayLogEntry };
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
function amountOf(entry: DayLogEntry): string {
  if (entry.kind === "WATER") return `${entry.oz ?? 0} oz`;
  if (entry.kind === "PROTEIN") return `${entry.grams ?? 0} g protein`;
  return `${Math.round(entry.calories ?? 0)} kcal · ${Math.round(entry.proteinG ?? 0)} g protein`;
}
