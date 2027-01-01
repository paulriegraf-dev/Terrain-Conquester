import type { UnitId } from '../data/units';
import { UNITS } from '../data/units';
import type { keystoneChoices } from '../sim/systems/keystone';
import type { PlayerId } from '../sim/types';
import type { World } from '../sim/world';

type Choice = ReturnType<typeof keystoneChoices>[number];

/** Was die KI vom Gegner gesehen hat (Verbände je Panzerung). */
export interface SeenArmor {
  infantry: number;
  light: number;
  heavy: number;
}

/**
 * Schlussstein-Wahl der KI: Punkte je Karte, höchste gewinnt, bei Gleichstand die Reihenfolge der Daten.
 * Grundlage sind die eigenen lebenden Verbände, denn ein Stein ohne Träger bewirkt nichts.
 */
export function pickKeystoneCard(world: World, p: PlayerId, choices: readonly Choice[], seen: SeenArmor): Choice | null {
  const order = world.players[p].faction.upgrades.filter((u) => u.keystone).map((u) => u.unit);
  const list = [...choices].sort((a, b) => order.indexOf(a.unit) - order.indexOf(b.unit));
  let best: Choice | null = null;
  let bestScore = -1;
  for (const c of list) {
    const s = score(world, p, c, seen);
    if (s > bestScore) {
      best = c;
      bestScore = s;
    }
  }
  return best;
}

function score(world: World, p: PlayerId, c: Choice, seen: SeenArmor): number {
  // Wiederaufbau bringt seine Heiler selbst mit: jede Kaserne zählt wie ein lebender.
  if (c.unit === 'nanomedic') return 2 * Math.max(c.alive, world.entities.filter((e) => e.alive && e.owner === p && e.defId === 'barracks').length);
  if (c.alive === 0 && !c.factory) return 0;
  const all = Math.max(1, seen.infantry + seen.light + seen.heavy);
  const foe = world.players[p === 0 ? 1 : 0].faction.id;
  switch (c.unit) {
    // Technoclan: ein Scout je Lane genügt; Plasma gegen Schwere, Walze gegen Infanterie, Schild gegen gezielte Schüsse.
    case 'hoverscout':
      return 2 * c.alive + (c.factory ? 1 : 0);
    case 'plasma':
      return c.alive * (seen.heavy / all >= 0.4 ? 1.5 : 1);
    case 'colossus':
      return c.alive * (seen.infantry / all >= 0.4 ? 1.5 : 1);
    case 'gunner':
      return c.alive * (foe === 'myriaden' ? 0.5 : 1.5);
    // Myriaden: Hund und Kanone wirken je Lane, drei Drohnen-Verbände geben eine Brechstange.
    case 'drone':
      return c.alive / 3;
    case 'bomber':
      return 0.7 * c.alive;
    case 'hound':
    case 'myrcannon':
      return 3 * lanesWith(world, p, c.unit);
    // Terra-Former: gegen Schwere eher Matsch, gegen Masse eher Geröll.
    case 'wardMud':
      return c.alive + (c.factory ? 0.2 : 0) + (seen.heavy > seen.infantry + seen.light ? 0.5 : 0);
    case 'wardRubble':
      return c.alive + (c.factory ? 0.2 : 0) + (seen.heavy > seen.infantry + seen.light ? 0 : 0.5);
    default:
      return c.alive + (UNITS[c.unit].former || c.factory ? 0.2 : 0);
  }
}

/** Auf wie vielen Lanes lebt ein eigener Verband dieser Art? */
function lanesWith(world: World, p: PlayerId, unit: UnitId): number {
  const lanes = new Set<string>();
  for (const e of world.entities) if (e.alive && e.owner === p && e.defId === unit && e.mover) lanes.add(e.mover.route);
  return lanes.size;
}
