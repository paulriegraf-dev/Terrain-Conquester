/**
 * Kniffe der Myriaden (Regeln: docs/ausbau/vorschlag-c-kniffe.md, Zahlen: TRICK in tricks.ts).
 * Was je Tick läuft, steht in `updateMyriadenTricks` (aus updateMyr); den Rest fragen die Systeme an ihrer Stelle ab.
 * Rollschild liegt in trickDamageTaken (tricks.ts), Bollwerk in landFlights (myr.ts).
 */
import { UNITS } from '../../data/units';
import type { Entity } from '../entity';
import { sq } from '../math';
import type { PlayerId, Vec2 } from '../types';
import type { World } from '../world';
import { controllerAt } from './influence';
import { rangeTo } from './targeting';
import { TRICK, hasTrick, reveal } from './tricks';

const near = (a: Vec2, b: Vec2, r: number): boolean => sq(a.x - b.x) + sq(a.y - b.y) <= r * r;

export function updateMyriadenTricks(world: World): void {
  for (const e of world.entities) {
    if (!e.alive || e.kind !== 'unit') continue;
    switch (e.defId) {
      case 'hound':
        // Weiter Kreis: Heilung, Marschtempo, Altersschutz und letzter Heilstoß lesen alle diesen Umkreis.
        if (hasTrick(world, e.owner, 'wideCircle')) e.support!.radius = Math.max(e.support!.radius, TRICK.wideCircle.radius);
        if (world.tick % world.rules.visionEvery === 0 && hasTrick(world, e.owner, 'scent')) scent(world, e);
        break;
      case 'myrcannon':
        // Nahabwehr: die Ladezeit läuft doppelt so schnell ab (Würfe und Steine).
        if (e.weapon && e.weapon.ready > 1 && closeGuard(world, e)) e.weapon.ready--;
        break;
      case 'catapult':
        if (world.tick % world.rules.visionEvery === 0 && hasTrick(world, e.owner, 'longThrow')) longReach(world, e);
        break;
      case 'sphere':
        if (hasTrick(world, e.owner, 'spareParts')) spareParts(world, e);
        break;
    }
  }
}

// ------------------------------------------------------------------ Drohnen

/** Ruhemodus: seit `calm` s weder geschossen noch getroffen worden, im eigenen Gebiet. */
export function resting(world: World, e: Entity): boolean {
  if (e.defId !== 'drone' || !hasTrick(world, e.owner, 'rest')) return false;
  if (e.combatTick !== undefined && world.tick - e.combatTick < TRICK.rest.calm * world.tps) return false;
  return controllerAt(world, world.grid.index(Math.floor(e.pos.x), Math.floor(e.pos.y))) === e.owner;
}

/** Übertakten: gerade im Kampf (geschossen oder getroffen worden). */
export function overclocking(world: World, e: Entity): boolean {
  return e.defId === 'drone' && e.combatTick !== undefined && world.tick - e.combatTick < TRICK.overclock.combat * world.tps && hasTrick(world, e.owner, 'overclock');
}

/** So schnell läuft die Lebensuhr (1 = normal). */
export function clockRate(world: World, e: Entity): number {
  return resting(world, e) ? 0 : overclocking(world, e) ? TRICK.overclock.aging : 1;
}

/** Feuerrate mit Übertakten: auf die Todeswut obendrauf, zusammen höchstens × max. */
export function overclocked(world: World, e: Entity, rate: number): number {
  const O = TRICK.overclock;
  return e.defId === 'drone' && hasTrick(world, e.owner, 'overclock') ? Math.max(rate, Math.min(O.max, rate * O.fireRate)) : rate;
}

/** Ausschlachten: Fällt `dead`, läuft die Uhr der gegnerischen Drohnen daneben zurück. */
export function scavenge(world: World, dead: Entity): void {
  const p: PlayerId = dead.owner === 0 ? 1 : 0;
  if (!hasTrick(world, p, 'scavenge')) return;
  const S = TRICK.scavenge;
  for (const e of world.entities) {
    if (!e.alive || e.owner !== p || e.defId !== 'drone' || !e.lifespan || !near(e.pos, dead.pos, S.radius)) continue;
    e.lifespan.age = Math.max(0, e.lifespan.age - S.seconds * world.tps);
    world.emit({ type: 'parts', owner: p, what: 'scavenge', entity: e.id, from: { x: dead.pos.x, y: dead.pos.y }, to: { x: e.pos.x, y: e.pos.y } });
  }
}

// ------------------------------------------------------------------ Hund

/** Witterung: Was er mit eigenen Augen sieht, bleibt eine Weile sichtbar – Aufgedecktes verlängert sich nicht selbst. */
function scent(world: World, e: Entity): void {
  const until = world.tick + TRICK.scent.seconds * world.tps;
  for (const o of world.entities) {
    if (o.alive && o.kind === 'unit' && o.owner !== e.owner && near(o.pos, e.pos, e.vision) && world.seenBy(e.owner, o)) reveal(o, e.owner, until);
  }
}

