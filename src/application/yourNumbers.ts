import {
  isValidYourNumber, yourNumberConflict, YOUR_NUMBER_CHANGES_KEPT, YOUR_NUMBER_DEFAULTS, YOUR_NUMBERS,
  type YourNumberChange, type YourNumberId, type YourNumbers, type YourNumbersStore,
} from "../domain/yourNumbers";
import { readYourNumbersStore, writeYourNumbersStore } from "../persistence/yourNumbersValidation";

/**
 * GRAYSON-YOUR-NUMBERS-001: the one reader and the writes for MORE › Settings › Your numbers. Callers pass
 * readYourNumbers()'s values into the functions that use them; the Engine takes each as a parameter whose default is
 * the registry's, so it stays pure.
 */
export { YOUR_NUMBERS, YOUR_NUMBER_DEFAULTS, YOUR_NUMBER_GROUPS, yourNumberDef, yourNumberWords, isValidYourNumber, yourNumberConflict, weeksOrDays } from "../domain/yourNumbers";
export type { YourNumberChange, YourNumberDef, YourNumberGroup, YourNumberId, YourNumbers } from "../domain/yourNumbers";

/** His value for every number: his own where he set one, else the default. */
export function readYourNumbers(): YourNumbers {
  return { ...YOUR_NUMBER_DEFAULTS, ...readYourNumbersStore().values };
}

export interface YourNumbersView {
  values: YourNumbers;
  /** Ids he changed. */
  changed: ReadonlySet<YourNumberId>;
  /**
   * For each number he changed, "Changed Dec 26 from 7 check-ins": the date of his latest change and the value before
   * this run of taps (stepping 7 → 8 → 9 reads "from 7", not "from 8").
   */
  lastChange: Partial<Record<YourNumberId, YourNumberChange>>;
}

export function getYourNumbersView(): YourNumbersView {
  const store = readYourNumbersStore();
  const lastChange: Partial<Record<YourNumberId, YourNumberChange>> = {};
  for (const id of Object.keys(store.values) as YourNumberId[]) {
    const mine = store.changes.filter((c) => c.id === id);
    let i = mine.length - 1;
    if (i < 0) continue;
    const latest = mine[i]!;
    while (i > 0 && mine[i - 1]!.to === mine[i]!.from && mine[i]!.from !== YOUR_NUMBER_DEFAULTS[id]) i--;
    lastChange[id] = { ...latest, from: mine[i]!.from };
  }
  return { values: { ...YOUR_NUMBER_DEFAULTS, ...store.values }, changed: new Set(Object.keys(store.values) as YourNumberId[]), lastChange };
}

const record = (store: YourNumbersStore, change: YourNumberChange): YourNumberChange[] => [...store.changes, change].slice(-YOUR_NUMBER_CHANGES_KEPT);

/**
 * Sets one number. Its default clears his override. False when the value isn't allowed, would put a pair out of order
 * (red sleep at or above amber), or storage is blocked.
 */
export function setYourNumber(id: YourNumberId, value: number, now = new Date(), source?: "DELTA"): boolean {
  if (!isValidYourNumber(id, value)) return false;
  const store = readYourNumbersStore();
  if (yourNumberConflict(id, value, { ...YOUR_NUMBER_DEFAULTS, ...store.values })) return false;
  const from = store.values[id] ?? YOUR_NUMBER_DEFAULTS[id];
  if (from === value) return true;
  const values = { ...store.values };
  if (value === YOUR_NUMBER_DEFAULTS[id]) delete values[id]; else values[id] = value;
  return writeYourNumbersStore({ values, changes: record(store, { id, from, to: value, at: now.toISOString(), ...(source ? { source } : {}) }) });
}

/** RESET (one) or RESET ALL: back to the exact defaults. Returns UNDO, or null when nothing changed or it didn't save. */
export function resetYourNumbers(ids: readonly YourNumberId[] = YOUR_NUMBERS.map((d) => d.id), now = new Date()): (() => boolean) | null {
  const before = readYourNumbersStore();
  const cleared = ids.filter((id) => before.values[id] !== undefined);
  if (!cleared.length) return null;
  const values = { ...before.values };
  let changes = before.changes;
  for (const id of cleared) {
    changes = record({ values, changes }, { id, from: values[id]!, to: YOUR_NUMBER_DEFAULTS[id], at: now.toISOString() });
    delete values[id];
  }
  if (!writeYourNumbersStore({ values, changes })) return null;
  return () => writeYourNumbersStore(before);
}

/**
 * The value a number had at an instant, from the change log (newest first, undoing each change after it). Changes older
 * than the log keeps are gone, so before its oldest entry this reads that entry's `from`.
 */
export function yourNumberAt(id: YourNumberId, at: string, store: YourNumbersStore = readYourNumbersStore()): number {
  let value = { ...YOUR_NUMBER_DEFAULTS, ...store.values }[id];
  for (const c of [...store.changes].reverse()) if (c.id === id && c.at > at) value = c.from;
  return value;
}

/** The whole store, for an UNDO that puts it back exactly. */
export const readYourNumbersSnapshot = (): YourNumbersStore => readYourNumbersStore();
export const restoreYourNumbersSnapshot = (store: YourNumbersStore): boolean => writeYourNumbersStore(store);

/** "your number" on a Why line: his value differs from the default. */
export const isYourNumber = (id: YourNumberId, values: Readonly<YourNumbers> = readYourNumbers()) => values[id] !== YOUR_NUMBER_DEFAULTS[id];

/** His numbers in the shape the training Engine takes (percent as a share of the load). */
export function trainingNumbersOf(values: Readonly<YourNumbers> = readYourNumbers()) {
  return {
    stallSessions: values.stallSessions,
    reEntryDays: values.reEntryDays,
    reEntryFraction: values.reEntryPercent / 100,
    deloadFraction: values.deloadPercent / 100,
  };
}

/** His numbers for Findings (engine/findings.ts): the short-sleep line and the stall count. */
export function findingNumbers(values: Readonly<YourNumbers> = readYourNumbers()) {
  return { shortSleepMinutes: values.sleepFindingUnder, stallSessions: values.stallSessions };
}
