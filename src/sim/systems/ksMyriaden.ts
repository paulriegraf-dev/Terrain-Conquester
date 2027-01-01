/**
 * Schlusssteine der Myriaden (Regeln: docs/ausbau/vorschlag-b2-myriaden.md, Zahlen: rules.keystone.myr).
 * Hier: Doppelwurf (Katapult), „Ganz oder gar nicht“ mit Mine (Sprengetopp), Todeswut (Hund), Luftpost (Myr-Kanone).
 * Die Brechstange der Drohnen steht in breaker.ts, die Teilung der Battlesphäre in keystone.ts (trySplit).
 */
import { MOVE_PROFILES } from '../../data/movement';
import { UNITS } from '../../data/units';
import type { Entity } from '../entity';
import type { PlayerId, Route, Vec2 } from '../types';
import { PLAYERS, ROUTES } from '../types';
import type { Flight, World } from '../world';
import { densest } from './cluster';
import { aliveModels, blastHit, damagePerWound } from './combat';
import type { Hit } from './combat';
import { defenseOf, woundsPerShot } from './hitmath';
import { fireKeystone, hasKeystone } from './keystone';
import { frenzyOf } from './lifespan';
import { gripped } from './ksTerraformer';
import { lineClear, unitOrder } from './movement';
import { nearestPassable } from './myr';
import { aimPoint, rangeTo } from './targeting';
import { TRICK, hasTrick } from './tricks';

const forward = (world: World, p: PlayerId): number => (world.map.hq[p].x < world.map.width / 2 ? 1 : -1);

/** Wie lohnend ist dieser Gegner für Brechstange und Sprengetopp? Verband 1, Schwerer 2, Gebäude 2, HQ 3, Wall und Mine 0. */
export function worthOf(o: Entity): number {
  if (o.kind === 'hq') return 3;
  if (o.kind === 'building') return 2;
  return o.kind !== 'unit' || o.mine ? 0 : o.armor === 'heavy' ? 2 : 1;
}

/** Je Tick (aus updateMyr): Todeswut, Sprengetopps und Minen, Luftpost. */
export function updateMyriadenStones(world: World): void {
  updateRage(world);
  updateBombers(world);
  if (world.tick % 5 === 0) for (const p of PLAYERS) if (hasKeystone(world, p, 'myrcannon')) for (const r of ROUTES) sendParcel(world, p, r);
}

// ------------------------------------------------------------------ Hund: Todeswut

/** Lebt ein Hund auf der Lane, kämpfen dort alle in Todeswut – und noch rageLinger s nach dem Tod des letzten. */
function updateRage(world: World): void {
  const until = world.tick + Math.round(world.rules.keystone.myr.rageLinger * world.tps);
  for (const e of world.entities) {
    if (!e.alive || e.defId !== 'hound' || !e.mover || !hasKeystone(world, e.owner, 'hound')) continue;
    const lane = world.ksLane[e.owner][e.mover.route];
    if (lane.rage <= world.tick) {
      fireKeystone(world, e.owner, 'hound');
      world.emit({ type: 'rage', owner: e.owner, route: e.mover.route, hound: e.id, pos: { x: e.pos.x, y: e.pos.y } });
    }
    lane.rage = until;
  }
}

/** Steckt dieser Verband in der Todeswut seiner Lane (Schlussstein Hund)? */
export function laneRage(world: World, e: Entity): boolean {
  return !!e.mover && world.ksLane[e.owner][e.mover.route].rage > world.tick;
}

/** Todeswut aus Lane (Hund) oder Alter (Drohnen) – nie doppelt. null = keine. */
export function furyOf(world: World, e: Entity): { fireRate: number; speed: number } | null {
  const own = e.lifespan ? frenzyOf(world, e) : null;
  if (!laneRage(world, e)) return own;
  const r = world.rules.keystone.myr;
  return { fireRate: Math.max(r.rageFire, own?.fireRate ?? 1), speed: Math.max(r.rageSpeed, own?.speed ?? 1) };
}

// ------------------------------------------------------------------ Katapult: Doppelwurf

