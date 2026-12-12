import { useEffect, useMemo, useState } from "react";
import { CATEGORY_LABELS, searchFoods, type Food } from "../../diet/foods";
import { addCustomFood, deleteCustomFood, type NewFood } from "../../diet/repo";
import { loadFineli } from "../../diet/fineli";
import { fmtNum } from "../../training/format";
import { ConfirmButton, NumInput } from "../training/shared";

/** Taulukko näyttää enintään näin monta riviä, koska Finelin kanssa elintarvikkeita on tuhansia. */
const MAX_ROWS = 200;

const EMPTY: NewFood = { name: "", kcal: 0, protein: 0, carbs: 0, fat: 0, portionG: null, portionName: null };

/** Elintarvikkeet: haku sisäänrakennetuista ja omien lisäys. */
export default function FoodsView({ foods, onChanged }: { foods: Food[]; onChanged: () => void }) {
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<NewFood>(EMPTY);
  const [kcalSet, setKcalSet] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const results = useMemo(() => searchFoods(foods, query), [foods, query]);
  const own = foods.filter((f) => f.custom).length;
  const [source, setSource] = useState<{ source: string; license: string } | null>(null);
  useEffect(() => {
    loadFineli()
      .then(setSource)
      .catch(() => {});
  }, []);

  // Energia lasketaan makroista, ellei käyttäjä anna sitä itse (esim. pakkauksesta).
  const kcalFromMacros = Math.round(form.protein * 4 + form.carbs * 4 + form.fat * 9);
  const kcal = kcalSet ? form.kcal : kcalFromMacros;

  async function add() {
    if (!form.name.trim()) return;
    try {
      await addCustomFood({ ...form, name: form.name.trim(), kcal, portionName: form.portionG ? form.portionName || "annos" : null });
      setForm(EMPTY);
      setKcalSet(false);
      onChanged();
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    }
  }

  return (
    <div className="foods-view">
      <div className="panel">
        <header className="row">
          <h3>Elintarvikkeet</h3>
          <span className="sub">
            {foods.length} elintarviketta, joista omia {own}. Arvot per 100 g.
          </span>
        </header>
        <input className="search" placeholder="Hae elintarviketta" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="food-table-wrap">
          <table className="food-table">
            <thead>
              <tr>
                <th>Nimi</th>
                <th>Ryhmä</th>
                <th className="num-col">kcal</th>
                <th className="num-col">Proteiini</th>
                <th className="num-col">Hiilihydr.</th>
                <th className="num-col">Rasva</th>
                <th>Annos</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {results.slice(0, MAX_ROWS).map((f) => (
                <tr key={f.key}>
                  <td>
                    {f.name} {f.custom && <span className="tag planned own">oma</span>}
                  </td>
                  <td className="sub">
                    {f.custom ? "Omat" : CATEGORY_LABELS[f.category]}
                    {f.source === "fineli" && " · Fineli"}
                  </td>
                  <td className="num-col">{fmtNum(f.kcal, 0)}</td>
                  <td className="num-col">{fmtNum(f.protein)} g</td>
                  <td className="num-col">{fmtNum(f.carbs)} g</td>
                  <td className="num-col">{fmtNum(f.fat)} g</td>
                  <td className="sub">{f.portion ? `${f.portion.name} ${fmtNum(f.portion.g, 0)} g` : ""}</td>
                  <td>
                    {f.custom && (
                      <ConfirmButton className="icon-btn" question="Poista?" onConfirm={() => deleteCustomFood(f.key).then(onChanged)}>
                        ×
                      </ConfirmButton>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {results.length > MAX_ROWS && (
          <p className="hint-text">
            Näytetään {MAX_ROWS} / {results.length}. Tarkenna hakua, esim. "kaurapuuro vesi".
          </p>
        )}
        {source && (
          <p className="hint-text">
            Ravintoarvojen lähde: {source.source}, lisenssi {source.license}. Lisäksi sovelluksen omat tyypilliset arvot.
          </p>
        )}
      </div>

      <div className="panel">
        <h3>Lisää oma elintarvike</h3>
        <p className="hint-text">Ravintoarvot löytyvät pakkauksen kyljestä, per 100 g.</p>
        <div className="row">
          <label>
            Nimi <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="esim. Proteiinijogurtti" />
          </label>
        </div>
        <div className="row">
          <label>
            Proteiini <NumInput label="Proteiini" value={form.protein} onCommit={(v) => setForm({ ...form, protein: v ?? 0 })} /> g
          </label>
          <label>
            Hiilihydraatit <NumInput label="Hiilihydraatit" value={form.carbs} onCommit={(v) => setForm({ ...form, carbs: v ?? 0 })} /> g
          </label>
          <label>
            Rasva <NumInput label="Rasva" value={form.fat} onCommit={(v) => setForm({ ...form, fat: v ?? 0 })} /> g
          </label>
          <label>
            Energia{" "}
            <NumInput
              label="Energia"
              value={kcal}
              onCommit={(v) => {
                setKcalSet(v !== null);
                setForm({ ...form, kcal: v ?? 0 });
              }}
            />{" "}
            kcal
          </label>
        </div>
        <div className="row">
          <label>
            Annoskoko <NumInput label="Annoskoko" value={form.portionG} onCommit={(v) => setForm({ ...form, portionG: v })} /> g
          </label>
          <label>
            Annoksen nimi{" "}
            <input value={form.portionName ?? ""} onChange={(e) => setForm({ ...form, portionName: e.target.value })} placeholder="esim. purkki" />
          </label>
        </div>
        {error && <p className="error">{error}</p>}
        <button className="btn primary" onClick={add} disabled={!form.name.trim() || kcal <= 0}>
          Lisää elintarvike
        </button>
      </div>
    </div>
  );
}
