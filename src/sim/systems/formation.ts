import { rallyOf } from './rally';
import { MOVE_PROFILES } from '../../data/movement';
import { TERRAIN_INDEX } from '../../data/terrain';
import { UNITS } from '../../data/units';
import type { UnitId } from '../../data/units';
import type { MoveProfile } from '../../data/movement';
import type { Entity } from '../entity';
import { laneKey, waypointKey } from '../keys';
import { rectCenter } from '../math';
import type { PlayerId, Route, Vec2 } from '../types';
import { PLAYERS, ROUTES } from '../types';
import type { Stance, World } from '../world';
import { controllerAt } from './influence';
import { secureAnchor } from './sites';

/**
 * Formationen – sie folgen der Haltung, es gibt nichts einzeln zu steuern:
 * - Halten: eine Linie entlang der eigenen Grenze, quer zur Marschrichtung der Route.
 *   Nahkämpfer stehen vorn, Fernkämpfer um ihre Reichweite versetzt dahinter – so können
 *   alle gleichzeitig schießen, und Reichweite zahlt sich aus.
 * - Verteidigen: dieselbe Linie, aber vor dem HQ in Richtung der Route (alle drei Routen
 *   zusammen ergeben einen Ring ums HQ).
 * - Sichern: dieselbe Linie, leicht gewölbt, knapp vor der Station der Lane.
 * Aufstellung (02.01.): Schwere zuerst in die vorderste Reihe, dahinter Leichte und Infanterie, Heiler und Hund hinter der
 * ersten Reihe, Fernkämpfer nach Reichweite, Artillerie ganz hinten. Jede Reihe ist nur so breit wie der freie Platz –
 * in einem Engpass werden die Reihen schmaler und tiefer, niemand teilt sich einen Platz. In der Reihe nimmt jeder den
 * Platz, der seiner jetzigen Lage am nächsten ist: Fällt einer aus, läuft nicht die ganze Linie durcheinander.
 * - Front: Kolonne entlang des Weges (Speerspitze); nahe der gegnerischen Basis schwärmen
 *   die Truppen aus (siehe updateDeployment) – dauerhaft, damit nichts hin und her springt.
 *
 * Fair für beide Seiten: Plätze werden pro Seite nach Einheiten-ID vergeben (gleiche
 * Reihenfolge auf beiden Seiten), und „seitlich“ ist für beide Seiten gespiegelt gleich.
 */

/** Platz einer Einheit in ihrer Formation. */
export interface Slot {
  /** Ziel, auf dem die Einheit stehen soll. */
  target: Vec2;
  /** Grenz- bzw. Sammelpunkt der Route (dort hin führt der Weg). */
  anchor: Vec2;
}

interface Anchor {
  pos: Vec2;
  /** Marschrichtung an diesem Punkt (normiert). */
  dir: Vec2;
}

