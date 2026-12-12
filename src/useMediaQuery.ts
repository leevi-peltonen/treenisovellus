import { useEffect, useState } from "react";

/** Leveän näytön raja (#119): tätä leveämmässä ikkunassa näkymät käyttävät useampaa saraketta. */
export const WIDE = "(min-width: 1500px)";

/** Seuraa CSS-mediakyselyä, esim. kun sarakkeiden määrä riippuu ikkunan leveydestä. */
export function useMediaQuery(query: string): boolean {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return match;
}
