import { sq } from '../math';
import { surgeFactor } from './purchases';
import { RING16 } from '../math';
import { MOVE_PROFILES } from '../../data/movement';
import type { MoveProfile } from '../../data/movement';
import { UNITS } from '../../data/units';
import type { Entity } from '../entity';
import type { PlayerId, Route, Vec2 } from '../types';
import { PLAYERS } from '../types';
import type { World } from '../world';
import { productionFactor } from './market';
import { clutchSize, layEgg } from './myr';
import { buildingUpgradeLevel } from './factory';
import type { UnitId } from '../../data/units';
import { becomeElite, refreshTech } from './verbund';
import { eliteBirth } from './tricks';
import { sendsMedic } from './ksTechnoclan';

/** Erntezeit (v2): +25 % Tempo für Wächter und Terraformer. Brutofen: Schmelze 20 % kürzer (= ×1,25 Tempo). */
const HARVEST = 0.25;
const KILN = 1.25;
import { stationActive } from './sites';
import type { BuildingId } from '../../data/buildings';
import type { PartId } from '../../data/market';

/**
 * Automatische Produktion: Jedes Gebäude zählt seinen Takt hoch – langsamer, wenn sein
 * Bauteil auf dem Markt teuer ist. Ist eine Einheit fertig, erscheint sie kostenlos.
 * Das harte Einheitenlimit ist nur ein hohes Sicherheitsnetz.
 * Energie bezahlt nur Entscheidungen (Bauen, Erdwall …), nicht den laufenden Nachschub.
 * Wartende Gebäude kommen in der Reihenfolge dran, in der sie fertig wurden.
 * Pausierte Gebäude halten ihren Fortschritt (und lassen Platz im Limit für andere).
 */
export function updateProduction(world: World): void {
  for (const p of PLAYERS) producePlayer(world, p);
}

/**
 * Fortschritt einer Fabrik pro Tick (1 = Grundtakt): Der Marktpreis bremst (bei Preis 2 halb so
 * schnell – aber sie läuft), nach der Notfallverlegung laufen die Fabriken kurz schneller, und die
 * Phase kann sie beschleunigen (PhaseDef.productionMult). Gilt auch für Countdowns und Eilauftrag.
 */
export function productionSpeed(world: World, owner: PlayerId, part: PartId): number {
  const boost = world.tick < world.players[owner].emergency.bonusUntil ? world.rules.emergency.bonusProduction : 1;
  const siege = hqUnderAttack(world, owner) ? world.rules.hqSiege.production : 1; // 07.11.: belagertes HQ
  return (boost * siege * (world.phase.productionMult ?? 1)) / productionFactor(world, owner, part);
}

/** Einspielen (24.10.): Faktor einer Fabrik, die schon eine Weile bei derselben Einheit bleibt (1 = noch nicht). */
export function settleFactor(world: World, e: Entity): number {
  const pr = e.producer;
  if (!pr) return 1;
  const secs = (world.tick - (pr.unitSince ?? 0)) / world.tps;
  let f = 1;
  for (const st of world.rules.settle) if (secs >= st.seconds) f = st.speed;
  return f;
}

/** Tempo genau dieser Fabrik: Markt, Phase, Synergie, Notfall – und Einspielen. */
export function factorySpeed(world: World, e: Entity): number {
  const workshop = stationActive(world, e.owner, e.producer!.route, 'workshop') ? world.rules.sites.workshop : 1; // Werkhalle (Station)
  // Terra-Former „Erntezeit“ (v2, fraktionsweit): Wächter und Terraformer aller Linien schneller.
  const fb = world.players[e.owner].faction.buildings[e.defId as BuildingId];
  const tempo = fb?.former ? 1 + HARVEST * buildingUpgradeLevel(world, e.owner, 'meadowhall', 'harvest') : 1;
  // Brutofen (Myriaden, v2): die Schmelze baut schneller.
  const kiln = e.defId === 'foundry' && buildingUpgradeLevel(world, e.owner, 'foundry', 'kiln') > 0 ? KILN : 1;
  const line = world.rules.terraform.lineSpeed[e.defId] ?? 1; // Wiesenhof / Schlammgrube: +20 % (27.10.)
  return line * surgeFactor(world, e.owner) * productionSpeed(world, e.owner, UNITS[e.producer!.unit].part) * settleFactor(world, e) * (e.producer!.super ? world.rules.superBrood.speed : 1) * workshop * tempo * kiln;
}

