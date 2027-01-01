/**
 * Kniffe der Terra-Former (Regeln: docs/ausbau/vorschlag-c-kniffe.md, Abschnitt 5, Zahlen: TRICK in tricks.ts). Nur die Wächter
 * tragen sie, nie die Gerufenen, und keiner braucht eigenen Boden. Schlammkruste = Schutzhülle aus hull.ts.
 */
import type { WeaponDef } from '../../data/units';
import type { Entity } from '../entity';
import { dist, sq } from '../math';
import type { World } from '../world';
import { applyHits } from './combat';
import type { Hit } from './combat';
import { giveHull } from './hull';
import { rangeTo } from './targeting';
import { TRICK, hasTrick, stillSeconds } from './tricks';

/** Je Tick: Schlammkruste trocknet an Schlammwerfern, die eine Weile niemand getroffen hat. */
export function updateTerraTricks(world: World): void {
  const C = TRICK.mudCrust;
  for (const e of world.entities) {
    if (!e.alive || e.defId !== 'wardMud' || !hasTrick(world, e.owner, 'mudCrust')) continue;
    if (world.tick - Math.max(e.bornTick, e.hitTick ?? 0) < C.quiet * world.tps) continue;
    if (!giveHull(world, e, 'crust', C.points)) e.hull!.left = C.points; // angeschlagene Kruste trocknet nach
  }
}

// ------------------------------------------------------------------ Angriff

/** Wurfklinge: trifft auch den Gegner dahinter. Großer Klumpen: jeder dritte Wurf ist riesig (zählt hier, also nur einmal je Salve aufrufen). */
export function terraWeapon(world: World, e: Entity, w: WeaponDef): WeaponDef {
  if (e.defId === 'wardMeadow' && hasTrick(world, e.owner, 'throwBlade')) return { ...w, pierce: TRICK.throwBlade.pierce };
  if (e.defId !== 'wardMud' || !hasTrick(world, e.owner, 'bigClump')) return w;
  e.throws = (e.throws ?? 0) + 1;
  if (e.throws % TRICK.bigClump.every !== 0) return w;
  world.emit({ type: 'terraTrick', owner: e.owner, what: 'clump', entity: e.id, pos: { x: e.pos.x, y: e.pos.y }, to: { x: e.pos.x, y: e.pos.y } });
  return { ...w, splash: Math.max(w.splash ?? 0, TRICK.bigClump.radius), clump: true };
}

/** Jagd dieser Halmläufer in der Meute? (mindestens drei auf dasselbe Ziel; wer heimkehrt, zählt nicht) */
export function inPack(world: World, e: Entity): boolean {
  const prey = e.weapon?.targetId;
  if (!prey || e.defId !== 'wardMeadow' || e.ks?.retreat || !hasTrick(world, e.owner, 'pack')) return false;
  let n = 0;
  for (const o of world.entities) if (o.alive && o.owner === e.owner && o.defId === 'wardMeadow' && !o.ks?.retreat && o.weapon?.targetId === prey) n++;
  return n >= TRICK.pack.count;
}

/** Meute: Feuerrate-Faktor. */
export function packRate(world: World, e: Entity): number {
  return inPack(world, e) ? TRICK.pack.rate : 1;
}

/** Hinterhalt: Liegt der Borkenschütze auf der Lauer (lange genug ohne Schuss)? */
export function lurking(world: World, e: Entity): boolean {
  return e.defId === 'wardForest' && world.tick - e.tf!.lastShot >= TRICK.ambush.idle * world.tps && hasTrick(world, e.owner, 'ambush');
}

/** Hinterhalt: so viel mal so viele Treffer hat die Salve, die jetzt auf t fällt. */
export function ambushHits(world: World, e: Entity, t: Entity): number {
  if (!lurking(world, e)) return 1;
  world.emit({ type: 'terraTrick', owner: e.owner, what: 'ambush', entity: e.id, pos: { x: e.pos.x, y: e.pos.y }, to: { x: t.pos.x, y: t.pos.y } });
  return TRICK.ambush.hits;
}

