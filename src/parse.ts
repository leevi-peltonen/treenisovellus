/**
 * Palauttaa arvon, jos se kuuluu suljettuun arvojoukkoon, muuten `null`. Käytetään tietokannan
 * reunalla ja `<select>`-kentissä, jotta muu koodi voi luottaa tyypitettyyn arvoon.
 */
export function oneOf<T extends string | number>(list: readonly T[], value: unknown): T | null {
  return (list as readonly unknown[]).includes(value) ? (value as T) : null;
}