/** Plätze aller haltenden und verteidigenden Einheiten für diesen Tick. */
export function assignSlots(world: World, order: (e: Entity) => Stance): Map<number, Slot> {
  const slots = new Map<number, Slot>();
  const rules = world.rules.formation;
  for (const p of PLAYERS) {
    for (const r of ROUTES) {
      const groups: Record<'hold' | 'defend' | 'secure', [Entity[], Entity[]]> = { hold: [[], []], defend: [[], []], secure: [[], []] };
      const rallies = new Map<string, { at: Vec2; rows: [Entity[], Entity[]] }>();
      const site = secureAnchor(world, r);
      for (const e of world.entities) {
        if (!e.alive || e.kind !== 'unit' || e.owner !== p || !e.mover || e.mover.route !== r || e.mine) continue;
        let o = order(e);
        if (o === 'push') continue;
        if (o === 'secure' && !site) o = 'hold'; // keine Station auf dieser Lane: wie Halten
        // Waffenlose Unterstützer (Heiler, Hund) stehen hinter der ersten Reihe, nicht im Feuer.
        const row = (e.weapon?.def.range ?? 0) >= rules.backRowRange || (!e.weapon && !!e.support) ? 1 : 0;
        // Stellung (Nachtrag G.3d): haltende Verbände einer Fabrik mit Stellung sammeln sich dort.
        const rally = o === 'hold' ? rallyOf(world, e) : null;
        if (rally) {
          const key = `${rally.x},${rally.y}`;
          const g = rallies.get(key) ?? { at: rally, rows: [[], []] as [Entity[], Entity[]] };
          g.rows[row].push(e);
          rallies.set(key, g);
          continue;
        }
        groups[o][row].push(e);
      }
      for (const stance of ['hold', 'defend'] as const) {
        const [front, back] = groups[stance];
        if (front.length === 0 && back.length === 0) continue;
        const anchor = stance === 'hold' ? holdAnchor(world, p, r) : defendAnchor(world, p, r);
        if (!anchor) continue;
        // Fernkämpfer stehen nur hinter einer vorderen Reihe zurück – allein rücken sie selbst
        // an die Grenze (sonst würde niemand die Grenze vorschieben).
        placeLine(world, p, stance, anchor, front, back, slots, 0);
      }
      for (const g of [...rallies.values()].sort((a, b) => a.at.x - b.at.x || a.at.y - b.at.y)) {
        const anchor: Anchor = { pos: { x: g.at.x, y: g.at.y }, dir: { x: p === 0 ? 1 : -1, y: 0 } };
        placeLine(world, p, 'hold', anchor, g.rows[0], g.rows[1], slots, 0);
      }
      if (site) {
        const [front, back] = groups.secure;
        const fx = p === 0 ? 1 : -1;
        placeLine(world, p, 'secure', { pos: { x: site.pos.x + fx * SECURE_AHEAD, y: site.pos.y }, dir: { x: fx, y: 0 } }, front, back, slots, SECURE_CURVE, site.pos);
      }
    }
  }
  return slots;
}

/** Sichern: so weit (Kacheln) vor der Station steht die vorderste Reihe; so stark biegen sich die Flügel zurück (Kacheln je Kachel²). */
const SECURE_AHEAD = 2.2;
const SECURE_CURVE = 0.07;
/** Luft zwischen zwei Nachbarn über ihren Mindestabstand (squadSpace) hinaus, damit niemand den anderen schiebt. */
const AIR = 0.15;
/** So viel Abstand hält die Linie zu Felsen, Schluchten und Wällen an ihren Enden. */
const EDGE = 0.45;

type LineStance = 'hold' | 'defend' | 'secure';

/** Platz, den ein Verband in der Linie braucht. */
function widthOf(world: World, e: Entity): number {
  const space = world.rules.formation.squadSpace;
  const armor = UNITS[e.defId as UnitId]?.armor;
  const own = e.defId === 'drone' ? space.swarm : armor === 'heavy' ? space.heavy : armor === 'light' ? space.light : space.infantry;
  return Math.max(own, 2 * e.radius) + AIR;
}

/** Rang in der Linie: Schwere ganz vorn, dann Leichte, dann Infanterie; hinten Unterstützer, dann nach Reichweite. */
function rankOf(e: Entity): number {
  const range = e.weapon?.def.range ?? 0;
  if (!e.weapon) return 0;
  const armor = UNITS[e.defId as UnitId]?.armor;
  return range + (armor === 'heavy' ? 0 : armor === 'light' ? 10 : 20);
}

