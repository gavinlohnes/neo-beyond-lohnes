import { EASY_ON_JOINTS, type EasyOnJoint } from "../domain/workout/jointLoad";

/**
 * GRAYSON-EASY-ON-001: the joints he wants to go easy on. SWAP and the block review rank moves that ask a lot of them
 * after the others and tag them; nothing is hidden. A view setting on this phone only, like the gym equipment line
 * (not in backups). Reads never throw; a bad value reads as nothing marked.
 */
export const EASY_ON_KEY = "beyond.easyOn.v1";

export function getEasyOnJoints(): EasyOnJoint[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(EASY_ON_KEY) ?? "null");
    const list = raw && typeof raw === "object" && Array.isArray((raw as { joints?: unknown }).joints) ? (raw as { joints: unknown[] }).joints : [];
    return EASY_ON_JOINTS.filter((joint) => list.includes(joint));
  } catch { return []; }
}

export function setEasyOnJoints(joints: readonly string[]): void {
  const clean = EASY_ON_JOINTS.filter((joint) => joints.includes(joint));
  try {
    if (clean.length) localStorage.setItem(EASY_ON_KEY, JSON.stringify({ joints: clean }));
    else localStorage.removeItem(EASY_ON_KEY);
  } catch { /* Storage may be unavailable. */ }
}

export function describeEasyOnJoints(joints: readonly string[]): string {
  return joints.length ? joints.join(", ") : "none";
}
