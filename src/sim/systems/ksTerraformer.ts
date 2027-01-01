/**
 * Schlusssteine der Terra-Former (Regeln: docs/ausbau/vorschlag-b3-terraformer.md, Zahlen: rules.keystone.tf).
 * Je Linie eine Regel für Wächter und Gerufenen, überall gültig. Versinken steht in mud.ts.
 */
import type { WeaponDef } from '../../data/units';
import { UNITS } from '../../data/units';
import type { Entity } from '../entity';
import { distToRect, sq } from '../math';
import type { PlayerId } from '../types';
import type { World } from '../world';
import { fireKeystone, hasKeystone } from './keystone';
import { homeStep } from './movement';

/** Ein Geschoss von `src` hat t getroffen (auch als Flächenopfer): Wurzelgriff und Vereisung. */
export function hitTerraformer(world: World, attacker: PlayerId, src: string, t: Entity): void {
  const r = world.rules.keystone.tf;
  if ((src === 'wardForest' || src === 'specialForest') && hasKeystone(world, attacker, src)) {
    if (t.root && world.tick < t.root.immuneUntil) return; // noch fest oder gerade erst frei
    const until = world.tick + Math.round(r.gripSeconds * world.tps);
    t.root = { seconds: 0, last: world.tick, until, immuneUntil: until + Math.round(r.gripFree * world.tps), hitBonus: UNITS.specialForest.root!.hitBonus, grip: true };
    fireKeystone(world, attacker, 'wardForest');
    world.emit({ type: 'rooted', owner: t.owner, pos: { x: t.pos.x, y: t.pos.y } });
  } else if ((src === 'wardSnow' || src === 'specialSnow') && hasKeystone(world, attacker, src)) {
    if (!t.frail || world.tick >= t.frail.until) fireKeystone(world, attacker, 'wardSnow');
    t.frail = { until: world.tick + Math.round(r.iceSeconds * world.tps), factor: r.iceFactor };
  }
}

/** Im Wurzelgriff: kann weder laufen noch schießen. */
export function gripped(world: World, e: Entity): boolean {
  return !!e.root?.grip && world.tick < e.root.until;
}

/** Vereisung: Schadensfaktor auf alles, was dieser Verband abbekommt (1 = nicht vereist). */
export function frailFactor(world: World, e: Entity): number {
  return e.frail && world.tick < e.frail.until ? e.frail.factor : 1;
}

/** Erschütterung: Die Waffen von Steinwächter und Frontbrecher haben Fläche, auch gegen Wälle, Gebäude und das HQ. */
export function quakeWeapon(world: World, e: Entity, w: WeaponDef): WeaponDef {
  if ((e.defId !== 'wardRubble' && e.defId !== 'specialRubble') || !hasKeystone(world, e.owner, e.defId)) return w;
  const r = world.rules.keystone.tf;
  return { ...w, splash: Math.max(w.splash ?? 0, e.defId === 'wardRubble' ? r.quakeWard : r.quakeSummon), quake: true };
}

/** Je Tick (aus updateTerraform, vor Zielwahl und Bewegung): Heimkehr der Wiesen-Linie. */
export function updateTerraKeystones(world: World): void {
  for (const e of world.entities) {
    if (!e.alive || (e.defId !== 'wardMeadow' && e.defId !== 'specialMeadow')) continue;
    if (e.ks?.retreat || (e.hp < world.rules.keystone.tf.homeAt * e.maxHp && hasKeystone(world, e.owner, e.defId))) homecoming(world, e);
  }
}

/**
 * Heimkehr: unter der Schwelle auf der eigenen Lane zurück (movement.ts, homeStep), bis der Verband weit genug hinter der
 * Front und kein Gegner nah ist, dort voll heilen, dann gilt wieder die Haltung der Lane. Kommt beim Heilen ein Gegner nah,
 * geht es weiter zurück, äußerstenfalls bis ans HQ. Auf dem Weg und beim Heilen schießt er nicht (targeting.ts).
 */
function homecoming(world: World, e: Entity): void {
  const r = world.rules.keystone.tf;
  const ks = (e.ks ??= {});
  const m = e.mover!;
  if (!ks.retreat) {
    ks.retreat = 'back';
    ks.turnX = e.pos.x;
    fireKeystone(world, e.owner, 'wardMeadow');
  }
  const step = homeStep(world, e);
  const atEnd = distToRect(e.pos, world.map.hq[e.owner]) <= 1.5 || (step.x === 0 && step.y === 0);
  if (!atEnd && (foeNear(world, e, r.homeSafe) || (ks.retreat === 'back' && behindFront(world, e) < r.homeBehind))) {
    ks.retreat = 'back';
    return;
  }
  if (ks.retreat === 'back') {
    ks.retreat = 'heal';
    ks.healFrom = e.hp;
  }
  e.hp = Math.min(e.maxHp, e.hp + (e.maxHp - ks.healFrom!) / (r.homeHeal * world.tps));
  if (e.hp < e.maxHp - 1e-6) return;
  e.hp = e.maxHp;
  ks.retreat = null;
  m.committed = false;
  m.passedWaypoint = false;
}

/** Abstand (Kacheln, längs der Lane) hinter dem vordersten kämpfenden eigenen Verband der Lane; kämpft keiner: hinter dem Ort des Umkehrens. */
function behindFront(world: World, e: Entity): number {
  const dir = world.map.hq[e.owner].x < world.map.width / 2 ? 1 : -1;
  let front = -Infinity;
  for (const o of world.entities) {
    if (!o.alive || o.owner !== e.owner || !o.weapon || o.ks?.retreat || o.mover?.route !== e.mover!.route) continue;
    front = Math.max(front, o.pos.x * dir);
  }
  return (front > -Infinity ? front : e.ks!.turnX! * dir) - e.pos.x * dir;
}

/** Steht ein sichtbarer gegnerischer Verband höchstens r Kacheln entfernt? */
function foeNear(world: World, e: Entity, r: number): boolean {
  return world.entities.some((o) => o.alive && o.kind === 'unit' && o.owner !== e.owner && sq(o.pos.x - e.pos.x) + sq(o.pos.y - e.pos.y) <= r * r && world.isVisibleTo(e.owner, o));
}
