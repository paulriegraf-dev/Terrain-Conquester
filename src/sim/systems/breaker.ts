import { distToRect, sq } from '../math';
/**
 * Myr-Brechstange (Drohnen-Schlussstein, neu 01.01.2027; Zahlen: rules.breaker).
 *
 * - **Verschmelzen:** Auf Lanes im Vormarsch (Haltung „Front“) laufen `minSquads` Drohnen-Verbände ohne Ziel in Reichweite,
 *   höchstens `gatherRadius` auseinander und zusammen `minModels` stark, in `fuseSeconds` ineinander – im Gehen. Sie bleiben
 *   dabei verwundbar; fällt die Summe unter die Schwelle, bricht es ab. Höchstens eine Brechstange je Lane, die nächste
 *   frühestens `every` Sekunden nach Sprung oder Tod.
 * - **Brechstange:** kein Angriff, Leben `hpPerModel` je Modell, folgt der Haltung ihrer Lane. Das Altern der Drohnen steht.
 * - **Sprung:** sobald in `leapRange` etwas Lohnendes liegt, auf die begehbare Kachel mit den meisten Treffern – über Wälle und
 *   Schluchten, auch in die Basis. Einschlag: `leapDamagePerModel` je Modell in `leapRadius`, Gebäude und HQ voll. Danach kommen
 *   `max(leapMinShare, Leben-Anteil)` der Drohnen frei und greifen sofort an.
 * - **Tod vor dem Sprung:** `deathShare` der Drohnen kommen frei, ohne Explosion.
 */
import { MOVE_PROFILES } from '../../data/movement';
import { UNITS } from '../../data/units';
import type { Entity } from '../entity';
import type { PlayerId, Route, Vec2 } from '../types';
import { PLAYERS, ROUTES } from '../types';
import type { Flight, World } from '../world';
import { aliveModels, applyHits } from './combat';
import type { Hit } from './combat';
import { hasKeystone } from './keystone';
import { worthOf } from './ksMyriaden';
import { gripped } from './ksTerraformer';
import { lifeCap } from './lifespan';
import { unitOrder } from './movement';
import { rangeTo } from './targeting';

const forward = (world: World, p: PlayerId): number => (world.map.hq[p].x < world.map.width / 2 ? 1 : -1);

/** Statistik der Brechstange je Spieler (Messung H). */
function bump(world: World, p: PlayerId, key: string, by = 1): void {
  const b = world.players[p].stats.breaker;
  b[key] = (b[key] ?? 0) + by;
}

/** Je Tick (aus updateMyr): Verschmelzungen fortführen; fünfmal je Sekunde Sprünge, zweimal je Sekunde neue Verschmelzungen prüfen. */
export function updateBreakers(world: World): void {
  for (const f of [...world.fusions]) updateFusion(world, f);
  if (world.tick % 4 === 0) for (const e of world.entities) if (e.alive && e.breaker) leap(world, e);
  if (world.tick % 10 === 0) for (const p of PLAYERS) if (hasKeystone(world, p, 'drone')) for (const r of ROUTES) tryFuse(world, p, r);
}

/** Die nächste Brechstange dieser Lane frühestens `every` Sekunden ab jetzt. */
function pauseLane(world: World, p: PlayerId, route: Route): void {
  world.ksLane[p][route].breaker = world.tick + Math.round(world.rules.breaker.every * world.tps);
}

/** Auf dem Vormarsch und frei (kein Gegner in Waffenreichweite)? */
function marching(world: World, e: Entity): boolean {
  if (e.fuse !== undefined || e.mover!.muster || gripped(world, e) || unitOrder(world, e) !== 'push') return false;
  const t = e.weapon?.targetId ? world.get(e.weapon.targetId) : undefined;
  return !t || !t.alive || rangeTo(e, t) > e.weapon!.def.range;
}

