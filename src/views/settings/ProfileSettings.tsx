import { useEffect, useState } from "react";
import { trainingInfo } from "../../diet/repo";
import { ProfileFields } from "../diet/shared";
import { useDietProfile } from "./useDietProfile";

/** Minä ja tavoite: perustiedot, kehon tavoite ja aktiivisuus. Sama tavoite ohjaa treeniä ja ruokavaliota. */
export default function ProfileSettings() {
  const { profile, change, status } = useDietProfile();
  const [hint, setHint] = useState<string | null>(null);
  useEffect(() => {
    trainingInfo()
      .then((t) => t && setHint(`Ehdotus treeniohjelmasi perusteella: ${t.daysPerWeek} treeniä viikossa. Lisää tasoa, jos työsi on liikkuvaa.`))
      .catch(() => undefined);
  }, []);

  return (
    <section className="settings-section">
      <h3>Minä ja tavoite</h3>
      <p className="muted">Muutokset tallentuvat heti, ja kalori- ja treenitavoitteet päivittyvät niiden mukaan.</p>
      {profile ? (
        <ProfileFields p={profile} onChange={change} activityHint={hint} parts={["perustiedot", "tavoite", "aktiivisuus"]} />
      ) : (
        !status && <p className="muted">Ladataan…</p>
      )}
      {status && <p className="hint-text">{status}</p>}
    </section>
  );
}
