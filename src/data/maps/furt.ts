import type { MapDef } from '../../sim/map';

/*
 * Furt (02.01.2027, Idee A aus claude/karten-analyse-und-ideen.md) – schnell und eng oder breit und langsam?
 * Nur die linke Hälfte steht hier, die rechte wird gespiegelt.
 *
 *   Ein Fluss (Schlucht, 6 Kacheln breit) teilt das Tal.
 *   oben, unten: je eine Brücke, 3 Kacheln breit – schnell, aber ein Erdwall (Länge 3) sperrt sie ganz
 *   Mitte:       die Furt, 7 Kacheln breit und gut 12 lang, Matsch – Fußtruppen und vor allem Räder werden langsam,
 *                Schweber gleiten normal; auch die Kartenmitte (früherer Schlussstein) liegt im Matsch
 *   Wald zwischen Brücken und Furt verdeckt, wohin ein Trupp abbiegt.
 *
 * Gelände formen lohnt hier für alle: ein Streifen Wiese durch die Furt macht den eigenen Weg schnell, Matsch am
 * Brückenkopf bremst den Gegner, ein Wall auf der Brücke zwingt ihn in die Furt.
 */
export const furt: MapDef = {
  id: 'furt',
  name: 'Furt',
  description:
    'Ein Fluss teilt das Tal. Oben und unten führt je eine schmale Brücke hinüber – schnell, aber mit einem Erdwall zu sperren. In der Mitte liegt die breite Furt: Matsch, der Fußtruppen und vor allem Räder bremst. Schweber gleiten überall hinüber.',
  waypointsY: { top: 4.5, mid: 13.5, bottom: 22.5 },
  halfRows: [
    '.....................~~~',
    '.....................~~~',
    '.....................~~~',
    '........................',
    '........................',
    '........................',
    '.....................~~~',
    '..............""""...~~~',
    '..............""""...~~~',
    '...................,,~~~',
    '..................,,,,,,',
    '.................,,,,,,,',
    '.HHH.............,,,,,,,',
    '.HHH............,,,,,,,,',
    '.HHH.............,,,,,,,',
    '.................,,,,,,,',
    '..................,,,,,,',
    '...................,,~~~',
    '..............""""...~~~',
    '..............""""...~~~',
    '.....................~~~',
    '........................',
    '........................',
    '........................',
    '.....................~~~',
    '.....................~~~',
    '.....................~~~',
  ],
  /** Zonen (gleiche Größe wie halfRows): B = Basis-Bauzone (befestigt), V = Vorfeld-Bauzone, X = Niemandsland. */
  zoneRows: [
    '.....................XXX',
    '.....................XXX',
    '.....................XXX',
    '...........VVVV......XXX',
    '...........VVVV......XXX',
    '...........VVVV......XXX',
    '....BBBBB............XXX',
    'BBBBBBBBB............XXX',
    'BBBBBBBBB............XXX',
    'BBBB...BBBBB.........XXX',
    '.......BBBBB.........XXX',
    '.......BBBBB.........XXX',
    '...........VVV.......XXX',
    '...........VVV.......XXX',
    '...........VVV.......XXX',
    '.......BBBBB.........XXX',
    '.......BBBBB.........XXX',
    'BBBB...BBBBB.........XXX',
    'BBBBBBBBB............XXX',
    'BBBBBBBBB............XXX',
    '....BBBBB............XXX',
    '...........VVVV......XXX',
    '...........VVVV......XXX',
    '...........VVVV......XXX',
    '.....................XXX',
    '.....................XXX',
    '.....................XXX',
  ],
};
