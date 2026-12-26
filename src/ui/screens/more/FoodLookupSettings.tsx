import { useState } from "react";
import { LABEL_SANITY_CHOICES, readFoodLookupSettings, resetFoodLookupSettings, USUAL_WINDOWS, writeFoodLookupSettings, type FoodLookupSettings, type LabelSanityPct, type UsualWindowDays } from "../../../application/foodLookup";

/**
 * GRAYSON-MEAL-LOOKUP-001 ("Everything is his to change"): the FOOD LOOKUP card. Lookup order is fixed (his saved meals,
 * USDA, Open Food Facts) and each step can be turned off; branded foods; log looked-up foods at once (off); how far back
 * "the usual" looks; whether the free helper looks foods up inline. Saved as soon as it changes, on this phone (it
 * travels with backups); RESET puts the defaults back.
 */
export function FoodLookupSettingsCard() {
  const [s, setS] = useState<FoodLookupSettings>(readFoodLookupSettings);
  const [note, setNote] = useState<string | null>(null);
  const save = (next: FoodLookupSettings) => { writeFoodLookupSettings(next); setS(next); setNote(null); };
  const row = { display: "flex", gap: 10, alignItems: "center", minHeight: 44 } as const;
  const toggle = (key: keyof Omit<FoodLookupSettings, "usualDays" | "labelSanityPct">, label: string) => (
    <label className="meta" style={row}>
      <input type="checkbox" checked={s[key]} onChange={(e) => save({ ...s, [key]: e.target.checked })} />
      {label}
    </label>
  );
  return (
    <fieldset style={{ border: "1px solid var(--border-subtle)", padding: 12 }} data-food-lookup-settings>
      <legend className="tool-label">FOOD LOOKUP</legend>
      <p className="meta" style={{ margin: "0 0 4px" }}>Delta and the free helper look foods up in this order before anyone guesses.</p>
      {toggle("saved", "1. Your saved meals")}
      {toggle("usda", "2. USDA FoodData Central")}
      {s.usda && <div style={{ paddingLeft: 26 }}>{toggle("branded", "Include branded foods")}</div>}
      {toggle("off", "3. Open Food Facts (entered by other users)")}
      {toggle("logAtOnce", "Log a looked-up food at once, with UNDO")}
      {toggle("helperInline", "The free helper looks foods up inline")}
      <label className="meta" style={{ ...row, justifyContent: "space-between" }}>“The usual” looks back
        <select className="input" style={{ width: "auto" }} value={s.usualDays} onChange={(e) => save({ ...s, usualDays: Number(e.target.value) as UsualWindowDays })}>
          {USUAL_WINDOWS.map((d) => <option key={d} value={d}>{d} days</option>)}
        </select>
      </label>
      {/* GRAYSON-LABEL-SCAN-001 ("Everything is his to change"): label photos on or off, and the sanity line's threshold. */}
      {toggle("labelScan", "PHOTO OF LABEL reads a nutrition label")}
      {s.labelScan && <label className="meta" style={{ ...row, justifyContent: "space-between", paddingLeft: 26 }}>Say when a label's numbers don't add up
        <select className="input" style={{ width: "auto" }} value={s.labelSanityPct} onChange={(e) => save({ ...s, labelSanityPct: Number(e.target.value) as LabelSanityPct })}>
          {LABEL_SANITY_CHOICES.map((pct) => <option key={pct} value={pct}>{pct === 0 ? "Off" : `Off by ${pct}%`}</option>)}
        </select>
      </label>}
      {/* GRAYSON-LABEL-SCAN-001 slice B: the barcode memory, both on by default. */}
      {toggle("barcodeKeep", "Saved meals keep the barcode they came from")}
      {toggle("barcodeSavedFirst", "A barcode scan finds your saved meal before Open Food Facts")}
      <button type="button" className="btn-secondary" onClick={() => { setS(resetFoodLookupSettings()); setNote("Food lookup is back to its defaults."); }}>RESET</button>
      {note && <p className="meta" role="status">{note}</p>}
    </fieldset>
  );
}
