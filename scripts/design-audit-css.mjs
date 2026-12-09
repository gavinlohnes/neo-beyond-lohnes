import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import postcss from "postcss";

const output = process.argv[2];
if (!output) throw new Error("Pass the audit capture directory.");

const files = (await readdir("src/ui", { recursive: true })).filter((file) => file.endsWith(".css")).sort();
const colorLiteral = /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb|color)\([^)]*\)|\b(?:black|white|transparent|currentColor)\b/gi;
const spacingProperty = /^(?:(?:margin|padding|row-gap|column-gap|gap)(?:-|$)|--(?:space|spacing)-)/;
const rows = [];

for (const file of files) {
  const path = join("src/ui", file);
  const css = postcss.parse(await readFile(path, "utf8"), { from: path });
  const declarations = [];
  css.walkDecls(({ prop, value, parent, source }) => {
    const colors = value.match(colorLiteral);
    if (!colors && prop !== "font-size" && !spacingProperty.test(prop)) return;
    declarations.push({ line: source.start.line, selector: parent.selector ?? parent.name, prop, value, ...(colors ? { literalColors: colors } : {}) });
  });
  const screens = [...new Set(declarations.map(({ selector }) => selector).filter(Boolean))];
  if (declarations.length > 0) rows.push({ path, selectors: screens, declarations });
}
await writeFile(join(output, "AUTHORED-CSS.json"), JSON.stringify(rows, null, 2) + "\n");
