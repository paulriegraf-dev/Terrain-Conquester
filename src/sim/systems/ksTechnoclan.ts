/** Schlusssteine des Technoclans (Regeln: docs/ausbau/vorschlag-b1-technoclan.md, Zahlen: rules.keystone.tc). */
import { MOVE_PROFILES } from '../../data/movement';
import type { MoveProfile } from '../../data/movement';
import type { BuildingId } from '../../data/buildings';
import { UNITS } from '../../data/units';
import type { ProtocolId, UnitId, WeaponDef } from '../../data/units';
import type { Entity } from '../entity';
import { dist, distToRect, sq } from '../math';
import { PLAYERS, ROUTES } from '../types';
import type { PlayerId, Route, Vec2 } from '../types';
import type { PendingProjectile, World } from '../world';
import { densest } from './cluster';
import { applyHits } from './combat';
import type { Hit } from './combat';
import { fireKeystone, hasKeystone } from './keystone';
import { frailFactor } from './ksTerraformer';
import { lineClear, unitOrder } from './movement';
import { aimPoint, canAttack, rangeTo } from './targeting';
import { refreshTech } from './verbund';

/** Angekündigter Orbitalschlag. */
export interface Strike {
  owner: PlayerId;
  pos: Vec2;
  land: number;
}

/** Bauplatz eines gefallenen Verbands. `start` = Tick, seit dem der Heiler ihn aufbaut (−1 = wartet). */
export interface RebuildSite {
  owner: PlayerId;
  unit: UnitId;
  pos: Vec2;
  healer: number;
  start: number;
  route: Route;
  passedWaypoint: boolean;
  committed: boolean;
  protocols: ProtocolId[];
  elite: Entity['elite'];
  fromBuilding: number | undefined;
}

const forward = (world: World, p: PlayerId): Vec2 => ({ x: world.map.hq[p].x < world.map.width / 2 ? 1 : -1, y: 0 });

/** Einmal je Tick nach der Bewegung: Schild drehen, Walze, Brand, Orbitalschlag, Wiederaufbau. */
export function updateTechnoclan(world: World): void {
  const hits: Hit[] = [];
  for (const e of world.entities) {
    if (!e.alive || e.kind !== 'unit') continue;
    if (e.defId === 'gunner' && hasKeystone(world, e.owner, 'gunner')) turnShield(world, e);
    if (e.defId === 'colossus' && hasKeystone(world, e.owner, 'colossus')) roll(world, e, hits);
    if (e.burn) burn(world, e, hits);
  }
  orbit(world, hits);
  if (hits.length) applyHits(world, hits);
  if (world.rebuilds.length) rebuild(world);
}

/** Ein Geschoss von `src` hat t getroffen (auch als Flächenopfer). */
export function hitTechnoclan(world: World, attacker: PlayerId, src: string, t: Entity): void {
  if (src !== 'plasma' || !hasKeystone(world, attacker, 'plasma')) return;
  if (!t.burn) fireKeystone(world, attacker, 'plasma');
  t.burn = { until: world.tick + world.rules.keystone.tc.burnSeconds * world.tps, owner: attacker };
}

/** Schmelzbrand: einmal je Sekunde ein Anteil am vollen Leben; ohne neuen Treffer erlischt er. */
function burn(world: World, e: Entity, hits: Hit[]): void {
  const R = world.rules.keystone.tc;
  const b = e.burn!;
  if (world.tick % world.tps === 0) hits.push({ target: e, wounds: 1, damage: Math.max(R.burnMin, e.maxHp * R.burnShare), attacker: b.owner, src: 'plasma', whole: true });
  if (world.tick >= b.until) e.burn = undefined;
}

// ------------------------------------------------------------------ Schienenschuss

/** Scharfschütze mit Schienenschuss: Wälle halten seine Schüsse nicht auf. */
export function shootsThroughWalls(world: World, e: Entity): boolean {
  return e.defId === 'sniper' && hasKeystone(world, e.owner, 'sniper');
}

/** Alle gegnerischen Verbände auf der Linie dieses Schusses (null = kein Schienenschuss). */
export function railVictims(world: World, p: PendingProjectile): Entity[] | null {
  if (p.src !== 'sniper' || !hasKeystone(world, p.attacker, 'sniper')) return null;
  const { ux, uy, length } = railLine(world, p);
  return world.entities.filter((o) => {
    if (!o.alive || o.kind !== 'unit' || o.owner === p.attacker || o.mine) return false; // Minen räumt nur Fläche
    const ox = o.pos.x - p.from.x;
    const oy = o.pos.y - p.from.y;
    const along = ox * ux + oy * uy;
    return along >= 0 && along <= length && Math.abs(ox * uy - oy * ux) <= world.rules.keystone.tc.railWidth + o.radius;
  });
}

