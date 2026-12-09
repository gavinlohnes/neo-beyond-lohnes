/**
 * GRAYSON-TAP-FIXES-001 (row D1b): YOU's top shortcuts sit in DATA (BodyScreen) and the areas they open sit in
 * the systems part (MoreScreen), a sibling that loads lazily. The shortcut sends this event; MoreScreen answers
 * with its own existing `openArea` handler (open the disclosure, scroll to it, focus it). A tap that lands before
 * MoreScreen has loaded waits, and MoreScreen opens it when it mounts.
 */
export const YOU_AREA_EVENT = "beyond-you-area";
export type YouArea = "Settings" | "Backup & recovery";
export interface YouAreaRequest { area: YouArea; handled: boolean }
let pending: YouArea | null = null;
export function openYouArea(area: YouArea): void {
  const request: YouAreaRequest = { area, handled: false };
  window.dispatchEvent(new CustomEvent<YouAreaRequest>(YOU_AREA_EVENT, { detail: request }));
  pending = request.handled ? null : area;
}
/** The tap that arrived before MoreScreen loaded, once. */
export function takePendingYouArea(): YouArea | null {
  const area = pending;
  pending = null;
  return area;
}
