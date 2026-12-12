/** Milloin Tänään-näkymä ehdottaa kuntopiiriä (#90). */
import { addDays, isoWeekday, weekStart } from "../training/dates";

export interface CircuitSuggestInput {
  today: string;
  /** Ohjelman treenipäivät (ISO-viikonpäivät 1–7). */
  weekdays: readonly number[];
  /** Ohjelman aloituspäivä: sitä edeltäviä treenipäiviä ei odoteta tehdyiksi. */
  startDate?: string;
  /** Tehtyjen treenien päivät. */
  workoutDates: readonly string[];
  /** Tehtyjen kuntopiirien päivät. */
  circuitDates: readonly string[];
}

export interface CircuitSuggestion {
  /** Kuinka monta treeniä viikon tavoitteesta jää puuttumaan, vaikka loput treenipäivät tehtäisiin. */
  shortfall: number;
  reason: string;
}

/**
 * Ehdottaa piiriä lepopäivälle, jos viikon treenimäärä jää tavoitteesta: tehdyt treenit,
 * tehdyt piirit ja viikon jäljellä olevat treenipäivät eivät yhdessä riitä tavoitteeseen.
 * Väliin jäänyt treeni siirtyy ohjelmassa seuraavalle treenipäivälle, joten vaje syntyy
 * vasta, kun viikon treenipäiviä ei enää ole tarpeeksi jäljellä.
 */
export function suggestCircuit(input: CircuitSuggestInput): CircuitSuggestion | null {
  const { today, weekdays } = input;
  if (weekdays.length === 0) return null;
  // Vain lepopäivänä, jolloin ei ole vielä treenattu eikä tehty piiriä.
  if (weekdays.includes(isoWeekday(today))) return null;
  if (input.workoutDates.includes(today) || input.circuitDates.includes(today)) return null;

  const monday = weekStart(today);
  const sunday = addDays(monday, 6);
  const inWeek = (d: string) => d >= monday && d <= sunday;
  const done = new Set(input.workoutDates.filter(inWeek)).size;
  const circuits = new Set(input.circuitDates.filter(inWeek)).size;
  let expected = 0;
  let remaining = 0;
  const from = input.startDate && input.startDate > monday ? input.startDate : monday;
  for (let d = from; d <= sunday; d = addDays(d, 1)) {
    if (!weekdays.includes(isoWeekday(d))) continue;
    expected++;
    if (d > today) remaining++;
  }

  const shortfall = expected - done - remaining - circuits;
  if (shortfall <= 0) return null;
  return {
    shortfall,
    reason: `Viikon treenitavoitteesta (${expected}) jää puuttumaan ${shortfall}. Lyhyt kuntopiiri paikkaa väliin jäänyttä treeniä.`,
  };
}
