/**
 * Tietokannan varmuuskopiot (#27). Kopio tehdään `VACUUM INTO` -lauseella, joka antaa eheän
 * kopion myös kun tietokanta on auki. Kansiot, listaus ja palautus hoidetaan Rust-puolella
 * (src-tauri/src/backup.rs). Toimii vain Tauri-sovelluksessa.
 */
import { invoke } from "@tauri-apps/api/core";
import { getDb, isTauri } from "./db";
import { todayIso } from "./training/dates";

export type BackupReason = "automaattinen" | "kasin" | "ennen-paivitysta" | "ennen-palautusta";

export interface BackupFile {
  name: string;
  path: string;
  size: number;
  modifiedMs: number;
}

export interface BackupInfo {
  dir: string;
  defaultDir: string;
  custom: boolean;
  files: BackupFile[];
}

/** Automaattisia kopioita säilytetään näin monta; vanhemmat poistetaan. */
export const AUTO_KEEP = 14;
const AUTO_PREFIX = "automaattinen-";

export const REASON_LABEL: Record<string, string> = {
  automaattinen: "Automaattinen",
  kasin: "Käsin tehty",
  "ennen-paivitysta": "Ennen päivitystä",
  "ennen-palautusta": "Ennen palautusta",
};

/** Kopion syy tiedostonimestä, esim. "automaattinen-2026-12-12_08-00-00.db" -> "automaattinen". */
export const reasonOf = (name: string) => Object.keys(REASON_LABEL).find((r) => name.startsWith(`${r}-`)) ?? null;

function requireTauri() {
  if (!isTauri()) throw new Error("Varmuuskopiot toimivat vain sovelluksessa, eivät selaimessa.");
}

const pad = (n: number) => String(n).padStart(2, "0");
function stamp(d = new Date()) {
  return `${todayIso()}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
}

export async function backupInfo(): Promise<BackupInfo> {
  requireTauri();
  return invoke<BackupInfo>("backup_info");
}

/**
 * Tekee varmuuskopion varmuuskopiokansioon ilman dialogeja ja palauttaa sen polun.
 * Automaattisista kopioista säilytetään vain {@link AUTO_KEEP} uusinta.
 */
export async function backupNow(reason: BackupReason = "kasin"): Promise<string> {
  requireTauri();
  const path = await invoke<string>("backup_target", { name: `${reason}-${stamp()}.db` });
  const db = await getDb();
  await db.execute("VACUUM INTO $1", [path]);
  if (reason === "automaattinen") await invoke("prune_backups", { prefix: AUTO_PREFIX, keep: AUTO_KEEP });
  return path;
}

/** Kerran päivässä sovelluksen käynnistyessä: tekee automaattisen kopion, jos tältä päivältä ei vielä ole. */
export async function dailyBackup(): Promise<string | null> {
  if (!isTauri()) return null;
  const info = await backupInfo();
  if (info.files.some((f) => f.name.startsWith(`${AUTO_PREFIX}${todayIso()}`))) return null;
  return backupNow("automaattinen");
}

/** Vaihtaa varmuuskopiokansion; null palauttaa oletuksen (sovelluksen datakansio). */
export async function setBackupDir(dir: string | null) {
  requireTauri();
  await invoke("set_backup_dir", { dir });
}

/** Vie tuoreen kopion käyttäjän valitsemaan tiedostoon. */
export async function exportBackup(to: string) {
  const from = await backupNow("kasin");
  await invoke("export_backup", { from, to });
}

/**
 * Palauttaa tietokannan kopiosta: nykyisestä tehdään ensin varmuuskopio, sitten sovellus
 * käynnistyy uudelleen ja palautus tehdään ennen kuin tietokanta avataan.
 */
export async function restoreBackup(path: string) {
  await backupNow("ennen-palautusta");
  await invoke("restore_backup", { path });
}