/**
 * Beimischung dieser Fabrik: jeder `every`-te Verband ist `unit` (Terraformer der Terra-Former-Linien; ab einer
 * Stufe Unterstützer wie Hund und Nano-Heiler). null = keine.
 */
export function mixOf(world: World, building: Entity): { unit: UnitId; every: number } | null {
  const fb = world.players[building.owner].faction.buildings[building.defId as BuildingId];
  const pr = building.producer;
  if (!fb || !pr) return null;
  if (fb.former) {
    // 28.10.: höchstens maxPerFactory lebende Terraformer je Fabrik – sonst kommt statt des Terraformers ein Wächter
    // (Terraformer mit vollem Speicher stauten sich, der Linie fehlten die Kämpfer).
    const cap = world.rules.terraform.maxPerFactory;
    if (cap > 0) {
      let alive = 0;
      for (const o of world.entities) if (o.alive && o.fromBuilding === building.id && o.defId === fb.former) alive++;
      if (alive >= cap) return null;
    }
    return { unit: fb.former, every: world.rules.terraform.every };
  }
  if (fb.mix && pr.level >= fb.mix.level) {
    const every = fb.mix.every === 'clutch' ? (clutchSize(world, building) ?? 5) : fb.mix.every;
    return every > 0 ? { unit: fb.mix.unit, every } : null;
  }
  return null;
}

/** Zweite Beimischung (Myriaden-Brut: jeder 6. Verband ein Sprengetopp) – nicht, wenn die Fabrik diese Einheit selbst baut. */
export function mix2Of(world: World, building: Entity): { unit: UnitId; every: number } | null {
  const fb = world.players[building.owner].faction.buildings[building.defId as BuildingId];
  const pr = building.producer;
  if (!fb?.mix2 || !pr || pr.level < fb.mix2.level || pr.unit === fb.mix2.unit) return null;
  return { unit: fb.mix2.unit, every: fb.mix2.every };
}

function producePlayer(world: World, owner: PlayerId): void {
  const ready: Entity[] = [];
  for (const e of world.entities) {
    const pr = e.producer;
    if (!e.alive || e.owner !== owner || !pr) continue;
    if (pr.pendingRoute && world.tick >= pr.routeChangeTick) {
      pr.route = pr.pendingRoute;
      pr.pendingRoute = null;
    }
    if (pr.paused || pr.job || (world.rules.researchPause && researchBusy(world, e))) {
      // Pausiert oder im Umbau (Umrüsten, Stufe, Forschung): keine Produktion.
      pr.blockedBy = 'none';
      continue;
    }
    if (pr.progress < pr.intervalTicks) pr.progress += factorySpeed(world, e);
    if (pr.progress >= pr.intervalTicks) {
      if (pr.readySince < 0) pr.readySince = world.tick;
      ready.push(e);
    } else {
      pr.blockedBy = 'none';
    }
  }
  if (ready.length === 0) return;

  ready.sort((a, b) => a.producer!.readySince - b.producer!.readySince || a.id - b.id);
  let units = world.unitCount(owner);
  let blocked: 'none' | 'cap' = 'none';
  for (const building of ready) {
    const pr = building.producer!;
    if (blocked !== 'none') {
      pr.blockedBy = blocked;
      continue;
    }
    // Beimischung: Terraformer (jeder fünfte Verband) oder Unterstützer.
    const mix = mixOf(world, building);
    const mix2 = mix2Of(world, building);
    // 28.10.: Terraformer kommen ZUSÄTZLICH zum Verband (jeder 4. Verband bringt einen Beschwörer mit), nicht statt seiner.
    const extraFormer = !!mix && !!UNITS[mix.unit].former && pr.produced % mix.every === mix.every - 1;
    const def =
      mix && !extraFormer && pr.produced % mix.every === mix.every - 1 ? UNITS[mix.unit]
      : mix2 && pr.produced % mix2.every === Math.floor(mix2.every / 2) ? UNITS[mix2.unit]
      : UNITS[pr.unit];
    if (units >= world.rules.unitCap) {
      blocked = pr.blockedBy = 'cap';
      continue;
    }
    if (clutchSize(world, building) !== null) {
      // Gelege (Myriaden-Brut): ins Gelege statt aufs Feld – es schlüpft gemeinsam.
      layEgg(world, building, def.id);
    } else {
      const pos = spawnPoint(world, building, pr.route, MOVE_PROFILES[def.move]);
      if (!pos) continue; // alles zugestellt – nächsten Tick erneut versuchen
      const u = world.addUnit(owner, def, pos, pr.route);
      u.fromBuilding = building.id;
      setMuster(world, u, building, pr.route);
      if (def.former) world.players[owner].stats.formersByLevel[Math.min(2, pr.level - 1)]!++;
      // Eliteprogramm (Technoclan, v2): jeder 4. Verband der Fabrik kommt als Elite.
      const elite = eliteBirth(world, building, def.id !== pr.unit); // zählt jeden Linien-Verband, Beimischung nie Elite
      if (u.net && elite) {
        becomeElite(world, u);
        refreshTech(world, u);
        u.hp = u.maxHp;
      }
      // Wiederaufbau (Schlussstein Nano-Heiler): fehlt dieser Kaserne ihr Heiler, kommt er zusätzlich mit.
      if (sendsMedic(world, building)) {
        const mpos = spawnPoint(world, building, pr.route, MOVE_PROFILES[UNITS.nanomedic.move]);
        if (mpos) {
          const medic = world.addUnit(owner, UNITS.nanomedic, mpos, pr.route);
          medic.fromBuilding = building.id;
          setMuster(world, medic, building, pr.route);
          units++;
        }
      }
      if (extraFormer) {
        const fpos = spawnPoint(world, building, pr.route, MOVE_PROFILES[UNITS[mix!.unit].move]);
        if (fpos) {
          const f = world.addUnit(owner, UNITS[mix!.unit], fpos, pr.route);
          f.fromBuilding = building.id;
          setMuster(world, f, building, pr.route);
          world.players[owner].stats.formersByLevel[Math.min(2, pr.level - 1)]!++;
          units++;
        }
      }
    }
    pr.progress -= pr.intervalTicks;
    pr.produced++;
    pr.readySince = -1;
    pr.blockedBy = 'none';
    units++;
  }
}

