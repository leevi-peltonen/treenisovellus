import { describe, expect, it } from "vitest";
import { decryptText, encryptText, generateKey } from "./crypto";
import { EMPTY_DOC, mergeDocs, sameDoc, type SyncDoc } from "./doc";
import { SyncError } from "./gist";
import { pairingUrl, parsePairing, setupSync, syncDoc, type GistApi } from "./engine";
import { compactOps, newOp, stockLevels, type StockOp } from "../stock/stock";

const op = (id: string, at: string, foodKey: string, grams: number, kind: StockOp["kind"] = "koti", ref?: string): StockOp => ({
  id,
  at,
  device: "puhelin",
  foodKey,
  grams,
  kind,
  ref,
});
const doc = (p: Partial<SyncDoc>): SyncDoc => ({ ...EMPTY_DOC, ...p });
const NOW = new Date("2026-12-14T12:00:00Z");

/** Muistissa oleva gist. */
function memoryGist(): GistApi & { data: string } {
  const g = {
    data: "",
    read: async () => g.data,
    write: async (_t: string, _id: string, d: string) => {
      g.data = d;
    },
    create: async (_t: string, d: string) => {
      g.data = d;
      return "gist1";
    },
  };
  return g;
}

describe("salaus", () => {
  it("salaa ja purkaa, väärä avain ei avaa", async () => {
    const key = generateKey();
    const sealed = await encryptText('{"ääkköset":"ok"}', key);
    expect(sealed).not.toContain("ääkköset");
    expect(await decryptText(sealed, key)).toBe('{"ääkköset":"ok"}');
    await expect(decryptText(sealed, generateKey())).rejects.toThrow("ei voitu avata");
  });

  it("sama teksti salautuu joka kerta eri tavalla", async () => {
    const key = generateKey();
    expect(await encryptText("x", key)).not.toBe(await encryptText("x", key));
  });
});

describe("yhdistäminen", () => {
  it("tapahtumat yhdistyvät unionina ja tulos ei riipu järjestyksestä", () => {
    const a = doc({ ops: [op("a", "2026-12-14T10:00:00Z", "pasta", 1000), op("c", "2026-12-14T11:00:00Z", "riisi", 2500)] });
    const b = doc({ ops: [op("b", "2026-12-14T10:30:00Z", "pasta", 1000), op("a", "2026-12-14T10:00:00Z", "pasta", 1000)] });
    const ab = mergeDocs(a, b, NOW);
    expect(ab.ops.map((o) => o.id)).toEqual(["a", "b", "c"]);
    expect(sameDoc(ab, mergeDocs(b, a, NOW))).toBe(true);
    expect(stockLevels(ab.ops).get("pasta")).toBe(2000);
  });

  it("viivakoodit ja listat: uusin muutos voittaa", () => {
    const link = (name: string, updatedAt: string) => ({ ean: "6414012345679", kind: "oma" as const, name, updatedAt });
    const list = (n: string, updatedAt: string) => ({ list: { week: "2026-12-14", groups: [], items: [{ name: n, amount: "", group: 0 }] }, updatedAt });
    const m = mergeDocs(
      doc({ links: [link("Vanha", "2026-12-01T00:00:00Z")], lists: { "2026-12-14": list("uusi", "2026-12-14T09:00:00Z") } }),
      doc({
        links: [link("Uusi", "2026-12-02T00:00:00Z")],
        lists: { "2026-12-14": list("vanha", "2026-12-13T09:00:00Z"), "2026-10-05": list("hyvin vanha", "2026-10-05T00:00:00Z") },
      }),
      NOW,
    );
    expect(m.links.map((l) => l.name)).toEqual(["Uusi"]);
    expect(Object.keys(m.lists)).toEqual(["2026-12-14"]);
    expect(m.lists["2026-12-14"].list.items[0].name).toBe("uusi");
  });

  it("vanhat tapahtumat tiivistyvät saldoksi samalla tavalla molemmilla laitteilla", () => {
    const ops = [
      op("v1", "2026-09-01T10:00:00Z", "pasta", 3000),
      op("v2", "2026-09-10T10:00:00Z", "pasta", 1000, "syoty"),
      op("v3", "2026-09-11T10:00:00Z", "riisi", 500),
      op("v4", "2026-09-12T10:00:00Z", "riisi", 500, "syoty"),
      op("u1", "2026-12-10T10:00:00Z", "pasta", 1000),
    ];
    const { ops: compacted, before } = compactOps(ops, NOW);
    expect(before).toBe("2026-10-01T00:00:00.000Z");
    expect(compacted.find((o) => o.foodKey === "pasta" && o.kind === "asetus")?.grams).toBe(2000);
    expect(stockLevels(compacted)).toEqual(stockLevels(ops));
    // Laite, jolla on vielä vanhat tapahtumat, ei tuo niitä takaisin.
    const merged = mergeDocs(doc({ ops: compacted, compactedBefore: before }), doc({ ops }), NOW);
    expect(merged.ops.some((o) => o.id === "v1")).toBe(false);
    expect(stockLevels(merged.ops)).toEqual(stockLevels(ops));
  });
});

