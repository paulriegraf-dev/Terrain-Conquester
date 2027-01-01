/**
 * Übersicht (Lexikon, Fassung 10.12.): alle Zahlen und Texte für die Canvas-Ansicht – zur Laufzeit aus den Spieldaten
 * berechnet, damit die Übersicht nach jeder Abstimmung stimmt. Aufbau wie in den Prototypen (Artifact „Lexikon“):
 * `sheets` (Einheiten-Karten je Fabrik), `kon` (Konter-Stufen inkl. Verschlammung + Waffenart gegen Panzerung),
 * `tree` (Fabriken, Ketten, Kniffe, Schlusssteine, Held), `ups` (Ausbau je Einheit mit Wirkung), `land` (Gelände,
 * Bewegungsarten, Stationen, Lane-Bonus, Bausteine, Schlusssteine).
 *
 * Die Ansicht (lexikonView.ts) liest die Objekte nur; Typen sind bewusst locker (`Lex*`), die Form steht hier.
 */
import { ARMOR_STEPS, FACTIONS, FACTION_IDS, GEAR_STEPS, NATURE_STEPS, WEAPON_STEPS, buildingIds } from '../../data/factions';
import type { FactionId } from '../../data/factions';
import { KEYSTONES, KEYSTONE_OF, KEYSTONE_SHORT } from '../../data/keystones';
import { MOVE_PROFILES, MOVE_PROFILE_IDS } from '../../data/movement';
import { RULES } from '../../data/rules';
import { STATIONS, STATION_KINDS } from '../../data/stations';
import { TERRAIN_LIST } from '../../data/terrain';
import { UNITS } from '../../data/units';
import type { UnitDef, UnitId } from '../../data/units';
import { BLOCKS } from '../../data/verbund';
import { UNIT_SPRITES } from '../../render/hd2d/sprites';
import { referenceDefense, relativeEffect, woundsPerShot } from '../../sim/systems/hitmath';
import { SYNERGY_GROUNDS, SYNERGY_TEXT } from '../../sim/systems/synergy';
import { counterLevel, shown } from '../codex';
import { unitGroups, unitSheet } from '../codexUnitData';
import { groundName } from '../laneBonus';
import { weaponRole } from '../weaponRole';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

export interface LexData {
  sheets: Record<FactionId, { name: string; groups: { name: string; units: Any[] }[] }>;
  kon: { units: Any[]; M: Record<string, Record<string, number>>; rel: Record<string, number[]> };
  tree: Record<FactionId, Any>;
  ups: Record<string, Any>;
  land: Any;
}

const U = UNITS as Record<string, UnitDef & Any>;

/** Einheiten-Karten je Fraktion und Fabrik (mit Sprite-Angaben für Stand, Laufen, Elite). */
function sheets(bought: Partial<Record<FactionId, Record<string, number>>>): LexData['sheets'] {
  const out = {} as LexData['sheets'];
  for (const f of FACTION_IDS) {
    out[f] = {
      name: FACTIONS[f].name,
      groups: unitGroups(f).map((g) => ({
        name: g.name,
        units: g.units.map((u) => {
          const s: Any = { ...unitSheet(f, u, bought[f] ?? {}) };
          delete s.beats;
          delete s.fears;
          const sp = UNIT_SPRITES[u];
          s.sprite = sp ? { sheet: sp.sheet, cell: sp.cell, idle: sp.frames.idle, walk: sp.frames.walk, attack: sp.frames.attack, flip: !!sp.flip, scale: sp.scale } : null;
          return s;
        }),
      })),
    };
  }
  return out;
}