/**
 * Sammelpunkt vor der Fabrik (rules.muster, Nutzer 05.11.): `distance` Kacheln vor der Fabrik in Richtung des
 * Routen-Wegpunkts; liegt dort nichts Begehbares, entfällt das Sammeln.
 */
export function musterPoint(world: World, building: Entity, route: Route, profile: MoveProfile): Vec2 | null {
  const r = building.rect!;
  const c = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  const wp = world.map.waypoints[route];
  const len = Math.sqrt((wp.x - c.x) * (wp.x - c.x) + (wp.y - c.y) * (wp.y - c.y)) || 1;
  const dx = (wp.x - c.x) / len;
  const dy = (wp.y - c.y) / len;
  const reach = Math.max(r.w, r.h) / 2 + world.rules.muster.distance;
  for (let d = reach; d >= Math.max(r.w, r.h) / 2 + 0.75; d -= 0.5) {
    const x = c.x + dx * d;
    const y = c.y + dy * d;
    if (world.grid.isPassable(Math.floor(x), Math.floor(y), profile)) return { x, y };
  }
  return null;
}

/** Wird das HQ von p gerade beschossen (Treffer in den letzten rules.hqSiege.window Sekunden)? */
export function hqUnderAttack(world: World, p: PlayerId): boolean {
  const hq = world.hq(p);
  return !!hq && hq.combatTick !== undefined && world.tick - hq.combatTick <= world.rules.hqSiege.window * world.tps;
}

/**
 * Sammelpunkt hinter dem belagerten HQ (07.11.): auf einem Ring um das HQ der begehbare Punkt, der am weitesten von der Mitte
 * der Angreifer weg liegt (am liebsten genau dahinter); null, wenn nichts begehbar ist.
 */