/** Ein Strahl je Salve für die Darstellung. */
export function emitRail(world: World, p: PendingProjectile, victims: readonly Entity[]): void {
  const { ux, uy, length } = railLine(world, p);
  world.emit({ type: 'rail', owner: p.attacker, from: p.from, to: { x: p.from.x + ux * length, y: p.from.y + uy * length }, hits: victims.map((o) => ({ x: o.pos.x, y: o.pos.y })) });
  fireKeystone(world, p.attacker, 'sniper');
}

function railLine(world: World, p: PendingProjectile): { ux: number; uy: number; length: number } {
  const len = dist(p.from, p.point) || 1;
  return { ux: (p.point.x - p.from.x) / len, uy: (p.point.y - p.from.y) / len, length: Math.max(world.rules.keystone.tc.railLength, p.wdef.range) };
}

// ------------------------------------------------------------------ Energieschild

/** Prallt ein gezielter Schuss von `from` am Schild von t ab? Fläche und Artillerie wirken immer. */
export function shielded(world: World, t: Entity, from: Vec2, wdef: WeaponDef): boolean {
  if (t.defId !== 'gunner' || wdef.splash || wdef.type === 'siege' || !hasKeystone(world, t.owner, 'gunner')) return false;
  const f = t.facing ?? forward(world, t.owner);
  return (from.x - t.pos.x) * f.x + (from.y - t.pos.y) * f.y >= world.rules.keystone.tc.shieldCos * dist(from, t.pos);
}

/** Wie `shielded`, meldet den Abpraller. Abgeprallt heißt nicht getroffen. */
export function deflects(world: World, t: Entity, from: Vec2, wdef: WeaponDef): boolean {
  if (!shielded(world, t, from, wdef)) return false;
  world.emit({ type: 'deflect', owner: t.owner, entity: t.id, pos: { x: t.pos.x, y: t.pos.y }, from: { x: from.x, y: from.y } });
  fireKeystone(world, t.owner, 'gunner');
  return true;
}

/** Der Schild dreht sich zum Ziel, sonst in Laufrichtung, sonst zur Gegnerseite. */
function turnShield(world: World, e: Entity): void {
  const t = world.get(e.weapon?.targetId ?? 0);
  const walk = { x: e.pos.x - e.prev.x, y: e.pos.y - e.prev.y };
  let want = forward(world, e.owner);
  if (t && t.alive) {
    const aim = aimPoint(e, t);
    want = { x: aim.x - e.pos.x, y: aim.y - e.pos.y };
  } else if (walk.x * walk.x + walk.y * walk.y > sq((e.mover?.speed ?? 0) * 0.5)) want = walk;
  e.facing = turn(e.facing ?? forward(world, e.owner), want, world.rules.keystone.tc.shieldTurn);
}

/** Richtung `cur` um den Anteil k auf `want` zu drehen (beide Seiten spiegelbildlich). */
function turn(cur: Vec2, want: Vec2, k: number): Vec2 {
  const len = Math.sqrt(want.x * want.x + want.y * want.y);
  if (len < 1e-6) return cur;
  let wx = want.x / len;
  let wy = want.y / len;
  if (cur.x * wx + cur.y * wy < 0) {
    // Mehr als 90°: erst zur Seite drehen, sonst liefe die Mischung durch null.
    const side = cur.x * wy - cur.y * wx;
    const s = side > 0 || (side === 0 && cur.x > 0) ? 1 : -1;
    wx = -cur.y * s;
    wy = cur.x * s;
  }
  const x = cur.x + (wx - cur.x) * k;
  const y = cur.y + (wy - cur.y) * k;
  const l = Math.sqrt(x * x + y * y);
  return { x: x / l, y: y / l };
}

// ------------------------------------------------------------------ Walze

const guarded = (world: World, o: Entity): boolean => o.rolledAt !== undefined && world.tick - o.rolledAt < world.rules.keystone.tc.rollGuard * world.tps;

/** Koloss mit Schlussstein und gegnerische Infanterie schieben einander nicht weg. */
export function rollsThrough(a: Entity, b: Entity): boolean {
  return a.owner !== b.owner && ((a.mover!.profile === 'roller' && b.armor === 'infantry') || (b.mover!.profile === 'roller' && a.armor === 'infantry'));
}

