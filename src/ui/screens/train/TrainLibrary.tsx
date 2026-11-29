import { lazy, Suspense, useEffect, useId, useRef } from "react";
import "./routineEditor.css";
import { TrainBack } from "./TrainList";

// The library screen carries the open set's loader; it loads only when he opens LIBRARY.
const ExerciseLibraryScreen = lazy(() => import("../more/ExerciseLibraryScreen").then((m) => ({ default: m.ExerciseLibraryScreen })));

/**
 * GRAYSON-TRAIN-HOME-001: the exercise library inside TRAIN, from TRAIN's list (GRAYSON-TRAIN-LAYOUT-001): the same
 * screen as MORE's, with ‹ TRAIN back.
 */
export function TrainLibrary({ onClose }: { onClose: () => void }) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  return <section className="train-library" aria-labelledby={`${id}-title`} data-train-library>
    <TrainBack onBack={onClose} />
    <h3 id={`${id}-title`} ref={heading} tabIndex={-1} className="visually-hidden">Exercise library</h3>
    <Suspense fallback={<p className="meta" role="status">Opening the library…</p>}><ExerciseLibraryScreen /></Suspense>
  </section>;
}