describe("synkka", () => {
  it("ottaa käyttöön, synkkaa kahden laitteen muutokset ja kirjoittaa vain tarvittaessa", async () => {
    const gist = memoryGist();
    const phone0 = doc({ ops: [op("p1", "2026-12-14T08:00:00Z", "pasta", 1000)] });
    const config = await setupSync("token", phone0, gist);
    expect(gist.data).not.toContain("pasta");
    const desktop = await syncDoc(config, doc({ ops: [op("k1", "2026-12-14T09:00:00Z", "pasta", 500, "syoty")] }), gist, NOW);
    expect(desktop.wrote).toBe(true);
    expect(stockLevels(desktop.doc.ops).get("pasta")).toBe(500);
    const phone = await syncDoc(config, phone0, gist, NOW);
    expect(phone.wrote).toBe(false);
    expect(phone.doc.ops.map((o) => o.id)).toEqual(["p1", "k1"]);
  });

  it("samanaikainen kirjoitus: hävinneen laitteen muutos palaa pilveen seuraavassa synkassa", async () => {
    const gist = memoryGist();
    const config = await setupSync("token", EMPTY_DOC, gist);
    const stale = gist.data;
    const phone = doc({ ops: [op("p1", "2026-12-14T08:00:00Z", "pasta", 1000)] });
    const desktop = doc({ ops: [op("k1", "2026-12-14T09:00:00Z", "riisi", 2500)] });
    await syncDoc(config, phone, gist, NOW);
    // Kone luki pilven ennen puhelimen kirjoitusta ja kirjoittaa sen päälle: p1 katoaa pilvestä.
    await syncDoc(config, desktop, { ...gist, read: async () => stale }, NOW);
    expect((await syncDoc(config, EMPTY_DOC, { ...gist, write: async () => {} }, NOW)).doc.ops.map((o) => o.id)).toEqual(["k1"]);
    // Puhelin pitää oman tapahtumansa ja kirjoittaa sen uudelleen.
    expect((await syncDoc(config, phone, gist, NOW)).wrote).toBe(true);
    const check = await syncDoc(config, EMPTY_DOC, gist, NOW);
    expect(check.doc.ops.map((o) => o.id)).toEqual(["p1", "k1"]);
  });

  it("väärä avain antaa selkeän virheen", async () => {
    const gist = memoryGist();
    const config = await setupSync("token", EMPTY_DOC, gist);
    await expect(syncDoc({ ...config, key: (await setupSync("t", EMPTY_DOC, memoryGist())).key }, EMPTY_DOC, gist)).rejects.toBeInstanceOf(SyncError);
  });

  it("yhdistämislinkki kuljettaa tiedot ja tunnistaa muut linkit", () => {
    const config = { gistId: "abc123", token: "github_pat_x", key: generateKey() };
    expect(parsePairing(pairingUrl(config))).toEqual(config);
    expect(parsePairing("https://leevi-peltonen.github.io/treenisovellus/#l=abcdefgh")).toBeNull();
    expect(parsePairing("#s=rikki")).toBeNull();
  });

  it("uusi tapahtuma saa tunnisteen ja ajan", () => {
    const o = newOp({ device: "kone", foodKey: "pasta", grams: 1000, kind: "koti" });
    expect(o.id).toMatch(/^[0-9a-z]{18}$/);
    expect(Date.parse(o.at)).not.toBeNaN();
  });
});
