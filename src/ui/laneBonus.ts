import { TERRAIN_INDEX, TERRAIN_LIST } from '../data/terrain';
import type { TerrainId } from '../data/terrain';
import type { UnitId } from '../data/units';
import { SYNERGY_TEXT, laneStatus } from '../sim/systems/synergy';
import type { PlayerId, Route } from '../sim/types';
import { ROUTES, ROUTE_NAMES } from '../sim/types';
import type { World } from '../sim/world';

/**
 * Lane-Bonus der Terra-Former für die Anzeige (01.01., Ausbau-Umbau Teil A): eine Quelle für die Lanes-Zelle im HUD, das
 * Menü „Boden“ und die Textzeile der klassischen Oberfläche. Zählt alle Kacheln – nur im HUD-Takt aufrufen.
 */
export interface LaneBonusView {
  route: Route;
  /** Gezeigter Boden: der wirkende, sonst der führende – null = kein eigener Boden. */
  ground: TerrainId | null;
  /** leer · wächst bis zur Schwelle · wirkt · läuft nach */
  state: 'empty' | 'grow' | 'on' | 'fade';
  /** Füllung des Balkens 0–1 (im Nachlauf: Restzeit). */
  share: number;
  /** „38/45“, „✓“ oder „12 s“. */
  text: string;
  /** Lane, Boden und ein Satz Wirkung. */
  tip: string;
}

/** Böden mit Lane-Bonus in der Reihenfolge des Menüs, je mit dem Wesen, das Terraformer dafür rufen. */
export const LANE_CREATURES = [
  ['meadow', 'specialMeadow'], ['forest', 'specialForest'], ['mud', 'specialMud'], ['snow', 'specialSnow'], ['rubble', 'specialRubble'],
] as const satisfies readonly (readonly [TerrainId, UnitId])[];

export const groundName = (g: TerrainId): string => TERRAIN_LIST[TERRAIN_INDEX[g]]!.name;

export function laneBonusViews(world: World, p: PlayerId): LaneBonusView[] {
  return laneStatus(world, p).map((s, k) => {
    const route = ROUTES[k]!;
    const ground = s.active ?? s.lead;
    if (!ground) {
      return { route, ground, state: 'empty', share: 0, text: `0/${s.min}`, tip: `${ROUTE_NAMES[route]}: noch kein eigener Boden\nAb ${s.min} Kacheln eines Bodens hilft er hier allen deinen Truppen.` };
    }
    const head = `${ROUTE_NAMES[route]}: ${groundName(ground)}`;
    const effect = SYNERGY_TEXT[ground] ?? '';
    if (!s.active) {
      const n = Math.min(s.count, s.min);
      return { route, ground, state: 'grow', share: n / s.min, text: `${n}/${s.min}`, tip: `${head}, ${n} von ${s.min} Kacheln\nDann: ${effect}` };
    }
    if (s.fade !== null) {
      const left = Math.ceil(s.fade);
      return { route, ground, state: 'fade', share: s.fade / world.rules.laneHysteresis, text: `${left} s`, tip: `${head}, zu wenig Kacheln – wirkt noch ${left} s\n${effect}` };
    }
    return { route, ground, state: 'on', share: 1, text: '✓', tip: `${head}\n${effect}` };
  });
}