function tryFuse(world: World, p: PlayerId, route: Route): void {
  if (world.tick < world.ksLane[p][route].breaker || world.fusions.some((f) => f.owner === p && f.route === route)) return;
  if (world.entities.some((e) => e.alive && e.owner === p && e.breaker && e.mover!.route === route)) return;
  const r = world.rules.breaker;
  const free = world.entities.filter((e) => e.alive && e.owner === p && e.defId === 'drone' && e.mover!.route === route && marching(world, e));
  if (free.length < r.minSquads) return;
  for (const c of free) {
    const d2 = (o: Entity): number => sq(o.pos.x - c.pos.x) + sq(o.pos.y - c.pos.y);
    // Die nächsten Verbände, bis die Brechstange voll ist – wer übrig ist, bleibt Drohne.
    const group: Entity[] = [];
    let models = 0;
    for (const o of free.filter((x) => d2(x) <= r.gatherRadius * r.gatherRadius).sort((a, b) => d2(a) - d2(b) || a.id - b.id)) {
      if (group.length >= r.minSquads && models >= r.maxModels) break;
      group.push(o);
      models += aliveModels(o);
    }
    if (group.length < r.minSquads || models < r.minModels) continue;
    const id = ++world.fusionSeq;
    for (const o of group) o.fuse = id;
    const f = { id, owner: p, center: middle(group), squads: group.map((o) => o.id), start: world.tick, end: world.tick + Math.round(r.fuseSeconds * world.tps), route };
    world.fusions.push(f);
    bump(world, p, 'fusions');
    world.emit({ type: 'breaker', owner: p, what: 'fuse', pos: { ...f.center }, models });
    return;
  }
}

const middle = (group: Entity[]): Vec2 => ({ x: group.reduce((s, o) => s + o.pos.x, 0) / group.length, y: group.reduce((s, o) => s + o.pos.y, 0) / group.length });

function updateFusion(world: World, f: World['fusions'][number]): void {
  const r = world.rules.breaker;
  const squads = f.squads.map((id) => world.get(id)).filter((e): e is Entity => !!e && e.alive);
  const models = squads.reduce((n, o) => n + aliveModels(o), 0);
  const end = (): void => {
    world.fusions = world.fusions.filter((x) => x !== f);
    for (const o of squads) o.fuse = undefined;
  };
  if (squads.length < r.minSquads || models < r.minModels) {
    end();
    bump(world, f.owner, 'aborted');
    world.emit({ type: 'breaker', owner: f.owner, what: 'abort', pos: f.center, models });
    return;
  }
  f.center = middle(squads); // wandert mit
  if (world.tick < f.end) return;
  end();
  const at = world.grid.isPassable(Math.floor(f.center.x), Math.floor(f.center.y), MOVE_PROFILES.foot) ? f.center : squads[0]!.pos;
  const like = squads[0]!.mover!;
  // Modelle mit ihrem Alter einsammeln (die jüngsten zuerst – sie leben nach dem Sprung am längsten).
  const ages: number[] = [];
  for (const o of squads.sort((a, b) => (a.lifespan?.age ?? 0) - (b.lifespan?.age ?? 0) || a.id - b.id)) {
    const n = aliveModels(o);
    const take = Math.min(n, r.maxModels - ages.length);
    for (let k = 0; k < take; k++) ages.push(o.lifespan?.age ?? 0);
    if (take >= n) world.destroy(o, null);
    else o.hp -= take * o.modelWounds; // Rest bleibt ein (kleinerer) Drohnen-Verband
  }
  const take = ages.length;
  const b = world.addUnit(f.owner, UNITS.breaker, at, f.route);
  b.maxHp = take * r.hpPerModel;
  b.hp = b.maxHp;
  b.modelWounds = b.maxHp;
  b.breaker = { models: take, ages, formed: world.tick };
  b.mover!.committed = like.committed;
  b.mover!.passedWaypoint = like.passedWaypoint;
  bump(world, f.owner, 'formed');
  world.emit({ type: 'breaker', owner: f.owner, what: 'formed', pos: { ...at }, models: take });
}

