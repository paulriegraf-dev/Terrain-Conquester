import type { Entity } from '../entity';
import type { World } from '../world';

/**
 * Schutzhülle (Kniffe, 01.01.2027): fängt Schaden ab, bis sie verbraucht oder abgelaufen ist. Ein Verband trägt höchstens eine.
 * 'rescue' = Notschild (Nano-Heiler), 'bulwark' = Bollwerk (Verspotter, unverwundbar), 'crust' = Schlammkruste (Schlammwerfer).
 */
export type HullKind = 'rescue' | 'bulwark' | 'crust';

/** Hülle geben. `points` fehlt = fängt alles ab, `seconds` fehlt = hält, bis sie verbraucht ist. false = er trägt schon eine. */
export function giveHull(world: World, e: Entity, kind: HullKind, points?: number, seconds?: number): boolean {
  if (hullOf(world, e)) return false;
  e.hull = { kind, left: points ?? -1, until: seconds === undefined ? -1 : world.tick + Math.round(seconds * world.tps) };
  world.emit({ type: 'hull', owner: e.owner, entity: e.id, kind, pos: { x: e.pos.x, y: e.pos.y }, broke: false });
  return true;
}

/** Die Hülle, solange sie hält. */
export function hullOf(world: World, e: Entity): Entity['hull'] {
  return e.hull && (e.hull.until < 0 || world.tick < e.hull.until) ? e.hull : undefined;
}

/** Schaden durch die Hülle schicken: was übrig bleibt, trifft den Verband. */
export function throughHull(world: World, e: Entity, damage: number): number {
  const h = hullOf(world, e);
  if (!h || damage <= 0) return damage;
  if (h.left < 0) return 0;
  const taken = Math.min(h.left, damage);
  h.left -= taken;
  if (h.left <= 1e-6) {
    e.hull = undefined;
    world.emit({ type: 'hull', owner: e.owner, entity: e.id, kind: h.kind, pos: { x: e.pos.x, y: e.pos.y }, broke: true });
  }
  return damage - taken;
}