// ------------------------------------------------------------------ Sprengetopp

/** Anlauf: Tempo auf den letzten Kacheln, sobald er sich opfert (keine Ladung mehr oder Anlauf des Schlusssteins). */
export function dashFactor(world: World, e: Entity, target: Entity | undefined): number {
  if (e.defId !== 'bomber' || !target?.alive || ((e.charges ?? 0) > 0 && e.ks?.sprint === undefined)) return 1;
  return hasTrick(world, e.owner, 'dash') && rangeTo(e, target) <= TRICK.dash.reach ? TRICK.dash.speed : 1;
}

/** Landepunkte des nächsten Wurfs: eine Ladung aufs Ziel – mit Bündelwurf alle auf einmal, im Kreuz darum. */
export function volleySpread(world: World, e: Entity, t: Entity): Vec2[] {
  if (!hasTrick(world, e.owner, 'volley')) return [{ x: t.pos.x, y: t.pos.y }];
  const r = TRICK.volley.spread;
  const cross: [number, number][] = [[r, 0], [-r, 0], [0, r], [0, -r]];
  return Array.from({ length: e.charges ?? 1 }, (_, k) => ({ x: t.pos.x + cross[k % 4]![0], y: t.pos.y + cross[k % 4]![1] }));
}

// ------------------------------------------------------------------ Myr-Kanone

/** Säuregeschoss: Lache am Einschlag. Trifft es eine eigene Lache, frischt es sie auf (kein Stapel). */
export function acidField(world: World, p: PlayerId, at: Vec2): void {
  if (!hasTrick(world, p, 'acid')) return;
  const A = TRICK.acid;
  const until = world.tick + A.seconds * world.tps;
  const old = world.groundFields.find((f) => f.owner === p && world.tick < f.until && near(f.pos, at, A.radius / 2));
  if (old) old.until = until;
  else world.groundFields.push({ owner: p, pos: { x: at.x, y: at.y }, radius: A.radius, until });
}

/** Nahabwehr: Steht ein sichtbarer Gegner zu nah? */
export function closeGuard(world: World, e: Entity): boolean {
  return e.defId === 'myrcannon' && hasTrick(world, e.owner, 'closeGuard') &&
    world.entities.some((o) => o.alive && o.kind === 'unit' && o.owner !== e.owner && !o.mine && rangeTo(e, o) < TRICK.closeGuard.radius && world.isVisibleTo(e.owner, o));
}

// ------------------------------------------------------------------ Katapult

/** Weitwurf: Mit Ladung und einem Gegner in Wurfweite zielt das Katapult so weit, wie Verspotter fliegen – sonst gilt die Steinreichweite. */
function longReach(world: World, e: Entity): void {
  const w = e.weapon;
  if (!w) return;
  const far = UNITS.catapult.launch!.range + TRICK.longThrow.range;
  const throwing = e.launcher!.load > 0 &&
    world.entities.some((o) => o.alive && o.kind === 'unit' && o.owner !== e.owner && !o.mine && rangeTo(e, o) <= far && world.isVisibleTo(e.owner, o));
  const range = throwing ? far : w.baseDef.range;
  if (w.def.range !== range) w.def = { ...w.def, range };
}

// ------------------------------------------------------------------ Battlesphäre

/** Ersatzteile: Angeschlagen baut sie den ältesten Drohnen-Verband daneben ein, dessen frische Zeit vorbei ist, und heilt um dessen Leben. */
function spareParts(world: World, e: Entity): void {
  const S = TRICK.spareParts;
  if (e.hp >= S.below * e.maxHp || world.tick < (e.trk?.nextParts ?? 0)) return;
  let old: Entity | null = null;
  for (const o of world.entities) {
    // Wer gerade zur Brechstange verschmilzt, bleibt dort.
    if (!o.alive || o.owner !== e.owner || o.defId !== 'drone' || o.fuse !== undefined || !o.lifespan || !near(o.pos, e.pos, S.radius)) continue;
    if (o.lifespan.age <= o.lifespan.fresh * world.tps) continue;
    if (!old || o.lifespan.age > old.lifespan!.age || (o.lifespan.age === old.lifespan!.age && o.id < old.id)) old = o;
  }
  if (!old) return;
  (e.trk ??= { still: world.tick, lastPos: { x: e.pos.x, y: e.pos.y } }).nextParts = world.tick + S.every * world.tps;
  e.hp = Math.min(e.maxHp, e.hp + old.hp);
  world.emit({ type: 'parts', owner: e.owner, what: 'spare', entity: e.id, from: { x: old.pos.x, y: old.pos.y }, to: { x: e.pos.x, y: e.pos.y } });
  world.destroy(old, null);
}
