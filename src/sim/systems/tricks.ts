import { sq } from '../math';
/**
 * Upgrade-Pfad v2 (16.11., mit dem Nutzer): Kniffe der Säule „Spezialisierung“, die Fabrik-Verhalten Eliteprogramm und
 * Recycling. Die Schlusssteine des Technoclans stehen in ksTechnoclan.ts.
 *
 * Grundsatz: Kampfwerte sind Zahlen (Ausrüstung), Verhalten ist eine Regel der Fabrik, Spezialisierung ein kleiner
 * sichtbarer Kniff, Schlussstein ein großer Kniff. Die Systeme fragen `hasTrick` bzw. `hasKeystone` an ihrer Stelle;
 * was zeitgesteuert läuft, startet hier in `updateTricks` (einmal je Tick). Regeln je Fraktion: trTechnoclan, trMyriaden, trTerraformer.
 */
import type { FactionDef, TrickId } from '../../data/factions';
import { UNITS } from '../../data/units';
import type { UnitId } from '../../data/units';
import { MOVE_PROFILES } from '../../data/movement';
import type { Entity } from '../entity';
import type { PlayerId, Vec2 } from '../types';
import type { World } from '../world';
import { markRebuild } from './ksTechnoclan';
import { scavenge } from './trMyriaden';
import { shatter, terraDamageTaken, updateTerraTricks } from './trTerraformer';
import { surging, updateTechnoclanTricks } from './trTechnoclan';
import { buildingUpgradeLevel } from './factory';
import type { BuildingId } from '../../data/buildings';

/** Zahlen der Kniffe (bewusst an einer Stelle, wie rules.keystone). */
export const TRICK = {
  calmHand: { still: 3, range: 1 },
  killShot: { below: 0.2 },
  arc: { share: 1 / 3, reach: 2.5 },
  smoke: { seconds: 2, worse: 1 },
  healWave: { every: 8, radius: 4, heal: 24 },
  rescueShield: { below: 0.3, radius: 4, points: 40, seconds: 6, every: 10 },
  spotter: { seconds: 3, elite: 5 },
  lastSignal: { radius: 5, seconds: 15 },
  secondStrike: { delay: 1.5, share: 1 / 3, radius: 1 },
  flare: { radius: 3, seconds: 4 },
  warmup: { perSecond: 0.1, max: 0.4 },
  followUp: { seconds: 3, speed: 1.35 },
  fullCharge: { pause: 3, factor: 2 },
  stomp: { every: 6, radius: 1.8, damage: 18 },
  // Myriaden (Regeln: trMyriaden.ts)
  rest: { calm: 5 },
  overclock: { fireRate: 1.25, max: 1.6, aging: 2, combat: 2 },
  scavenge: { radius: 3, seconds: 15 },
  scent: { seconds: 8 },
  wideCircle: { radius: 5 },
  dash: { reach: 4, speed: 1.8 },
  volley: { spread: 0.3 },
  acid: { seconds: 3, radius: 1 },
  closeGuard: { radius: 3 },
  longThrow: { range: 2, impactRadius: 1.2, impactDamage: 12 },
  bulwark: { seconds: 3 },
  rollShield: { damageTaken: 2 / 3 },
  spareParts: { below: 0.8, every: 5, radius: 2 },
  // Terra-Former (trTerraformer.ts)
  throwBlade: { pierce: 0.5 },
  pack: { count: 3, rate: 1.25 },
  ambush: { idle: 5, hits: 3 },
  resinBark: { beyond: 4, damageTaken: 0.67 },
  bigClump: { every: 3, radius: 2 },
  mudCrust: { quiet: 6, points: 20 },
  iceShards: { damage: 12, radius: 1.5 },
  wideScreen: { radius: 4 },
  graniteCore: { still: 5, damageTaken: 0.8 },
  rockShelter: { behind: 2, damageTaken: 0.85 },
  // Fabrik-Verhalten
  elite: { every: 4 },
  recycle: { every: 30, share: 0.5 },
} as const;