/** Konter-Stufen 0–3 (Angreifer → Ziel) aller bewaffneten Einheiten, dazu Waffenart gegen Panzerung in Prozent. */
function konter(): LexData['kon'] {
  const units: Any[] = [];
  for (const f of FACTION_IDS) for (const g of unitGroups(f)) for (const id of g.units) {
    const u = U[id]!;
    const r = weaponRole(u);
    units.push({ id, f, name: u.name, armor: u.armor, hero: !!u.hero, hp: u.hp, role: r.label, target: r.target, armed: !!u.weapon });
  }
  const M: Record<string, Record<string, number>> = {};
  for (const a of units) {
    if (!a.armed) continue;
    M[a.id] = {};
    for (const t of units) if (U[t.id]!.hp > 0) M[a.id]![t.id] = counterLevel(U[a.id]!, U[t.id]!);
  }
  const classes = ['infantry', 'light', 'heavy', 'structure'] as const;
  const by: Record<string, UnitDef[]> = {};
  for (const raw of Object.values(U)) {
    if (!raw.weapon) continue;
    (by[weaponRole(raw).label] ??= []).push(shown(raw));
  }
  const rel: Record<string, number[]> = {};
  for (const [r, us] of Object.entries(by)) {
    rel[r] = classes.map((a) => {
      const ref = referenceDefense(a);
      return Math.round((us.reduce((s, u) => s + relativeEffect(u.weapon!, ref.defense, ref.wounds), 0) / us.length) * 100);
    });
  }
  return { units, M, rel };
}

const pilOf = (u: Any): string => (u.kind === 'gear' || u.kind === 'warden' || u.kind === 'nature' ? 'kampf' : 'verh');
const SPECIAL_OF: Record<string, UnitId> = { meadow: 'specialMeadow', forest: 'specialForest', mud: 'specialMud', snow: 'specialSnow', rubble: 'specialRubble' };

/** Fabriken mit Einheiten, Ausbau-Ketten, Kniffen und Schlusssteinen; fabrikweite Ketten; Held. */
function tree(): LexData['tree'] {
  const out = {} as LexData['tree'];
  for (const f of FACTION_IDS) {
    const def: Any = FACTIONS[f];
    const groupChains = (ups: Any[]): Any[] => {
      const m = new Map<string, Any[]>();
      for (const u of ups) m.set(u.kind, [...(m.get(u.kind) ?? []), u]);
      return [...m.values()].map((g) => ({ name: g.length > 1 ? g[0].name.replace(/ I$/, '') : g[0].name, pil: pilOf(g[0]), steps: g.map((x) => ({ name: x.name, cost: x.cost, desc: x.description })) }));
    };
    const facs = buildingIds(def).map((bid: string) => {
      const fb = def.buildings[bid];
      const units: Any[] = fb.tiers.map((u: string, k: number) => ({ unit: u, tag: fb.tiers.length > 1 ? 'Stufe ' + ['I', 'II', 'III'][k] : '' }));
      if (fb.mix) units.push({ unit: fb.mix.unit, tag: 'Beimischung' });
      if (fb.former) {
        units.push({ unit: fb.former, tag: 'formt Boden' });
        const sp = SPECIAL_OF[U[fb.tiers[0]]!.ground ?? ''];
        if (sp) units.push({ unit: sp, tag: 'gerufen' });
      }
      const ids = units.map((x) => x.unit);
      const own = def.buildingUpgrades.filter((u: Any) => u.building === bid && !u.anyBuilding);
      const tricks = def.upgrades.filter((u: Any) => u.trick && ids.includes(u.unit)).map((u: Any) => ({ name: u.name, cost: u.cost, desc: u.description, unit: u.unit }));
      const keys = def.upgrades.filter((u: Any) => u.keystone && ids.includes(u.unit)).map((u: Any) => ({ name: u.name.replace(/^Schlussstein:? ?/, ''), desc: (KEYSTONE_SHORT as Any)[u.unit] ?? u.description, unit: u.unit }));
      const levels = def.levelUpgrades.slice(0, Math.max(0, (fb.levels ?? fb.tiers.length) - 1)).map((l: Any) => l.cost);
      return { id: bid, name: fb.name, units, levels, chains: groupChains(own), tricks, keys };
    });
    out[f] = { facs, wide: groupChains(def.buildingUpgrades.filter((u: Any) => u.anyBuilding)), hero: def.hero ? { unit: def.hero.unit, cost: def.hero.cost, respawn: def.hero.respawnSeconds } : null };
  }
  return out;
}

