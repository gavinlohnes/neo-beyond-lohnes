/**
 * GRAYSON-HOME-STEPS-001: a home job's own steps, in his words. A tick is only where he is this time round: nothing counts
 * ticks, nothing says a job is unfinished, and the next one starts with every step unticked.
 */
export interface ObligationStep { id: string; text: string; done?: true | undefined }
export const STEPS_MAX = 12;
export const STEP_TEXT_MAX = 80;

/** The Steps box, one step per line. */
export const stepLines = (text: string): string[] => text.split("\n").map((line) => line.trim()).filter(Boolean);
export const stepsText = (steps: readonly ObligationStep[] | undefined): string => (steps ?? []).map((s) => s.text).join("\n");

/** The steps to save for these lines: an unchanged line keeps its id and its tick; a new or reworded one starts unticked. */
export function matchStepLines(existing: readonly ObligationStep[] | undefined, lines: readonly string[], newId: () => string): ObligationStep[] {
  const pool = [...(existing ?? [])];
  return lines.map((line) => {
    const text = line.trim(), at = pool.findIndex((s) => s.text === text);
    return at >= 0 ? pool.splice(at, 1)[0]! : { id: newId(), text };
  });
}

/** The same steps with nothing ticked, for the next time the job comes round. */
export const freshSteps = (steps: readonly ObligationStep[]): ObligationStep[] => steps.map(({ id, text }) => ({ id, text }));

const ABBREVIATION = /(^|[\s(])(dr|mr|mrs|ms|st|no|approx|vs|e\.g|i\.e)\.$/i;

/** MAKE THESE STEPS: the job's details cut at each sentence, semicolon or line, but not after "Dr." or "no.". Empty when that gives fewer than two. */
export function stepsFromDetails(details: string): string[] {
  const parts = details.replace(/([.!?;])\s+/g, (cut: string, mark: string, at: number) => (ABBREVIATION.test(details.slice(0, at + 1)) ? cut : `${mark}\n`)).split("\n")
    .map((part) => part.trim().replace(/[.;]+$/, "").trim()).filter(Boolean)
    .map((part) => part[0]!.toUpperCase() + part.slice(1));
  return parts.length >= 2 ? parts : [];
}
