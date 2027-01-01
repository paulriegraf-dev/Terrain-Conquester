/** Kniffe des Technoclans (Regeln: docs/ausbau/vorschlag-c-kniffe.md Abschnitt 3, Zahlen: TRICK in tricks.ts). */
import { UNITS } from '../../data/units';
import type { UnitId, WeaponDef } from '../../data/units';
import type { Entity } from '../entity';
import { dist, distToRect } from '../math';
import { otherPlayer } from '../types';
import type { PlayerId, Vec2 } from '../types';
import type { PendingProjectile, World } from '../world';
import { applyHits, blastShots, collect, damagePerWound } from './combat';
import type { Hit } from './combat';
import { defenseOf, woundsPerShot } from './hitmath';
import { giveHull, hullOf } from './hull';
import { gripped } from './ksTerraformer';
import { TRICK, hasTrick } from './tricks';

/** Aufgedeckte Stelle im Nebel (Letztes Signal, Leuchtmunition). `lit` = zuletzt gezündet (Tick). */
export interface Flare {
  owner: PlayerId;
  kind: 'signal' | 'flare';
  pos: Vec2;
  radius: number;
  lit: number;
  until: number;
}

/** Zweiter Schlag: schlägt zum Tick `land` noch einmal ein. Schüsse und Anteil sind schon auf den Nachschlag gekürzt. */
export interface Echo {
  owner: PlayerId;
  by: Entity;
  pos: Vec2;
  land: number;
  shots: number;
  share: number;
  blast: number | undefined;
  bonus: number;
  wdef: WeaponDef;
}

const memo = (world: World, e: Entity): NonNullable<Entity['trk']> => (e.trk ??= { still: world.tick, lastPos: { x: e.pos.x, y: e.pos.y } });
const ready = (world: World, e: Entity): boolean => world.tick >= (e.trk?.nextCall ?? 0);
const rest = (world: World, e: Entity, seconds: number): void => void (memo(world, e).nextCall = world.tick + seconds * world.tps);

/** Einmal je Tick: abgelaufene Lichter löschen, Heilwelle, Notschild, Stampfer. */
export function updateTechnoclanTricks(world: World): void {
  if (world.flares.length) world.flares = world.flares.filter((f) => world.tick < f.until);
  const hits: Hit[] = [];
  for (const e of world.entities) {
    if (!e.alive || (e.defId !== 'nanomedic' && e.defId !== 'colossus') || !ready(world, e)) continue;
    if (e.defId === 'colossus') {
      if (hasTrick(world, e.owner, 'stomp')) stomp(world, e, hits);
    } else if (hasTrick(world, e.owner, 'healWave')) healWave(world, e);
    else if (hasTrick(world, e.owner, 'rescueShield')) rescueShield(world, e);
  }
  if (hits.length) applyHits(world, hits);
}

/** Heilwelle: bleibt geladen, bis im Umkreis jemand verletzt ist. */
function healWave(world: World, e: Entity): void {
  const W = TRICK.healWave;
  const hurt = world.entities.filter((o) => o.alive && o.kind === 'unit' && o.owner === e.owner && o.hp < o.maxHp && dist(o.pos, e.pos) <= W.radius);
  if (hurt.length === 0) return;
  for (const o of hurt) o.hp = Math.min(o.maxHp, o.hp + W.heal);
  rest(world, e, W.every);
  world.emit({ type: 'tcTrick', what: 'wave', owner: e.owner, pos: { x: e.pos.x, y: e.pos.y }, entity: e.id, ids: hurt.map((o) => o.id) });
}

/** Notschild: für den am schwersten angeschlagenen Verband im Umkreis, der gerade kämpft. */
function rescueShield(world: World, e: Entity): void {
  const R = TRICK.rescueShield;
  let worst: Entity | null = null;
  for (const o of world.entities) {
    if (!o.alive || o.kind !== 'unit' || o.owner !== e.owner || o === e || o.hp >= o.maxHp * R.below) continue;
    if (o.combatTick === undefined || world.tick - o.combatTick > world.tps || hullOf(world, o) || dist(o.pos, e.pos) > R.radius) continue;
    if (!worst || o.hp / o.maxHp < worst.hp / worst.maxHp) worst = o; // Gleichstand: kleinere Kennnummer (Listenfolge)
  }
  if (!worst) return;
  giveHull(world, worst, 'rescue', R.points, R.seconds);
  rest(world, e, R.every);
}

