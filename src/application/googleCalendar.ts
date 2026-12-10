import { getCalendarExport } from "./calendarExportQueries";
import { dayLineManaged, getDayLineCalendarEvents, type DayLineEvent } from "./dayLine";

const STORE = "beyond.googleCalendar";
const CACHE = "beyond.googleCalendar.events";
const API = "https://www.googleapis.com/calendar/v3";
/** FAMILY-CALENDAR-001: the separate calendar shared with family. The main sync must never write to it. */
const FAMILY_STORE = "beyond.googleCalendar.family";
/** Also matched by name, so the guard holds after a reinstall or on a new phone, when the stored id is gone. */
export const FAMILY_CALENDAR_NAME = "BEYOND — family";

export function readFamilyCalendarId(): string | null {
  try { return (JSON.parse(localStorage.getItem(FAMILY_STORE) ?? "null") as { calendarId?: string } | null)?.calendarId ?? null; } catch { return null; }
}
export function saveFamilyCalendarId(calendarId: string | null): void {
  try { if (calendarId) localStorage.setItem(FAMILY_STORE, JSON.stringify({ calendarId })); else localStorage.removeItem(FAMILY_STORE); } catch { /* storage blocked */ }
}

export const GOOGLE_CALENDAR_SCOPES = "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly https://www.googleapis.com/auth/calendar.calendars https://www.googleapis.com/auth/calendar.readonly";

export interface GoogleCalendarConnection {
  accessToken: string;
  expiresAt: number;
  calendarId: string | null;
  calendarName: string | null;
  includePlans: boolean;
  syncOnOpen: boolean;
  lastSyncAt: string | null;
  /**
   * L16g: also add eating windows and workouts (titles only). Off by default; turned on only from the preview's
   * ADD THESE, so nothing is written before he has seen what the next sync adds.
   */
  dayLine?: boolean;
}

export interface GoogleCalendarChoice { id: string; summary: string; primary?: boolean; accessRole?: string }
export interface GoogleCalendarEvent { id: string; title: string; start: string; end: string; allDay: boolean; calendar: "primary" }

const empty = (): GoogleCalendarConnection => ({ accessToken: "", expiresAt: 0, calendarId: null, calendarName: null, includePlans: false, syncOnOpen: false, lastSyncAt: null, dayLine: false });

export function readGoogleCalendarConnection(): GoogleCalendarConnection {
  try {
    const value = JSON.parse(localStorage.getItem(STORE) ?? "null") as Partial<GoogleCalendarConnection> | null;
    return value ? { ...empty(), ...value } : empty();
  } catch { return empty(); }
}

export function saveGoogleCalendarConnection(value: GoogleCalendarConnection): void {
  localStorage.setItem(STORE, JSON.stringify(value));
}

export function disconnectGoogleCalendar(): void {
  localStorage.removeItem(STORE);
  localStorage.removeItem(CACHE);
}

export function readCachedGoogleEvents(): GoogleCalendarEvent[] {
  try { const value = JSON.parse(localStorage.getItem(CACHE) ?? "[]"); return Array.isArray(value) ? value : []; }
  catch { return []; }
}

export function nextGoogleCalendarEvent(now = new Date()): GoogleCalendarEvent | null {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return readCachedGoogleEvents().filter((event) => event.allDay ? event.end > today : new Date(event.end).getTime() > now.getTime())
    .sort((a, b) => a.start.localeCompare(b.start))[0] ?? null;
}

function auth(connection: GoogleCalendarConnection) {
  if (!connection.accessToken || connection.expiresAt <= Date.now()) throw new Error("Google Calendar connection expired. Connect again.");
  return { Authorization: `Bearer ${connection.accessToken}`, "Content-Type": "application/json" };
}