const trickIds = new WeakMap<FactionDef, Map<TrickId, string>>();

/** Hat Spieler p diesen Kniff erforscht? */
export function hasTrick(world: World, p: PlayerId, id: TrickId): boolean {
  const pl = world.players[p];
  let map = trickIds.get(pl.faction);
  if (!map) {
    map = new Map();
    for (const u of pl.faction.upgrades) if (u.trick) map.set(u.trick, u.id);
    trickIds.set(pl.faction, map);
  }
  const up = map.get(id);
  return !!up && pl.research.includes(up);
}

const other = (p: PlayerId): PlayerId => (p === 0 ? 1 : 0);
const d2 = (a: Vec2, b: Vec2): number => sq(a.x - b.x) + sq(a.y - b.y);

/** Stillstand mitzählen (für Ruhige Hand und Granitkern). */
function track(world: World, e: Entity): NonNullable<Entity['trk']> {
  const t = (e.trk ??= { still: world.tick, lastPos: { x: e.pos.x, y: e.pos.y } });
  if (d2(e.pos, t.lastPos) > 0.0004) t.still = world.tick;
  t.lastPos = { x: e.pos.x, y: e.pos.y };
  return t;
}

/** Seit so vielen Sekunden steht e still (0, wenn noch nicht verfolgt). */
export function stillSeconds(world: World, e: Entity): number {
  return e.trk ? (world.tick - e.trk.still) / world.tps : 0;
}

/** Wer den Stillstand braucht: nur Einheiten mit dem passenden Kniff. */
function needsTracking(world: World, e: Entity): boolean {
  switch (e.defId) {
    case 'sniper': return hasTrick(world, e.owner, 'calmHand');
    case 'wardRubble': return hasTrick(world, e.owner, 'graniteCore');
    default: return false;
  }
}

export function updateTricks(world: World): void {
  for (const e of world.entities) if (e.alive && e.kind === 'unit' && needsTracking(world, e)) track(world, e);
  updateTerraTricks(world);
  updateTechnoclanTricks(world);
}

// ------------------------------------------------------------------ Spezialisierung

/** Im Nebel sichtbar machen (für Betrachter p bis Tick `until`). */
export function reveal(o: Entity, p: PlayerId, until: number): void {
  const r = (o.revealed ??= [0, 0]);
  r[p] = Math.max(r[p], until);
}

/** Ist e für p gerade aufgedeckt (Witterung)? */
export function revealedTo(world: World, e: Entity, p: PlayerId): boolean {
  return !!e.revealed && world.tick < e.revealed[p];
}

/** Treffer-Kniffe des Schützen (aus combat.ts nach jeder Salve). */
export function onTrickShot(world: World, e: Entity, t: Entity): void {
  if (t.kind !== 'unit') return;
  if (e.defId === 'hoverscout' && hasTrick(world, e.owner, 'spotter')) {
    const until = world.tick + TRICK.spotter.seconds * world.tps;
    t.mark = { owner: e.owner, until: Math.max(until, t.mark && t.mark.owner === e.owner ? t.mark.until : 0) };
  }
  // Elite-Scout (01.01.2027): deckt sein Ziel auch im Nebel auf, damit Elite und Zielfunk sich ergänzen.
  if (e.defId === 'hoverscout' && e.elite) reveal(t, e.owner, world.tick + TRICK.spotter.elite * world.tps);
}

/** Warmlaufen (Technogunner): Feuerrate-Faktor für einen Schuss auf t. */
export function warmupRate(world: World, e: Entity, t: Entity): number {
  if (e.defId !== 'gunner' || !hasTrick(world, e.owner, 'warmup')) return 1;
  const k = (e.trk ??= { still: world.tick, lastPos: { x: e.pos.x, y: e.pos.y } });
  if (k.heatTarget !== t.id) {
    k.heatTarget = t.id;
    k.heatSince = world.tick;
    return 1;
  }
  const secs = (world.tick - (k.heatSince ?? world.tick)) / world.tps;
  return 1 + Math.min(TRICK.warmup.max, TRICK.warmup.perSecond * secs);
}