/** Fährt die Walze an diesem Ziel vorbei, statt davor zu halten? Nur wenn nichts in Reichweite steht, was sie aufhält. */
export function rollsPast(world: World, e: Entity, target: Entity): boolean {
  if (e.mover!.profile !== 'roller' || (target.kind !== 'wall' && target.armor !== 'infantry')) return false;
  const range = e.weapon!.def.range;
  return !world.entities.some((o) => {
    if (!o.alive || o.owner === e.owner || o.kind === 'wall' || o.armor === 'infantry') return false;
    return rangeTo(e, o.mover ? { ...o, pos: o.prev } : o) <= range && canAttack(world, e, o);
  });
}

/** Richtung der Walze: der Weg der Lane; an der Front lenkt sie auf die anvisierte Infanterie vor ihr. */
export function rollDirection(world: World, e: Entity, target: Entity, flow: Vec2): Vec2 {
  if (target.kind !== 'unit' || unitOrder(world, e) !== 'push' || guarded(world, target)) return flow;
  const dx = target.prev.x - e.pos.x;
  const dy = target.prev.y - e.pos.y;
  const len = Math.sqrt(dx * dx + dy * dy);
  // Alles vor ihm zählt: Das Wegfeld knickt von Kachel zu Kachel, ein engerer Kegel ließe ihn knapp vorbeifahren.
  if (len < 1e-6 || dx * flow.x + dy * flow.y < 0) return flow;
  return lineClear(world, e.pos, target.prev, MOVE_PROFILES[e.mover!.profile], e.owner) ? { x: dx / len, y: dy / len } : flow;
}

/** So nah (Kacheln neben seinem Rand) bricht ein gegnerischer Wall. */
const WALL_TOUCH = 0.3;

/** Überrollen: nur aus eigener Fahrt. Die erste Überfahrt tötet nie. */
function roll(world: World, e: Entity, hits: Hit[]): void {
  const R = world.rules.keystone.tc;
  const m = e.mover!;
  m.profile = 'roller';
  if (m.rolling !== world.tick) return;
  for (const o of world.entities) {
    if (!o.alive || o.owner === e.owner) continue;
    if (o.kind === 'wall') {
      if (distToRect(e.pos, o.rect!) > e.radius + WALL_TOUCH) continue;
      world.destroy(o, e.owner);
    } else {
      if (o.kind !== 'unit' || o.mine || o.armor !== 'infantry' || guarded(world, o) || dist(e.pos, o.pos) > e.radius + o.radius) continue;
      const half = o.maxHp * R.rollShare;
      // Vereisung verstärkt erst in applyHits: hier herausrechnen, damit auch ein Vereister die erste Überfahrt überlebt
      const damage = o.rolledAt === undefined ? Math.min(half, Math.max(0, o.hp - 1) / frailFactor(world, o)) : half;
      o.rolledAt = world.tick;
      hits.push({ target: o, wounds: 1, damage, attacker: e.owner, src: e.defId, whole: true });
      world.emit({ type: 'rolled', owner: e.owner, entity: o.id, pos: { x: o.pos.x, y: o.pos.y } });
    }
    fireKeystone(world, e.owner, 'colossus');
  }
}

// ------------------------------------------------------------------ Orbitalschlag

/** Je Lane eine Uhr; sie läuft nur, solange dort ein Scout lebt. Ohne sichtbares Ziel wartet der Schlag geladen. */
function orbit(world: World, hits: Hit[]): void {
  const R = world.rules.keystone.tc;
  for (const p of PLAYERS) {
    if (!hasKeystone(world, p, 'hoverscout')) continue;
    for (const r of ROUTES) {
      const c = world.ksLane[p][r];
      if (c.orbit === 0) c.orbit = world.tick + R.orbitFirst * world.tps;
      if (!world.entities.some((e) => e.alive && e.owner === p && e.defId === 'hoverscout' && e.mover!.route === r)) {
        if (c.orbit > world.tick) c.orbit++;
        continue;
      }
      if (world.tick < c.orbit) continue;
      const aim = densest(world, p, R.orbitRadius, (e) => e.mover?.route === r, (e) => (e.kind === 'unit' ? 1 : 0));
      if (!aim) continue;
      const land = world.tick + R.orbitWarn * world.tps;
      const pos = { x: aim.pos.x, y: aim.pos.y };
      world.strikes.push({ owner: p, pos, land });
      world.emit({ type: 'orbit', owner: p, pos, radius: R.orbitRadius, land });
      fireKeystone(world, p, 'hoverscout');
      c.orbit = world.tick + R.orbitEvery * world.tps;
    }
  }
  if (world.strikes.length === 0) return;
  for (const s of world.strikes) {
    if (world.tick < s.land) continue;
    for (const o of world.entities) {
      if (!o.alive || o.kind !== 'unit' || o.owner === s.owner || dist(o.pos, s.pos) > R.orbitRadius) continue;
      hits.push({ target: o, wounds: 1, damage: R.orbitDamage, attacker: s.owner, src: 'hoverscout', whole: true });
    }
  }
  world.strikes = world.strikes.filter((s) => world.tick < s.land);
}