/** Eissplitter: Ein Treffer des Frostwächters merkt sich, dass er dieses Ziel bremst (der Lane-Bonus Schnee zählt nicht). */
export function chill(world: World, shooter: Entity, t: Entity, until: number): void {
  if (shooter.defId === 'wardSnow' && hasTrick(world, shooter.owner, 'iceShards')) t.chill = { until, owner: shooter.owner };
}

/** Gerade zersplittert jemand: Wer an den Splittern fällt, zersplittert nicht auch noch. */
let shattering = false;

/** Eissplitter: Ein gebremster Gegner ist gefallen und trifft seine Nachbarn. */
export function shatter(world: World, e: Entity): void {
  const c = e.chill;
  if (shattering || !c || world.tick >= c.until) return;
  const S = TRICK.iceShards;
  const hits: Hit[] = [];
  for (const o of world.entities) {
    if (!o.alive || o.kind !== 'unit' || o.owner === c.owner || dist(o.pos, e.pos) - o.radius > S.radius) continue;
    hits.push({ target: o, wounds: 1, damage: S.damage, attacker: c.owner, src: 'wardSnow', whole: true });
  }
  world.emit({ type: 'terraTrick', owner: c.owner, what: 'shards', entity: e.id, pos: { x: e.pos.x, y: e.pos.y }, to: { x: e.pos.x, y: e.pos.y } });
  shattering = true;
  applyHits(world, hits);
  shattering = false;
}

// ------------------------------------------------------------------ Schutz

/** Faktor auf den Schaden, den t durch einen Schuss von `from` nimmt: Harzborke, Granitkern, Fels in der Brandung. */
export function terraDamageTaken(world: World, t: Entity, from?: Entity): number {
  let f = 1;
  if (from && resists(world, t, from)) f *= TRICK.resinBark.damageTaken;
  if (rooted(world, t)) f *= TRICK.graniteCore.damageTaken;
  if (sheltered(world, t)) f *= TRICK.rockShelter.damageTaken;
  return f;
}

/** Harzborke: Der Schütze steht weit weg. */
export function resists(world: World, t: Entity, from: Entity): boolean {
  return t.defId === 'wardForest' && rangeTo(from, t) > TRICK.resinBark.beyond && hasTrick(world, t.owner, 'resinBark');
}

/** Granitkern: Der Steinwächter steht lange genug fest. */
export function rooted(world: World, t: Entity): boolean {
  return t.defId === 'wardRubble' && stillSeconds(world, t) >= TRICK.graniteCore.still && hasTrick(world, t.owner, 'graniteCore');
}

/** Fels in der Brandung: Steht o hinter dem Steinwächter w? (Halbkreis auf der eigenen Seite) */
export function behindRock(world: World, w: Entity, o: Entity): boolean {
  const ahead = (w.pos.x - o.pos.x) * (world.map.hq[w.owner].x < world.map.width / 2 ? 1 : -1);
  return ahead > 0 && sq(ahead) + sq(w.pos.y - o.pos.y) <= sq(TRICK.rockShelter.behind);
}

/** Fels in der Brandung: Deckt ein eigener Steinwächter diesen Verband? Mehrere zählen nicht mehr als einer. */
export function sheltered(world: World, t: Entity): boolean {
  if (!hasTrick(world, t.owner, 'rockShelter')) return false;
  return world.entities.some((w) => w.alive && w.owner === t.owner && w.defId === 'wardRubble' && behindRock(world, w, t));
}

/** Weiter Schirm: Umkreis, den der Schirm dieses Frostwächters deckt. */
export function screenRadius(world: World, e: Entity, base: number): number {
  return e.defId === 'wardSnow' && hasTrick(world, e.owner, 'wideScreen') ? TRICK.wideScreen.radius : base;
}