/** Gelände, Bewegungsarten (mit Vertretern), Stationen, Lane-Bonus, Bausteine, Schlusssteine mit Fraktion. */
function land(): Any {
  const movers: Record<string, string[]> = {};
  for (const m of MOVE_PROFILE_IDS) movers[m] = [];
  const unitFac: Record<string, FactionId> = {};
  for (const f of FACTION_IDS) for (const g of unitGroups(f)) for (const id of g.units) {
    const u = U[id]!;
    unitFac[id] = f;
    if (movers[u.move] && !movers[u.move]!.includes(id)) movers[u.move]!.push(id);
  }
  const blocks = Object.entries(BLOCKS).filter(([p]) => p !== 'node').map(([p, b]: [string, Any]) => ({ id: p, name: b.name, copies: b.copies, elite: b.elite, unit: Object.values(U).find((u) => u.protocol === p)?.id }));
  return {
    terrain: TERRAIN_LIST.map((t: Any) => ({ id: t.id, name: t.name, hint: t.hint, blocksVision: t.blocksVision, tracks: t.leavesTracks, solid: t.solid, color: t.color })),
    moves: MOVE_PROFILE_IDS.map((m) => ({ id: m, name: MOVE_PROFILES[m].name, hint: MOVE_PROFILES[m].hint, speed: MOVE_PROFILES[m].speed, units: movers[m] })),
    stations: STATION_KINDS.map((k) => ({ id: k, ...(STATIONS as Any)[k] })),
    synergy: SYNERGY_GROUNDS.map((g) => ({ ground: g, name: groundName(g), text: SYNERGY_TEXT[g] })),
    laneMin: RULES.synergy.laneMin,
    blocks,
    net: RULES.network,
    keys: KEYSTONES.map((k: Any) => ({ unit: k.unit, line: k.line, lineName: k.lineName, name: k.name, icon: k.icon, rule: k.rule, rein: k.rein, short: (KEYSTONE_SHORT as Any)[k.unit], faction: unitFac[k.unit] })),
  };
}

// ------------------------------------------------------------------ Ausbau je Einheit (Wirkung wie upgradeEffects in world.ts)

function stepLabel(e: Any): string {
  const same = (s: Any): boolean => JSON.stringify(s.effect) === JSON.stringify(e);
  const w: Any = Object.values(WEAPON_STEPS).find(same);
  const a: Any = Object.values(ARMOR_STEPS).find(same);
  if (w) return w.label.split(' – ')[0];
  if (a) return a.label.split(' – ')[0];
  if (e.heal) return 'Heilung +20 %';
  return JSON.stringify(e);
}
function apply(u: Any, fx: Any): Any {
  const w = u.weapon ? { ...u.weapon, damage: u.weapon.damage * (fx.damage ?? 1), strength: u.weapon.strength + (fx.strength ?? 0), ap: u.weapon.ap + (fx.ap ?? 0), skill: Math.max(2, u.weapon.skill - (fx.hit ?? 0)), range: u.weapon.range + (fx.range ?? 0) } : undefined;
  return { ...u, hp: Math.round(u.hp * (fx.hp ?? 1)), toughness: u.toughness + (fx.toughness ?? 0), save: Math.max(2, u.save - (fx.save ?? 0)), weapon: w };
}
function add(a: Any, e: Any): Any {
  const r = { ...a };
  for (const [k, v] of Object.entries(e)) {
    if (['hp', 'damage', 'speed', 'heal'].includes(k)) r[k] = (r[k] ?? 1) * (v as number);
    else r[k] = (r[k] ?? 0) + (v as number);
  }
  return r;
}

