import { useRef, useState, type ReactNode } from "react";
import { readFoodLookupSettings } from "../../application/foodLookup";
import { LABEL_FIRST_USE_LINE, LABEL_STATE_LINES, labelFirstUseShown, labelReaderState } from "../../application/labelScanState";
import { LABEL_FIELD_WORDS, labelNumbersDisagree, type LabelField, type LabelReading } from "../../domain/labelAnswer";
import { readAlfredKey } from "./AlfredSheet";
import { DecimalBox } from "./DecimalBox";
import { shrinkLabelPhoto } from "./labelPhoto";
import "./labelPhotoPage.css";

/** What LOG hands back: one serving's numbers as he checked them, how many servings, and whether to keep it. */
export interface LabelFoodLog {
  name: string;
  perServing: { calories: number; proteinG: number; carbsG: number; fatG: number; fiberG?: number; sodiumMg?: number };
  servings: number;
  saveNext: boolean;
}

type Numbers = Record<LabelField, string>;
const NUMBER_ROWS: { key: LabelField; label: string }[] = [
  { key: "calories", label: "Calories" }, { key: "proteinG", label: "Protein (g)" }, { key: "carbsG", label: "Carbs (g)" },
  { key: "fatG", label: "Fat (g)" }, { key: "fiberG", label: "Fiber (g)" }, { key: "sodiumMg", label: "Sodium (mg)" },
];
const REQUIRED: readonly LabelField[] = ["calories", "proteinG", "carbsG", "fatG"];
const numberOf = (text: string) => (text.trim() === "" ? null : Number(text));
const ok = (n: number | null) => n !== null && Number.isFinite(n) && n >= 0;
const loadReader = () => import("../../application/labelScan");

/**
 * GRAYSON-LABEL-SCAN-001 L3a: PHOTO OF LABEL. He takes or picks a photo; it is shrunk, sent once to Anthropic with his
 * Delta key, and the answer fills a form he checks: serving, numbers and servings, every one editable. A number it
 * couldn't read stays blank (default 4); LOG, the page's one red action, waits until calories and the three macros are
 * filled. Nothing is saved before LOG. The photo lives only for the call (default 7).
 */
