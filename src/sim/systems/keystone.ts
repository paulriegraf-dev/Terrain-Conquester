/**
 * Schlusssteine (26.10.): Regeln der Terra-Former- und Myriaden-Einheiten nach der letzten Forschung.
 * Die Zahlen stehen in rules.keystone, die Texte in data/keystones.ts. Hier: Zustand und Ablauf; die Wirkungen im
 * Kampf, in der Zielwahl und in der Bewegung lesen `hasKeystone` an ihrer Stelle.
 */
import { keystoneId } from '../../data/keystones';
import { MOVE_PROFILES } from '../../data/movement';
import { UNITS, lineUnit } from '../../data/units';
import type { UnitId } from '../../data/units';
import type { Entity } from '../entity';
import type { PlayerId } from '../types';
import type { World } from '../world';
import { researchableUnits } from './factory';
import { breakerDeath } from './breaker';

/** Hat Spieler p den Schlussstein dieser Einheitenart? */
export function hasKeystone(world: World, p: PlayerId, unit: string): boolean {
  const r = world.players[p].research;
  // Terra-Former (26.10. spät): ein Schlussstein je Linie – er gilt für Wächter UND Gerufenen.
  return r.includes(keystoneId(unit as UnitId)) || r.includes(keystoneId(lineUnit(unit as UnitId)));
}

/** Auslösung zählen (Statistik nach der Runde). */
export function fireKeystone(world: World, p: PlayerId, unit: string): void {
  const f = world.players[p].stats.keystoneFires;
  f[unit] = (f[unit] ?? 0) + 1;
}

// ------------------------------------------------------------------ Myriaden

/** Beim Tod einer Einheit (mit Täter): Fällt die Brechstange vor dem Sprung, kommt ein Teil ihrer Drohnen frei. */
export function keystoneDeath(world: World, e: Entity): void {
  if (e.breaker) breakerDeath(world, e);
}

/** Teilung: die Battlesphäre zerfällt bei splitAt in zwei Halbsphären. */
export function trySplit(world: World, t: Entity): void {
  if (t.defId !== 'sphere' || !t.alive || t.ks?.split || t.ks?.half || !hasKeystone(world, t.owner, 'sphere')) return;
  const r = world.rules.keystone;
  if (t.hp > r.splitAt * t.maxHp) return;
  const hp = r.splitHp * t.maxHp;
  const ks = (t.ks ??= {});
  ks.split = true;
  ks.half = true;
  t.maxHp = hp;
  t.modelWounds = hp;
  t.hp = hp;
  // Zweite Hälfte darunter; am Kartenrand oder vor Hindernissen darüber (sonst stünde sie außerhalb der Karte).
  const free = (y: number): boolean => world.grid.isPassable(Math.floor(t.pos.x), Math.floor(y), MOVE_PROFILES[t.mover!.profile]);
  const y = [t.pos.y + 0.6, t.pos.y - 0.6].find(free) ?? t.pos.y;
  const twin = world.addUnit(t.owner, UNITS.sphere, { x: t.pos.x, y }, t.mover!.route);
  twin.maxHp = hp;
  twin.modelWounds = hp;
  twin.hp = hp;
  twin.ks = { split: true, half: true };
  twin.mover!.committed = t.mover!.committed;
  twin.mover!.passedWaypoint = t.mover!.passedWaypoint;
  fireKeystone(world, t.owner, 'sphere');
  world.emit({ type: 'split', owner: t.owner, pos: { x: t.pos.x, y: t.pos.y }, halves: [t.id, twin.id] });
}

// ------------------------------------------------------------------ Schlussstein-Fenster (28.10. abends)

/** Kartenmitte (Kartendatum, sonst der mittlere Wegpunkt). */
export function mapCenter(world: World): { x: number; y: number } {
  return world.map.def.center ?? world.map.waypoints.mid;
}

/** Kantenlänge des Mittelfelds (Kartendatum, sonst Regel). */
export function centerSize(world: World): number {
  return world.map.def.centerSize ?? world.rules.keystoneGate.centerSize;
}

/** Wer ist gerade im Mittelfeld? [Spieler 0, Spieler 1] */
export function centerPresence(world: World): [boolean, boolean] {
  const c = mapCenter(world);
  const h = centerSize(world) / 2;
  const inside: [boolean, boolean] = [false, false];
  for (const e of world.entities) {
    if (!e.alive || e.kind !== 'unit' || e.mine) continue;
    if (Math.abs(e.pos.x - c.x) <= h && Math.abs(e.pos.y - c.y) <= h) inside[e.owner] = true;
  }
  return inside;
}