async function google<T>(path: string, connection: GoogleCalendarConnection, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${path}`, { ...init, headers: { ...auth(connection), ...init?.headers } });
  if (!response.ok) throw new Error(response.status === 401 ? "Google Calendar connection expired. Connect again." : `Google Calendar could not sync (${response.status}).`);
  return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}

export async function listGoogleCalendars(connection = readGoogleCalendarConnection()): Promise<GoogleCalendarChoice[]> {
  const result = await google<{ items?: GoogleCalendarChoice[] }>("/users/me/calendarList?minAccessRole=writer", connection);
  // Review of #483: the family calendar is never offered here, so the main export can't be written to it.
  const family = readFamilyCalendarId();
  return (result.items ?? []).filter((item) => item.id && item.summary && item.id !== family && item.summary !== FAMILY_CALENDAR_NAME);
}

export async function createBeyondCalendar(connection = readGoogleCalendarConnection()): Promise<GoogleCalendarChoice> {
  return google<GoogleCalendarChoice>("/calendars", connection, { method: "POST", body: JSON.stringify({ summary: "BEYOND", description: "Scheduled shifts and selected task dates from BEYOND." }) });
}

function unfold(ics: string): string[] { return ics.replace(/\r\n /g, "").split("\r\n"); }
type Outbound = { id: string; summary: string; start: Record<string, string>; end: Record<string, string> };
export function calendarExportToGoogleEvents(ics: string): Outbound[] {
  const result: Outbound[] = [];
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  let block: string[] | null = null;
  for (const line of unfold(ics)) {
    if (line === "BEGIN:VEVENT") block = [];
    else if (line === "END:VEVENT" && block) {
      const take = (prefix: string) => block!.find((entry) => entry.startsWith(prefix))?.slice(prefix.length) ?? "";
      const uid = take("UID:").replace(/@beyond\.local$/, "");
      const summary = take("SUMMARY:").replace(/\\([\\;,])/g, "$1").replace(/\\n/g, "\n");
      const allDay = block.some((entry) => entry.startsWith("DTSTART;VALUE=DATE:"));
      const startValue = take(allDay ? "DTSTART;VALUE=DATE:" : "DTSTART:");
      const endValue = take(allDay ? "DTEND;VALUE=DATE:" : "DTEND:");
      const date = (value: string) => `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
      const dateTime = (value: string) => `${date(value)}T${value.slice(9, 11)}:${value.slice(11, 13)}:${value.slice(13, 15)}`;
      result.push({ id: uid, summary, start: allDay ? { date: date(startValue) } : { dateTime: dateTime(startValue), timeZone }, end: allDay ? { date: date(endValue) } : { dateTime: dateTime(endValue), timeZone } });
      block = null;
    } else if (block) block.push(line);
  }
  return result;
}

/** L16g: the day line's events in BEYOND's calendar carry ids starting with this, so they can be told apart and removed. */
export const DAY_LINE_PREFIX = "dayline-";
const isDayLine = (beyondId: string | undefined) => !!beyondId?.startsWith(DAY_LINE_PREFIX);

type PriorEvent = { id: string; extendedProperties?: { private?: { beyondId?: string } } };

function ownCalendar(connection: GoogleCalendarConnection): string {
  if (!connection.calendarId) throw new Error("Choose or create a BEYOND calendar first.");
  if (connection.calendarId === readFamilyCalendarId() || connection.calendarName === FAMILY_CALENDAR_NAME) throw new Error("That's the family calendar. Choose another calendar for BEYOND's own sync.");
  return encodeURIComponent(connection.calendarId);
}

async function priorEvents(calendar: string, connection: GoogleCalendarConnection): Promise<PriorEvent[]> {
  return (await google<{ items?: PriorEvent[] }>(`/calendars/${calendar}/events?privateExtendedProperty=beyondOwner%3DBEYOND&maxResults=2500`, connection)).items ?? [];
}

async function removeEvent(calendar: string, eventId: string, connection: GoogleCalendarConnection): Promise<void> {
  try { await google(`/calendars/${calendar}/events/${encodeURIComponent(eventId)}`, connection, { method: "DELETE" }); }
  catch (reason) { if (!(reason instanceof Error && /\((404|410)\)/.test(reason.message))) throw reason; }
}

