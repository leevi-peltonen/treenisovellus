import { useCallback, useEffect, useRef, useState } from "react";
import type { DietProfile } from "../../diet/calc";
import { getDietProfile, saveDietProfile } from "../../diet/repo";
import { setSetting } from "../../training/repo";
import { NEW_BLOCK_KEY } from "../../training/session";

/**
 * Ruokavalioprofiili Asetuksiin: jokainen muutos tallentuu heti. Kehon tavoitteen vaihto
 * ehdottaa uutta treenijaksoa (#54), kuten ennen Tavoitteet-näkymän Tallenna-napista.
 */
export function useDietProfile() {
  const [profile, setProfile] = useState<DietProfile | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  // Viimeksi tallennettu tavoite, jotta uutta jaksoa ehdotetaan vain todellisesta vaihdosta.
  const savedGoal = useRef<DietProfile["goal"]>(null);

  useEffect(() => {
    getDietProfile()
      .then((p) => {
        savedGoal.current = p.goal;
        setProfile(p);
      })
      .catch((e) => setStatus(`Lataus epäonnistui: ${String(e?.message ?? e)}`));
  }, []);

  const change = useCallback(async (next: DietProfile) => {
    setProfile(next);
    try {
      await saveDietProfile(next);
      if (next.goal && savedGoal.current && next.goal !== savedGoal.current) await setSetting(NEW_BLOCK_KEY, next.goal);
      savedGoal.current = next.goal;
      setStatus("Tallennettu.");
    } catch (e) {
      setStatus(`Tallennus epäonnistui: ${String((e as Error)?.message ?? e)}`);
    }
  }, []);

  return { profile, change, status };
}
