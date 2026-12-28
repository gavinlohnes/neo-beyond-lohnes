import { useEffect, useRef, useState } from "react";
import { exportAreas, exportFileName, getRecordsExport, PRIVATE_AREA_CONTENTS, PRIVATE_AREAS, toCsv, type ExportArea, type RecordsExport } from "../../../application/recordsExport";
import { deliverCalendar } from "../weekly/CalendarExportPanel";
import { getShotPlan } from "../../../application/shotLogQueries";
import "./recordsExport.css";

/**
 * EXPORT-001: your records as readable CSV files, one area at a time. You see the row count and date range before
 * anything leaves; the file goes to the share sheet, or downloads where sharing isn't available. Not a backup.
 * EXPORT-ALL-001: the private areas sit in their own PRIVATE row, and EXPORT there first says what the file holds, every
 * time, because the share sheet can send it anywhere.
 */
const rowsOf = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "row" : "rows"}`;

export function RecordsExportPanel() {
  const [area, setArea] = useState<ExportArea>("days");
  const [data, setData] = useState<RecordsExport | null | "ERROR">(null);
  const [receipt, setReceipt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shotLogOn, setShotLogOn] = useState(false);
  const [asking, setAsking] = useState(false);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const exportRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (asking) confirmRef.current?.focus(); }, [asking]);
  useEffect(() => { let live = true; void getShotPlan().then((p) => { if (live) setShotLogOn(p.on); }, () => {}); return () => { live = false; }; }, []);
  const areas = exportAreas(shotLogOn);
  useEffect(() => {
    let live = true;
    setData(null); setReceipt(null); setAsking(false);
    void getRecordsExport(area).then((d) => { if (live) setData(d); }, () => { if (live) setData("ERROR"); });
    return () => { live = false; };
  }, [area]);

  async function exportNow(d: RecordsExport) {
    setAsking(false);
    setBusy(true);
    try {
      const file = new File([toCsv(d.header, d.rows)], exportFileName(d.area), { type: "text/csv" });
      const result = await deliverCalendar(file);
      setReceipt(result === "Cancelled" ? "Export cancelled." : `${result} ${rowsOf(d.rows.length)}${d.from ? ` · ${d.from} to ${d.to}` : ""}.`);
    } catch { setReceipt("The file couldn't be made. Nothing was exported."); }
    finally { setBusy(false); }
  }

  const label = areas.find(([id]) => id === area)?.[1] ?? "";
  const chip = (id: ExportArea, name: string) => <button key={id} type="button" className={`chip${area === id ? " chip--selected" : ""}`} aria-pressed={area === id} disabled={busy} onClick={() => setArea(id)}>{name}</button>;
  return <section className="records-export" aria-labelledby="records-export-title">
    <h3 id="records-export-title" className="tool-label">EXPORT RECORDS (CSV)</h3>
    <p className="card-body">A readable copy of one area, for a spreadsheet. Corrected values; a missing value is an empty cell. Not a backup.</p>
    <div className="records-export__areas" role="group" aria-label="Area to export">
      {areas.filter(([id]) => !PRIVATE_AREAS.has(id)).map(([id, label]) => chip(id, label))}
    </div>
    <p className="tool-label records-export__private-label" id="records-export-private">PRIVATE</p>
    <div className="records-export__areas" role="group" aria-labelledby="records-export-private">
      {areas.filter(([id]) => PRIVATE_AREAS.has(id)).map(([id, label]) => chip(id, label))}
    </div>
    {data === null ? <p className="meta" role="status">Reading…</p>
      : data === "ERROR" ? <p className="meta" role="alert">Your records couldn't be read. Nothing was exported.</p>
      : data.rows.length === 0 ? <p className="meta" data-export-preview>Nothing to export yet.</p>
      : <>
        <p className="meta" data-export-preview>{rowsOf(data.rows.length)}{data.from ? ` · ${data.from} to ${data.to}` : ""}</p>
        {asking
          ? <div className="records-export__confirm" role="group" aria-labelledby="records-export-confirm">
              <p id="records-export-confirm" className="card-body">This file has {PRIVATE_AREA_CONTENTS[area]}. It leaves your phone when you share it.</p>
              <div className="records-export__acts">
                <button ref={confirmRef} type="button" className="btn-secondary" disabled={busy} onClick={() => void exportNow(data)}>EXPORT</button>
                <button type="button" className="btn-secondary" disabled={busy} onClick={() => { setAsking(false); requestAnimationFrame(() => exportRef.current?.focus()); }}>CANCEL</button>
              </div>
            </div>
          : <button ref={exportRef} type="button" className="btn-secondary" disabled={busy} onClick={() => (PRIVATE_AREAS.has(area) ? setAsking(true) : void exportNow(data))}>EXPORT {label.toUpperCase()}</button>}
      </>}
    {receipt && <p className="meta" role="status" data-export-receipt>{receipt}</p>}
  </section>;
}
