import type { TerrainId } from './terrain';

/**
 * Bewegungsprofile – die „Eigenheiten“ der Truppenarten im Gelände.
 *
 * Jede Einheit hat ein Profil. Es legt pro Bodenart fest, wie schnell sie dort
 * vorankommt (1 = normal, 0 = unpassierbar). Die Wegfindung rechnet pro Profil
 * eigene Wege: Deshalb nehmen nicht alle Einheiten denselben kürzesten Weg.
 *
 * Fraktionen können später eigene Profile mitbringen, z. B. Schweber, die über
 * Schluchten gleiten (siehe `hover`: Hover Scout, Frostbringer, Lawinenrufer, seit 25.10. abends auch der Steppenjäger).
 */

/** `roller`: Ketten mit dem Schlussstein „Walze“ – nur im Spielzustand, keine Einheit startet damit (nicht in MOVE_PROFILE_IDS). */
export type MoveProfileId = 'foot' | 'wheels' | 'tracks' | 'hover' | 'roller';

export interface MoveProfile {
  id: MoveProfileId;
  name: string;
  hint: string;
  /** Tempo-Faktor je Bodenart (0 = unpassierbar). */
  speed: Readonly<Record<TerrainId, number>>;
}

export const MOVE_PROFILES: Readonly<Record<MoveProfileId, MoveProfile>> = {
  foot: {
    id: 'foot',
    name: 'zu Fuß',
    hint: 'Nutzt Deckung: kommt fast ungebremst durch den Wald.',
    speed: { meadow: 1, forest: 0.95, mud: 0.7, snow: 0.8, mountain: 0, gorge: 0, wall: 0, rubble: 0.7, waste: 1 },
  },
  wheels: {
    id: 'wheels',
    name: 'Räder',
    hint: 'Schnell auf Wiese, meidet Matsch und Wald – nimmt lieber Umwege.',
    speed: { meadow: 1, forest: 0.5, mud: 0.4, snow: 0.7, mountain: 0, gorge: 0, wall: 0, rubble: 0.4, waste: 1 },
  },
  tracks: {
    id: 'tracks',
    name: 'Ketten',
    hint: 'Walzt durch Matsch, im Wald schwerfällig.',
    speed: { meadow: 1, forest: 0.6, mud: 0.85, snow: 0.75, mountain: 0, gorge: 0, wall: 0, rubble: 0.9, waste: 1 },
  },
  hover: {
    id: 'hover',
    name: 'Schweber',
    hint: 'Gleitet über Schluchten; Matsch und Schnee bremsen nicht, im Wald langsamer.',
    speed: { meadow: 1, forest: 0.7, mud: 1, snow: 1, mountain: 0, gorge: 0.8, wall: 0.8, rubble: 0.9, waste: 1 },
  },
  roller: {
    id: 'roller',
    name: 'Walze',
    hint: 'Wie Ketten, fährt aber geradeaus durch Erdwälle.',
    speed: { meadow: 1, forest: 0.6, mud: 0.85, snow: 0.75, mountain: 0, gorge: 0, wall: 0.9, rubble: 0.9, waste: 1 },
  },
};

export const MOVE_PROFILE_IDS: readonly MoveProfileId[] = ['foot', 'wheels', 'tracks', 'hover'];

/**
 * Wegkosten je Einheitenklasse (Nachtrag G.3a, 26.10. spät) – getrennt vom Tempo: Einheiten nehmen den billigsten Weg
 * zwischen ihren Routenpunkten. Fußtruppen / Boden (Räder, Ketten) / Schweber. Erdwall und Schlucht sind für Boden
 * unpassierbar (Tempo 0), für Schweber 1,0. Schraube: diese Tabelle.
 */
export type PathClass = 'foot' | 'ground' | 'hover';
export const PATH_CLASS: Readonly<Record<MoveProfileId, PathClass>> = { foot: 'foot', wheels: 'ground', tracks: 'ground', hover: 'hover', roller: 'ground' };
export const PATH_COST: Record<PathClass, Record<TerrainId, number>> = {
  foot: { meadow: 1, forest: 1, snow: 1, rubble: 1.4, mud: 1.7, waste: 1, mountain: 1, gorge: 1, wall: 1 },
  ground: { meadow: 1, forest: 1, snow: 1, rubble: 1, mud: 1.7, waste: 1, mountain: 1, gorge: 1, wall: 1 },
  hover: { meadow: 1, forest: 1, snow: 1, rubble: 1, mud: 1, waste: 1, mountain: 1, gorge: 1, wall: 1 },
};