/** Wer hält gerade die Kartenmitte (mindestens ein eigener Verband darin, kein gegnerischer)? null = niemand. */
export function centerHolder(world: World): PlayerId | null {
  const inside = centerPresence(world);
  if (inside[0] && !inside[1]) return 0;
  if (inside[1] && !inside[0]) return 1;
  return null;
}

/** Ein Fenster gutschreiben: Guthaben bis maxCredits, darüber wartet es (pending). */
function grantWindow(world: World, p: PlayerId, early: boolean): void {
  const gate = world.players[p].gate;
  // Alles gewählt (oder schon genug Guthaben dafür): kein Fenster mehr – sonst mahnen Chip und Soldat ins Leere.
  const left = keystoneCardsOf(world, p).filter((c) => !keystoneTaken(world, p, c.upgrades)).length;
  if (gate.credits + gate.pending >= left) return;
  gate.opened++;
  if (early) gate.early++;
  if (gate.credits < world.rules.keystoneGate.maxCredits) gate.credits++;
  else gate.pending++;
  if (gate.openSince < 0 && gate.credits > 0) gate.openSince = world.tick;
  world.emit({ type: 'gate', owner: p, early });
}

/**
 * Fenster öffnen, einmal je Sekunde, alle Zeiten aus Ticks (Lockstep). Regel seit 30.10. (Nutzer):
 * - Takt für beide: `first` (10:00), dann alle `every` s (12:00, 14:00 …). `gate.next` ist das nächste reguläre Fenster.
 * - Die Mitte zählt erst ab `centerFrom` (8:00). Fortschritt +1 je gehaltener Sekunde, ohne Kontrolle leer in `centerDecay` s.
 * - Vor dem ersten Fenster: Wer die Mitte `centerHold` s hält, bekommt sein erstes Fenster sofort; sein 10:00-Fenster entfällt
 *   (nächstes regulär bei 12:00). Der Gegner bekommt seins bei 10:00.
 * - Danach: Hält man die Mitte stabil (voller Fortschritt) `centerLead` s vor dem nächsten Fenster, öffnet es sofort; der Takt
 *   bleibt (das übernächste kommt regulär) – kein aufsummierter Vorsprung.
 */
export function updateGates(world: World): void {
  if (world.tick % world.tps !== 0) return;
  const g = world.rules.keystoneGate;
  const centerOpen = g.center && world.tick >= Math.round(g.centerFrom * world.tps);
  const holder = centerOpen ? centerHolder(world) : null;
  const step = Math.round(g.every * world.tps);
  for (const p of [0, 1] as PlayerId[]) {
    const gate = world.players[p].gate;
    if (world.tick >= gate.next) {
      grantWindow(world, p, false);
      gate.next += step;
    }
    if (holder === p) {
      if (gate.holdSince < 0) gate.holdSince = world.tick;
      const before = gate.hold;
      gate.hold = Math.min(g.centerHold, gate.hold + 1);
      if (before < 20 && gate.hold >= 20) world.emit({ type: 'center', owner: p, held: 20 });
      if (gate.hold >= g.centerHold) {
        const first = Math.round(g.first * world.tps);
        const beforeFirst = gate.opened === 0 && world.tick < first && gate.next === first;
        const lead = gate.next - world.tick <= Math.round(g.centerLead * world.tps);
        if (beforeFirst || (gate.opened > 0 && lead)) {
          grantWindow(world, p, true);
          gate.next += step; // dieses reguläre Fenster ist damit genommen
        }
      }
    } else {
      gate.holdSince = -1;
      gate.hold = Math.max(0, gate.hold - g.centerHold / Math.max(1, g.centerDecay));
    }
  }
}

/** Alle Schlussstein-Upgrades der Fraktion, nach Karte gruppiert (Türen des Technoclans auf einer Karte). */
export function keystoneCardsOf(world: World, p: PlayerId): { unit: UnitId; upgrades: string[] }[] {
  const cards = new Map<UnitId, string[]>();
  for (const u of world.players[p].faction.upgrades) {
    if (!u.keystone) continue;
    const list = cards.get(u.unit) ?? [];
    list.push(u.id);
    cards.set(u.unit, list);
  }
  return [...cards].map(([unit, upgrades]) => ({ unit, upgrades }));
}

/** Ist dieser Schlussstein (oder seine andere Tür) schon gewählt? */
export function keystoneTaken(world: World, p: PlayerId, upgrades: readonly string[]): boolean {
  const r = world.players[p].research;
  return upgrades.some((id) => r.includes(id));
}

/**
 * Wählbare Karten in Anzeige-Reihenfolge: zuerst Einheiten auf dem Feld (meiste lebende Verbände zuerst; Terra-Former:
 * Wächter + Gerufene ihrer Linie), dann mit vorhandener Fabrik, dann der Rest; Gleichstand nach Datenreihenfolge.
 */
