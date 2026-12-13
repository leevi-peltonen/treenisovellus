import { useCallback, useEffect, useMemo, useState } from "react";
import { searchFoods, type Food } from "../../diet/foods";
import { navigate } from "../../nav";
import { listStockOps } from "../../stock/repo";
import { stockLabel, stockLevels } from "../../stock/stock";
import { onStockChanged, onSyncStatus, recordStock, type SyncStatus } from "../../sync/desktop";

/** Määrän syöttö: pakkauksina myytävät pakkauksina, muut grammoina. */
function AmountInput({ food, grams, onChange }: { food: Food; grams: number; onChange: (grams: number) => void }) {
  const packs = food.pack ? Math.round((grams / food.pack.g) * 10) / 10 : null;
  const [text, setText] = useState(String(packs ?? Math.round(grams)).replace(".", ","));
  return (
    <span className="stock-amount">
      <input
        className="num"
        inputMode="decimal"
        aria-label={food.pack ? "Pakkauksia" : "Grammaa"}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value.replace(",", "."));
          if (Number.isFinite(n) && n >= 0) onChange(food.pack ? n * food.pack.g : n);
        }}
      />
      <span className="sub">{food.pack ? `× ${food.pack.label}` : "g"}</span>
    </span>
  );
}

/** Ruokavalio → Varasto (#129): kotona olevat ruoat, korjaukset ja käsin lisäys. */
export default function StockView({ foods }: { foods: Food[] }) {
  const [levels, setLevels] = useState<Map<string, number> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ key: string; grams: number } | null>(null);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState<{ food: Food; grams: number } | null>(null);
  const [sync, setSync] = useState<SyncStatus | null>(null);

  const byKey = useMemo(() => new Map(foods.map((f) => [f.key, f])), [foods]);
  const load = useCallback(() => {
    listStockOps()
      .then((ops) => {
        setLevels(stockLevels(ops));
        setError(null);
      })
      .catch((e) => setError(`Varaston lataus epäonnistui: ${String((e as Error)?.message ?? e)}`));
  }, []);
  useEffect(() => {
    load();
    const stop = onStockChanged(load);
    const stopSync = onSyncStatus(setSync);
    return () => {
      stop();
      stopSync();
    };
  }, [load]);

  const rows = useMemo(
    () =>
      [...(levels ?? new Map<string, number>())]
        .map(([key, grams]) => ({ key, grams, food: byKey.get(key) }))
        .sort((a, b) => (a.food?.name ?? a.key).localeCompare(b.food?.name ?? b.key, "fi")),
    [levels, byKey],
  );
  const results = useMemo(() => (query.trim() ? searchFoods(foods, query).slice(0, 8) : []), [foods, query]);

  async function save(ops: Parameters<typeof recordStock>[0]) {
    try {
      await recordStock(ops);
    } catch (e) {
      setError(`Tallennus epäonnistui: ${String((e as Error)?.message ?? e)}`);
    }
  }

  function choose(food: Food) {
    setAdding({ food, grams: food.pack?.g ?? food.portion?.g ?? 100 });
    setQuery("");
  }

  return (
    <div className="stock-page">
      <div className="panel">
        <header className="row">
          <h3>Kotivarasto</h3>
          <span className="muted small">
            {sync?.enabled ? (
              sync.error ? (
                <span className="error">{sync.error}</span>
              ) : (
                "Synkataan puhelimen kanssa."
              )
            ) : (
              <button className="link small to-settings" onClick={() => navigate("settings", "puhelin")}>
                Yhdistä puhelin, niin kaupassa ja kotona skannatut tuotteet tulevat tänne
              </button>
            )}
          </span>
        </header>
        <p className="hint-text">
          Kotona olevat ruoat vähennetään viikon ostoslistasta. Syödyiksi kirjatut suunnitelman ateriat vähentävät varastoa itsestään. Korjaa määrä, jos se ei
          täsmää.
        </p>
        {error && <p className="error">{error}</p>}
        {!levels ? (
          <p className="muted">Ladataan…</p>
        ) : rows.length === 0 ? (
          <p className="muted">Varasto on tyhjä. Lisää ruoka alta tai skannaa tuotteita puhelimella kotona.</p>
        ) : (
          <ul className="stock-rows">
            {rows.map((r) => (
              <li key={r.key}>
                <span className="name">{r.food?.name ?? r.key}</span>
                {editing?.key === r.key && r.food ? (
                  <>
                    <AmountInput food={r.food} grams={r.grams} onChange={(g) => setEditing({ key: r.key, grams: g })} />
                    <button
                      className="btn primary"
                      onClick={() => {
                        void save([{ foodKey: r.key, grams: Math.round(editing.grams), kind: "asetus" }]);
                        setEditing(null);
                      }}
                    >
                      Tallenna
                    </button>
                    <button className="btn" onClick={() => setEditing(null)}>
                      Peruuta
                    </button>
                  </>
                ) : (
                  <>
                    <span className="sub">{r.food ? stockLabel(r.food, r.grams) : `${Math.round(r.grams)} g`}</span>
                    {r.food && (
                      <button className="btn" onClick={() => setEditing({ key: r.key, grams: r.grams })}>
                        Muuta
                      </button>
                    )}
                    <button className="btn" onClick={() => void save([{ foodKey: r.key, grams: 0, kind: "asetus" }])}>
                      Loppui
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="panel">
        <h3>Lisää varastoon</h3>
        {adding ? (
          <div className="row">
            <strong>{adding.food.name}</strong>
            <AmountInput key={adding.food.key} food={adding.food} grams={adding.grams} onChange={(g) => setAdding({ ...adding, grams: g })} />
            <button
              className="btn primary"
              disabled={adding.grams <= 0}
              onClick={() => {
                void save([{ foodKey: adding.food.key, grams: Math.round(adding.grams), kind: "koti" }]);
                setAdding(null);
              }}
            >
              Lisää
            </button>
            <button className="btn" onClick={() => setAdding(null)}>
              Peruuta
            </button>
          </div>
        ) : (
          <>
            <input
              className="stock-search"
              type="search"
              placeholder="Hae ruokaa, esim. kaurahiutaleet"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {results.length > 0 && (
              <ul className="stock-results">
                {results.map((f) => (
                  <li key={f.key}>
                    <button className="link" onClick={() => choose(f)}>
                      {f.name}
                    </button>
                    {f.pack && <span className="sub">{f.pack.label}</span>}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <p className="hint-text">Pakkauksina myytävät ruoat lisätään pakkauksina, muut grammoina.</p>
      </div>
    </div>
  );
}
