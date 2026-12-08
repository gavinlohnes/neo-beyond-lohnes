import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const directory = process.argv[2];
if (!directory) throw new Error("Pass the audit capture directory.");
const entries = await readdir(directory);
const files = entries.filter((name) => name.endsWith(".json") && name !== "AUTHORED-CSS.json");
const surfaces = await Promise.all(files.map(async (name) => JSON.parse(await readFile(join(directory, name), "utf8"))));
if (surfaces.length === 0) throw new Error("No design audit captures found.");
const expected = ["320/1", "320/2", "360/1", "360/2", "412/1", "412/2"];
for (const surface of surfaces) {
  const profiles = surface.variants.map(({ width, textScale }) => `${width}/${textScale}`);
  if (!entries.includes(surface.screenshot) || profiles.join() !== expected.join() || !surface.baseline) {
    throw new Error(`Incomplete capture: ${surface.name}`);
  }
}
surfaces.sort((left, right) => left.name.localeCompare(right.name));
const total = (entries) => Object.values(entries).reduce((sum, count) => sum + count, 0);
const rows = surfaces.map(({ name, screenshot, baseline, variants }) => {
  const profile = variants.map(({ width, textScale, overflow, violations, contrastNeedsManualCheck }) => {
    const kinds = violations.map(({ id, nodes }) => `${id} (${nodes.length})`);
    if (overflow) kinds.push("horizontal overflow");
    if (contrastNeedsManualCheck.length) kinds.push(`contrast to inspect (${contrastNeedsManualCheck.length})`);
    return kinds.length > 0 ? `${width}px/${textScale * 100}%: ${kinds.join(", ")}` : null;
  }).filter(Boolean);
  return `| [${name}](${screenshot}) | ${Object.keys(baseline.sizes).length} | ${Object.keys(baseline.colors).length} | ${Object.keys(baseline.spacing).length} | ${total(baseline.shared)} | ${profile.join("<br>") || "Clear in automated checks"} |`;
});
const heading = `# Design 1 browser baseline

${surfaces.length} captured surfaces. Each PNG is captured at a 360px viewport and default text size. Long pages can use a crop of the inspected region. The paired JSON lists the rendered font sizes, colors, spacing values, shared-component counts, and axe targets and contrast messages. A clear row means axe reported no violations in the recorded profiles.

| Surface | Font sizes | Rendered colors | Spacing values | Shared elements | Findings |
| --- | ---: | ---: | ---: | ---: | --- |
`;
await writeFile(join(directory, "INDEX.md"), heading + rows.join("\n") + "\n");
