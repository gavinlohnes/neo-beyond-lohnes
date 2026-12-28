import { useEffect, useState } from "react";
import { exercisePictureName } from "../../domain/workout/exercisePictures";
import "./exercisePictures.css";

/**
 * TDP-4: the open library's pictures of a move. They load from the app's own site when he looks, and the service worker
 * keeps each one after that (vite.config.ts), so a move he has viewed shows offline. They never replace the words.
 */
const pictureUrl = (name: string, index: number) => `${import.meta.env.BASE_URL}exercise-images/${name}-${index}.webp`;

/** HOW TO's pair: one shows, a tap shows the other. Not called start and end: the source isn't consistent about it. */
export function ExercisePictures({ exerciseId, name }: { exerciseId: string; name: string }) {
  const picture = exercisePictureName(exerciseId);
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState<readonly number[]>([]);
  // Back online: ask for the missing ones again.
  useEffect(() => {
    const retry = () => setFailed([]);
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, []);
  if (!picture) return null;
  return <section className="howto-sheet__body exercise-pictures" aria-label="Pictures" data-exercise-pictures>
    {failed.length === 2 ? <p className="meta" role="status">Picture loads when online.</p>
      : <button type="button" className="exercise-pictures__swap" onClick={() => setIndex(1 - index)}>
          {[0, 1].map((i) => failed.includes(i)
            ? <span key={i} hidden={i !== index} className="exercise-pictures__missing">Picture loads when online.</span>
            : <img key={i} hidden={i !== index} src={pictureUrl(picture, i)} width={360} height={240} alt={`${name}, picture ${i + 1} of 2`}
                onError={() => setFailed((all) => (all.includes(i) ? all : [...all, i]))} />)}
          <span className="meta exercise-pictures__caption">{index + 1} of 2. Tap for the other.</span>
        </button>}
  </section>;
}

/** A picker row's small picture. Decorative: the row already names the move. Gone when it can't load. */
export function ExerciseThumb({ exerciseId }: { exerciseId: string }) {
  const picture = exercisePictureName(exerciseId);
  const [failed, setFailed] = useState(false);
  if (!picture || failed) return null;
  return <img className="exercise-thumb" src={pictureUrl(picture, 1)} width={72} height={48} alt="" loading="lazy" decoding="async"
    onError={() => setFailed(true)} data-exercise-thumb />;
}
