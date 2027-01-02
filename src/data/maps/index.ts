import type { MapDef } from '../../sim/map';
import { felsenpass } from './felsenpass';
import { schluchttal } from './schluchttal';
import { felsenpassGross } from './felsenpass-gross';
import { schluchttalGross } from './schluchttal-gross';
import { steilkueste } from './steilkueste';
import { schluchtenland } from './schluchtenland';
import { furt } from './furt';
import { doppelpass } from './doppelpass';

/** Rückraum hinter jedem HQ für die Notfallverlegung (Spalten je Seite, bis zur Verlegung gesperrt). */
export const RESERVE_COLUMNS = 10;

/**
 * Alle spielbaren Karten. Neue Karte: Datei anlegen und hier eintragen.
 * Karten dürfen verschieden groß sein und eigene Regelwerte mitbringen (MapDef.rules),
 * z. B. ein größeres Basisgebiet auf großen Karten. Alle bekommen hier ihren Rückraum.
 */
/** Strategische Orte (mittlere Zeitebene), sofern eine Karte keine eigenen festlegt: oben Sensorstation, unten Verkehrsknoten. */
export const MAPS: readonly MapDef[] = [felsenpass, schluchttal, felsenpassGross, schluchttalGross, steilkueste, schluchtenland, furt, doppelpass].map(
  // 28.10.: Auf den kleinen Karten (68×27) gibt es keine Außenposten mehr – nur die großen behalten sie.
  (m) => ({ ...m, reserve: RESERVE_COLUMNS, noOutposts: m.noOutposts ?? !m.id.endsWith('-gross') }),
);

/**
 * Zur Wahl stehende Karten (Nutzer 02.01.2027 abends): vorerst nur Furt und Doppelpass. Die älteren Karten bleiben im
 * Spiel erhalten (Tutorial auf Felsenpass, Tests, gespeicherte Partien), tauchen aber in keinem Menü und in keiner
 * Zufallswahl mehr auf. Wieder einblenden: die Kennung hier eintragen.
 */
const PLAYABLE_IDS: readonly string[] = ['furt', 'doppelpass'];
export const PLAYABLE_MAPS: readonly MapDef[] = MAPS.filter((m) => PLAYABLE_IDS.includes(m.id));

export function getMap(id: string): MapDef {
  const map = MAPS.find((m) => m.id === id);
  if (!map) throw new Error(`Unbekannte Karte: ${id}`);
  return map;
}
