/**
 * INSIDE-010: one way to open YOU · INSIDE at a part of it, from anywhere (the app icon's long-press shortcuts, YOU,
 * and later +LOG or the Close). It only opens the screen; nothing is recorded or started.
 */
export type InsideSection = "feel" | "tools";
export const INSIDE_OPEN_EVENT = "beyond:open-inside";
/** The heading each part already has on YOU · INSIDE (NAME IT and MY TOOLS). */
export const INSIDE_SECTION_HEADINGS: Record<InsideSection, string> = { feel: "feeling-words-heading", tools: "tool-cards-heading" };

let pending: InsideSection | null = null;

/** Ask the app to open YOU · INSIDE, at a part of it if one is named. */
export function openInside(section: InsideSection | null = null): void {
  pending = section;
  window.dispatchEvent(new CustomEvent<InsideSection | null>(INSIDE_OPEN_EVENT, { detail: section }));
}

/** The part asked for, once: YOU · INSIDE reads it when it opens, so a later visit opens at the top. */
export function takeInsideSection(): InsideSection | null {
  const section = pending;
  pending = null;
  return section;
}

/** The app icon's FEEL and MY TOOLS shortcuts open `?go=feel` and `?go=tools`. */
export function parseInsideShortcut(search: string): InsideSection | null {
  const go = new URLSearchParams(search).get("go");
  return go === "feel" || go === "tools" ? go : null;
}
