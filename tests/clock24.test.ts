import { describe, expect, it } from "vitest";
import { clock24, readTypedTime, readTypingTime } from "../src/ui/formatTime";

/** P-TIME A5 and FP-T1 (Gavin, 2026-12-13): one 24-hour clock, and the four digits he types into a time box. */
describe("P-TIME · clock24", () => {
  it("is 24-hour with two-digit hours, in the phone's own time", () => {
    expect(clock24(new Date(2026, 11, 14, 19, 42))).toBe("19:42");
    expect(clock24(new Date(2026, 11, 14, 7, 5))).toBe("07:05");
    expect(clock24(new Date(2026, 11, 15, 0, 0))).toBe("00:00");
    expect(clock24(new Date(2026, 11, 14, 23, 59).toISOString())).toBe("23:59");
    expect(clock24(new Date(2026, 11, 14, 12, 0).getTime())).toBe("12:00");
  });

  it("never says Invalid Date", () => {
    expect(clock24("not a time")).toBe("--:--");
  });
});

describe("P-TIME · readTypedTime", () => {
  it("reads four digits, and the other ways he might type a time", () => {
    expect(readTypedTime("0130")).toBe("01:30");
    expect(readTypedTime("1900")).toBe("19:00");
    expect(readTypedTime("130")).toBe("01:30");
    expect(readTypedTime("1:30")).toBe("01:30");
    expect(readTypedTime("01:30")).toBe("01:30");
    expect(readTypedTime("13.30")).toBe("13:30");
    expect(readTypedTime(" 2359 ")).toBe("23:59");
    expect(readTypedTime("0000")).toBe("00:00");
  });

  it("is null until it is a time", () => {
    for (const text of ["", "1", "13", "2400", "1960", "12:3", "abcd", "12345", "1:300"]) expect(readTypedTime(text), text).toBeNull();
  });
});

describe("P-TIME · readTypingTime (#916 review 1)", () => {
  it("counts only a finished time while he types", () => {
    expect(["0", "01", "013", "0130"].map(readTypingTime)).toEqual([null, null, null, "01:30"]);
    expect(["1", "14", "143", "1430"].map(readTypingTime)).toEqual([null, null, null, "14:30"]);
    expect(readTypingTime("1:30")).toBe("01:30");
    expect(readTypingTime("13.30")).toBe("13:30");
    expect(readTypingTime("130")).toBeNull();
    expect(readTypedTime("130")).toBe("01:30");
  });
});