function siegeGatherPoint(world: World, p: PlayerId, profile: MoveProfile): Vec2 | null {
  const r = world.map.hq[p];
  const c = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  const reach = Math.max(r.w, r.h) / 2 + world.rules.hqSiege.back;
  let fx = 0, fy = 0, n = 0;
  for (const e of world.entities) {
    if (!e.alive || e.kind !== 'unit' || e.owner === p) continue;
    if (sq(e.pos.x - c.x) + sq(e.pos.y - c.y) > 14 * 14) continue;
    fx += e.pos.x; fy += e.pos.y; n++;
  }
  // Ohne Angreifer in der Nähe: weg von der Kartenmitte.
  const foe = n > 0 ? { x: fx / n, y: fy / n } : { x: world.map.width / 2, y: c.y };
  let best: Vec2 | null = null;
  let bestD = -Infinity;
  for (const [ux, uy] of RING16) {
    const x = c.x + ux * reach;
    const y = c.y + uy * reach;
    if (x < 0 || y < 0 || x >= world.map.width || y >= world.map.height || !world.grid.isPassable(Math.floor(x), Math.floor(y), profile)) continue;
    const d = sq(x - foe.x) + sq(y - foe.y);
    if (d > bestD) { bestD = d; best = { x, y }; }
  }
  return best;
}

function setMuster(world: World, u: Entity, building: Entity, route: Route): void {
  const m = u.mover;
  const rules = world.rules.muster;
  if (!m) return;
  // Belagertes HQ (07.11.): hinter dem HQ sammeln und gemeinsam losschlagen (Gruppe alle gatherSeconds).
  const S = world.rules.hqSiege;
  if (S.gatherSeconds > 0 && hqUnderAttack(world, u.owner) && !UNITS[u.defId as UnitId]?.former) {
    const pl = world.players[u.owner];
    if (!pl.siegeGather || world.tick >= pl.siegeGather.release) {
      const pt = siegeGatherPoint(world, u.owner, MOVE_PROFILES[m.profile]);
      pl.siegeGather = pt ? { x: pt.x, y: pt.y, release: world.tick + Math.round(S.gatherSeconds * world.tps) } : null;
    }
    const g = pl.siegeGather;
    if (g) {
      m.muster = { x: g.x, y: g.y, from: g.release, until: g.release, gather: true };
      return;
    }
  }
  if (rules.maxSeconds <= 0) return;
  const p = musterPoint(world, building, route, MOVE_PROFILES[m.profile]);
  if (!p) return;
  m.muster = { x: p.x, y: p.y, from: world.tick + Math.round(rules.minSeconds * world.tps), until: world.tick + Math.round(rules.maxSeconds * world.tps) };
}

/** Freie Kachel neben dem Gebäude, möglichst auf der Seite Richtung Routen-Wegpunkt. */
export function spawnPoint(world: World, building: Entity, route: Route, profile: MoveProfile): Vec2 | null {
  const r = building.rect!;
  const wp = world.map.waypoints[route];
  let best: Vec2 | null = null;
  let bestScore = Infinity;
  for (let y = r.y - 1; y <= r.y + r.h; y++) {
    for (let x = r.x - 1; x <= r.x + r.w; x++) {
      const inside = x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
      if (inside || !world.grid.isPassable(x, y, profile)) continue;
      const dx = x + 0.5 - wp.x;
      const dy = y + 0.5 - wp.y;
      const score = dx * dx + dy * dy;
      if (score < bestScore) {
        bestScore = score;
        best = { x: x + 0.5, y: y + 0.5 };
      }
    }
  }
  if (best) {
    // Kleiner Versatz, damit Einheiten nicht exakt aufeinander erscheinen – gespiegelt für
    // beide Seiten (kein Zufall), damit keine Seite einen Vorteil hat.
    const k = building.producer?.produced ?? 0;
    const ox = (((k * 0.618034) % 1) - 0.5) * 0.3;
    const oy = (((k * 0.414214) % 1) - 0.5) * 0.3;
    best.x += building.owner === 0 ? ox : -ox;
    best.y += oy;
  }
  return best;
}

/** Test-Schalter researchPause: Forscht der Spieler an der Einheit dieser Fabrik, steht die erste solche Fabrik still. */
function researchBusy(world: World, building: Entity): boolean {
  const p = world.players[building.owner];
  if (p.labs.length === 0) return false;
  const unit = building.producer!.unit;
  if (!p.labs.some((l) => p.faction.upgrades.find((u) => u.id === l.upgrade)?.unit === unit)) return false;
  for (const e of world.entities) {
    if (e.alive && e.owner === building.owner && e.producer && e.producer.unit === unit) return e === building;
  }
  return false;
}
