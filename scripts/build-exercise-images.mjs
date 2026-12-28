#!/usr/bin/env node
/**
 * TDP-4: regenerates public/exercise-images/ from a local clone of free-exercise-db at the commit the open library
 * is pinned to. Two pictures a move (0 start, 1 end), 360 px wide WebP. Needs ImageMagick's `convert`.
 *
 *   git clone https://github.com/yuhonas/free-exercise-db <dir> && git -C <dir> checkout <commit>
 *   node scripts/build-exercise-images.mjs <dir>
 *
 * Same source and licence as src/data/openExercises.json (Unlicense). A move without two pictures gets none.
 */
import { execFile, execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const OUT = fileURLToPath(new URL("../public/exercise-images/", import.meta.url));
const { commit, exercises } = JSON.parse(await readFile(new URL("../src/data/openExercises.json", import.meta.url), "utf8"));
const source = process.argv[2];
if (!source) throw new Error("Usage: node scripts/build-exercise-images.mjs <clone of free-exercise-db>");
const head = execFileSync("git", ["-C", source, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
if (head !== commit) throw new Error(`The clone is at ${head}; the open library is pinned to ${commit}.`);
const licence = await readFile(`${source}/LICENSE.md`, "utf8");
if (!licence.startsWith("This is free and unencumbered software released into the public domain.")) throw new Error("The licence is not the Unlicense. Stop and ask Gavin.");

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
const ids = exercises.map((ex) => ex.id.slice("fedb-".length));
const missing = ids.filter((id) => ![0, 1].every((n) => existsSync(`${source}/exercises/${id}/${n}.jpg`)));
const jobs = ids.filter((id) => !missing.includes(id)).flatMap((id) => [0, 1].map((n) => ({ from: `${source}/exercises/${id}/${n}.jpg`, to: `${OUT}${id}-${n}.webp` })));
let next = 0, bytes = 0, largest = 0;
await Promise.all(Array.from({ length: availableParallelism() }, async () => {
  while (next < jobs.length) {
    const { from, to } = jobs[next++];
    await run("convert", [from, "-auto-orient", "-strip", "-resize", "360x>", "-quality", "70", "-define", "webp:method=6", to]);
    const { size } = await stat(to);
    bytes += size; largest = Math.max(largest, size);
  }
}));
await writeFile(`${OUT}SOURCE.txt`, `Pictures from free-exercise-db (https://github.com/yuhonas/free-exercise-db), commit ${commit}.\nResized to 360 px WebP by scripts/build-exercise-images.mjs.\n\n${licence}`);
console.log(`${jobs.length} pictures, ${(bytes / 1e6).toFixed(1)} MB, largest ${(largest / 1000).toFixed(0)} KB. No pictures: ${missing.join(", ") || "none"}.`);