// ------------------------------------------------------------------ Wiederaufbau

/** Bringt der nächste Verband dieser Kaserne einen Heiler mit? (Schlussstein, und von ihr lebt keiner.) */
export function sendsMedic(world: World, building: Entity): boolean {
  if (world.players[building.owner].faction.buildings[building.defId as BuildingId]?.mix?.unit !== 'nanomedic') return false;
  if (!hasKeystone(world, building.owner, 'nanomedic')) return false;
  return !world.entities.some((e) => e.alive && e.defId === 'nanomedic' && e.fromBuilding === building.id);
}

/** Ein Verband ist gefallen: Der nächste eigene Heiler im Umkreis übernimmt den Bauplatz. */
export function markRebuild(world: World, e: Entity): void {
  const def = UNITS[e.defId as UnitId];
  if (e.rebuilt || def.hero || !e.mover || !e.net || !hasKeystone(world, e.owner, 'nanomedic')) return;
  let healer: Entity | null = null;
  let best = world.rules.keystone.tc.rebuildRadius;
  for (const m of world.entities) {
    if (!m.alive || m.owner !== e.owner || m.defId !== 'nanomedic') continue;
    const d = dist(m.pos, e.pos);
    if (d < best || (d === best && (!healer || m.id < healer.id))) {
      healer = m;
      best = d;
    }
  }
  if (!healer) return;
  world.rebuilds.push({
    owner: e.owner, unit: def.id, pos: { x: e.pos.x, y: e.pos.y }, healer: healer.id, start: -1,
    route: e.mover.route, passedWaypoint: e.mover.passedWaypoint, committed: e.mover.committed,
    protocols: e.net.protocols, elite: e.elite, fromBuilding: e.fromBuilding,
  });
}

/** Je Heiler ein Aufbau zur Zeit, der Reihe nach; stirbt er, verfallen seine Bauplätze. */
function rebuild(world: World): void {
  const ticks = world.rules.keystone.tc.rebuildSeconds * world.tps;
  const busy = new Set<number>();
  world.rebuilds = world.rebuilds.filter((s) => {
    const emit = (what: 'start' | 'done' | 'lost', until: number): void => world.emit({ type: 'rebuild', owner: s.owner, what, unit: s.unit, healer: s.healer, pos: s.pos, until });
    if (!world.get(s.healer)?.alive) {
      emit('lost', world.tick);
      return false;
    }
    if (busy.has(s.healer)) return true;
    busy.add(s.healer);
    if (s.start < 0) {
      s.start = world.tick;
      emit('start', world.tick + ticks);
    }
    if (world.tick < s.start + ticks || !raise(world, s)) return true;
    emit('done', world.tick);
    return false;
  });
}

/** Der Verband steht wieder auf (false = noch kein Platz, auf dem Feld oder im Einheitenlimit). */
function raise(world: World, s: RebuildSite): boolean {
  const def = UNITS[s.unit];
  if (world.unitCount(s.owner) >= world.rules.unitCap) return false;
  const spot = freeSpot(world, s.pos, MOVE_PROFILES[def.move]);
  if (!spot) return false;
  s.pos = spot;
  const u = world.addUnit(s.owner, def, spot, s.route);
  u.rebuilt = true;
  u.fromBuilding = s.fromBuilding;
  u.mover!.passedWaypoint = s.passedWaypoint;
  u.mover!.committed = s.committed;
  u.net!.protocols = s.protocols;
  u.elite = s.elite;
  refreshTech(world, u);
  u.hp = u.maxHp * world.rules.keystone.tc.rebuildHp;
  fireKeystone(world, s.owner, 'nanomedic');
  return true;
}

/** Die Stelle selbst oder die Mitte der nächsten begehbaren Kachel (bis 5 Kacheln weit). */
function freeSpot(world: World, p: Vec2, profile: MoveProfile): Vec2 | null {
  const cx = Math.floor(p.x);
  const cy = Math.floor(p.y);
  if (world.grid.isPassable(cx, cy, profile)) return p;
  let best: Vec2 | null = null;
  let bestD = Infinity;
  for (let y = cy - 5; y <= cy + 5; y++) {
    for (let x = cx - 5; x <= cx + 5; x++) {
      const d = sq(x + 0.5 - p.x) + sq(y + 0.5 - p.y);
      if (d < bestD && world.grid.isPassable(x, y, profile)) {
        best = { x: x + 0.5, y: y + 0.5 };
        bestD = d;
      }
    }
  }
  return best;
}
