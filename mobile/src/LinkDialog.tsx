import { useEffect, useMemo, useState } from "react";
import { FOODS } from "../../src/diet/foods";
import { FOOD_BY_KEY, defaultPack, lookupOff, suggestFoods, type EanLink, type OffProduct } from "./barcode";
import { itemKey, type StoredWeek } from "./store";

/** Valittava ruoka: sovelluksen oma ruoka tai listan rivin ruoka (myös koneen omat ruoat). */
interface Option {
  key: string;
  name: string;
}

export type LinkAnswer =
  /** Tallennettava yhdistäminen. */
  | { save: true; link: EanLink }
  /** Punnittu tuote: kirjataan kerran, koodia ei opita. */
  | { save: false; foodKey: string; grams: number };

/**
 * Tuntemattoman viivakoodin yhdistäminen ruokaan (#125). Open Food Facts ehdottaa nimeä, ja
 * ruokaehdotuksissa listan avoimet rivit ovat ensin, koska kaupassa skannattu tuote on yleensä
 * listalla. Kaupan omille 2-alkuisille koodeille kysytään vain ruoka ja paino.
 */
export default function LinkDialog({
  ean,
  storeCode,
  week,
  onAnswer,
  onCancel,
}: {
  ean: string;
  storeCode: boolean;
  week: StoredWeek | undefined;
  onAnswer: (answer: LinkAnswer) => void;
  onCancel: () => void;
}) {
  const [off, setOff] = useState<OffProduct | null | "loading">(storeCode ? null : "loading");
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [food, setFood] = useState<Option | null>(null);
  const [grams, setGrams] = useState("");
  const [label, setLabel] = useState("");

  useEffect(() => {
    if (storeCode) return;
    let cancelled = false;
    const ctrl = new AbortController();
    // Kaupan heikko verkko ei saa jumittaa kysymystä: nimen voi kirjoittaa itse.
    const timeout = window.setTimeout(() => ctrl.abort(), 6000);
    void lookupOff(ean, ctrl.signal).then((p) => {
      window.clearTimeout(timeout);
      if (cancelled) return;
      setOff(p);
      if (p) setName((n) => n || p.name);
    });
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      ctrl.abort();
    };
  }, [ean, storeCode]);

  const openItems = useMemo<Option[]>(() => {
    if (!week) return [];
    const checked = new Set(week.checked);
    return week.items.filter((i) => i.foodKey && !checked.has(itemKey(i))).map((i) => ({ key: i.foodKey as string, name: i.name }));
  }, [week]);

  const options = useMemo<Option[]>(() => {
    const all: Option[] = [...openItems, ...FOODS.filter((f) => !openItems.some((o) => o.key === f.key)).map((f) => ({ key: f.key, name: f.name }))];
    const q = query.trim();
    if (q) {
      const parts = q.toLowerCase().split(/\s+/);
      return all.filter((o) => parts.every((p) => o.name.toLowerCase().includes(p))).slice(0, 8);
    }
    const productName = name || (off && off !== "loading" ? off.name : "");
    const suggested = productName
      ? suggestFoods(
          productName,
          FOODS,
          openItems.map((o) => o.key),
        ).map((f) => f.key)
      : [];
    const order = [...new Set([...suggested, ...openItems.map((o) => o.key)])];
    return order
      .map((k) => all.find((o) => o.key === k))
      .filter((o): o is Option => !!o)
      .slice(0, 8);
  }, [openItems, query, name, off]);

  function pick(o: Option) {
    setFood(o);
    const builtin = FOOD_BY_KEY.get(o.key);
    const offGrams = off && off !== "loading" ? off.grams : null;
    if (storeCode) {
      setGrams("");
      setLabel("");
      return;
    }
    const pack = builtin
      ? defaultPack(builtin, offGrams)
      : offGrams
        ? { grams: Math.round(offGrams), label: `${Math.round(offGrams)} g` }
        : { grams: 100, label: "100 g" };
    setGrams(String(pack.grams));
    setLabel(off && off !== "loading" && off.quantity && !builtin?.pack ? off.quantity : pack.label);
  }

  const g = Number(grams.replace(",", "."));
  const gramsOk = Number.isFinite(g) && g > 0;
  const now = new Date().toISOString();
  const pack = food ? FOOD_BY_KEY.get(food.key)?.pack : undefined;

  function save() {
    if (!food || !gramsOk) return;
    if (storeCode) onAnswer({ save: false, foodKey: food.key, grams: Math.round(g) });
    else
      onAnswer({
        save: true,
        link: {
          ean,
          kind: "ruoka",
          foodKey: food.key,
          grams: Math.round(g),
          label: label.trim() || `${Math.round(g)} g`,
          name: name.trim() || food.name,
          updatedAt: now,
        },
      });
  }

  return (
    <div className="sheet-backdrop">
      <div className="sheet" role="dialog" aria-label={storeCode ? "Punnittu tuote" : "Uusi viivakoodi"}>
        <h2>{storeCode ? "Punnittu tuote" : "Uusi viivakoodi"}</h2>
        <p className="muted code">{ean}</p>
        {storeCode ? (
          <p className="muted">Kaupan oma koodi muuttuu joka kerta, joten sitä ei opita. Valitse ruoka ja kirjoita paino.</p>
        ) : (
          <label className="field">
            <span>Tuotteen nimi</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={off === "loading" ? "Haetaan tuotetietoja…" : "esim. Atria jauheliha 400 g"}
              autoComplete="off"
            />
            {off === null && <small className="muted">Tuotetta ei löytynyt Open Food Factsista. Kirjoita nimi itse.</small>}
          </label>
        )}

        {food ? (
          <div className="picked">
            <div className="picked-row">
              <strong>{food.name}</strong>
              <button className="btn small" onClick={() => setFood(null)}>
                Vaihda
              </button>
            </div>
            <label className="field">
              <span>{storeCode ? "Paino grammoina" : "Pakkauksessa (syötävinä grammoina)"}</span>
              <input value={grams} onChange={(e) => setGrams(e.target.value)} inputMode="decimal" autoComplete="off" />
              {pack && !storeCode && (
                <small className="muted">
                  Ostoslistassa {pack.label} vastaa {pack.g} g:aa syötävänä (esim. keitettynä).
                </small>
              )}
            </label>
            {!storeCode && (
              <label className="field">
                <span>Pakkauksen merkintä</span>
                <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="esim. rasia 400 g" autoComplete="off" />
              </label>
            )}
          </div>
        ) : (
          <div className="food-pick">
            <label className="field">
              <span>Mikä ruoka?</span>
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Hae ruokaa" autoComplete="off" enterKeyHint="search" />
            </label>
            <ul className="options">
              {options.map((o) => (
                <li key={o.key}>
                  <button className="option" onClick={() => pick(o)}>
                    {o.name}
                    {openItems.some((i) => i.key === o.key) && <span className="tag">listalla</span>}
                  </button>
                </li>
              ))}
              {options.length === 0 && <li className="muted">Ei osumia. Kokeile toista hakusanaa.</li>}
            </ul>
          </div>
        )}

        <div className="sheet-actions">
          <button className="btn primary" disabled={!food || !gramsOk} onClick={save}>
            {storeCode ? "Kirjaa" : "Tallenna"}
          </button>
          {!storeCode && (
            <button
              className="btn"
              disabled={!name.trim()}
              onClick={() => onAnswer({ save: true, link: { ean, kind: "oma", name: name.trim(), updatedAt: now } })}
            >
              Ei ruoka: oma tuote
            </button>
          )}
          <button className="btn" onClick={onCancel}>
            Ohita
          </button>
        </div>
      </div>
    </div>
  );
}
