/**
 * GRAYSON-FLAKES-005: a trace of focus moves, taps and sheets opening or closing, attached to a test's failure only.
 * For the two CI flakes that never failed locally (MealRoundTrip's focus, MetricPage002's WEIGHT sheet): the next CI
 * failure says which code moved focus, what the tap landed on and which sheet opened, instead of leaving a guess.
 * It changes nothing a test checks; a passing test discards the trace.
 */
/** aria-label, else the text of its aria-labelledby elements (most sheets are named that way). */
const accessibleName = (node: Element): string | null => (node.getAttribute("aria-label") || null)
  ?? (node.getAttribute("aria-labelledby")?.split(/\s+/).map((id) => document.getElementById(id)?.textContent?.trim() ?? "").join(" ").trim() || null);
const describe = (node: EventTarget | null): string => {
  if (!(node instanceof Element)) return String(node);
  const label = accessibleName(node) ?? node.textContent?.trim().slice(0, 30) ?? "";
  return `${node.tagName.toLowerCase()}${node.id ? `#${node.id}` : ""}${(node as HTMLButtonElement).disabled ? "[disabled]" : ""} "${label}"`;
};
/** The first few app frames of the stack that caused an event, skipping this file and the test runner. */
const callers = () => (new Error().stack ?? "").split("\n").slice(2)
  .filter((line) => line.includes("/src/") || line.includes("/tests/browser/")).filter((line) => !line.includes("raceTrace"))
  .slice(0, 4).map((line) => line.trim().replace(/^at /, "").replace(/\?v=\w+/g, "").replace(/https?:\/\/[^/]+/g, "")).join(" < ");

export interface RaceTrace { dump(): string; stop(): void; check<T>(assertion: Promise<T>): Promise<T> }

export function startRaceTrace(): RaceTrace {
  const lines: string[] = [];
  const start = performance.now();
  const note = (text: string) => lines.push(`+${Math.round(performance.now() - start)}ms ${text}`);
  const onFocus = (event: FocusEvent) => note(`focus ${describe(event.target)} from ${callers() || "the browser"}`);
  const onClick = (event: MouseEvent) => note(`click ${describe(event.target)} at ${Math.round(event.clientX)},${Math.round(event.clientY)}${event.isTrusted ? "" : " (scripted)"}`);
  const dialogs = new MutationObserver((records) => {
    for (const record of records) {
      const dialog = record.target as HTMLDialogElement;
      if (record.attributeName === "open") note(`${dialog.open ? "open" : "close"} dialog "${accessibleName(dialog) ?? ""}"`);
    }
  });
  document.addEventListener("focusin", onFocus, true);
  document.addEventListener("click", onClick, true);
  dialogs.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open"] });
  const stop = () => { document.removeEventListener("focusin", onFocus, true); document.removeEventListener("click", onClick, true); dialogs.disconnect(); };
  const dump = () => [...lines, `now: focus on ${describe(document.activeElement)}`].join("\n");
  return {
    dump,
    stop,
    /**
     * Runs the assertion; if it fails, the error carries the trace so CI's log shows the order of events. A failure
     * also stops the trace, since the test's own stop() after it never runs.
     */
    async check(assertion) {
      try { return await assertion; } catch (error) {
        stop();
        throw new Error(`${error instanceof Error ? error.message : String(error)}\n\nrace trace (GRAYSON-FLAKES-005):\n${dump()}`, { cause: error });
      }
    },
  };
}
