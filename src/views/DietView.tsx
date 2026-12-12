import { useTableCount } from "../useTableCount";

export default function DietView() {
  const meals = useTableCount("meals");
  return (
    <section>
      <h2>Ruokavalio</h2>
      <p className="muted">
        Kalori- ja makrolaskuri, ruokavaliopohjat ja ateriapäiväkirja tulevat tähän (askel 4).
      </p>
      <p>Kirjattuja aterioita: {meals}</p>
    </section>
  );
}
