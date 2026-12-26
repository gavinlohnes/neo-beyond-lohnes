import { afterEach, expect, it, vi } from "vitest";
import { INSIDE_OPEN_EVENT, openInside, parseInsideShortcut, takeInsideSection } from "../../src/ui/insideNav";
import { parseShortcut } from "../../src/ui/shortcuts";

/** INSIDE-010: opening YOU · INSIDE at FEEL or MY TOOLS. */
afterEach(() => { takeInsideSection(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("the icon's FEEL and MY TOOLS shortcuts parse here, and never as a record sheet", () => {
  expect(parseInsideShortcut("?go=feel")).toBe("feel");
  expect(parseInsideShortcut("?go=tools")).toBe("tools");
  expect(parseInsideShortcut("?go=meal")).toBeNull();
  expect(parseInsideShortcut("")).toBeNull();
  expect(parseShortcut("?go=feel")).toBeNull();
  expect(parseShortcut("?go=tools")).toBeNull();
});

it("openInside announces itself and leaves the part to be taken once", () => {
  vi.stubGlobal("window", new EventTarget());
  const heard: (string | null)[] = [];
  const listen = (e: Event) => heard.push((e as CustomEvent<string | null>).detail);
  window.addEventListener(INSIDE_OPEN_EVENT, listen);
  openInside("tools");
  openInside();
  openInside("feel");
  window.removeEventListener(INSIDE_OPEN_EVENT, listen);
  expect(heard).toEqual(["tools", null, "feel"]);
  expect(takeInsideSection()).toBe("feel");
  expect(takeInsideSection()).toBeNull();
});
