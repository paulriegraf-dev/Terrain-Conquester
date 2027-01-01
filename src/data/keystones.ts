/**
 * Schlusssteine (neu 01.01.2027): je Einheitenart – bei den Terra-Formern je Linie – eine starke Regel in einem Satz, passiv
 * und dauerhaft. Freigabe über das Zeit-Tor (rules.keystoneGate), Zahlen in rules.keystone.tc / .myr / .tf.
 * Entwurf und Herleitung: docs/ausbau/vorschlag-b*.md, Entscheidungen: docs/ausbau/entscheidungen.md.
 */
import type { UnitId } from './units';
import type { FactionId, UpgradeEffect } from './factions';

export interface KeystoneDef {
  unit: UnitId;
  /** Kette, an der er hängt (Waffen bzw. Heilung) – bei Gerufenen die des Wächters ihrer Linie. */
  line: UnitId;
  name: string;
  /** Regel in einem Satz. */
  rule: string;
  /** Symbol über dem Verband. */
  icon: string;
  /** Terra-Former: der Gerufene der Linie, für den die Regel auch gilt. */
  summon?: UnitId;
  /** Terra-Former: Name der Linie (Wiese, Wald, …). */
  lineName?: string;
  /** Technoclan (26.10. spät): zwei Türen – die alte Waffen-III-Gabelung als Schlussstein, nur eine wählbar. */
  doors?: readonly [KeystoneDoor, KeystoneDoor];
  /** Platzhalter (Vorschlag aus der Übersicht, später zu entscheiden). */
  placeholder?: boolean;
}

export interface KeystoneDoor {
  name: string;
  description: string;
  effect: UpgradeEffect;
}

export const KEYSTONES: readonly KeystoneDef[] = [
  // Terra-Former: je Linie eine Regel für Wächter und Gerufenen, überall gültig.
  { unit: 'wardMeadow', line: 'wardMeadow', summon: 'specialMeadow', lineName: 'Wiese', name: 'Heimkehr', icon: '⌂', rule: 'Verletzte ziehen sich hinter die Front zurück, heilen voll und greifen wieder an.' },
  { unit: 'wardForest', line: 'wardForest', summon: 'specialForest', lineName: 'Wald', name: 'Wurzelgriff', icon: '⚘', rule: 'Wen sie treffen, den halten Wurzeln kurz fest: Er kann weder laufen noch schießen.' },
  { unit: 'wardMud', line: 'wardMud', summon: 'specialMud', lineName: 'Matsch', name: 'Versinken', icon: '≈', rule: 'Voll verschlammte Gegner versinken: Sie verlieren schnell Leben, bis der Schlamm abfällt.' },
  { unit: 'wardSnow', line: 'wardSnow', summon: 'specialSnow', lineName: 'Schnee', name: 'Vereisung', icon: '❄', rule: 'Wen sie treffen, der vereist und nimmt von allen deutlich mehr Schaden.' },
  { unit: 'wardRubble', line: 'wardRubble', summon: 'specialRubble', lineName: 'Geröll', name: 'Erschütterung', icon: '⚒', rule: 'Jeder Treffer erschüttert die Umgebung, auch Wälle und Gebäude.' },
  // Technoclan
  { unit: 'sniper', line: 'sniper', name: 'Schienenschuss', icon: '⟿', rule: 'Jeder Schuss durchschlägt alles in seiner Linie, auch Wälle.' },
  { unit: 'plasma', line: 'plasma', name: 'Schmelzbrand', icon: '♨', rule: 'Wen Plasma trifft, der brennt weiter, und selbst Schwere schmelzen weg.' },
  { unit: 'nanomedic', line: 'nanomedic', name: 'Wiederaufbau', icon: '✚', rule: 'Kasernen schicken Heiler mit, und was neben ihnen fällt, bauen sie einmal wieder auf.' },
  { unit: 'hoverscout', line: 'hoverscout', name: 'Orbitalschlag', icon: '◎', rule: 'Solange ein Scout auf einer Lane lebt, trifft dort regelmäßig ein Orbitalschlag die dichteste Gegnergruppe.' },
  { unit: 'battery', line: 'battery', name: 'Ferngeschütz', icon: '⁂', rule: 'Die Batterie schießt doppelt so weit.' },
  { unit: 'gunner', line: 'gunner', name: 'Energieschild', icon: '◗', rule: 'Beschuss von vorn prallt ab; nur Fläche, Artillerie und Angriffe von hinten wirken.' },
  { unit: 'colossus', line: 'colossus', name: 'Walze', icon: '⛭', rule: 'Fährt durch Infanterie und Wälle; Überrollte verlieren ihr halbes Leben.' },
  // Myriaden
  { unit: 'catapult', line: 'catapult', name: 'Doppelwurf', icon: '⇉', rule: 'Jeder Wurf schleudert zwei Verspotter statt einem.' },
  { unit: 'drone', line: 'drone', name: 'Brechstange', icon: '✸', rule: 'Drohnen, die zusammen angreifen, verschmelzen zum Rammbock und springen mitten in den Gegner oder auf ein Gebäude.' },
  { unit: 'bomber', line: 'bomber', name: 'Ganz oder gar nicht', icon: '✹', rule: 'Lohnt es sich, sprengt er sich mit voller Wucht, sonst gräbt er sich als Mine ein.' },
  { unit: 'hound', line: 'hound', name: 'Todeswut', icon: '⚑', rule: 'Lebt ein Hund auf einer Lane, kämpfen dort alle Myriaden in Todeswut.' },
  { unit: 'myrcannon', line: 'myrcannon', name: 'Luftpost', icon: '⇶', rule: 'Steht eine Kanone an der Front, fliegt regelmäßig ein Drohnen-Paket hinter die gegnerische Linie.' },
  { unit: 'sphere', line: 'sphere', name: 'Teilung', icon: '◐', rule: 'Bei halbem Leben zerfällt sie in zwei kleinere Sphären, die weiterkämpfen.' },
];

/** Schlussstein je Einheit – Gerufene der Terra-Former haben den ihrer Linie. */
export const KEYSTONE_OF: Readonly<Partial<Record<UnitId, KeystoneDef>>> = Object.fromEntries(KEYSTONES.flatMap((k) => [[k.unit, k], ...(k.summon ? [[k.summon, k]] : [])]));

export const keystoneId = (unit: UnitId): string => `${unit}-keystone`;

/**
 * Karten-Optik je Fraktion (28.10. abends): jetzt alle holoblau. Vorgemerkt fürs Fraktionsdesign: Technoclan holoblau,
 * Myriaden bernstein-organisch (#e0a040 / rgba(224,160,64,0.55)), Terra-Former grün-hölzern (#8fc46a / rgba(143,196,106,0.5)).
 */
export const KEYSTONE_CARD_STYLE: Record<FactionId, { accent: string; glow: string }> = {
  technoclan: { accent: '#7fe3ff', glow: 'rgba(110, 230, 255, 0.55)' },
  myriaden: { accent: '#7fe3ff', glow: 'rgba(110, 230, 255, 0.55)' },
  terraformer: { accent: '#7fe3ff', glow: 'rgba(110, 230, 255, 0.55)' },
};
