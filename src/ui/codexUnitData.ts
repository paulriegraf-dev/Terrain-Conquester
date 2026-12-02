import { ARMOR_NAMES } from '../data/combat';
import { FACTIONS, FACTION_IDS, buildingIds } from '../data/factions';
import type { BuildingUpgradeDef, FactionId } from '../data/factions';
import { KEYSTONE_OF, KEYSTONE_SHORT, keystoneId } from '../data/keystones';
import { MOVE_PROFILES } from '../data/movement';
import { RULES } from '../data/rules';
import { UNITS } from '../data/units';
import type { UnitId } from '../data/units';
import { BLOCKS } from '../data/verbund';
import { referenceDefense, relativeEffect } from '../sim/systems/hitmath';
import { CLASSES, COUNTER_TEXT, counterLevel, factionEntries, level, shortSource, shown } from './codex';
import { weaponRole } from './weaponRole';

/**
 * Daten der Einheiten-Ansicht der Übersicht (02.12.): alles, was die Seite zeigt, als fertige Texte und Zahlen –
 * berechnet aus den Spieldaten und den Rechenfunktionen der Übersicht (codex.ts). Kein DOM, damit es sich testen lässt.
 * Neue Einheiten, Fabriken und Fraktionen erscheinen von selbst; nur die Fraktionsfarbe steht hier (eine Stelle).
 */

/**
 * Fraktionsfarben der Übersicht (Mock-up 02.12.). Einzige Stelle: Die Ansicht setzt daraus `--cx-fc`, das CSS kennt
 * keine Fraktionen. Der Typ erzwingt einen Eintrag für jede neue Fraktion.
 */
export const CODEX_FACTION_COLOR: Readonly<Record<FactionId, string>> = {
  technoclan: '#5fd0ff',
  myriaden: '#ff9a3c',
  terraformer: '#9bd65a',
};

/** Segmente je Wertebalken. */
export const BAR_SEGMENTS = 12;
/** Höchstens so viele Porträts je Konter-Zeile und Stufe (harte Konter groß, schnelle klein) – mehr passt nicht in die Spalte. */
export const COUNTER_MAX_HARD = 6;
export const COUNTER_MAX_FAST = 8;

export interface UnitGroup {
  name: string;
  units: UnitId[];
}

/** Liste links: je Fabrik eine Gruppe in Bau-Reihenfolge, danach alles ohne eigene Fabrik (Former, Geworfene, Held). */
export function unitGroups(f: FactionId): UnitGroup[] {
  const def = FACTIONS[f];
  const entries = factionEntries(f);
  const groups: UnitGroup[] = buildingIds(def)
    .map((id) => ({ name: def.buildings[id]!.name, units: entries.filter((e) => e.building === id).map((e) => e.unit) }))
    .filter((g) => g.units.length > 0);
  const rest = entries.filter((e) => !e.building).map((e) => e.unit);
  if (rest.length > 0) {
    const formers = new Set(buildingIds(def).map((id) => def.buildings[id]!.former));
    const thrown = new Set(entries.map((e) => UNITS[e.unit].launch?.unit));
    const kinds = rest.map((u) => (formers.has(u) ? 'Jede Fabrik' : def.hero?.unit === u ? 'Held' : thrown.has(u) ? 'Geworfen' : ''));
    groups.push({ name: [...new Set(kinds.filter(Boolean))].join(' · ') || 'Weitere', units: rest });
  }
  return groups;
}

/** Reihenfolge der Einheiten einer Fraktion, wie die Liste sie zeigt (für Pfeile und Pfeiltasten). */
export function unitOrder(f: FactionId): UnitId[] {
  return unitGroups(f).flatMap((g) => g.units);
}

export interface StatBar {
  label: string;
  /** Gefüllte Segmente (0 bis BAR_SEGMENTS). */
  filled: number;
  /** Zahl rechts. */
  text: string;
}

export interface CounterPick {
  unit: UnitId;
  faction: FactionId;
  /** 3 = harter Konter (bis COUNTER_HARD_SECONDS), 2 = schneller Konter (bis COUNTER_FAST_SECONDS). */
  level: 2 | 3;
  tip: string;
}

/** Eine Konter-Zeile: harte Konter vorn, schnelle dahinter; `more…` nennt, was nicht mehr in die Spalte passt. */
export interface CounterList {
  hard: CounterPick[];
  fast: CounterPick[];
  moreHard: string[];
  moreFast: string[];
}

