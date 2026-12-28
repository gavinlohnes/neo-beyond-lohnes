import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import openFile from "../src/data/openExercises.json";
import { EXERCISE_LIBRARY } from "../src/domain/workout/exerciseLibrary";
import { exercisePictureName, LIBRARY_PICTURES, OPEN_WITHOUT_PICTURES } from "../src/domain/workout/exercisePictures";

/** TDP-4: every picture the app can ask for is bundled, and nothing else is. */
const DIR = new URL("../public/exercise-images/", import.meta.url);
const files = readdirSync(DIR).filter((f) => f.endsWith(".webp"));

describe("exercise pictures", () => {
  it("has both pictures for every open exercise except the ones listed as having none", () => {
    const named = openFile.exercises.map((ex) => exercisePictureName(ex.id)).filter((n): n is string => n !== null);
    expect(new Set(files)).toEqual(new Set(named.flatMap((n) => [`${n}-0.webp`, `${n}-1.webp`])));
    expect(named.length + OPEN_WITHOUT_PICTURES.size).toBe(openFile.exercises.length);
  });

  it("maps his library's moves to pictures that exist, by library or template id", () => {
    const ids = new Set(EXERCISE_LIBRARY.map((ex) => ex.id));
    for (const [id, name] of Object.entries(LIBRARY_PICTURES)) {
      expect(ids.has(id), id).toBe(true);
      expect(existsSync(new URL(`${name}-0.webp`, DIR)), name).toBe(true);
    }
    // His preacher curl is the machine, not the free bench.
    expect(exercisePictureName("preacher-curl")).toBe("Machine_Preacher_Curls");
    expect(exercisePictureName("leg-press")).toBe("Leg_Press");
    // The ones with no honest match in the set. A new library move lands here until someone looks for its pictures.
    expect(EXERCISE_LIBRARY.filter((ex) => !exercisePictureName(ex.id)).map((ex) => ex.name).sort())
      .toEqual(["Burpee", "Clean and Press", "Diamond Push-Up", "Kettlebell Swing", "Pike Push-Up", "Prone Pull-Down", "Reverse Snow Angel"]);
  });

  it("gives his own exercises none", () => {
    expect(exercisePictureName("custom-123")).toBeNull();
  });

  it("stays small, and records the source commit and licence beside the files", () => {
    const sizes = files.map((f) => statSync(new URL(f, DIR)).size);
    expect(sizes.reduce((a, b) => a + b, 0)).toBeLessThan(30_000_000);
    expect(Math.max(...sizes)).toBeLessThan(40_000);
    const source = readFileSync(new URL("SOURCE.txt", DIR), "utf8");
    expect(source).toContain(openFile.commit);
    expect(source).toContain("released into the public domain");
  });
});