/** Stampfer: trifft alle Gegner direkt am Koloss. Eine Mine allein löst ihn nicht aus, die Fläche räumt sie aber mit. */
function stomp(world: World, e: Entity, hits: Hit[]): void {
  const S = TRICK.stomp;
  if ((e.stunnedUntil !== undefined && world.tick < e.stunnedUntil) || gripped(world, e)) return;
  const near = world.entities.filter((o) => o.alive && o.kind === 'unit' && o.owner !== e.owner && dist(o.pos, e.pos) <= S.radius);
  if (near.every((o) => o.mine)) return;
  for (const o of near) hits.push({ target: o, wounds: 1, damage: S.damage, attacker: e.owner, src: e.defId, whole: true });
  rest(world, e, S.every);
  world.emit({ type: 'tcTrick', what: 'stomp', owner: e.owner, pos: { x: e.pos.x, y: e.pos.y }, entity: e.id });
}

// ------------------------------------------------------------------ Treffer

/** Das Hauptziel eines Geschosses ist getroffen (nicht abgeprallt): Fangschuss, Qualm, Abpraller. */
export function struckTechnoclan(world: World, p: PendingProjectile, t: Entity, live: Entity | undefined, hits: Hit[]): void {
  killShot(world, p, t, hits);
  if (p.src !== 'plasma') return;
  if (t.kind === 'unit' && hasTrick(world, p.attacker, 'smoke')) t.haze = world.tick + TRICK.smoke.seconds * world.tps;
  if (live && hasTrick(world, p.attacker, 'arc')) arc(world, p, t, live, hits);
}

/** Fangschuss: Ein Getroffener unter der Schwelle fällt. Im Schienenschuss gilt das für jeden auf der Linie. */
export function killShot(world: World, p: PendingProjectile, t: Entity, hits: Hit[]): void {
  if (p.src !== 'sniper' || t.kind !== 'unit' || t.hp >= t.maxHp * TRICK.killShot.below) return;
  if (!hasTrick(world, p.attacker, 'killShot') || UNITS[t.defId as UnitId].hero) return;
  hits.push({ target: t, wounds: 1, damage: t.hp, attacker: p.attacker, src: p.src, whole: true });
  world.emit({ type: 'tcTrick', what: 'kill', owner: p.attacker, pos: { x: t.pos.x, y: t.pos.y }, entity: t.id, to: p.from });
}

/** Abpraller: ein Überschlag je Salve (Plasmawerfer feuern ein Geschoss) auf den nächsten Gegner außerhalb der Fläche, ohne Brand. */
function arc(world: World, p: PendingProjectile, t: Entity, live: Entity, hits: Hit[]): void {
  const A = TRICK.arc;
  let next: Entity | null = null;
  let best = Infinity;
  for (const o of world.entities) {
    if (!o.alive || o.kind !== 'unit' || o.owner === p.attacker || o === t || o.mine) continue; // Minen räumt nur Fläche
    const d = dist(o.pos, p.point) - o.radius;
    if (d <= (p.wdef.splash ?? 0) || d > A.reach || d >= best) continue; // Gleichstand: kleinere Kennnummer (Listenfolge)
    next = o;
    best = d;
  }
  if (!next) return;
  const damage = p.dpw0 > 0 ? (p.damage * damagePerWound(world, live, next)) / p.dpw0 : p.damage;
  collect(live.weapon!.acc, next, p.shots * A.share * woundsPerShot(p.wdef, defenseOf(world, next, live), p.bonus), damage, p.attacker, hits, p.src);
  world.emit({ type: 'tcTrick', what: 'arc', owner: p.attacker, pos: { x: t.pos.x, y: t.pos.y }, to: { x: next.pos.x, y: next.pos.y }, ids: [t.id, next.id] });
}

/** Qualm: So viel schlechter trifft dieser Verband gerade. */
export function hazeMalus(world: World, e: Entity): number {
  return e.haze !== undefined && world.tick < e.haze ? TRICK.smoke.worse : 0;
}

// ------------------------------------------------------------------ Batterie