/** Alle Plätze einer Gruppe: vordere Reihen (kurze Reichweite), dahinter Unterstützer und Fernkämpfer. */
function placeLine(world: World, p: PlayerId, stance: LineStance, anchor: Anchor, front: Entity[], back: Entity[], out: Map<number, Slot>, curve: number, via?: Vec2): void {
  const rules = world.rules.formation;
  // Seitlich = quer zur Marschrichtung; für Spieler 1 gespiegelt, damit beide Seiten gleich stehen.
  const side = p === 0 ? { x: -anchor.dir.y, y: anchor.dir.x } : { x: anchor.dir.y, y: -anchor.dir.x };
  const rear = { x: -anchor.dir.x, y: -anchor.dir.y };
  const maxHalf = (rules.spacing * rules.slotsPerRow) / 2;
  let depth = 0;
  const fill = (units: Entity[], stagger: boolean): void => {
    let k = 0;
    while (k < units.length) {
      const byRange = (e: Entity): number => (!stagger ? 0 : !e.weapon ? rules.rowDepth : Math.min(rules.maxDepth, Math.max(0, e.weapon.def.range - rules.rangeOffset)));
      const at = Math.max(depth, byRange(units[k]!));
      const [lo, hi] = freeSpan(world, p, stance, anchor.pos, rear, side, at, maxHalf);
      const row: Entity[] = [];
      let used = 0;
      let deep = 0;
      while (k < units.length) {
        const e = units[k]!;
        const w = widthOf(world, e);
        if (row.length > 0 && used + w > hi - lo) break;
        if (row.length > 0 && stagger && byRange(e) > at + rules.rowDepth * 0.5) break; // deutlich größere Reichweite: eigene Reihe
        row.push(e);
        used += w;
        deep = Math.max(deep, w);
        k++;
      }
      // In der Reihe: jeder auf den Platz, der seiner jetzigen Lage entspricht (keine Kreuzungen).
      const lat = (e: Entity): number => (e.prev.x - anchor.pos.x) * side.x + (e.prev.y - anchor.pos.y) * side.y;
      row.sort((a, b) => lat(a) - lat(b) || a.id - b.id);
      let x = Math.max(lo, Math.min(hi - used, -used / 2));
      for (const e of row) {
        const w = widthOf(world, e);
        const l = x + w / 2;
        x += w;
        const profile = MOVE_PROFILES[e.mover!.profile];
        const target = validTarget(world, p, stance, anchor.pos, rear, side, at + curve * l * l, l, profile);
        out.set(e.id, { target: (stance === 'secure' ? null : ownGroundNear(world, p, e, target, profile)) ?? target, anchor: via ?? anchor.pos });
      }
      depth = at + Math.max(rules.rowDepth, deep * 0.9);
    }
  };
  front.sort((a, b) => rankOf(a) - rankOf(b) || a.id - b.id);
  back.sort((a, b) => (a.weapon?.def.range ?? 0) - (b.weapon?.def.range ?? 0) || a.id - b.id);
  fill(front, false);
  fill(back, front.length > 0);
}

/** Freie Breite einer Reihe um den Ankerpunkt (seitlich von … bis …): bis zum ersten Hindernis, mit etwas Abstand. */
function freeSpan(world: World, p: PlayerId, stance: LineStance, anchor: Vec2, rear: Vec2, side: Vec2, depth: number, maxHalf: number): [number, number] {
  const grid = world.grid;
  const ok = (lat: number): boolean => {
    const x = anchor.x + rear.x * depth + side.x * lat;
    const y = anchor.y + rear.y * depth + side.y * lat;
    const cx = cellX(world, p, x);
    const cy = Math.floor(y);
    if (!grid.inBounds(cx, cy) || !grid.isPassable(cx, cy, MOVE_PROFILES.foot)) return false;
    return stance !== 'hold' || controllerAt(world, grid.index(cx, cy)) === p;
  };
  if (!ok(0)) return [-maxHalf, maxHalf]; // Mitte selbst versperrt: validTarget sucht je Platz
  const reach = (s: 1 | -1): number => {
    let l = 0;
    while (l < maxHalf && ok(s * (l + 0.25 + EDGE))) l += 0.25;
    return l;
  };
  return [-reach(-1), reach(1)];
}

/**
 * Terra-Former: Liegt eigener Boden der eigenen Linie nah am Formationsplatz (rules.terraform.seekGround
 * Kacheln), stellt sich der Verband dorthin (der Bonus wirkt auf jedem Boden dieser Art; beim Halten bleibt der Verband
 * im eigenen oder umkämpften Gebiet). Gespiegelt fair:
 * bei gleichem Abstand gewinnt die Kachel weiter vorn, dann die obere.
 */