/** Erlittener Schaden: Rollschild, Schutz-Kniffe der Terra-Former. Faktor auf den Schaden je Wunde; `from` = Schütze. */
export function trickDamageTaken(world: World, t: Entity, from?: Entity): number {
  if (t.kind !== 'unit') return 1;
  switch (t.defId) {
    case 'sphere':
      return hasTrick(world, t.owner, 'rollShield') && d2(t.pos, t.prev) > 1e-6 ? TRICK.rollShield.damageTaken : 1;
    default:
      return terraDamageTaken(world, t, from);
  }
}

/** Tempo-Kniff Nachsetzen (Technogunner). Anlauf des Sprengetopps: dashFactor (ohne Tempo-Deckel). */
export function trickSpeed(world: World, e: Entity): number {
  return surging(world, e) ? TRICK.followUp.speed : 1;
}

// ------------------------------------------------------------------ Fabrik-Verhalten

/**
 * Eliteprogramm: Ist der gerade gebaute Verband dieser Fabrik ein Elite-Verband? (jeder 4. Linien-Verband)
 * 18.11.: Die Beimischung (Nano-Heiler der Kaserne ab Stufe III) zählt nicht mit und wird nie Elite – vorher lagen beide auf
 * demselben Takt, und an der Kaserne III wurde immer der Nano-Heiler zur Elite. `isMix`: der Verband ist die Beimischung.
 */
export function eliteBirth(world: World, building: Entity, isMix = false): boolean {
  const pr = building.producer;
  if (!pr || isMix) return false;
  const n = pr.lineBirths ?? 0;
  pr.lineBirths = n + 1;
  if (buildingUpgradeLevel(world, building.owner, building.defId as BuildingId, 'elite') <= 0) return false;
  return n % TRICK.elite.every === TRICK.elite.every - 1;
}

/**
 * Bei jedem Tod eines Verbands (aus world.destroy, mit Täter): Ausschlachten (Kniff Drohnen), Recycling
 * (Werkstatt-Verband → Drohnen) und Wiederaufbau (Schlussstein Nano-Heiler).
 */
export function onTrickDeath(world: World, e: Entity): void {
  const def = UNITS[e.defId as UnitId];
  if (!def) return;
  scavenge(world, e);
  // Recycling
  if (e.fromBuilding !== undefined && world.players[e.owner].faction.id === 'myriaden') {
    const b = world.get(e.fromBuilding);
    if (b && b.alive && b.defId === 'workshop' && buildingUpgradeLevel(world, e.owner, 'workshop', 'recycle') > 0) {
      const k = (b.trk ??= { still: 0, lastPos: { x: b.pos.x, y: b.pos.y } });
      if (world.tick >= (k.nextRecycle ?? 0) && e.mover) {
        k.nextRecycle = world.tick + TRICK.recycle.every * world.tps;
        const prof = MOVE_PROFILES[UNITS.drone.move];
        if (world.grid.isPassable(Math.floor(e.pos.x), Math.floor(e.pos.y), prof)) {
          const d = world.addUnit(e.owner, UNITS.drone, { x: e.pos.x, y: e.pos.y }, e.mover.route);
          d.fromBuilding = b.id;
          d.hp = Math.min(d.hp, d.maxHp * TRICK.recycle.share);
          world.emit({ type: 'link', owner: e.owner, from: { x: b.pos.x, y: b.pos.y }, to: { x: e.pos.x, y: e.pos.y } });
        }
      }
    }
  }
  shatter(world, e); // Eissplitter (Kniff Frostwächter)
  markRebuild(world, e);
}

/** Für Tests und Anzeige: ist p gerade Gegner von e? */
export const enemyOf = other;