/** Jeder Wurf schleudert einen zweiten Verspotter: auf das nächste andere Ziel in Wurfweite, sonst neben den ersten. */
export function secondThrow(world: World, c: Entity, t: Entity, first: Flight): void {
  if (c.defId !== 'catapult' || !hasKeystone(world, c.owner, 'catapult')) return;
  const r = world.rules.keystone.myr;
  const range = UNITS.catapult.launch!.range + (hasTrick(world, c.owner, 'longThrow') ? TRICK.longThrow.range : 0);
  let best: Entity | null = null;
  let bestD = Infinity;
  for (const o of world.entities) {
    if (!o.alive || o.kind !== 'unit' || o.owner === c.owner || o === t || o.mine) continue;
    const d = rangeTo(c, o);
    if (d > range || d > bestD || (d === bestD && best && o.id > best.id) || !world.isVisibleTo(c.owner, o)) continue;
    bestD = d;
    best = o;
  }
  const to = best ? { x: best.pos.x, y: best.pos.y } : beside(world, first.from, first.to, r.throwOffset);
  const delay = Math.round(r.throwDelay * world.tps);
  const second: Flight = { ...first, from: { ...first.from }, to, start: first.start + delay, land: first.land + delay };
  world.flights.push(second);
  world.emit({ type: 'launch', owner: c.owner, unit: second.unit, from: second.from, to, land: second.land });
  fireKeystone(world, c.owner, 'catapult');
}

/** Punkt `off` Kacheln quer zur Wurfrichtung neben `to` (begehbar; für beide Seiten dieselbe Seite). */
function beside(world: World, from: Vec2, to: Vec2, off: number): Vec2 {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  const qx = (dx < 0 ? dy : -dy) / len;
  const qy = Math.abs(dx) / len;
  for (const k of [off, -off]) {
    const p = { x: to.x + qx * k, y: to.y + qy * k };
    if (world.grid.isPassable(Math.floor(p.x), Math.floor(p.y), MOVE_PROFILES.foot)) return p;
  }
  return { x: to.x, y: to.y };
}

// ------------------------------------------------------------------ Sprengetopp: Ganz oder gar nicht

const isStoneBomber = (world: World, e: Entity): boolean => e.alive && e.defId === 'bomber' && !!e.weapon && hasKeystone(world, e.owner, 'bomber');

/** Sprengetopps mit Schlussstein: lohnende Gruppe → losrennen; letzte Ladung geworfen → eingraben; Minen zünden und nachrücken. */
function updateBombers(world: World): void {
  const r = world.rules.keystone.myr;
  const ticks = (s: number): number => Math.max(1, Math.round(s * world.tps));
  let front: Record<Route, number>[] | null = null;
  /** So weit (Kacheln) steht die eigene Front der Lane vor e. */
  const ahead = (e: Entity): number => (front ??= PLAYERS.map((p) => frontOf(world, p)))[e.owner]![e.mover!.route] - e.pos.x * forward(world, e.owner);
  for (const e of world.entities) {
    if (!isStoneBomber(world, e)) continue;
    const ks = (e.ks ??= {});
    const mine = e.mine;
    const set = (state: NonNullable<Entity['mine']>['state'], seconds: number): void => {
      e.mine = { state, until: world.tick + ticks(seconds) };
      if (state !== 'idle') world.emit({ type: 'mine', owner: e.owner, what: state, entity: e.id, pos: { x: e.pos.x, y: e.pos.y }, radius: r.blastRadius });
    };
    if (mine) {
      if (mine.state === 'fuse') continue; // geht im Kampfschritt hoch (bomberBlast)
      if (mine.state === 'dig' && world.tick >= mine.until) set('idle', 0);
      else if (mine.state === 'rise' && world.tick >= mine.until) {
        e.mine = undefined;
        ks.follow = true;
      } else if (mine.state === 'idle') {
        if (world.entities.some((o) => o.alive && o.kind === 'unit' && o.owner !== e.owner && !o.mine && rangeTo(e, o) <= r.mineTrigger)) set('fuse', r.mineFuse);
        else if (world.tick % world.tps === 0 && unitOrder(world, e) === 'push' && ahead(e) >= r.mineFollow) set('rise', r.digSeconds);
      }
      continue;
    }
    if (gripped(world, e)) continue; // im Wurzelgriff: weder losrennen noch eingraben
    if (ks.sprint !== undefined && !world.get(ks.sprint)?.alive) ks.sprint = undefined;
    if (world.tick % 4 === 0) ks.sprint = e.weapon!.targetId ? worthwhile(world, e, ks.sprint) : undefined;
    // Beim Anlauf gilt die Kamikaze-Reichweite, sonst die der Ladungen.
    const loaded = (e.charges ?? 0) > 0;
    const range = loaded && ks.sprint === undefined ? Math.max(e.weapon!.baseDef.range, UNITS.bomber.charges!.range) : UNITS.bomber.weapon!.range;
    if (e.weapon!.def.range !== range) e.weapon!.def = { ...e.weapon!.def, range };
    if (loaded || ks.sprint !== undefined) continue;
    // Keine Ladung mehr, nichts Lohnendes: eingraben – ein Nachrückender erst an der Front, vor einem Gegner oder wenn er steht.
    if (ks.follow && !e.weapon!.targetId && ahead(e) > 2 && world.tick - (e.movedTick ?? e.bornTick) < world.tps) continue;
    ks.follow = undefined;
    e.weapon!.targetId = 0;
    set('dig', r.digSeconds);
  }
}

