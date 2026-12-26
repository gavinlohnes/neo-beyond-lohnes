import { isValidLeadDays, PEOPLE_DATE_LEAD_DAYS } from "../domain/intent/leadDays";

/**
 * GRAYSON-COMING-UP-001 part 2: where a new People date starts for Show it early. 2 weeks unless he changes it in MORE ·
 * People ("New dates show early"); "none" starts new dates with no lead time. Each date stays his to change. A form
 * preference that travels with the backup (settingsTransfer.ts): never read by the Engine, and nothing already saved changes.
 */
const KEY = "beyond.peopleDateLeadDays";
export function getPeopleLeadDefault(): number | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === "none") return null;
    const n = Number(raw);
    return raw !== null && isValidLeadDays(n) ? n : PEOPLE_DATE_LEAD_DAYS;
  } catch { return PEOPLE_DATE_LEAD_DAYS; }
}
export function setPeopleLeadDefault(days: number | null): boolean {
  try { localStorage.setItem(KEY, days === null ? "none" : String(days)); return true; } catch { return false; }
}
