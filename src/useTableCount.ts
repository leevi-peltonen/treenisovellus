import { useEffect, useState } from "react";
import { countRows } from "./db";

/** Näyttää taulun rivimäärän, tai viestin jos tietokantaa ei saada auki. */
export function useTableCount(table: string): string {
  const [value, setValue] = useState("…");
  useEffect(() => {
    countRows(table)
      .then((n) => setValue(String(n)))
      .catch(() => setValue("ei tietokantaa"));
  }, [table]);
  return value;
}
