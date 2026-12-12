import { useTableCount } from "../useTableCount";

export default function ExercisesView() {
  const count = useTableCount("exercises");
  return (
    <section>
      <h2>Liikkeet</h2>
      <p className="muted">
        Liikepankki ja 3D-animoidut liikeohjeet tulevat tähän (askel 2).
      </p>
      <p>Liikkeitä tietokannassa: {count}</p>
    </section>
  );
}