/** Die begehbare Kachel in leapRange mit den meisten Treffern (ab `worth`); gleich viele: die nähere. null = nichts Lohnendes. */
function leapTarget(world: World, e: Entity): Vec2 | null {
  const r = world.rules.breaker;
  const reach = r.leapRange + r.leapRadius + 1;
  const foes = world.entities.filter((o) => o.alive && o.owner !== e.owner && worthOf(o) > 0 && rangeTo(e, o) <= reach && world.isVisibleTo(e.owner, o));
  if (foes.length === 0) return null;
  const dir = forward(world, e.owner);
  const R = Math.ceil(r.leapRange);
  const cx = Math.floor(e.pos.x);
  const cy = Math.floor(e.pos.y);
  let best: Vec2 | null = null;
  let bestScore = -Infinity;
  for (let y = cy - R; y <= cy + R; y++) {
    for (let x = cx - R; x <= cx + R; x++) {
      const at = { x: x + 0.5, y: y + 0.5 };
      const d2 = sq(at.x - e.pos.x) + sq(at.y - e.pos.y);
      if (d2 > r.leapRange * r.leapRange || !world.grid.isPassable(x, y, MOVE_PROFILES.foot)) continue;
      const hit = foes.reduce((n, o) => n + (inBlast(at, o, r.leapRadius) ? worthOf(o) : 0), 0);
      if (hit < r.worth) continue;
      // Gleichstand gespiegelt gleich: näher, dann oben, dann in Laufrichtung vorn.
      const score = hit - d2 * 1e-3 - y * 1e-6 + x * dir * 1e-8;
      if (score > bestScore) {
        bestScore = score;
        best = at;
      }
    }
  }
  return best;
}

/** Liegt o im Umkreis r um den Einschlag (Bauwerke ab ihrem Rand)? */
function inBlast(at: Vec2, o: Entity, r: number): boolean {
  return o.rect ? distToRect(at, o.rect) <= r : sq(o.pos.x - at.x) + sq(o.pos.y - at.y) <= sq(r + o.radius);
}

function leap(world: World, e: Entity): void {
  const r = world.rules.breaker;
  const br = e.breaker!;
  const to = gripped(world, e) ? null : leapTarget(world, e); // der Wurzelgriff hält auch sie fest
  if (!to) return;
  const share = Math.max(0, e.hp / Math.max(1, e.maxHp));
  const flight: Flight = {
    owner: e.owner,
    unit: 'breaker',
    models: br.models,
    from: { x: e.pos.x, y: e.pos.y },
    to,
    start: world.tick,
    land: world.tick + Math.max(1, Math.round(r.leapSeconds * world.tps)),
    route: e.mover!.route,
    leap: { models: br.models, ages: br.ages, share },
  };
  world.flights.push(flight);
  bump(world, e.owner, 'leaps');
  bump(world, e.owner, 'leapModels', br.models);
  world.emit({ type: 'launch', owner: e.owner, unit: 'breaker', from: flight.from, to, land: flight.land });
  world.emit({ type: 'breaker', owner: e.owner, what: 'leap', pos: { x: e.pos.x, y: e.pos.y }, models: br.models });
  pauseLane(world, e.owner, flight.route);
  e.breaker = undefined;
  world.destroy(e, null); // springt – kein Tod
}

