/** GRAYSON-FRICTION-001: any surface (+LOG's hold row, the LOG sheet) opens the one FRICTION sheet the shell renders. */
export const OPEN_FRICTION_EVENT = "beyond:open-friction";
export function openFriction(): void { window.dispatchEvent(new Event(OPEN_FRICTION_EVENT)); }
