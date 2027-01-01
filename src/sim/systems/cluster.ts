import { sq } from '../math';
import type { Entity } from '../entity';
import type { PlayerId, Vec2 } from '../types';
import type { World } from '../world';

/** Eine Gruppe von Gegnern: Mitte (Ort eines Gegners), Gewicht und Gesamtleben im Umkreis. */
export interface Cluster {
  pos: Vec2;
  target: Entity;
  weight: number;
  hp: number;
}

/**
 * Dichteste sichtbare Gegnergruppe (Orbitalschlag, Brechstange, Sprengetopp): Mitte ist immer ein Gegner aus `centers`,
 * gezählt wird, wer höchstens `radius` daneben steht, mit `weight` (Standard: 1 je Verband). Gleichstand: mehr Leben, dann
 * kleinere Kennnummer – kein Zufall.
 */
export function densest(
  world: World, p: PlayerId, radius: number,
  centers: (e: Entity) => boolean,
  weight: (e: Entity) => number = () => 1,
): Cluster | null {
  const foes = world.entities.filter((e) => e.alive && e.owner !== p && e.kind !== 'wall' && weight(e) > 0 && world.isVisibleTo(p, e));
  let best: Cluster | null = null;
  for (const c of foes) {
    if (!centers(c)) continue;
    let w = 0;
    let hp = 0;
    for (const o of foes) {
      if (sq(o.pos.x - c.pos.x) + sq(o.pos.y - c.pos.y) > radius * radius) continue;
      w += weight(o);
      hp += o.hp;
    }
    if (!best || w > best.weight || (w === best.weight && (hp > best.hp || (hp === best.hp && c.id < best.target.id)))) {
      best = { pos: { x: c.pos.x, y: c.pos.y }, target: c, weight: w, hp };
    }
  }
  return best;
}