async function syncOutbound(connection: GoogleCalendarConnection, now: Date): Promise<number> {
  const calendar = ownCalendar(connection);
  const projection = await getCalendarExport({ weeks: 8, includePlans: connection.includePlans }, now);
  const dayLine: DayLineEvent[] = connection.dayLine ? await getDayLineCalendarEvents(now) : [];
  const events = [...calendarExportToGoogleEvents(projection.contents), ...dayLine];
  const prior = await priorEvents(calendar, connection);
  const byBeyondId = new Map(prior.map((event) => [event.extendedProperties?.private?.beyondId, event.id]));
  for (const event of events) {
    const body = JSON.stringify({ summary: event.summary, start: event.start, end: event.end, extendedProperties: { private: { beyondOwner: "BEYOND", beyondId: event.id } } });
    const found = byBeyondId.get(event.id);
    await google(`/calendars/${calendar}/events${found ? `/${encodeURIComponent(found)}` : ""}`, connection, { method: found ? "PUT" : "POST", body });
  }
  // L16g: with the choice off, every day line event BEYOND wrote goes. With it on (L16h), one the sync still manages
  // that is no longer wanted goes: a window or planned workout from today on that moved, was skipped or stopped being
  // planned, and a finished workout in the last week that was corrected or removed. Older days stay on his calendar.
  const wanted = new Set(dayLine.map((event) => event.id));
  for (const event of prior) {
    const beyondId = event.extendedProperties?.private?.beyondId;
    if (!isDayLine(beyondId) || wanted.has(beyondId!)) continue;
    if (connection.dayLine && !dayLineManaged(beyondId!, now)) continue;
    await removeEvent(calendar, event.id, connection);
  }
  return events.length;
}

/** L16g: what the next sync would add for the day line, for the preview before the first write. Writes nothing. */
export async function previewDayLineEvents(now = new Date()): Promise<DayLineEvent[]> {
  return getDayLineCalendarEvents(now);
}

/**
 * L16g: turning the choice off removes the day line's events from BEYOND's own calendar only (never his primary or
 * the family calendar), and nothing else BEYOND wrote. Returns how many went.
 */
export async function removeDayLineEvents(connection = readGoogleCalendarConnection()): Promise<number> {
  const calendar = ownCalendar(connection);
  const prior = (await priorEvents(calendar, connection)).filter((event) => isDayLine(event.extendedProperties?.private?.beyondId));
  for (const event of prior) await removeEvent(calendar, event.id, connection);
  return prior.length;
}

async function readPrimary(connection: GoogleCalendarConnection, now: Date): Promise<GoogleCalendarEvent[]> {
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  const through = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 8).toISOString();
  const result = await google<{ items?: Array<{ id: string; summary?: string; start?: { date?: string; dateTime?: string }; end?: { date?: string; dateTime?: string }; status?: string }> }>(`/calendars/primary/events?singleEvents=true&orderBy=startTime&timeMin=${encodeURIComponent(from)}&timeMax=${encodeURIComponent(through)}`, connection);
  return (result.items ?? []).filter((event) => event.status !== "cancelled" && event.id && event.start && event.end).map((event) => ({
    id: event.id, title: event.summary?.trim() || "Busy", start: event.start!.dateTime ?? event.start!.date!, end: event.end!.dateTime ?? event.end!.date!, allDay: Boolean(event.start!.date), calendar: "primary",
  }));
}

export async function syncGoogleCalendar(now = new Date()): Promise<{ written: number; events: GoogleCalendarEvent[] }> {
  const connection = readGoogleCalendarConnection();
  const [written, events] = await Promise.all([syncOutbound(connection, now), readPrimary(connection, now)]);
  localStorage.setItem(CACHE, JSON.stringify(events));
  saveGoogleCalendarConnection({ ...connection, lastSyncAt: new Date().toISOString() });
  return { written, events };
}

