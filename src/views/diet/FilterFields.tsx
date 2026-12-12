import { useMemo } from "react";
import type { DietStyle } from "../../diet/calc";
import { ALLERGENS, ALLERGEN_LABELS, FOODS, builtinFood, type Allergen } from "../../diet/foods";
import { FILTER_KEY, serializeFilter, type FoodFilter } from "../../diet/filter";
import { filterEffect } from "../../diet/planner";
import { setSetting } from "../../training/repo";

// Lyhyt nimi ilman tarkennetta ("Lohi, uunissa" → "lohi"), jotta luettelon pilkut eivät sekoitu nimiin.
const PRICEY = FOODS.filter((f) => f.pricey).map((f) => f.name.split(",")[0].toLowerCase());
const BY_NAME = [...FOODS].sort((a, b) => a.name.localeCompare(b.name, "fi"));

/** Kalliiden ruokien ja allergeenien rajoitukset (#98, #99). Tallentuu heti, kuten treeni- ja lepopäivien valinta. */
export default function FilterFields({ filter, style, onSaved }: { filter: FoodFilter; style: DietStyle; onSaved: () => void }) {
  const effect = useMemo(() => filterEffect(filter, style), [filter, style]);

  function save(next: FoodFilter) {
    setSetting(FILTER_KEY, serializeFilter(next)).then(onSaved);
  }
  const toggleAllergen = (a: Allergen, on: boolean) =>
    save({ ...filter, allergens: on ? [...filter.allergens, a] : filter.allergens.filter((x) => x !== a) });

  return (
    <fieldset>
      <legend>Hinta ja allergiat</legend>
      <label className="check-row">
        <input type="checkbox" checked={filter.avoidPricey} onChange={(e) => save({ ...filter, avoidPricey: e.target.checked })} />
        Jätä kalliit ruoat pois
      </label>
      <p className="hint-text">Kalliiksi on merkitty: {PRICEY.join(", ")}. Ne korvataan edullisemmalla, esim. naudan pihvi broilerilla ja lohi seitillä.</p>

      <h4>Allergiat ja ruoat, joita en syö</h4>
      <div className="allergen-grid">
        {ALLERGENS.map((a) => (
          <label key={a} className="check-row">
            <input type="checkbox" checked={filter.allergens.includes(a)} onChange={(e) => toggleAllergen(a, e.target.checked)} />
            {ALLERGEN_LABELS[a]}
          </label>
        ))}
      </div>
      <div className="row">
        <select
          aria-label="Lisää poissuljettava ruoka"
          value=""
          onChange={(e) => e.target.value && save({ ...filter, foods: [...filter.foods, e.target.value] })}
        >
          <option value="">Lisää ruoka, jota en syö…</option>
          {BY_NAME.filter((f) => !filter.foods.includes(f.key)).map((f) => (
            <option key={f.key} value={f.key}>
              {f.name}
            </option>
          ))}
        </select>
      </div>
      {filter.foods.length > 0 && (
        <div className="chips">
          {filter.foods.map((k) => (
            <button
              key={k}
              className="chip active"
              aria-label={`Poista rajoitus: ${builtinFood(k)?.name ?? k}`}
              title="Poista rajoitus"
              onClick={() => save({ ...filter, foods: filter.foods.filter((x) => x !== k) })}
            >
              {builtinFood(k)?.name ?? k} ×
            </button>
          ))}
        </div>
      )}
      <p className="hint-text">
        Ateriasuunnitelma korvaa rajatut ruoat ravintoarvoiltaan samankaltaisella ruoalla saman ryhmän sisältä (esim. banaani → omena, maito → kaurajuoma, ruisleipä → gluteeniton leipä).
        Valmisruokien allergeenit ovat tyypillisen tuotteen mukaan, joten tarkista pakkausmerkinnät.
      </p>
      {(effect.swapped > 0 || effect.dropped.length > 0) && (
        <p className="hint-text">
          {effect.swapped > 0 && `Korvauksia on ${effect.swapped} ateriassa. `}
          {effect.dropped.length > 0 &&
            `Ilman sopivaa korvaajaa pois jäävät: ${effect.dropped.map((m) => m.name.toLowerCase()).join(", ")}.`}
        </p>
      )}
    </fieldset>
  );
}
