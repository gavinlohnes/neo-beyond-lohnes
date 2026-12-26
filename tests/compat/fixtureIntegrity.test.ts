import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const PROTECTED_DIR = fileURLToPath(new URL("../../test-fixtures/protected", import.meta.url));

// EVOLUTION-BACKLOG R4 (Gavin's pick B2, 2026-12-26: "all 5 yes"): the check-in numbers in both files were replaced
// with invented ones in the same capacity band (GREEN 3/3/3/1/0, YELLOW 3/3/3/4/0), so this public repository holds
// none of his own; every other byte is as recovered. These pins are the new files'.
const FIXTURES = [
  {
    file: "beyond-backup-2026-08-17T23-15-09-360Z.json",
    sha256: "6a277825c67f1e371890e68e82647b9303000a4c584f47e95a1c6778880c66f6",
    size: 62028,
  },
  {
    file: "beyond-backup-2026-08-18T06-33-36-443Z.json",
    sha256: "b8463c1ded513060f15b7e2ef4bfdb833a86dde95286e17a328623d54e56bda5",
    size: 73513,
  },
] as const;

describe("protected historical backup fixtures", () => {
  it.each(FIXTURES)(
    "$file is byte-identical to the recovered original",
    ({ file, sha256, size }) => {
      const bytes = readFileSync(join(PROTECTED_DIR, file));
      expect(bytes.byteLength).toBe(size);
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(sha256);
    },
  );

  /**
   * Sleep/Day-Ownership Model DECISION (2026-08-19), item 5: confirmed
   * as a non-issue since neither protected fixture has any SLEEP_LOGGED
   * events to migrate or reconcile with the new `kind` field — asserted
   * here directly rather than only checked once by hand, so it stays
   * true if these files are ever (carefully) updated.
   */
  it.each(FIXTURES)("$file has zero SLEEP_LOGGED events", ({ file }) => {
    const parsed = JSON.parse(readFileSync(join(PROTECTED_DIR, file), "utf8")) as {
      payload: { events: { type: string }[] };
    };
    const sleepEvents = parsed.payload.events.filter((e) => e.type === "SLEEP_LOGGED");
    expect(sleepEvents).toHaveLength(0);
  });
});
