import { useTableCount } from "../useTableCount";

export default function ProgramView() {
  const programs = useTableCount("programs");
  const workouts = useTableCount("workouts");
  return (
    <section>
      <h2>Treeniohjelma</h2>
      <p className="muted">
        Oman ohjelman luonti ja treenien kirjaus tulevat tähän (askel 3).
      </p>
      <p>Ohjelmia: {programs} · Kirjattuja treenejä: {workouts}</p>
    </section>
  );
}