/** Flächenschaden um pos: je Modell `perModel` an Einheiten (Gebäude `buildingShare`), Zersetzung wie Drohnen. Gibt den Schaden zurück. */
function burst(world: World, owner: PlayerId, pos: Vec2, radius: number, models: number, perModel: number, buildingShare: number): number {
  const hits: Hit[] = [];
  const before = new Map<Entity, number>();
  const corrode = UNITS.drone.corrode!;
  for (const o of world.entities) {
    if (!o.alive || o.owner === owner || o.kind === 'wall') continue;
    if (!inBlast(pos, o, radius)) continue;
    if (o.rect) {
      hits.push({ target: o, wounds: models, damage: perModel * buildingShare, attacker: owner, src: 'breaker' });
    } else {
      hits.push({ target: o, wounds: models, damage: perModel, attacker: owner, src: 'breaker' });
      if (o.armor === 'heavy') {
        const c = o.corrosion && world.tick < o.corrosion.until ? o.corrosion : { shots: 0, level: 0, until: 0 };
        c.shots += models;
        c.level = Math.min(corrode.max, Math.floor(c.shots / corrode.shotsPerLevel));
        c.until = world.tick + Math.round(corrode.seconds * world.tps);
        o.corrosion = c;
      }
    }
    before.set(o, o.hp);
  }
  if (hits.length > 0) applyHits(world, hits);
  let dealt = 0;
  for (const [o, hp] of before) dealt += hp - Math.max(0, o.hp);
  return dealt;
}

/** Drohnen freilassen: n Modelle in Verbänden zu 8, jüngste zuerst, mit dem Alter von der Fusion. */
function release(world: World, owner: PlayerId, pos: Vec2, route: World['fusions'][number]['route'], ages: readonly number[], n: number, attack: boolean): number {
  const drone = UNITS.drone;
  const per = drone.models;
  const sorted = [...ages].sort((a, b) => a - b).slice(0, n);
  const OFFSETS: readonly [number, number][] = [[0, 0], [0.4, 0.4], [-0.4, 0.4], [0.4, -0.4], [-0.4, -0.4]];
  let made = 0;
  for (let k = 0; made < sorted.length; k++) {
    const group = sorted.slice(made, made + per);
    const [ox, oy] = OFFSETS[k % OFFSETS.length]!;
    let at = { x: pos.x + (owner === 0 ? ox : -ox), y: pos.y + oy };
    if (!world.grid.isPassable(Math.floor(at.x), Math.floor(at.y), MOVE_PROFILES.foot)) at = { x: pos.x, y: pos.y };
    const u = world.addUnit(owner, drone, at, route);
    if (u.lifespan) u.lifespan.age = group.reduce((s, a) => s + a, 0) / group.length;
    u.hp = Math.min(group.length * u.modelWounds, lifeCap(world, u));
    if (u.hp <= 1e-6) {
      world.destroy(u, null);
    } else if (attack) {
      u.mover!.committed = true;
      u.mover!.passedWaypoint = true;
    }
    world.players[owner].stats.spawned.drone++;
    made += group.length;
  }
  return made;
}

/** Landung der Brechstange (aus landFlights). */
export function landLeap(world: World, f: Flight): void {
  const r = world.rules.breaker;
  const lp = f.leap!;
  const dealt = burst(world, f.owner, f.to, r.leapRadius, lp.models, r.leapDamagePerModel, r.buildingShare);
  const n = Math.ceil(lp.models * Math.max(r.leapMinShare, lp.share) - 1e-9);
  const made = release(world, f.owner, f.to, f.route, lp.ages, n, true);
  bump(world, f.owner, 'leapDamage', dealt);
  bump(world, f.owner, 'spawned', made);
  world.emit({ type: 'breaker', owner: f.owner, what: 'land', pos: { x: f.to.x, y: f.to.y }, models: made });
}

/** Tod der Brechstange vor dem Sprung (aus keystoneDeath): ein Teil der Drohnen kommt frei, ohne Explosion. */
export function breakerDeath(world: World, e: Entity): void {
  const br = e.breaker!;
  const made = release(world, e.owner, e.pos, e.mover!.route, br.ages, Math.ceil(br.models * world.rules.breaker.deathShare - 1e-9), !!e.mover!.committed);
  pauseLane(world, e.owner, e.mover!.route);
  bump(world, e.owner, 'deaths');
  bump(world, e.owner, 'deathSpawned', made);
  world.emit({ type: 'breaker', owner: e.owner, what: 'burst', pos: { x: e.pos.x, y: e.pos.y }, models: made });
}
