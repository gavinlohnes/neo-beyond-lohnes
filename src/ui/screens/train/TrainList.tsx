import type { ReactNode } from "react";

export interface TrainListRow {
  label: string;
  /** A short live detail on the right ("B · Thu", "Bench 185 × 5"); omitted while unknown. */
  detail?: string | null;
  onOpen: () => void;
  disabled?: boolean;
}

/**
 * GRAYSON-TRAIN-LAYOUT-001: everything TRAIN has besides starting, in one list in one style: label left, a short live
 * detail on the right, a chevron, 48 px rows, under three small group labels. It replaces the view switcher, the 2×3
 * grid, the number panels and the loose buttons; every row is two taps from anywhere (TRAIN, then the row).
 */
export function TrainList({ groups }: { groups: { label: string; rows: TrainListRow[] }[] }) {
  return (
    <nav className="train-list" aria-label="Training">
      {groups.filter((g) => g.rows.length > 0).map((g) => (
        <section key={g.label} className="train-list__group" aria-labelledby={`train-list-${g.label}`}>
          <h3 id={`train-list-${g.label}`} className="train-list__label">{g.label}</h3>
          <ul>
            {g.rows.map((r) => (
              <li key={r.label}>
                <button type="button" className="train-list__row" disabled={r.disabled} onClick={r.onOpen}>
                  <span className="train-list__name">{r.label}</span>
                  {r.detail && <span className="train-list__detail">{r.detail}</span>}
                  <span className="train-list__chev" aria-hidden="true">›</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </nav>
  );
}

/** A view opened from the list that has no close of its own gets this one back to TRAIN. */
export function TrainBack({ onBack, children }: { onBack: () => void; children?: ReactNode }) {
  return (
    <div className="train-back">
      <button type="button" className="btn-secondary train-back__btn" aria-label="Back to TRAIN" onClick={onBack}>‹ TRAIN</button>
      {children}
    </div>
  );
}
