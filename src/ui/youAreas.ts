/**
 * GRAYSON-TAP-FIXES-001 (row D1b): YOU's top shortcuts sit in DATA (BodyScreen) and the areas they open sit in
 * the systems part (MoreScreen), a sibling. The shortcut sends this event; MoreScreen answers with its own
 * existing `openArea` handler (open the disclosure, scroll to it, focus it).
 */
export const YOU_AREA_EVENT = "beyond-you-area";
export type YouArea = "Settings" | "Backup & recovery";
export function openYouArea(area: YouArea): void {
  window.dispatchEvent(new CustomEvent<YouArea>(YOU_AREA_EVENT, { detail: area }));
}