function ups(): Record<string, Any> {
  const attackers = Object.values(U).filter((u) => u.weapon).map((u) => shown(u).weapon!);
  const effFire = (u: Any): number => {
    const w = shown(u).weapon;
    if (!w) return 0;
    let t = 0;
    for (const a of ['infantry', 'light', 'heavy'] as const) {
      const r = referenceDefense(a);
      t += (woundsPerShot(w, r.defense) * Math.min(w.damage, r.wounds) * w.shots * (u.models ?? 1)) / Math.max(0.1, w.cooldown);
    }
    return t / 3;
  };
  const taken = (u: Any): number => {
    const d = { armor: u.armor, toughness: u.toughness, save: u.save, evasion: u.evasion ?? 0, big: false, cover: 0 };
    let t = 0;
    for (const w of attackers) t += woundsPerShot(w, d as Any) * w.damage;
    return t / attackers.length;
  };
  const rawFire = (u: Any): number => {
    const w = shown(u).weapon;
    return w ? (w.shots * (u.models ?? 1) * w.damage) / Math.max(0.1, w.cooldown) : 0;
  };
  const stat = (u: Any): Any => ({ hp: u.hp, fire: Math.round(rawFire(u) * 10) / 10, effFire: effFire(u), effHp: u.hp / Math.max(1e-6, taken(u)), range: u.weapon?.range ?? 0 });

  const out: Record<string, Any> = {};
  for (const f of FACTION_IDS) {
    const def: Any = FACTIONS[f];
    for (const g of unitGroups(f)) for (const id of g.units) {
      const u = U[id]!;
      const r: Any = { unit: id, base: stat(u), chain: null, behaviours: [], trick: null, keystone: null, elite: null };
      let kind: string | null = null;
      let name = '';
      const inFac = Object.entries(def.buildings).find(([, fb]: [string, Any]) => fb && (fb.tiers.includes(id) || fb.mix?.unit === id || fb.mix2?.unit === id || fb.former === id));
      if (u.summoned && !u.leash && f === 'terraformer') {
        kind = 'nature';
        name = 'Naturkraft';
      } else if (u.ground && !u.summoned && !u.former && !u.landformer) {
        kind = 'warden';
        name = 'Wächterkraft';
      } else if (inFac && def.buildingUpgrades.some((x: Any) => x.building === inFac[0] && x.kind === 'gear')) {
        kind = 'gear';
        name = 'Ausrüstung';
      }
      if (kind) {
        const steps: Any[] = [];
        let fx: Any = {};
        for (let k = 0; k < 3; k++) {
          let a: Any;
          let b: Any;
          if (kind === 'nature') {
            a = NATURE_STEPS.attack[k];
            b = NATURE_STEPS.armor[k];
          } else {
            const gs: Any = GEAR_STEPS[id];
            a = gs?.attack[k];
            b = gs?.armor[k];
          }
          const parts: string[] = [];
          if (a) {
            fx = add(fx, a);
            parts.push(stepLabel(a));
          }
          if (b) {
            fx = add(fx, b);
            parts.push(stepLabel(b));
          }
          steps.push({ name: name + ' ' + ['I', 'II', 'III'][k], text: parts.join(', '), stat: stat(apply(u, fx)), fx });
        }
        r.chain = { name, steps };
      }
      if (u.protocol && def.network) {
        const bl: Any = (BLOCKS as Any)[u.protocol];
        r.elite = { hp: RULES.network.eliteHp, text: bl ? bl.elite : '', block: bl ? bl.name : '' };
      }
      if (inFac) {
        for (const b of def.buildingUpgrades.filter((x: Any) => x.building === inFac[0] && !['gear', 'warden', 'nature'].includes(x.kind) && !x.anyBuilding)) {
          if (!r.behaviours.some((q: Any) => q.name === b.name.replace(/ I+$/, ''))) r.behaviours.push({ kind: b.kind, name: b.name.replace(/ I+$/, ''), text: b.description });
        }
      }
      if (f === 'terraformer' && (u.ground || u.former)) {
        for (const b of def.buildingUpgrades.filter((x: Any) => x.anyBuilding && ['roots', 'harvest'].includes(x.kind))) {
          if (!r.behaviours.some((q: Any) => q.name === b.name.replace(/ I+$/, '')) && (b.kind === 'harvest' || u.former)) r.behaviours.push({ kind: b.kind, name: b.name.replace(/ I+$/, ''), text: b.description });
        }
      }
      const t = def.upgrades.find((x: Any) => x.trick && x.unit === id);
      if (t) r.trick = { name: t.name, text: t.description, stat: t.effect && Object.keys(t.effect).length ? stat(apply(u, add({}, t.effect))) : null, fx: t.effect };
      const k: Any = (KEYSTONE_OF as Any)[id];
      if (k) r.keystone = { name: k.name, text: (KEYSTONE_SHORT as Any)[id] ?? k.rule, rule: k.rule };
      out[id] = r;
    }
  }
  return out;
}

let cache: Omit<LexData, 'sheets'> | null = null;

/** Alle Daten der Übersicht; `bought` (laufende Partie) fließt nur in die Einheiten-Karten. */
export function lexikonData(bought: Partial<Record<FactionId, Record<string, number>>> = {}): LexData {
  cache ??= { kon: konter(), tree: tree(), ups: ups(), land: land() };
  return { sheets: sheets(bought), ...cache };
}