/** Ein Geschoss der Batterie ist eingeschlagen, auch ohne Ziel: Leuchtmunition, Zweiter Schlag (je Salve einer). */
export function impactTechnoclan(world: World, p: PendingProjectile, live: Entity | undefined): void {
  if (p.src !== 'battery') return;
  if (hasTrick(world, p.attacker, 'flare')) lightUp(world, p.attacker, 'flare', p.point, TRICK.flare.radius, TRICK.flare.seconds);
  if (!live || !hasTrick(world, p.attacker, 'secondStrike')) return;
  const S = TRICK.secondStrike;
  let s = world.echoes.find((x) => x.by === live);
  if (!s) {
    s = { owner: p.attacker, by: live, pos: { x: p.point.x, y: p.point.y }, land: world.tick + S.delay * world.tps, shots: 0, share: 0, blast: p.blast, bonus: p.bonus, wdef: p.wdef };
    world.echoes.push(s);
    world.emit({ type: 'tcTrick', what: 'echo', owner: s.owner, pos: s.pos, until: s.land });
  }
  s.shots += p.shots * S.share;
  s.share += p.share * S.share;
}

/** Zweiter Schlag: trifft alles, was jetzt an der Stelle steht, auch Gebäude und Wälle. */
export function landEchoes(world: World, hits: Hit[]): void {
  if (world.echoes.length === 0) return;
  const r = TRICK.secondStrike.radius;
  for (const s of world.echoes) {
    if (world.tick < s.land) continue;
    for (const o of world.entities) {
      if (!o.alive || o.owner === s.owner || (o.shieldUntil !== undefined && world.tick < o.shieldUntil)) continue;
      if ((o.rect ? distToRect(s.pos, o.rect) : dist(o.pos, s.pos) - o.radius) > r) continue;
      const damage = damagePerWound(world, s.by, o);
      const shots = s.shots + blastShots(s.blast, o) * s.share;
      if (damage > 0) collect(s.by.weapon!.acc, o, shots * woundsPerShot(s.wdef, defenseOf(world, o, s.by), s.bonus), damage, s.owner, hits, s.by.defId);
    }
  }
  world.echoes = world.echoes.filter((s) => world.tick < s.land);
}

/** Stelle aufdecken. Ein Licht höchstens 1 Kachel daneben brennt weiter; alle 2 s ist dort eine neue Kugel zu sehen. */
function lightUp(world: World, owner: PlayerId, kind: Flare['kind'], pos: Vec2, radius: number, seconds: number): void {
  const until = world.tick + seconds * world.tps;
  let f = world.flares.find((x) => x.owner === owner && x.kind === kind && dist(x.pos, pos) <= 1);
  if (!f) world.flares.push((f = { owner, kind, pos: { x: pos.x, y: pos.y }, radius, lit: -Infinity, until }));
  f.until = until;
  if (world.tick - f.lit < 2 * world.tps) return;
  f.lit = world.tick;
  world.emit({ type: 'tcTrick', what: kind, owner, pos: f.pos, until });
}

// ------------------------------------------------------------------ Koloss, Technogunner, Hover Scout

/** Volle Ladung: Ist die Feuerpause lang genug? */
export function loaded(world: World, e: Entity): boolean {
  return e.defId === 'colossus' && hasTrick(world, e.owner, 'fullCharge') && world.tick - (e.trk?.shotAt ?? e.bornTick) >= TRICK.fullCharge.pause * world.tps;
}

/** Faktor auf die Schüsse der Salve, die e gerade abfeuert; merkt sich den Schuss. */
export function salvoFactor(world: World, e: Entity): number {
  if (e.defId !== 'colossus' || !hasTrick(world, e.owner, 'fullCharge')) return 1;
  const full = loaded(world, e);
  memo(world, e).shotAt = world.tick;
  if (!full) return 1;
  world.emit({ type: 'tcTrick', what: 'charged', owner: e.owner, pos: { x: e.pos.x, y: e.pos.y }, entity: e.id });
  return TRICK.fullCharge.factor;
}

/** Etwas ist gefallen: Letztes Signal des Scouts, Nachsetzen der Technogunner, deren Ziel es war. */
export function fallenTechnoclan(world: World, e: Entity): void {
  if (e.defId === 'hoverscout' && hasTrick(world, e.owner, 'lastSignal')) lightUp(world, e.owner, 'signal', e.pos, TRICK.lastSignal.radius, TRICK.lastSignal.seconds);
  const foe = otherPlayer(e.owner);
  if (!hasTrick(world, foe, 'followUp')) return;
  for (const g of world.entities) {
    if (g.alive && g.owner === foe && g.defId === 'gunner' && g.weapon?.targetId === e.id) memo(world, g).surge = world.tick + TRICK.followUp.seconds * world.tps;
  }
}

/** Nachsetzen: läuft der Schub gerade? */
export function surging(world: World, e: Entity): boolean {
  return e.trk?.surge !== undefined && world.tick < e.trk.surge;
}
