import { page } from "vitest/browser";

/**
 * GRAYSON-BODY-DATA-001 L17b (L17a review fix 2): an element screenshot with the fixed header and nav hidden, so they
 * can't sit over the card being shown, and a viewport tall enough for the whole card. Only for PR screenshots; nothing it hides is asserted on.
 */
export async function elementShot(path: string, element: HTMLElement, width = 360) {
  // Tall enough that the whole card fits: the app scrolls inside its own frame, which would cut a tall card off.
  await page.viewport(width, Math.max(900, Math.ceil(element.getBoundingClientRect().height) + 200));
  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  const hidden: HTMLElement[] = [];
  for (const node of document.body.querySelectorAll<HTMLElement>("*")) {
    const position = getComputedStyle(node).position;
    if ((position === "fixed" || position === "sticky") && !node.contains(element) && node.style.visibility !== "hidden") {
      node.style.visibility = "hidden"; hidden.push(node);
    }
  }
  element.scrollIntoView({ block: "start" });
  try { await page.screenshot({ path, element }); } finally {
    for (const node of hidden) node.style.visibility = "";
    await page.viewport(width, 900);
  }
}
