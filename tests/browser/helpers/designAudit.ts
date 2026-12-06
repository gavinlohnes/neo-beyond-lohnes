import axe from "axe-core";
import { commands, page } from "vitest/browser";

export const auditPath = import.meta.env.VITE_DESIGN_AUDIT as string | undefined;
const shared = [".cc-header", ".bf-panel", ".equipment-row", ".btn-primary", ".btn-secondary", ".disclosure-row", ".log-sheet", ".card"];
const nextPaint = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
const increment = (counts: Record<string, number>, value: string) => { counts[value] = (counts[value] ?? 0) + 1; };

function activeElements(root: ParentNode) {
  return [...root.querySelectorAll<HTMLElement>("*")].filter((element) =>
    element instanceof HTMLElement && element.getClientRects().length > 0 && getComputedStyle(element).visibility === "visible"
    && !element.closest("[hidden]"),
  );
}

function measures(root: ParentNode) {
  const sizes: Record<string, number> = {}, colors: Record<string, number> = {}, spacing: Record<string, number> = {};
  const elements = activeElements(root);
  for (const element of elements) {
    const style = getComputedStyle(element);
    if ([...element.childNodes].some((child) => child.nodeType === Node.TEXT_NODE && child.textContent?.trim())) {
      increment(sizes, style.fontSize);
      increment(colors, style.color);
    }
    for (const value of [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft, style.rowGap, style.columnGap]) {
      if (value !== "0px" && value !== "normal") increment(spacing, value);
    }
    if (style.backgroundColor !== "rgba(0, 0, 0, 0)") increment(colors, style.backgroundColor);
  }
  return { sizes, colors, spacing, shared: Object.fromEntries(shared.map((selector) => [selector, elements.filter((e) => e.matches(selector)).length])) };
}

type AuditViewport = { width: number; textScale: number };
const viewports: AuditViewport[] = [320, 360, 412].flatMap((width) => [1, 2].map((textScale) => ({ width, textScale })));

async function inspect({ width, textScale }: AuditViewport, root: HTMLElement) {
  await page.viewport(width, 800);
  await nextPaint();
  // Maximum-text stress profile: double authored computed type, including px declarations that browser defaults cannot enlarge.
  const originals = textScale === 1 ? [] : activeElements(root).map((element) => ({
    element, value: element.style.getPropertyValue("font-size"), priority: element.style.getPropertyPriority("font-size"),
    size: Number.parseFloat(getComputedStyle(element).fontSize),
  }));
  try {
    for (const { element, size } of originals) element.style.setProperty("font-size", `${size * textScale}px`, "important");
    await nextPaint();
    const result = await axe.run(root, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] });
    return {
      width, textScale,
      overflow: document.documentElement.scrollWidth > width || root.scrollWidth > root.clientWidth + 1,
      violations: result.violations.map(({ id, nodes }) => ({ id, nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })) })),
      contrastNeedsManualCheck: result.incomplete.find(({ id }) => id === "color-contrast")?.nodes.map(({ target }) => target) ?? [],
    };
  } finally {
    for (const { element, value, priority } of originals) element.style.setProperty("font-size", value, priority);
  }
}

export async function captureDesignSurface(name: string, anchor?: Element) {
  if (!auditPath) return;
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  await document.fonts.ready;
  for (const animation of document.getAnimations()) {
    if (animation.effect?.getComputedTiming().iterations !== Infinity) animation.finish();
  }
  await nextPaint();
  const original = { width: window.innerWidth, height: window.innerHeight };
  const root = [...document.querySelectorAll<HTMLElement>('dialog[open], [role="dialog"]')]
    .filter((dialog) => dialog.getClientRects().length && !dialog.closest("[hidden]")).at(-1) ?? document.body;
  const variants = [];
  let baseline: ReturnType<typeof measures> | undefined;
  const screenshot = `${slug}.png`;
  try {
    for (const viewport of viewports) {
      variants.push(await inspect(viewport, root));
      if (viewport.width === 360 && viewport.textScale === 1) {
        baseline = measures(root);
        if (anchor) {
          // A panel taller than the 800 px window: grow the window to hold all of it, so the capture isn't one band of a
          // scrolled element under the sticky header (review of #809). Measures above stay at 360 × 800.
          const height = Math.min(4000, Math.ceil(anchor.getBoundingClientRect().height) + 48);
          if (height > 800) { await page.viewport(360, height); await nextPaint(); }
          await page.screenshot({ path: `${auditPath}/${screenshot}`, element: anchor });
          if (height > 800) { await page.viewport(360, 800); await nextPaint(); }
        } else await page.screenshot({ path: `${auditPath}/${screenshot}` });
      }
    }
  } finally {
    await page.viewport(original.width, original.height);
  }
  await commands.writeFile(`${auditPath}/${slug}.json`, JSON.stringify({ name, screenshot, baseline, variants }, null, 2));
}
