import { useId, useState } from "react";
import type { DomainEvent } from "../../domain/common/types";
import type { EditedValue } from "../../domain/editedMark";
import { clock24 } from "../formatTime";
import "./editedMark.css";

/** GRAYSON-EDITED-MARK-001: the one word after any value he fixed, where a row can't hold a button of its own. */
export const EDITED = " · edited";

/**
 * GRAYSON-EDITED-MARK-001: "· edited" after a value he fixed. A tap shows what it was and each change, oldest first,
 * in the words the list already uses for each entry (`describe`).
 */
export function EditedMark({ edited, describe }: { edited: EditedValue; describe: (event: DomainEvent) => string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return <>
    {" · "}<button type="button" className="edited-mark" aria-expanded={open} aria-controls={id}
      aria-label={`What changed in this ${edited.kind} log`} onClick={() => setOpen((o) => !o)}>edited</button>
    {/* Spans with list roles, so the story can sit inside the line's own text. */}
    {open && <span id={id} role="list" className="edited-mark__story meta">
      <span role="listitem">{describe(edited.root)} · {clock24(edited.root.occurredAt)}</span>
      {edited.fixes.map((fix) => <span role="listitem" key={fix.id}>{describe(fix)} · {clock24(fix.recordedAt)}</span>)}
    </span>}
  </>;
}
