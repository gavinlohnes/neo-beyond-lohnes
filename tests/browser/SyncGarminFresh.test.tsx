import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { page } from "vitest/browser";
import "../../src/ui/styles/global.css";
import { SyncGarminLink } from "../../src/ui/screens/today/MeasuredSheet";
import { BRIDGE_PLAN_CHANGED_EVENT } from "../../src/ui/bridgeHandoff";

/**
 * GRAYSON-FAST-TIMER-001: SYNC GARMIN hands over the plan as it is at the tap. It used to keep the plan from when the
 * link appeared, so a fast started since went to the phone as no fast. Each save the plan reads (START FAST included)
 * says so, and the link builds its plan again. The brief, part of the plan, stands in for a change. Invented data.
 */
const plan = (href: string | null) => JSON.parse(new URLSearchParams(href!.split("#")[0]!.split("?")[1]).get("plan")!) as { brief: string };
const brief = (text: string) => localStorage.setItem("beyond.alfredBrief", JSON.stringify({ text, at: new Date().toISOString(), sig: "x" }));
afterEach(async () => { await cleanup(); vi.restoreAllMocks(); localStorage.clear(); });

describe("GRAYSON-FAST-TIMER-001: SYNC GARMIN's plan stays current", () => {
  it("builds its plan again after a save the plan reads", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (Linux; Android 15) Chrome/140 Mobile");
    brief("Before the change.");
    await page.viewport(360, 800);
    const screen = await render(<SyncGarminLink />);
    const link = screen.getByRole("link", { name: "SYNC GARMIN" });
    await expect.poll(() => link.element().getAttribute("href")?.includes("plan=")).toBe(true);
    expect(plan(link.element().getAttribute("href")).brief).toBe("Before the change.");
    brief("After the change.");
    window.dispatchEvent(new Event(BRIDGE_PLAN_CHANGED_EVENT));
    await expect.poll(() => plan(link.element().getAttribute("href")).brief).toBe("After the change.");
  });
});
