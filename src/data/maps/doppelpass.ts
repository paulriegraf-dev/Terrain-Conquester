import type { MapDef } from '../../sim/map';

/*
 * Doppelpass (02.01.2027, Idee F aus claude/karten-analyse-und-ideen.md) – jeder hat eine sichere und eine offene Flanke.
 * Drehsymmetrisch: Die rechte Hälfte ist die linke, um 180° gedreht (nicht gespiegelt). Beide Seiten bekommen dasselbe,
 * nur über Kreuz – die Seitenwahl entscheidet nichts.
 *
 *   links oben:  ein Grat mit einem Pass (3 Kacheln breit) und ein Felsriegel darunter – die obere Flanke des linken
 *                Spielers ist eine Festung: hinein geht es nur durch den Pass oder außen herum an der Basis vorbei
 *   links unten: offenes Land, ein Hain als Deckung, Schnee am Rand verrät Spuren
 *   rechts:      dasselbe über Kreuz – der Pass liegt unten, die offene Flanke oben
 *   Mitte:       neutral, zwei kurze Schluchten versetzt an der Kartenmitte
 *
 * Folge: Auf „seiner" Lane steht man sicher und drückt durch den eigenen Pass hinaus auf die offene Flanke des Gegners;
 * auf der anderen kommt der Gegner genauso. Ein Wall im eigenen Pass hält dicht, sperrt aber auch den eigenen Angriff.
 */
const LEFT = [
  '...............##.."""..',
  '...............##.."""..',
  '...............##.......',
  '........................',
  '........................',
  '........................',
  '...............##.......',
  '............#########...',
  '............#########...',
  '...................~~~~.',
  '...................~~~~.',
  '........................',
  '.HHH....................',
  '.HHH....................',
  '.HHH....................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '............."""".......',
  '............."""".......',
  '........................',
  '........................',
  '........................',
  '................********',
  '................********',
];
const ZONES_LEFT = [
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
];

/** Ganze Karte aus der linken Hälfte: rechts steht die linke Hälfte um 180° gedreht. */
const rotate = (half: readonly string[]): string[] => half.map((row, y) => row + [...half[half.length - 1 - y]!].reverse().join(''));

export const doppelpass: MapDef = {
  id: 'doppelpass',
  name: 'Doppelpass',
  description:
    'Drehsymmetrisch: Jeder hat eine Flanke hinter einem engen Pass und eine, die offen liegt – beim Gegner ist es genau umgekehrt. Auf der sicheren Seite drückst du hinaus, auf der offenen kommt er.',
  waypointsY: { top: 4.5, mid: 13.5, bottom: 22.5 },
  rows: rotate(LEFT),
  zones: rotate(ZONES_LEFT),
};