/** Vorderste eigene Einheit je Lane (x in Laufrichtung) – ohne Minen und ohne hinter den Gegner Geworfene. */
function frontOf(world: World, p: PlayerId): Record<Route, number> {
  const dir = forward(world, p);
  const out: Record<Route, number> = { top: -Infinity, mid: -Infinity, bottom: -Infinity };
  for (const o of world.entities) {
    if (!o.alive || o.owner !== p || !o.mover || o.mine || o.thrownBy !== undefined) continue;
    out[o.mover.route] = Math.max(out[o.mover.route], o.pos.x * dir);
  }
  return out;
}

/** Lohnendes Ziel in sprintRange (zwei Verbände oder ein Schwerer im Umkreis der Explosion, freier Weg): Mitte der Gruppe. */
function worthwhile(world: World, e: Entity, current: number | undefined): number | undefined {
  const r = world.rules.keystone.myr;
  const weight = (o: Entity): number => (o.kind === 'unit' ? worthOf(o) : 0);
  const near = (o: Entity, extra: number): boolean => rangeTo(e, o) <= r.sprintRange + extra && lineClear(world, e.pos, o.pos, MOVE_PROFILES.foot, e.owner);
  // Wer schon rennt, bleibt bei seinem Ziel, solange es lohnt (kein Zappeln).
  const keep = current === undefined ? null : densest(world, e.owner, r.blastRadius, (o) => o.id === current && near(o, 1.5), weight);
  if (keep && keep.weight >= 2) return keep.target.id;
  const c = densest(world, e.owner, r.blastRadius, (o) => near(o, 0), weight);
  return c && c.weight >= 2 ? c.target.id : undefined;
}

/**
 * Im Kampfschritt: Geht dieser Sprengetopp jetzt hoch (am Ziel des Anlaufs, Zünder der Mine abgelaufen)? Dann die volle
 * Explosion gegen jeden Gegner in blastRadius, auf die Modelle verteilt. true = er opfert sich.
 */
export function bomberBlast(world: World, e: Entity, hits: Hit[]): boolean {
  const goal = e.ks?.sprint !== undefined ? world.get(e.ks.sprint) : undefined;
  const now = e.mine ? e.mine.state === 'fuse' && world.tick >= e.mine.until : !!goal && goal.alive && rangeTo(e, goal) <= e.weapon!.def.range;
  if (!now) return false;
  const r = world.rules.keystone.myr.blastRadius;
  for (const o of world.entities) {
    if (!o.alive || o.owner === e.owner || rangeTo(e, o) > r || (o.shieldUntil !== undefined && world.tick < o.shieldUntil)) continue;
    const damage = damagePerWound(world, e, o);
    const expected = woundsPerShot(e.weapon!.def, defenseOf(world, o, e));
    if (damage > 0 && expected > 0) hits.push({ target: o, ...blastHit(o, damage, expected, o.kind === 'unit' ? aliveModels(o) : 0), attacker: e.owner, src: 'bomber' });
  }
  fireKeystone(world, e.owner, 'bomber');
  world.emit({ type: 'mine', owner: e.owner, what: 'blast', entity: e.id, pos: { x: e.pos.x, y: e.pos.y }, radius: r });
  return true;
}

// ------------------------------------------------------------------ Myr-Kanone: Luftpost

/** Mit Schlussstein wirft die Kanone keine einzelnen Drohnen mehr (sie schießt Steine, die Drohnen kommen per Paket). */
export function throwsNothing(world: World, e: Entity): boolean {
  return e.defId === 'myrcannon' && hasKeystone(world, e.owner, 'myrcannon');
}

