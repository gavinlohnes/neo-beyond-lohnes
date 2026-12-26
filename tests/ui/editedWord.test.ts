import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

/**
 * GRAYSON-EDITED-MARK-001: one word for a fixed value. No screen outside TRAIN (F1 switches TRAIN's history in its own
 * files) still counts fixes as "corrected 2x" or "Corrected 2×".
 */
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.tsx?$/.test(name) ? [path] : [];
  });
}

it("no screen outside TRAIN says \"corrected Nx\" or \"Corrected N×\" for a fixed value", () => {
  // Template and JSX forms alike: `corrected ${n}x`, {n} corrections, Corrected {n}×.
  const old = /corrected \$?\{[^}]*correctionCount[^}]*\}|Corrected \$?\{[^}]*correctionCount[^}]*\}|\$?\{[^}]*correctionCount[^}]*\} corrections/;
  const offenders = files("src/ui").filter((f) => !f.includes(`${join("screens", "train")}`)).filter((f) => old.test(readFileSync(f, "utf8")));
  expect(offenders).toEqual([]);
});