export function keystoneChoices(world: World, p: PlayerId): { unit: UnitId; upgrades: string[]; alive: number; factory: boolean }[] {
  const alive = new Map<string, number>();
  for (const e of world.entities) {
    if (!e.alive || e.owner !== p || e.kind !== 'unit') continue;
    const id = e.defId as UnitId;
    if (UNITS[id].former || id === 'mudling') continue; // keine Träger: der Schlussstein gilt für Wächter und Gerufene
    const key = lineUnit(id);
    alive.set(key, (alive.get(key) ?? 0) + 1);
    if (key !== id) alive.set(id, (alive.get(id) ?? 0) + 1);
  }
  const buildable = new Set<string>(researchableUnits(world, p).map((u) => lineUnit(u)));
  return keystoneCardsOf(world, p)
    .filter((c) => !keystoneTaken(world, p, c.upgrades))
    .map((c, order) => ({ ...c, alive: alive.get(c.unit) ?? 0, factory: buildable.has(c.unit), order }))
    .sort((a, b) => (b.alive > 0 ? 1 : 0) - (a.alive > 0 ? 1 : 0) || b.alive - a.alive || Number(b.factory) - Number(a.factory) || a.order - b.order)
    .map(({ order: _o, ...c }) => c);
}

/** Darf Spieler p diesen Schlussstein jetzt wählen? */
export function checkKeystone(world: World, p: PlayerId, upgradeId: string): { ok: true; cost: number } | { ok: false; reason: string } {
  const pl = world.players[p];
  const u = pl.faction.upgrades.find((x) => x.id === upgradeId);
  if (!u || !u.keystone) return { ok: false, reason: 'Kein Schlussstein' };
  if (pl.research.includes(u.id)) return { ok: false, reason: 'Schon gewählt' };
  if (u.fork && pl.faction.upgrades.some((x) => x.fork === u.fork && x.id !== u.id && pl.research.includes(x.id))) return { ok: false, reason: 'Die andere Tür ist schon gewählt' };
  if (pl.gate.credits <= 0) {
    const next = Math.max(0, Math.ceil((pl.gate.next - world.tick) / world.tps));
    return { ok: false, reason: `Kein Schlussstein-Fenster offen – das nächste in ${Math.floor(next / 60)}:${String(next % 60).padStart(2, '0')}` };
  }
  const cost = world.rules.keystoneGate.cost;
  if (pl.energy < cost) return { ok: false, reason: `Zu wenig Energie (${cost} nötig)` };
  return { ok: true, cost };
}

/** Schlussstein wählen: sofort wirksam, verbraucht ein Guthaben; ein wartendes Fenster rückt nach. */
export function chooseKeystone(world: World, p: PlayerId, upgradeId: string): { ok: true } | { ok: false; reason: string } {
  const c = checkKeystone(world, p, upgradeId);
  if (!c.ok) return c;
  const pl = world.players[p];
  const gate = pl.gate;
  pl.energy -= c.cost;
  gate.credits--;
  gate.bought++;
  gate.byKeystone[upgradeId] = gate.bought;
  gate.chosen.push({ upgrade: upgradeId, tick: world.tick });
  if (gate.pending > 0) {
    gate.pending--;
    gate.credits++;
  }
  gate.openSince = gate.credits > 0 ? world.tick : -1;
  pl.research.push(upgradeId);
  pl.stats.research++;
  pl.stats.decisions++;
  pl.stats.keystoneAt.push(world.tick / world.tps / 60);
  world.emit({ type: 'keystone', owner: p, upgrade: upgradeId });
  return { ok: true };
}

/** Welcher Schlussstein gilt für diese Einheitenart (eigene Wahl, Tür oder Linie)? null = keiner. */
export function keystoneUpgradeOf(world: World, p: PlayerId, unit: UnitId): string | null {
  const r = world.players[p].research;
  const own = keystoneId(unit);
  const line = keystoneId(lineUnit(unit));
  return r.find((id) => id === own || id === line || id.startsWith(`${own}-`)) ?? null;
}

/**
 * Kennt `viewer` den Schlussstein von `owner`? Eigene immer; gegnerische nach revealDelay s oder, wenn ein Spähbericht
 * nach der Wahl angekommen ist, sofort.
 */
export function keystoneKnown(world: World, viewer: PlayerId, owner: PlayerId, upgradeId: string): boolean {
  if (viewer === owner) return true;
  const c = world.players[owner].gate.chosen.find((x) => x.upgrade === upgradeId);
  if (!c) return world.players[owner].research.includes(upgradeId); // ältere Partien / Tests ohne Wahl-Eintrag
  if (world.tick - c.tick >= world.rules.keystoneGate.revealDelay * world.tps) return true;
  const rep = world.players[viewer].scout.last;
  return !!rep && rep.tick >= c.tick;
}