export interface GearItem {
  name: string;
  /** Stufen als römische Zahlen (leer bei einem einzelnen Ausbau). */
  steps: string[];
  tip: string;
}

export interface UnitSheet {
  unit: UnitId;
  faction: FactionId;
  name: string;
  source: string;
  role: string;
  tags: { text: string; tip?: string; armor?: boolean }[];
  bars: StatBar[];
  strong: string[];
  weak: string[];
  protocol?: string;
  beats: CounterList;
  fears: CounterList;
  trick?: { name: string; description: string; cost: number };
  gear: { title: string; items: GearItem[] };
  /** `boughtAt`: in der laufenden Partie gewählt, an diesem Tor. */
  /** `short`: Kurztext für das Feld (fehlt er, steht dort die Regel); Regel und Zügel stehen im Tooltip. */
  keystone?: { icon: string; name: string; short?: string; rule: string; rein: string; boughtAt?: number };
  /** Hinweis, ab wann es Schlusssteine gibt (Zeit-Tor). */
  gateHint: string;
}

const fmt = (x: number): string => (Math.round(x * 10) / 10).toString().replace('.', ',');
const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

/** Feuerkraft eines vollen Verbands: Schüsse × Modelle × Schaden / Takt (ohne Trefferwurf, Panzerung und Upgrades). */
function firepower(unit: UnitId): number {
  const u = shown(UNITS[unit]);
  const w = u.weapon;
  return w ? (w.shots * (u.models ?? 1) * w.damage) / Math.max(0.1, w.cooldown) : 0;
}

let maxima: { hp: number; fire: number; range: number; speed: number; cooldown: number } | undefined;
function statMaxima(): NonNullable<typeof maxima> {
  if (!maxima) {
    const all = Object.values(UNITS);
    maxima = {
      hp: Math.max(...all.map((u) => u.hp)),
      fire: Math.max(...all.map((u) => firepower(u.id))),
      range: Math.max(...all.map((u) => shown(u).weapon?.range ?? 0)),
      speed: Math.max(...all.map((u) => u.speed)),
      cooldown: Math.max(...all.map((u) => shown(u).weapon?.cooldown ?? 0)),
    };
  }
  return maxima;
}

function filled(value: number, max: number): number {
  if (value <= 0 || max <= 0) return 0;
  return Math.max(1, Math.min(BAR_SEGMENTS, Math.round((value / max) * BAR_SEGMENTS)));
}

/** Ausbau der Fabrik: Ketten (I–III) je Art zusammengefasst, wie im Reiter „Ausbau“. */
function gearItems(ups: readonly BuildingUpgradeDef[]): GearItem[] {
  const groups = new Map<string, BuildingUpgradeDef[]>();
  for (const u of ups) groups.set(u.kind, [...(groups.get(u.kind) ?? []), u]);
  return [...groups.values()].map((g) => {
    const parts = g.map((u) => /^(.*?)\s+(I{1,3}|IV)$/.exec(u.name));
    const chain = g.length > 1 || !!parts[0];
    return {
      name: chain && parts[0] ? parts[0][1]! : g[0]!.name,
      steps: chain ? parts.map((m) => m?.[2] ?? '').filter(Boolean) : [],
      tip: g.map((u) => `${u.name}: ${u.description} (${u.cost} Energie)`).join('\n'),
    };
  });
}

function counters(f: FactionId, unit: UnitId): { beats: CounterPick[]; fears: CounterPick[] } {
  const me = UNITS[unit];
  const beats: CounterPick[] = [];
  const fears: CounterPick[] = [];
  for (const g of FACTION_IDS) {
    if (g === f) continue;
    for (const { unit: other } of factionEntries(g)) {
      const them = UNITS[other];
      const label = `${them.name} · ${FACTIONS[g].name}`;
      if (me.weapon && them.hp > 0) {
        const l = counterLevel(me, them);
        if (l >= 2) beats.push({ unit: other, faction: g, level: l as 2 | 3, tip: `${label} – ${COUNTER_TEXT[l]}` });
      }
      if (them.weapon) {
        const l = counterLevel(them, me);
        if (l >= 2) fears.push({ unit: other, faction: g, level: l as 2 | 3, tip: `${label} – ${COUNTER_TEXT[l]}` });
      }
    }
  }
  return { beats, fears };
}

