import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * GRAYSON-OPEN-LIBRARY-001 (review notes on #750): the two brief tests that a build used to prove by hand.
 *
 * - First screen unchanged: Vite preloads the static import graph of src/main.tsx. The open set's data and its loader
 *   must not be in that graph (they load only through a dynamic import), so the first screen doesn't grow with them.
 * - Offline after first load: the data is reached only through dynamic imports, so Vite emits it as a .js chunk, and
 *   the service worker precaches every .js file.
 */
const ENTRY = "src/main.tsx";
const DATA = normalize("src/data/openExercises.json");
const LOADER = normalize("src/application/openLibrary.ts");

function resolve(from: string, spec: string): string | null {
  const base = normalize(join(dirname(from), spec));
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, join(base, "index.ts"), join(base, "index.tsx")]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

/** Relative static imports only (`import … from`, `export … from`, `import "…"`); `import(…)` is dynamic and skipped. */
function staticImports(file: string): string[] {
  const text = readFileSync(file, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
  const specs = [
    ...text.matchAll(/(?:^|\n)\s*(?:import|export)\s[^;()]*?\sfrom\s*["'](\.[^"']+)["']/g),
    ...text.matchAll(/(?:^|\n)\s*import\s*["'](\.[^"']+)["']/g),
  ].map((m) => m[1]!);
  return specs.flatMap((spec) => {
    const target = resolve(file, spec);
    return target ? [target] : [];
  });
}

function staticGraph(entry: string): Set<string> {
  const seen = new Set<string>();
  const queue = [normalize(entry)];
  while (queue.length) {
    const file = queue.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    if (/\.(ts|tsx|js)$/.test(file)) queue.push(...staticImports(file));
  }
  return seen;
}

describe("GRAYSON-OPEN-LIBRARY-001 the open set stays off the first screen and works offline", () => {
  it("the first screen's static import graph holds neither the open set's data nor its loader", () => {
    const graph = staticGraph(ENTRY);
    // The walk is real: it reaches the app shell and TRAIN's always-loaded pieces.
    expect(graph.size).toBeGreaterThan(100);
    expect(graph.has(normalize("src/app/App.tsx"))).toBe(true);
    expect(graph.has(DATA)).toBe(false);
    expect(graph.has(LOADER)).toBe(false);
  });

  it("the data is reached only by a dynamic import, which Vite emits as a .js chunk the service worker precaches", () => {
    const loader = readFileSync(LOADER, "utf8");
    expect(loader).toMatch(/import\("\.\.\/data\/openExercises\.json"\)/);
    const config = readFileSync("vite.config.ts", "utf8");
    const globs = /globPatterns:\s*\[([^\]]*)\]/.exec(config)?.[1] ?? "";
    expect(globs).toMatch(/\*\*\/\*\.\{[^}]*\bjs\b[^}]*\}/);
    expect(/globIgnores:\s*\[([^\]]*)\]/.exec(config)?.[1] ?? "").not.toMatch(/openExercises|assets/);
  });
});
