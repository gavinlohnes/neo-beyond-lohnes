/**
 * GRAYSON-SHOT-LOG-001 L15b: his edited copy of the doctor page, kept on this phone until he taps START FRESH, and the
 * end date of the last page he shared or printed (the next page's default start). Never sent anywhere; not in the backup.
 */
const KEY = "beyond:doctorPage";

export interface DoctorPageLine { id: string; text: string }
export interface DoctorPageSection { id: string; title: string; lines: DoctorPageLine[] }
export interface DoctorPageCopy {
  /** YYYY-MM-DD, inclusive. */
  from: string;
  to: string;
  sections: DoctorPageSection[];
  questions: string;
  footer: string;
}
export interface DoctorPagePreference { copy: DoctorPageCopy | null; lastSharedTo: string | null }

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const str = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;

function readCopy(v: unknown): DoctorPageCopy | null {
  const c = v as Partial<DoctorPageCopy> | null;
  if (!c || !str(c.from, 10) || !YMD.test(c.from) || !str(c.to, 10) || !YMD.test(c.to) || !Array.isArray(c.sections)) return null;
  if (!str(c.questions, 4000) || !str(c.footer, 400)) return null;
  const sections: DoctorPageSection[] = [];
  for (const s of c.sections.slice(0, 20) as Partial<DoctorPageSection>[]) {
    if (!s || !str(s.id, 60) || !str(s.title, 200) || !Array.isArray(s.lines)) return null;
    const lines = (s.lines as Partial<DoctorPageLine>[]).slice(0, 60).filter((l) => l && str(l.id, 60) && str(l.text, 1000)) as DoctorPageLine[];
    sections.push({ id: s.id, title: s.title, lines: lines.map((l) => ({ id: l.id, text: l.text })) });
  }
  return { from: c.from, to: c.to, sections, questions: c.questions, footer: c.footer };
}

export function readDoctorPagePreference(): DoctorPagePreference {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as { copy?: unknown; lastSharedTo?: unknown } | null;
    return { copy: readCopy(v?.copy ?? null), lastSharedTo: typeof v?.lastSharedTo === "string" && YMD.test(v.lastSharedTo) ? v.lastSharedTo : null };
  } catch {
    return { copy: null, lastSharedTo: null };
  }
}

export function writeDoctorPagePreference(preference: DoctorPagePreference): void {
  try { localStorage.setItem(KEY, JSON.stringify(preference)); } catch { /* storage unavailable: the page just isn't kept */ }
}