/** Harte Konter und schnelle getrennt, je Stufe gedeckelt. */
function capped(list: CounterPick[]): CounterList {
  const hard = list.filter((x) => x.level === 3);
  const fast = list.filter((x) => x.level === 2);
  const names = (xs: CounterPick[]): string[] => xs.map((x) => UNITS[x.unit].name);
  return { hard: hard.slice(0, COUNTER_MAX_HARD), fast: fast.slice(0, COUNTER_MAX_FAST), moreHard: names(hard.slice(COUNTER_MAX_HARD)), moreFast: names(fast.slice(COUNTER_MAX_FAST)) };
}

/** Alles zu einer Einheit. `bought`: gekaufte Schlusssteine der eigenen Fraktion in der laufenden Partie. */
export function unitSheet(f: FactionId, unit: UnitId, bought: Readonly<Record<string, number>> = {}): UnitSheet {
  const def = FACTIONS[f];
  const u = UNITS[unit];
  const s = shown(u);
  const w = s.weapon;
  const models = u.models ?? 1;
  const max = statMaxima();
  const role = weaponRole(u);

  const strong: string[] = [];
  const weak: string[] = [];
  if (w) {
    for (const a of CLASSES) {
      const ref = referenceDefense(a);
      const l = level(relativeEffect(w, ref.defense, ref.wounds));
      if (l >= 2) strong.push(ARMOR_NAMES[a]);
      else if (l === 0) weak.push(ARMOR_NAMES[a]);
    }
  }

  const fire = firepower(unit);
  const bars: StatBar[] = [
    { label: 'Leben', filled: filled(u.hp, max.hp), text: `${u.hp}${models > 1 ? ` · ${models}×` : ''}` },
    { label: 'Feuerkraft', filled: filled(fire, max.fire), text: fire > 0 ? `${fmt(fire)}/s` : '–' },
    { label: 'Reichweite', filled: filled(w?.range ?? 0, max.range), text: w ? fmt(w.range) : '–' },
    { label: 'Tempo', filled: filled(u.speed, max.speed), text: fmt(u.speed) },
    // Takt: kurze Pause zwischen den Salven = voller Balken (gemessen an der langsamsten Waffe im Spiel).
    { label: 'Takt', filled: w ? filled(Math.max(max.cooldown * 0.1, max.cooldown - w.cooldown), max.cooldown) : 0, text: w ? `${fmt(w.cooldown)} s` : '–' },
  ];

  const entry = factionEntries(f).find((e) => e.unit === unit);
  const own = entry?.building ? def.buildingUpgrades.filter((x) => x.building === entry.building && !x.anyBuilding) : [];
  const wide = def.buildingUpgrades.filter((x) => x.anyBuilding);
  const gearTitle = own.length > 0 ? def.buildings[entry!.building!]!.name : wide.length > 0 ? 'Alle Fabriken' : 'Fabrik';

  const k = KEYSTONE_OF[unit];
  // Spezialisierung der Einheit; Gerufene teilen den Kniff ihrer Linie (er nennt beide, siehe factions.ts).
  const trick = def.upgrades.find((x) => x.trick && x.unit === unit) ?? (k ? def.upgrades.find((x) => x.trick && x.unit === k.line) : undefined);
  const gate = k ? bought[keystoneId(k.line)] : undefined;
  const { beats, fears } = counters(f, unit);

  return {
    unit,
    faction: f,
    name: u.name,
    source: shortSource(f, unit),
    role: u.role,
    tags: [
      { text: ARMOR_NAMES[u.armor], armor: true, tip: `Panzerung: ${ARMOR_NAMES[u.armor]}` },
      { text: role.label, tip: role.hint },
      { text: MOVE_PROFILES[u.move].name, tip: MOVE_PROFILES[u.move].hint },
      ...(models > 1 ? [{ text: `${models} Modelle` }] : []),
    ],
    bars,
    strong,
    weak,
    protocol: u.protocol ? BLOCKS[u.protocol].name : undefined,
    beats: capped(beats),
    fears: capped(fears),
    trick: trick ? { name: trick.name, description: trick.description, cost: trick.cost } : undefined,
    gear: { title: gearTitle, items: gearItems([...own, ...wide]) },
    keystone: k ? { icon: k.icon, name: k.name, short: KEYSTONE_SHORT[unit], rule: k.rule, rein: k.rein, boughtAt: gate } : undefined,
    gateHint: `Schlusssteine: Zeit-Tor ab ${clock(RULES.keystoneGate.first)}`,
  };
}