/** Ein Paket je Lane alle parcelEvery s, wenn dort eine Kanone einen Gegner sieht und das Einheitenlimit Platz hat. */
function sendParcel(world: World, p: PlayerId, route: Route): void {
  const r = world.rules.keystone.myr;
  const lane = world.ksLane[p][route];
  if (world.tick < lane.parcel) return;
  const cannons = world.entities.filter((e) => e.alive && e.owner === p && e.defId === 'myrcannon' && e.mover!.route === route && !gripped(world, e));
  if (cannons.length === 0) return;
  if (world.unitCount(p) + r.parcelSquads * UNITS.drone.supply! > world.rules.unitCap) return;
  const foes = world.entities.filter((o) => o.alive && o.owner !== p && worthOf(o) > 0 && world.isVisibleTo(p, o));
  const c = cannons.find((e) => foes.some((o) => rangeTo(e, o) <= r.parcelSight));
  const to = c && dropPoint(world, c, foes);
  if (!c || !to) return; // keine freie Kachel: das Paket wartet
  lane.parcel = world.tick + Math.round(r.parcelEvery * world.tps);
  const land = world.tick + Math.max(1, Math.round(r.parcelFlight * world.tps));
  world.flights.push({
    owner: p, unit: 'drone', models: r.parcelSquads * UNITS.drone.models, from: { x: c.pos.x, y: c.pos.y }, to, start: world.tick, land, route, thrower: c.id, parcel: r.parcelSquads,
  });
  world.emit({ type: 'parcel', owner: p, from: { x: c.pos.x, y: c.pos.y }, to, land });
  fireKeystone(world, p, 'myrcannon');
}

/** Landepunkt: hinterster sichtbarer, nicht schwerer Gegner der Lane, sonst 3 Kacheln hinter dem vordersten, sonst neben dem nächsten Gebäude. */
function dropPoint(world: World, c: Entity, foes: Entity[]): Vec2 | null {
  const dir = forward(world, c.owner);
  // „Hinter der Front“, nicht irgendwo: höchstens anderthalb Sichtweiten von der Kanone.
  const reach = 1.5 * world.rules.keystone.myr.parcelSight;
  const lane = foes.filter((o) => o.kind === 'unit' && o.mover?.route === c.mover!.route && rangeTo(c, o) <= reach);
  const last = (list: Entity[], sign: number): Entity | undefined =>
    list.reduce<Entity | undefined>((b, o) => (!b || (o.pos.x - b.pos.x) * dir * sign > 0 || (o.pos.x === b.pos.x && o.id < b.id) ? o : b), undefined);
  const soft = last(lane.filter((o) => o.armor !== 'heavy'), 1);
  if (soft) return landing(world, soft.pos);
  const first = last(lane, -1);
  if (first) return landing(world, { x: first.pos.x + 3 * dir, y: first.pos.y });
  const near = foes.filter((o) => o.kind !== 'unit').sort((a, b) => rangeTo(c, a) - rangeTo(c, b) || a.id - b.id)[0];
  return near ? landing(world, aimPoint(c, near)) : null;
}

/** Dieser Punkt oder die nächste begehbare Kachel im Umkreis von 3. */
function landing(world: World, pos: Vec2): Vec2 | null {
  return world.grid.isPassable(Math.floor(pos.x), Math.floor(pos.y), MOVE_PROFILES.foot) ? { x: pos.x, y: pos.y } : nearestPassable(world, pos, MOVE_PROFILES.foot);
}

/** Das Paket öffnet sich (aus landFlights): frische Drohnen-Verbände, die sofort angreifen. */
export function landParcel(world: World, f: Flight): void {
  const drone = UNITS.drone;
  for (let k = 0; k < f.parcel!; k++) {
    if (world.unitCount(f.owner) + drone.supply! > world.rules.unitCap) break;
    const x = f.to.x + (k === 0 ? 0.5 : -0.3) * forward(world, f.owner);
    const y = f.to.y + (k === 0 ? 0 : k === 1 ? 0.6 : -0.6);
    const free = world.grid.isPassable(Math.floor(x), Math.floor(y), MOVE_PROFILES.foot);
    const u = world.addUnit(f.owner, drone, free ? { x, y } : f.to, f.route);
    u.thrownBy = f.thrower;
    u.mover!.committed = true;
    u.mover!.passedWaypoint = true;
    world.players[f.owner].stats.spawned.drone++;
  }
  world.emit({ type: 'land', owner: f.owner, unit: f.unit, pos: { x: f.to.x, y: f.to.y } });
}