export function LabelPhotoPage({ busy, needsTime, timeLine, maxServings, onLog, onNewMeal }: {
  busy: boolean; needsTime: boolean; timeLine: ReactNode; maxServings: number;
  onLog: (entry: LabelFoodLog) => void; onNewMeal: () => void;
}) {
  const [phase, setPhase] = useState<"pick" | "reading" | "form">("pick");
  const [note, setNote] = useState<string | null>(null);
  const [firstUse] = useState(labelFirstUseShown);
  const [name, setName] = useState(""); const [serving, setServing] = useState("");
  const [numbers, setNumbers] = useState<Numbers>({ calories: "", proteinG: "", carbsG: "", fatG: "", fiberG: "", sodiumMg: "" });
  const [unread, setUnread] = useState<LabelField[]>([]);
  const [servings, setServings] = useState("1"); const [saveNext, setSaveNext] = useState(true);
  const reading = useRef(0);
  const state = labelReaderState(readAlfredKey());

  function fill(r: LabelReading) {
    setName(r.name); setServing(r.servingText);
    setNumbers(Object.fromEntries(NUMBER_ROWS.map(({ key }) => [key, r[key] === null ? "" : String(r[key])])) as Numbers);
    setUnread(r.unread); setServings("1"); setPhase("form");
  }
  async function read(file: File | undefined) {
    const key = readAlfredKey();
    if (!file || !key || labelReaderState(key) !== "ready") return;
    const round = ++reading.current;
    setPhase("reading"); setNote(null);
    try {
      const photo = await shrinkLabelPhoto(file).catch(() => { throw new Error("PHOTO_UNREADABLE"); });
      const { readNutritionLabel } = await loadReader();
      const { reading: r } = await readNutritionLabel(key, photo);
      if (round !== reading.current) return;
      if (REQUIRED.every((f) => r[f] === null)) { setPhase("pick"); setNote("No nutrition numbers could be read from that photo. Try again closer and in good light, or add it with NEW MEAL."); return; }
      fill(r);
    } catch (e) {
      if (round !== reading.current) return;
      setPhase("pick");
      if (e instanceof Error && e.message === "PHOTO_UNREADABLE") { setNote("That photo couldn't be opened. Try another, or add it with NEW MEAL."); return; }
      const { describeAlfredError } = await import("../../application/alfred/alfredClient");
      setNote(`The label wasn't read. ${describeAlfredError(e)}`);
    }
  }

  const values = Object.fromEntries(NUMBER_ROWS.map(({ key }) => [key, numberOf(numbers[key])])) as Record<LabelField, number | null>;
  const missing = REQUIRED.filter((f) => !ok(values[f]));
  const badOptional = (["fiberG", "sodiumMg"] as const).filter((f) => values[f] !== null && !ok(values[f]));
  const servingsN = Number(servings);
  const servingsOk = Number.isFinite(servingsN) && servingsN > 0 && servingsN <= maxServings;
  const canLog = phase === "form" && !!name.trim() && missing.length === 0 && badOptional.length === 0 && servingsOk;
  const disagree = phase === "form" && labelNumbersDisagree(values, readFoodLookupSettings().labelSanityPct);
  const wordsOf = (fields: readonly LabelField[]) => fields.map((f) => LABEL_FIELD_WORDS[f]).join(", ");
  const unreadLeft = unread.filter((f) => values[f] === null);

  if (state !== "ready" && phase !== "form") return <div className="label-photo" data-label-photo>
    <p className="meta" role="status" data-label-state={state}>{LABEL_STATE_LINES[state]}</p>
    <button type="button" className="btn-secondary" onClick={onNewMeal}>NEW MEAL</button>
  </div>;

  const picker = <div className="label-photo__pick">
    <label className="btn-secondary label-photo__choice">TAKE PHOTO<input type="file" accept="image/*" capture="environment" aria-label="Take a photo of the label" disabled={busy || phase === "reading"} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void read(f); }} /></label>
    <label className="btn-secondary label-photo__choice">CHOOSE A PHOTO<input type="file" accept="image/*" aria-label="Choose a photo of the label" disabled={busy || phase === "reading"} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void read(f); }} /></label>
  </div>;

  return <div className="label-photo" data-label-photo>
    {phase !== "form" && <>
      <p className="meta">Photograph the Nutrition Facts panel, flat and in good light.</p>
      {firstUse && <p className="meta" data-label-first-use>{LABEL_FIRST_USE_LINE}</p>}
      {picker}
      {phase === "reading" && <p role="status">Reading the label…</p>}
      {note && <p role="alert">{note}</p>}
      <button type="button" className="btn-secondary" disabled={busy} onClick={onNewMeal}>NEW MEAL</button>
    </>}
    {phase === "form" && <>
      <p className="meta">Check these against the label. Every number is yours to change.</p>
      {unreadLeft.length > 0 && <p className="meta" data-label-unread>Couldn't read: {wordsOf(unreadLeft)}. Fill {unreadLeft.length === 1 ? "it" : "them"} in from the label.</p>}
      <label className="field">Name<input className="input" aria-label="Label food name" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="field">Serving (as printed)<input className="input" aria-label="Serving as printed" value={serving} onChange={(e) => setServing(e.target.value)} /></label>
      {NUMBER_ROWS.map(({ key, label }) => <label className="field" key={key}>{label}<DecimalBox aria-label={`Label ${label}`} value={numbers[key]} onChange={(text) => setNumbers({ ...numbers, [key]: text })} /></label>)}
      {disagree && <p className="meta" data-label-sanity>These numbers don't add up. Check them against the label.</p>}
      <label className="field">Servings eaten<DecimalBox aria-label="Servings eaten" value={servings} onChange={setServings} /></label>
      {ok(values.calories) && ok(values.proteinG) && servingsOk && <p>{Math.round(values.calories! * servingsN)} kcal · {Math.round(values.proteinG! * servingsN * 10) / 10} g protein</p>}
      <label className="save-meal-choice"><input type="checkbox" disabled={busy} checked={saveNext} onChange={(e) => setSaveNext(e.target.checked)} />Save for next time</label>
      {!name.trim() ? <p className="meta">Give it a name to log it.</p> : missing.length > 0 ? <p className="meta">Fill in {wordsOf(missing)} to log it.</p> : !servingsOk ? <p className="meta">Enter servings above 0.</p> : null}
      {timeLine}
      <button type="button" className="btn-primary" disabled={busy || needsTime || !canLog} onClick={() => {
        const per: LabelFoodLog["perServing"] = { calories: values.calories!, proteinG: values.proteinG!, carbsG: values.carbsG!, fatG: values.fatG!,
          ...(values.fiberG !== null ? { fiberG: values.fiberG } : {}), ...(values.sodiumMg !== null ? { sodiumMg: values.sodiumMg } : {}) };
        onLog({ name: serving.trim() ? `${name.trim()} · ${serving.trim()}` : name.trim(), perServing: per, servings: servingsN, saveNext });
      }}>LOG</button>
      <p className="meta" data-label-source>From the label</p>
      <button type="button" className="btn-secondary" disabled={busy} onClick={() => { reading.current++; setPhase("pick"); setNote(null); }}>TAKE ANOTHER PHOTO</button>
    </>}
  </div>;
}

