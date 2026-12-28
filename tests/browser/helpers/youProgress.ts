/**
 * YOU's views folded to seven (Gavin, 2026-12-25): Weight, Photos and Measurements are no longer their own rows; YOU's
 * one Progress row opens the progress screen, whose TRENDS, MEASUREMENTS and PHOTOS buttons pick the view. This opens
 * that view from YOU's page, or picks it straight away when the progress screen is already open.
 */
export async function openYouProgressView(view: "trends" | "measurements" | "photos"): Promise<void> {
  const wait = () => new Promise((r) => setTimeout(r, 30));
  const visible = (b: HTMLElement) => b.getClientRects().length > 0;
  const tab = () => [...document.querySelectorAll<HTMLButtonElement>("button[aria-controls]")].find((b) => b.getAttribute("aria-controls") === `progress-${view}` && visible(b));
  for (let i = 0; !tab(); i++) {
    const row = [...document.querySelectorAll<HTMLButtonElement>('nav[aria-label="YOU shortcuts"] button')].find((b) => b.textContent === "Progress" && visible(b));
    if (row) row.click();
    if (i > 150) throw new Error(`openYouProgressView: the ${view.toUpperCase()} button never showed`);
    await wait();
  }
  tab()!.click();
  for (let i = 0; tab()?.getAttribute("aria-pressed") !== "true"; i++) { if (i > 150) throw new Error(`openYouProgressView: ${view} never opened`); await wait(); }
}
