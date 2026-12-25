import { useEffect, useRef, useState } from "react";
import { Syringe } from "lucide-react";
import { captureCommitFeedback } from "../../feel/feedback";
import { CollapsibleRow } from "../../components/CollapsibleRow";
import { TimeBox } from "../../components/TimeBox";
import { LineIcon } from "../../icons/LineIcon";
import { describeError } from "../../errorMessage";
import { newId } from "../../../application/commands";
import { getShotPlan } from "../../../application/shotLogQueries";
import { saveShotPlan } from "../../../application/shotLogCommands";
import { defaultShotPlan, SHOT_UNITS, type ShotPlan, type ShotSite, type ShotUnit } from "../../../domain/body/shotLog";
import { notifyShotLogChanged, shotAlertChanged } from "../body/shotLogShared";

/**
 * GRAYSON-SHOT-LOG-001 L15a: MORE → Shot log. Off until he turns it on; every field prefilled and his to change. Off
 * hides the shot log everywhere and stops its reminder; nothing is deleted. Each save offers UNDO, and RESET TO DEFAULT
 * puts every setting back (his on/off and his Delta answer stay his).
 */
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function ListEditor({ label, items, onChange }: { label: string; items: ShotSite[]; onChange: (next: ShotSite[]) => void }) {
  const [adding, setAdding] = useState("");
  const move = (i: number, by: number) => { const next = [...items]; const [it] = next.splice(i, 1); next.splice(i + by, 0, it!); onChange(next); };
  return <fieldset className="shot-settings__list">
    <legend className="meta">{label}</legend>
    {items.map((it, i) => <div key={it.id} className="shot-settings__item">
      <input className="input" type="text" maxLength={40} aria-label={`${label}: rename ${it.name}`} value={it.name} onChange={(e) => onChange(items.map((x) => (x.id === it.id ? { ...x, name: e.target.value } : x)))} />
      <button type="button" className="chip" aria-label={`Move ${it.name} up`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
      <button type="button" className="chip" aria-label={`Move ${it.name} down`} disabled={i === items.length - 1} onClick={() => move(i, 1)}>↓</button>
      <button type="button" className={`chip${it.hidden ? " chip--selected" : ""}`} aria-pressed={it.hidden} aria-label={`Hide ${it.name}`} onClick={() => onChange(items.map((x) => (x.id === it.id ? { ...x, hidden: !x.hidden } : x)))}>{it.hidden ? "HIDDEN" : "HIDE"}</button>
    </div>)}
    <div className="shot-settings__item">
      <input className="input" type="text" maxLength={40} aria-label={`${label}: add`} placeholder="Add one" value={adding} onChange={(e) => setAdding(e.target.value)} />
      <button type="button" className="chip" disabled={!adding.trim() || items.length >= 24} onClick={() => { onChange([...items, { id: newId(), name: adding.trim(), hidden: false }]); setAdding(""); }}>ADD</button>
    </div>
  </fieldset>;
}

/** A whole number in [min, max] from what he typed, or null (an empty field is null, never 0). */
function whole(text: string, min: number, max: number): number | null {
  if (!text.trim()) return null;
  const n = Number(text);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

export function ShotLogSettings({ openRequest = 0, label = "SHOT LOG" }: { openRequest?: number; label?: string } = {}) {
  const [saved, setSaved] = useState<ShotPlan | null>(null);
  const [form, setForm] = useState<ShotPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // #800 review: the two number fields are kept as typed, so an emptied field reads as empty (not 0) and SAVE names it.
  const [nums, setNums] = useState({ gap: "", table: "" });
  const [receipt, setReceipt] = useState<{ text: string; undo: (() => Promise<boolean>) | null } | null>(null);
  // S4 (polish audit, forms pass): CLOSE with unsaved changes asks first instead of dropping them.
  const [askClose, setAskClose] = useState(false);
  const live = useRef(true);
  const read = () => { void getShotPlan().then((p) => { if (live.current) setSaved(p); }, () => {}); };
  useEffect(() => { live.current = true; read(); return () => { live.current = false; }; }, []);

  const handledOpen = useRef(0);
  function openSettings(plan: ShotPlan) {
    setForm(plan);
    setNums({ gap: String(plan.shortestGapHours), table: String(plan.tableShots) });
    setReceipt(null);
    setError(null);
    setAskClose(false);
  }
  useEffect(() => {
    if (!saved || !openRequest || handledOpen.current === openRequest) return;
    handledOpen.current = openRequest;
    setForm((draft) => draft ?? saved);
    if (!form) setNums({ gap: String(saved.shortestGapHours), table: String(saved.tableShots) });
  }, [openRequest, saved]);

  async function save(next: ShotPlan, done: string) {
    const acknowledge = captureCommitFeedback();
    if (busy) return;
    setBusy(true); setError(null);
    try {
      const clean = { ...next, name: next.name.trim(), sites: next.sites.map((s) => ({ ...s, name: s.name.trim() })), symptoms: next.symptoms.map((s) => ({ ...s, name: s.name.trim() })) };
      const result = await saveShotPlan(clean);
      acknowledge("LIGHT");
      setSaved(clean); setForm(null); setAskClose(false);
      setReceipt({ text: done, undo: result.undo });
      shotAlertChanged();
    } catch (cause) {
      setError(describeError(cause, "Not saved: give it a name, and give every site and symptom a name."));
    } finally { setBusy(false); }
  }

  if (!saved) return null;
  const undoLine = receipt && <p className="meta" role="status">{receipt.text}{receipt.undo && <> <button type="button" className="chip" onClick={() => {
    const undo = receipt.undo!;
    setReceipt({ text: "Undoing…", undo: null });
    void undo().then((ok) => { setReceipt({ text: ok ? "Undone." : "Changed since; nothing undone.", undo: null }); read(); if (ok) shotAlertChanged(); else notifyShotLogChanged(); }, () => setReceipt({ text: "Nothing undone.", undo: null }));
  }}>UNDO</button></>}</p>;

  if (!form) {
    const summary = saved.on ? `On · ${saved.name} · ${WEEKDAYS[saved.usualWeekday]}s ${saved.time}` : "Off";
    return <div>
      <CollapsibleRow name={label} icon={<LineIcon icon={Syringe} />} summary={summary} onOpen={() => openSettings(saved)} />
      {undoLine}
    </div>;
  }

  const set = <K extends keyof ShotPlan>(k: K, v: ShotPlan[K]) => { setForm({ ...form, [k]: v }); setAskClose(false); };
  const changed = JSON.stringify(form) !== JSON.stringify(saved)
    || nums.gap !== String(saved.shortestGapHours) || nums.table !== String(saved.tableShots);
  const close = () => { setForm(null); setAskClose(false); setError(null); };
  return <div className="equipment-row shot-settings">
    <div className="shot-settings__head">
      <p className="tool-label">SHOT LOG</p>
      <button type="button" className="chip" aria-expanded={askClose} onClick={() => { if (changed) setAskClose(true); else close(); }}>CLOSE</button>
    </div>
    {askClose && <div className="shot-settings__ask" role="group" aria-label="Close without saving?">
      <p className="meta">Your changes aren't saved yet. Close without saving them?</p>
      <div className="shot-log__actions">
        <button type="button" className="btn-secondary" onClick={() => setAskClose(false)}>KEEP EDITING</button>
        <button type="button" className="btn-secondary" onClick={close}>CLOSE WITHOUT SAVING</button>
      </div>
    </div>}
    <p className="meta">Records your shots, how you feel after them and, if you like, food noise. It never suggests or judges a dose, a day or a symptom. Everything stays on your phone and your backup.</p>
    <label className="hidden-feature-choice"><input type="checkbox" checked={form.on} onChange={(e) => set("on", e.target.checked)} />Shot log on</label>
    {!form.on && <p className="meta">Off hides it everywhere and stops the reminder. Nothing is deleted.</p>}
    <label className="field">Name on screen<input className="input" type="text" maxLength={40} autoComplete="off" autoCorrect="off" spellCheck={false} value={form.name} onChange={(e) => set("name", e.target.value)} /></label>
    <p className="meta">You can type your medication's name; it stays on your phone.</p>
    <label className="field">Dose unit<select className="input" value={form.unit} onChange={(e) => set("unit", e.target.value as ShotUnit)}>{SHOT_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}</select></label>
    <label className="field">Usual day<select className="input" value={form.usualWeekday} onChange={(e) => set("usualWeekday", Number(e.target.value))}>{WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></label>
    {/* P-TIME FP-T1: the shared 24-hour box he types four digits into, as on YOU's shot and weigh-in times. */}
    <label className="field">Usual time<TimeBox value={form.time} onChange={(hhmm) => { if (hhmm) set("time", hhmm); }} /></label>
    <label className="hidden-feature-choice"><input type="checkbox" checked={form.reminderOn} onChange={(e) => set("reminderOn", e.target.checked)} />Reminder on shot day, at that time (one a week; it has its own switch in Key-moment alerts)</label>
    <ListEditor label="Sites, in rotation order" items={form.sites} onChange={(v) => set("sites", v)} />
    <ListEditor label="Symptoms (hiding keeps every past rating)" items={form.symptoms} onChange={(v) => set("symptoms", v)} />
    <label className="hidden-feature-choice"><input type="checkbox" checked={form.foodNoiseOn} onChange={(e) => set("foodNoiseOn", e.target.checked)} />Food noise scale (0 quiet, 10 loud; information only)</label>
    <label className="field">Shortest gap between shots (hours)<input className="input" type="number" inputMode="numeric" min={1} max={336} step={1} value={nums.gap} onChange={(e) => { setNums({ ...nums, gap: e.target.value }); setError(null); setAskClose(false); }} /></label>
    <p className="meta">72 hours by default; set what your prescriber or your medication's label says.</p>
    <label className="field">Side-effects table: average over the last … shots<input className="input" type="number" inputMode="numeric" min={2} max={12} step={1} value={nums.table} onChange={(e) => { setNums({ ...nums, table: e.target.value }); setError(null); setAskClose(false); }} /></label>
    <fieldset className="shot-settings__list">
      <legend className="meta">Let Delta read your shot log?</legend>
      <div className="shot-log__chips" role="radiogroup" aria-label="Let Delta read your shot log?">
        {([true, false] as const).map((v) => <button key={String(v)} type="button" role="radio" aria-checked={form.deltaReads === v} className={`chip${form.deltaReads === v ? " chip--selected" : ""}`} onClick={() => set("deltaReads", v)}>{v ? "YES" : "NO"}</button>)}
      </div>
      <p className="meta">{form.deltaReads === null ? "Not answered yet. Until you say yes, Delta sees nothing about shots." : "Changeable here any time. Delta also needs your personal opt-in on."}</p>
    </fieldset>
    {error && <p className="meta" role="alert">{error}</p>}
    <div className="shot-log__actions">
      <button type="button" className="btn-primary" disabled={busy} onClick={() => {
        const gap = whole(nums.gap, 1, 336), table = whole(nums.table, 2, 12);
        if (gap === null) { setError("Not saved: enter the shortest gap as whole hours, 1 to 336."); return; }
        if (table === null) { setError("Not saved: enter how many shots the table averages over, 2 to 12."); return; }
        void save({ ...form, shortestGapHours: gap, tableShots: table }, "Saved.");
      }}>SAVE</button>
      <button type="button" className="btn-secondary" disabled={busy} onClick={() => { const d = defaultShotPlan(); setForm({ ...d, on: form.on, deltaReads: form.deltaReads }); setNums({ gap: String(d.shortestGapHours), table: String(d.tableShots) }); setError(null); setAskClose(false); }}>RESET TO DEFAULT</button>
    </div>
    <p className="meta">RESET TO DEFAULT fills in the defaults; SAVE keeps them.</p>
    {undoLine}
  </div>;
}