function ownGroundNear(world: World, p: PlayerId, e: Entity, target: Vec2, profile: MoveProfile): Vec2 | null {
  const R = world.rules.terraform.seekGround;
  const def = UNITS[e.defId as UnitId];
  if (R <= 0 || !def.ground || !def.groundBonus || def.former) return null;
  const ground = TERRAIN_INDEX[def.ground];
  const grid = world.grid;
  const tx = cellX(world, p, target.x);
  const ty = Math.floor(target.y);
  let best: Vec2 | null = null;
  let bestScore = Infinity;
  for (let cy = ty - R; cy <= ty + R; cy++) {
    for (let k = -R; k <= R; k++) {
      const cx = tx + (p === 0 ? k : -k);
      if (!grid.inBounds(cx, cy)) continue;
      const i = grid.index(cx, cy);
      if (grid.terrain[i] !== ground || !grid.isPassable(cx, cy, profile)) continue;
      if (world.contested[i] !== 1 && controllerAt(world, i) !== p) continue;
      const x = cx + 0.5;
      const y = cy + 0.5;
      const d = (x - target.x) * (x - target.x) + (y - target.y) * (y - target.y);
      if (d > R * R) continue;
      // vorn = Richtung Gegner (k > 0 für beide Seiten)
      const score = d * 100 - k * 0.1 + (cy - ty) * 0.001;
      if (score < bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
  }
  return best;
}

/** Zielpunkt prüfen: begehbar und (beim Halten) im eigenen Gebiet; sonst näher zur Mitte rücken. */
export function validTarget(
  world: World,
  p: PlayerId,
  stance: LineStance,
  anchor: Vec2,
  back: Vec2,
  side: Vec2,
  depth: number,
  lateral: number,
  profile: MoveProfile,
): Vec2 {
  const grid = world.grid;
  // Schrittweise zur Mitte, immer mit Ende (bei genau ±0,25 pendelte es sonst ewig hin und her).
  for (let off = Math.abs(lateral); ; off = Math.max(0, off - 0.5)) {
    const lat = Math.sign(lateral) * off;
    for (let d = depth; d >= 0; d -= 0.5) {
      const x = anchor.x + back.x * d + side.x * lat;
      const y = anchor.y + back.y * d + side.y * lat;
      const cx = cellX(world, p, x);
      const cy = Math.floor(y);
      if (!grid.inBounds(cx, cy) || !grid.isPassable(cx, cy, profile)) continue;
      if (stance === 'hold' && controllerAt(world, grid.index(cx, cy)) !== p) continue;
      return { x, y };
    }
    if (off === 0) break;
  }
  return { x: anchor.x, y: anchor.y };
}

/** So viele Kacheln Niemandsland darf die Strecke zum Grenzpunkt überbrücken. */
const BORDER_GAP = 9;

/**
 * Grenzpunkt einer Route: Vom HQ aus dem Weg zum Routen-Wegpunkt folgen, bis die nächste
 * Kachel nicht mehr zum eigenen Gebiet gehört.
 */
export function holdAnchor(world: World, p: PlayerId, r: Route): Anchor | null {
  const field = world.fields.get(world.rules.laneGuide.enabled ? laneKey(r) : waypointKey(r), MOVE_PROFILES.foot);
  const start = startCell(world, p, r);
  if (start < 0) return null;
  const w = world.grid.width;
  const path: number[] = [start];
  let owned = 0;
  let cell = start;
  for (let step = 0; step < 400; step++) {
    const next = field.next(cell % w, Math.floor(cell / w), p === 1);
    if (next < 0) break;
    const c = controllerAt(world, next);
    // Lücke aus Niemandsland zwischen Basis und vorgeschobenen Truppen (02.01.): bis BORDER_GAP Kacheln überbrücken. Vorher fiel
    // der Grenzpunkt dann auf die Basis zurück, und die ganze Linie lief heim und gleich wieder vor.
    if (c === p) {
      owned = path.length;
    } else if (c !== null || path.length - owned >= BORDER_GAP) break;
    cell = next;
    path.push(cell);
  }
  path.length = owned + 1;
  const at = path[path.length - 1]!;
  const from = path[Math.max(0, path.length - 4)]!;
  const pos = { x: (at % w) + 0.5, y: Math.floor(at / w) + 0.5 };
  let dir = normalized((at % w) - (from % w), Math.floor(at / w) - Math.floor(from / w));
  if (dir.x === 0 && dir.y === 0) {
    const wp = world.map.waypoints[r];
    dir = normalized(wp.x - pos.x, wp.y - pos.y);
  }
  return { pos, dir };
}

/** Sammelpunkt beim Verteidigen: vor dem HQ in Richtung der Route (60 % des Basisradius). */
export function defendAnchor(world: World, p: PlayerId, r: Route): Anchor | null {
  const hq = rectCenter(world.map.hq[p]);
  const wp = world.map.waypoints[r];
  const rally = world.rules.influence.hqRadius * 0.6;
  const spread = world.rules.laneGuide.enabled ? world.rules.laneGuide.defendSpread : 0;
  // Spurführung (7.11.): Sammelpunkt je Lane seitlich versetzt (oben/mitte/unten), nicht alle mittig vor dem HQ.
  const lateral = Math.sign(wp.y - hq.y) * Math.min(spread, Math.abs(wp.y - hq.y));
  const fx = p === 0 ? 1 : -1;
  for (let d = rally; d >= 2; d -= 0.5) {
    const k = d / rally;
    const x = spread > 0 ? hq.x + fx * d : hq.x + normalized(wp.x - hq.x, wp.y - hq.y).x * d;
    const y = spread > 0 ? hq.y + lateral * k : hq.y + normalized(wp.x - hq.x, wp.y - hq.y).y * d;
    if (world.grid.isPassable(cellX(world, p, x), Math.floor(y), MOVE_PROFILES.foot)) {
      return { pos: { x, y }, dir: spread > 0 ? { x: fx, y: 0 } : normalized(wp.x - hq.x, wp.y - hq.y) };
    }
  }
  return null;
}

/** Erste begehbare Kachel neben dem HQ in Richtung des Routen-Wegpunkts. */
function startCell(world: World, p: PlayerId, r: Route): number {
  const rect = world.map.hq[p];
  const wp = world.map.waypoints[r];
  let best = -1;
  let bestScore = Infinity;
  for (let y = rect.y - 1; y <= rect.y + rect.h; y++) {
    for (let x = rect.x - 1; x <= rect.x + rect.w; x++) {
      const inside = x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
      if (inside || !world.grid.inBounds(x, y) || !world.grid.isPassable(x, y, MOVE_PROFILES.foot)) continue;
      const dx = x + 0.5 - wp.x;
      const dy = y + 0.5 - wp.y;
      const score = dx * dx + dy * dy;
      if (score < bestScore) {
        bestScore = score;
        best = world.grid.index(x, y);
      }
    }
  }
  return best;
}

/**
 * Front: Wer in die Nähe der gegnerischen Basis kommt (gegnerische Gebäude im Umkreis zählen
 * zusammen mindestens 2, das HQ zählt doppelt), schwärmt aus – und bleibt ausgeschwärmt.
 */
export function updateDeployment(world: World, e: Entity): void {
  const m = e.mover!;
  if (m.deployed) return;
  const r = world.rules.formation.deployRadius;
  const r2 = r * r;
  let weight = 0;
  for (const o of world.entities) {
    if (!o.alive || o.owner === e.owner || (o.kind !== 'building' && o.kind !== 'hq')) continue;
    const dx = o.pos.x - e.pos.x;
    const dy = o.pos.y - e.pos.y;
    if (dx * dx + dy * dy > r2) continue;
    weight += o.kind === 'hq' ? 2 : 1;
    if (weight >= 2) {
      m.deployed = true;
      return;
    }
  }
}

function normalized(x: number, y: number): Vec2 {
  const l = Math.sqrt(x * x + y * y);
  return l < 1e-9 ? { x: 0, y: 0 } : { x: x / l, y: y / l };
}

/**
 * Kachel-Spalte von x – für Spieler 1 spiegelbildlich gerundet: Liegt x genau auf einer
 * Kachelkante (Formationsplätze tun das oft), zählt für beide Seiten die Kachel auf der
 * Seite des Gegners. Math.floor allein würde links und rechts verschieden runden.
 */
export function cellX(world: World, p: PlayerId, x: number): number {
  return p === 0 ? Math.floor(x) : world.map.width - 1 - Math.floor(world.map.width - x);
}
