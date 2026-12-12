import { useEffect, useState } from "react";
import { renderSVG } from "uqr";
import { encodeShoppingList, shareUrl, type SharedList } from "../../shopping/shareCode";

/** "Vie puhelimeen": ostoslista QR-koodina puhelinsovellukselle (#103). */
export function PhoneShareDialog({ list, onClose }: { list: SharedList; onClose: () => void }) {
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    encodeShoppingList(list)
      .then((code) => {
        // Näytöltä luettaessa pienin virheenkorjaus riittää ja pitää koodin harvana.
        if (alive) setSvg(renderSVG(shareUrl(code), { ecc: "L", border: 2, pixelSize: 6, blackColor: "#000", whiteColor: "#fff" }));
      })
      .catch(() => alive && setError("QR-koodin luonti epäonnistui."));
    return () => {
      alive = false;
    };
  }, [list]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal phone-share" onClick={(ev) => ev.stopPropagation()} role="dialog" aria-label="Vie puhelimeen">
        <div className="modal-head">
          <div>
            <h2>Vie puhelimeen</h2>
            <p className="muted">{list.items.length} tuotetta</p>
          </div>
          <button className="btn" onClick={onClose}>
            Sulje
          </button>
        </div>
        <div className="phone-share-body">
          <div className="qr" aria-label="QR-koodi">
            {svg ? <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} alt="Ostoslistan QR-koodi" /> : <p className="muted">{error ?? "Luodaan…"}</p>}
          </div>
          <ol className="phone-share-steps">
            <li>
              Avaa <strong>Ostoslista</strong>-sovellus iPhonessa ja paina <strong>Skannaa</strong>.
            </li>
            <li>Osoita kameralla tätä koodia. Lista tallentuu puhelimeen ja toimii kaupassa ilman nettiä.</li>
            <li>
              Ensimmäisellä kerralla: skannaa koodi iPhonen kameralla, avaa linkki Safarissa ja valitse{" "}
              <strong>Jaa → Lisää Koti-valikkoon</strong>.
            </li>
          </ol>
        </div>
      </div>
    </div>
  );
}
