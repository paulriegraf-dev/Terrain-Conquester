import { sq } from '../math';
import { furyOf } from './ksMyriaden';
import { MOVE_PROFILES } from '../../data/movement';
import type { MoveProfile } from '../../data/movement';
import { TERRAIN_LIST } from '../../data/terrain';
import type { Entity } from '../entity';
import { hqKey, laneHomeKey, laneKey, waypointKey } from '../keys';
import type { PlayerId, Route, Vec2 } from '../types';
import type { FlowField } from '../flowfield';
import { otherPlayer } from '../types';
import type { World } from '../world';
import { MAX_UNIT_RADIUS, aimPoint, rangeTo } from './targeting';
import { UNITS, type UnitId } from '../../data/units';
import { SpatialGrid } from '../spatial';
import { controllerAt } from './influence';
import { dist, distToRect, rectCenter } from '../math';
import type { Stance } from '../world';
import { barrierSlow, secureAnchor, stationActive } from './sites';
import { assignSlots, cellX, updateDeployment } from './formation';
import { waveLeader } from './hero';
import type { Slot } from './formation';
import { synergyMarch } from './synergy';
import { groundSpeedFactor } from './terraform';
import { rushFactor } from './myr';
import { dashFactor } from './trMyriaden';
import { rollDirection, rollsPast, rollsThrough } from './ksTechnoclan';

/** Wie stark sich überlappende Einheiten auseinanderschieben (0..1). */
const SEPARATION = 0.5;
/** Maximaler Schub pro Tick durch Gedränge (Kacheln). */
const MAX_PUSH = 0.08;
/** Ticks ohne Fortschritt beim Verfolgen, bis das Ziel aufgegeben wird. */
const STUCK_LIMIT = 30;
/** Ticks, in denen danach nur noch Ziele in Waffenreichweite angegriffen werden. */
const CHASE_PAUSE = 60;

/**
 * Bewegung ohne Einzelsteuerung:
 * 1. Ziel in Reichweite → stehen bleiben (Kampf übernimmt das Kampfsystem).
 * 2. Ziel sichtbar, aber zu weit → direkt darauf zu.
 * 3. Sonst Flussfeld folgen – je nach Haltung der Route:
 *    Halten: bis an die Grenze des eigenen Gebiets, dort stehen bleiben.
 *    Vorstoß: erst zum Routen-Wegpunkt, danach zum gegnerischen HQ.
 *    Immer auf dem Weg, der für das eigene Bewegungsprofil am günstigsten ist.
 * Danach schieben sich überlappende Einheiten auseinander, Hindernisse bremsen.
 */
export function updateMovement(world: World): void {
  const grid = world.grid;
  // Formationsplätze (Halten, Verteidigen) – einmal pro Tick für alle.
  const slots = assignSlots(world, (u) => unitOrder(world, u));
  const deploySpacing = world.rules.formation.deploySpacing;
  // Nachbarn fürs Gedränge über ein Raster (Positionen vom Tick-Anfang) statt alle Paare zu prüfen.
  const near = separationIndex(world);
  const sp = world.rules.formation.squadSpace;
  const reach = Math.max(2 * MAX_UNIT_RADIUS, deploySpacing, sp.infantry, sp.light, sp.heavy, sp.swarm);
  for (const e of world.entities) {
    if (!e.alive || !e.mover) continue;
    if (e.stunnedUntil !== undefined && world.tick < e.stunnedUntil) continue; // betäubt (Notfallverlegung)
    if (e.root && world.tick < e.root.until) continue; // verwurzelt (Hainhüter)
    if (e.mine) continue; // eingegraben (Mine des Sprengetopps)
    const m = e.mover;
    const profile = MOVE_PROFILES[m.profile];
    if (unitOrder(world, e) === 'push') updateDeployment(world, e);
    // Tempo hängt vom Gelände UND vom Bewegungsprofil ab (Eigenheit der Truppenart).
    const aura = m.boostTick === world.tick ? 1 + m.boost : 1; // Tempo-Aura des Myriaden-Hunds
    const rage = furyOf(world, e)?.speed ?? 1; // Todeswut (Lebensuhr, Schlussstein Hund)
    const ground = groundSpeedFactor(world, e); // Terra-Former: Boden, Bremsen, Schwächung, Synergien
    const target = e.weapon && e.weapon.targetId ? world.get(e.weapon.targetId) : undefined;
    // Welle: auf dem Marsch im Tempo des Commanders (im Kampf frei).
    const home = e.ks?.retreat; // Heimkehr (Schlussstein Wiese): allein und in eigenem Tempo zurück
    const lead = home ? null : escortLeader(world, e);
    const base = lead && !(target && target.alive) ? escortSpeed(world, e, lead)
      // Warten auf die Front gilt auf dem Marsch UND beim Heranlaufen an ein noch nicht erreichbares Ziel (dort überholten
      // die Fernkämpfer bisher ihre Tanks); in Reichweite bleibt ohnehin jeder stehen.
      : !home && !m.goal && !m.muster && (!(target && target.alive) || rangeTo(e, target) > e.weapon!.def.range) ? tankWait(world, e, near) : m.speed;
    const rush = rushFactor(world, e); // Myr-Drohnen: Nachschub nahe der Basis schneller, Ansturm
    // Stationen (25.10. abends): Windtal beschleunigt die eigene Lane, alle Tempo-Boni zusammen höchstens speedCap;
    // das Sperrwerk bremst Gegner, mit Gelände und Feldern aber nie unter barrier.floor.
    const sites = world.rules.sites;
    const wind = stationActive(world, e.owner, m.route, 'windvale') ? sites.windvale : 1;
    const ref = e.tech ? e.tech.base.speed : m.speed;
    const boost = Math.min(sites.speedCap, ((base / ref) || 1) * aura * rage * rush * wind * Math.max(1, ground));
    const terrainSpeed = grid.speedFor(cellX(world, e.owner, e.pos.x), Math.floor(e.pos.y), profile) || 1;
    const slow = Math.min(1, ground) * terrainSpeed;
    const barrier = barrierSlow(world, e);
    const slowed = barrier < 1 ? Math.max(slow * barrier, Math.min(slow, sites.barrier.floor)) : slow;
    const retreatBoost = e.tf?.retreat && world.tick < e.tf.retreat.until ? world.rules.terraform.retreatSpeed : home ? world.rules.keystone.tf.homeSpeed : 1; // 27.10.: auf dem Rückzug schneller
    const speed = ref * boost * slowed * retreatBoost * synergyMarch(world, e) * dashFactor(world, e, target); // Lane-Bonus Wiese, Anlauf (Kniff): außerhalb des Deckels

    let dir: Vec2 = { x: 0, y: 0 };
    let chasing = false;
    // 27.10.: Ein Terraformer auf dem Rückzug rennt nicht dem Ziel nach – und jagt auch sonst keinem Gegner hinterher.
    const retreating = !!e.tf && !!e.tf.retreat && world.tick < e.tf.retreat.until;
    // Myr-Brechstange: verschmelzende Drohnen laufen weiter vor und dabei zusammen (schießen weiter, jagen nicht).
    const fusion = e.fuse !== undefined ? world.fusions.find((f) => f.id === e.fuse) : undefined;
    if (fusion) {
      const flow = flowDirection(world, e, profile, slots.get(e.id), near);
      dir = normalize(flow.x + (fusion.center.x - e.pos.x) * 1.5, flow.y + (fusion.center.y - e.pos.y) * 1.5);
    } else if (home) {
      dir = home === 'back' ? homeStep(world, e) : { x: 0, y: 0 };
    } else if (target && target.alive && !retreating && ignoresOffLaneTarget(world, e, target)) {
      // Spurführung (7.11.): Gegner einer anderen Lane werden unterwegs nicht verfolgt – weitermarschieren, nebenbei schießen.
      dir = flowDirection(world, e, profile, slots.get(e.id), near);
    } else if (target && target.alive && rollsPast(world, e, target)) {
      // Walze (Schlussstein Koloss): Infanterie und Wälle halten ihn nicht auf.
      dir = rollDirection(world, e, target, flowDirection(world, e, profile, slots.get(e.id), near));
    } else if (target && target.alive && !retreating) {
      // Mit den Positionen vom Tick-Anfang rechnen (prev) – sonst hätte die Seite, die später
      // drankommt, einen Vorteil, weil sie schon die neuen Positionen der anderen sieht.
      const snap = startOfTick(target);
      const aim = aimPoint(e, snap);
      if (rangeTo(e, snap) > e.weapon!.def.range) {
        if (e.defId === 'terraformer') {
          dir = m.goal ? (lineClear(world, e.pos, m.goal, profile, e.owner) ? steer(e, m.goal) : flowDirection(world, e, profile, slots.get(e.id), near)) : { x: 0, y: 0 };
        } else if (target.rect || lineClear(world, e.pos, aim, profile, e.owner)) {
          dir = normalize(aim.x - e.pos.x, aim.y - e.pos.y);
          chasing = true;
        } else {
          // 27.10.: Ziel liegt hinter Gelände (Schlucht, Wall, andere Lane)? Dann nicht dagegen laufen und stehen bleiben –
          // der Befehl der Route (Front, Halten, Verteidigen …) gilt weiter.
          dir = flowDirection(world, e, profile, slots.get(e.id), near);
        }
      } else {
        const look = normalize(aim.x - e.pos.x, aim.y - e.pos.y);
        if (look.x !== 0 || look.y !== 0) m.heading = look;
      }
    } else if (m.muster && !m.goal) {
      // Sammeln vor der Fabrik (rules.muster): hinlaufen, kurz stehen, dann der Route folgen.
      const mu = m.muster;
      const there = dist(e.pos, mu) <= (mu.gather ? 1.5 : 0.6);
      const clear = lineClear(world, e.pos, mu, profile, e.owner);
      if (mu.gather && world.tick < mu.until && !clear) {
        // Sammeln hinter dem belagerten HQ (07.11.): ohne freie Linie erst Richtung HQ (über die eigene Lane), dann hin.
        const r = world.map.hq[e.owner];
        if (distToRect(e.pos, r) <= 1.5) {
          // Am HQ angekommen: außen herum zum Sammelpunkt (Tangente in seine Richtung).
          const c = rectCenter(r);
          const ox = e.pos.x - c.x, oy = e.pos.y - c.y;
          const t1 = { x: -oy, y: ox };
          const side = t1.x * (mu.x - e.pos.x) + t1.y * (mu.y - e.pos.y) >= 0 ? 1 : -1;
          dir = normalize(t1.x * side + ox * 0.3, t1.y * side + oy * 0.3);
        } else dir = flowStep(world, e, homeField(world, e, profile));
      } else if (mu.gather && world.tick < mu.until) {
        dir = there ? { x: 0, y: 0 } : steer(e, mu);
      } else if (world.tick >= mu.until || (there && world.tick >= mu.from) || !clear) {
        m.muster = null;
        dir = flowDirection(world, e, profile, slots.get(e.id), near);
      } else dir = there ? { x: 0, y: 0 } : steer(e, mu);
    } else if (m.goal) {
      // Eigenes Ziel (Terraformer: sein Block) – direkt hin, wenn der Weg frei ist, sonst der Route folgen.
      dir = lineClear(world, e.pos, m.goal, profile, e.owner) ? steer(e, m.goal) : flowDirection(world, e, profile, slots.get(e.id), near);
      chasing = dir.x !== 0 || dir.y !== 0;
    } else {
      dir = flowDirection(world, e, profile, slots.get(e.id), near);
    }

    // Nicht über das eigene Ziel hinausschießen.
    const step = m.goal && chasing && !target ? Math.min(speed, dist(e.pos, m.goal)) : speed;
    let nx = e.pos.x + dir.x * step;
    let ny = e.pos.y + dir.y * step;
    // Sog (Moorschlund): zur Quelle gezogen
    if (e.pull && world.tick < e.pull.until) {
      const p = normalize(e.pull.x - e.pos.x, e.pull.y - e.pos.y);
      nx += p.x * e.pull.speed;
      ny += p.y * e.pull.speed;
    }

    // Gedränge auflösen (gegen alle beweglichen Einheiten, Freund wie Feind).
    let px = 0;
    let py = 0;
    // Vorrücken zum Ziel (Ziel gewählt, noch nicht in Reichweite): durch eigene Einheiten mit größerer Reichweite hindurch.
    const myRange = e.weapon?.def.range ?? 0;
    const advancing = !!target && target.alive && !!e.weapon && rangeTo(e, target) > myRange;
    const space = world.rules.formation.squadSpace;
    const mySpace = space[unitArmor(e)];
    near.forEachNear(nx, ny, reach, (o) => {
      if (o === e || !o.alive || !o.mover || o.mine || rollsThrough(e, o)) return;
      let minD = e.radius + o.radius;
      if (o.owner === e.owner) {
        if (advancing && (o.weapon?.def.range ?? 0) > myRange) return; // durchlassen: der Fernkämpfer weicht aus
        // Warten auf die Front: wartender Fernkämpfer und Tank laufen durcheinander hindurch, damit der Tank vor kommt.
        const waits = (x: Entity): boolean => x.mover!.waitTick !== undefined && x.mover!.waitTick >= world.tick - 1;
        if ((waits(o) && !waits(e) && isTank(world, e)) || (waits(e) && isTank(world, o))) return;
        // Stehen beide auf ihrem Platz, schiebt keiner den anderen (die Plätze liegen schon auseinander).
        if (m.settled && o.mover.settled) return;
        // Eigene Verbände verteilen sich (Lesbarkeit, 06.11.).
        minD = Math.max(minD, (mySpace + space[unitArmor(o)]) / 2);
      }
      // Ausgeschwärmte Truppen halten mehr Abstand zueinander (gegen Flächenschaden).
      if (o.owner === e.owner && (m.deployed || o.mover.deployed)) minD = Math.max(minD, deploySpacing);
      const dx = nx - o.prev.x; // Tick-Anfang, damit die Reihenfolge keine Seite bevorzugt
      const dy = ny - o.prev.y;
      if (dx >= minD || dx <= -minD || dy >= minD || dy <= -minD) return;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minD * minD) return;
      if (d2 < 1e-9) {
        // Exakt übereinander: fest trennen, spiegelbildlich für beide Seiten – gegen einen Gegner
        // weicht jeder zur eigenen Seite aus, unter Kameraden die kleinere ID nach hinten.
        const back = e.owner === 0 ? -0.05 : 0.05;
        px += e.owner !== o.owner || e.id < o.id ? back : -back;
        return;
      }
      const d = Math.sqrt(d2);
      const push = (minD - d) * SEPARATION;
      px += (dx / d) * push;
      py += (dy / d) * push;
    });
    const pushLen = Math.sqrt(px * px + py * py);
    if (pushLen > MAX_PUSH) {
      px = (px / pushLen) * MAX_PUSH;
      py = (py / pushLen) * MAX_PUSH;
    }
    nx += px;
    ny += py;

    const ox = e.pos.x;
    const oy = e.pos.y;
    moveWithCollision(world, e, nx, ny, profile);
    const cell = grid.index(cellX(world, e.owner, e.pos.x), Math.floor(e.pos.y));
    if (TERRAIN_LIST[grid.terrain[cell]!]!.leavesTracks) world.tracks[e.owner][cell] = world.tick;
    const mx = e.pos.x - ox;
    const my = e.pos.y - oy;
    const moved = Math.sqrt(mx * mx + my * my);
    if (dir.x !== 0 || dir.y !== 0) {
      if (m.settled && moved > 1e-6) m.settled = false; // zieht weiter (Gegner, neuer Befehl)
      if (moved > 1e-6) m.heading = { x: mx / moved, y: my / moved };
      if (moved > 0.01 && m.profile === 'roller') m.rolling = world.tick;
    }
    if (moved > 0.01) e.movedTick = world.tick; // seit wann steht er still (Brechstange)?

    // Beim Verfolgen festgefahren (z. B. Ziel hinter einer Schlucht)? Dann weiter marschieren.
    if (chasing && moved < speed * 0.3) {
      if (++m.stuckTicks > STUCK_LIMIT) {
        if (e.weapon) e.weapon.targetId = 0;
        if (m.goal && e.tf) {
          // Terraformer kommt nicht an seinen Block: aufgeben, gleich einen anderen suchen.
          e.tf.block = null;
          e.tf.done = 0;
          m.goal = null;
        }
        m.chaseBlockedUntil = world.tick + CHASE_PAUSE;
        m.stuckTicks = 0;
      }
    } else {
      m.stuckTicks = 0;
    }
  }
}

/**
 * Befehl, dem eine Einheit gerade folgt: die Haltung ihrer Route – außer sie ist im Angriff
 * schon über die Kartenmitte gezogen, dann bleibt sie im Angriff.
 */
export function unitOrder(world: World, e: Entity): Stance {
  const m = e.mover!;
  if (m.committed) return 'push';
  const p = world.players[e.owner];
  const stance = p.stance[m.route];
  const h = p.hero;
  if (h && p.faction.hero?.leadsWaves) {
    // Der Commander selbst: Sammeln = an der Grenze halten, Losschlagen = Front.
    if (e.id === h.entityId) return h.mode === 'strike' ? 'push' : 'hold';
    // Sammeln: Ein Vorstoß auf seiner Route wartet bei ihm, bis er losschlägt – solange er selbst
    // noch an der Grenze steht. Ist er schon über die Mitte gezogen, kommt er nicht zurück.
    if (h.mode === 'gather' && h.route === m.route && stance === 'push') {
      const lead = waveLeader(world, e.owner);
      if (lead && !lead.mover?.committed && lead.mover?.route === m.route) return 'hold';
    }
  }
  return stance;
}

/** Flussfeld für Halten und Sichern: über das Band der eigenen Lane (Spurführung 7.11.), sonst wie der Routen-Wegpunkt. */
function laneField(world: World, route: Route, profile: MoveProfile): FlowField {
  return world.fields.get(world.rules.laneGuide.enabled ? laneKey(route) : waypointKey(route), profile);
}

/** Ein Schritt entlang eines Flussfelds (Richtung zur nächsten Kachel; steht, wenn es keine gibt). */
function flowStep(world: World, e: Entity, field: FlowField): Vec2 {
  const next = field.next(cellX(world, e.owner, e.pos.x), Math.floor(e.pos.y), e.owner === 1);
  if (next < 0) return { x: 0, y: 0 };
  const w = world.grid.width;
  return normalize((next % w) + 0.5 - e.pos.x, Math.floor(next / w) + 0.5 - e.pos.y);
}

/** Feld zum eigenen HQ – mit Spurführung über das Band der eigenen Lane (11.11.). */
function homeField(world: World, e: Entity, profile: MoveProfile): FlowField {
  return world.fields.get(world.rules.laneGuide.enabled ? laneHomeKey(e.owner, e.mover!.route) : hqKey(e.owner), profile);
}

/** Ein Schritt heim über die eigene Lane, egal welche Haltung gilt ({0, 0} = weiter geht es nicht). */
export function homeStep(world: World, e: Entity): Vec2 {
  return flowStep(world, e, homeField(world, e, MOVE_PROFILES[e.mover!.profile]));
}

/** Einheit im Band der eigenen Lane oder im Umkreis des eigenen HQs (Basis)? Nur von dort geht es per Luftlinie zum Platz. */
function onOwnLane(world: World, e: Entity): boolean {
  if (!world.rules.laneGuide.enabled) return true;
  if (inLaneBand(world, e.mover!.route, e.pos.y)) return true;
  return dist(e.pos, rectCenter(world.map.hq[e.owner])) <= world.rules.influence.hqRadius + 2;
}

/** Liegt der Punkt im Band der Lane `route` (Abstand zum Routen-Wegpunkt in y höchstens bandHalf)? */
function inLaneBand(world: World, route: Route, y: number): boolean {
  return Math.abs(y - world.map.waypoints[route].y) <= world.rules.laneGuide.bandHalf;
}

/**
 * Soll diese Einheit das Ziel unterwegs ignorieren (7.11.)? Gilt für Halten und Sichern (nicht im Angriff, nicht beim Verteidigen):
 * Ein Gegner in einer anderen Lane wird nicht verfolgt; zurückgeschossen wird nur, wenn er auf die Einheit zielt oder näher
 * als blockRadius steht (steht „direkt im Weg“). Haltende Verbände stellen weiter Eindringlinge rund ums eigene HQ.
 */
function ignoresOffLaneTarget(world: World, e: Entity, target: Entity): boolean {
  const lg = world.rules.laneGuide;
  if (!lg.enabled || !lg.ignoreOffLane || target.kind !== 'unit') return false;
  const order = unitOrder(world, e);
  if (order !== 'hold' && order !== 'secure') return false;
  const route = e.mover!.route;
  if (inLaneBand(world, route, target.pos.y)) return false;
  if (target.weapon?.targetId === e.id) return false; // beschossen: zurückschießen
  if (dist(e.pos, target.pos) <= lg.blockRadius) return false; // steht direkt im Weg
  // Haltende Truppen helfen weiter gegen Eindringlinge im Umkreis des eigenen HQs; wer sichert, marschiert zur Station.
  if (order === 'secure') return true;
  return dist(target.pos, rectCenter(world.map.hq[e.owner])) > world.rules.influence.hqRadius + 2;
}

function flowDirection(world: World, e: Entity, profile: MoveProfile, slot: Slot | undefined, near: SpatialGrid): Vec2 {
  const m = e.mover!;
  const cx = cellX(world, e.owner, e.pos.x);
  const cy = Math.floor(e.pos.y);
  const here = world.grid.index(cx, cy);
  let order = unitOrder(world, e);
  const site = order === 'secure' ? secureAnchor(world, m.route) : null;
  if (order === 'secure' && !site) order = 'hold'; // keine Station auf dieser Lane: wie Halten
  let next: number;
  if (order === 'secure' && site) {
    // Sichern: zur Station der Lane und dort im Halbkreis stehen (Platz aus der Formation). Gegner nahe der Station werden
    // gestellt; weiter jagt niemand.
    const reach = world.rules.sites.contestRadius + 2;
    const foe = nearestNear(world, e, near, site.pos, reach);
    if (foe) return normalize(foe.prev.x - e.pos.x, foe.prev.y - e.pos.y);
    if (slot && (dist(e.pos, slot.target) <= SLOT_STEER_RANGE || dist(e.pos, site.pos) <= reach) && onOwnLane(world, e) && lineClear(world, e.pos, slot.target, profile, e.owner)) {
      return settle(e, slot.target);
    }
    if (dist(e.pos, site.pos) <= 1.5) return { x: 0, y: 0 };
    next = laneField(world, m.route, profile).next(cx, cy, e.owner === 1);
  } else if (order === 'defend') {
    // Verteidigen: in der Basis bleiben (Ring um das eigene HQ in Richtung der Route)
    // und Eindringlingen im ganzen eigenen Gebiet entgegeneilen.
    const hq = rectCenter(world.map.hq[e.owner]);
    const intruder = nearestIntruder(world, e, near, DEFEND_RADIUS_BASE, { center: hq, r: world.rules.influence.hqRadius + 2 });
    if (intruder) return normalize(intruder.prev.x - e.pos.x, intruder.prev.y - e.pos.y);
    // Formation: Platz in der Linie vor dem HQ einnehmen.
    if (slot && dist(e.pos, slot.target) <= SLOT_STEER_RANGE && lineClear(world, e.pos, slot.target, profile, e.owner)) {
      return settle(e, slot.target);
    }
    const d = dist(e.pos, hq);
    const rally = world.rules.influence.hqRadius * 0.6;
    // 11.11. (Nutzer): heim über die eigene Lane, nicht quer durch das Band einer anderen.
    if (d > rally + 1) next = homeField(world, e, profile).next(cx, cy, e.owner === 1);
    else if (d < rally - 1) next = world.fields.get(waypointKey(m.route), profile).next(cx, cy, e.owner === 1);
    else return { x: 0, y: 0 };
  } else if (order === 'hold') {
    // Scharte (28.10.): Fernkämpfer rückt an den eigenen Wall, wenn er von dort einen Gegner dahinter treffen kann.
    if (m.slit) return dist(e.pos, m.slit) > 0.3 ? steer(e, m.slit) : { x: 0, y: 0 };
    // Halten: über die Route bis an die Grenze des eigenen Gebiets – dort stehen bleiben.
    // Die eigene Präsenz schiebt die Grenze langsam vor (bis zum Niemandsland).
    // Dringt der Gegner ins eigene Gebiet ein, eilen haltende Truppen in der Nähe zur Hilfe.
    const intruder = nearestIntruder(world, e, near, DEFEND_RADIUS);
    if (intruder) return normalize(intruder.prev.x - e.pos.x, intruder.prev.y - e.pos.y);
    const mine = controllerAt(world, here) === e.owner;
    if (!mine && !world.contested[here]) {
      next = homeField(world, e, profile).next(cx, cy, e.owner === 1); // zurück ins eigene Gebiet (über die eigene Lane)
    } else if (slot && dist(e.pos, slot.target) <= SLOT_STEER_RANGE && onOwnLane(world, e) && lineClear(world, e.pos, slot.target, profile, e.owner)) {
      // Formation: Platz in der Linie entlang der Grenze einnehmen (gestaffelt nach Reichweite).
      return settle(e, slot.target);
    } else {
      next = laneField(world, m.route, profile).next(cx, cy, e.owner === 1);
      if (next >= 0 && controllerAt(world, next) !== e.owner) return { x: 0, y: 0 };
    }
  } else {
    // Heiler und Hund haben keine Waffe und damit nie ein Ziel, vor dem sie stehen bleiben: Sie warten hinter der Front.
    if (!e.weapon && e.support && aheadOfFront(world, e)) return { x: 0, y: 0 };
    // Front: erst zum Routen-Wegpunkt (Kartenmitte), dann zum gegnerischen HQ.
    if (!m.passedWaypoint) {
      const wp = world.map.waypoints[m.route];
      if (e.owner === 0 ? e.pos.x >= wp.x - 1.5 : e.pos.x <= wp.x + 1.5) m.passedWaypoint = true;
    }
    // Über die Mitte gezogen → gebunden: bleibt im Angriff.
    if (m.passedWaypoint) m.committed = true;
    // Welle: Wer zurückliegt, schließt direkt zum Commander auf (das Tempo regelt escortSpeed).
    const lead = escortLeader(world, e);
    if (lead && dist(e.pos, lead.prev) > ESCORT_GAP && lineClear(world, e.pos, lead.prev, profile, e.owner)) return steer(e, lead.prev);
    const enemyHq = hqKey(otherPlayer(e.owner));
    next = world.fields.get(m.passedWaypoint ? enemyHq : waypointKey(m.route), profile).next(cx, cy, e.owner === 1);
    if (next < 0 && !m.passedWaypoint) {
      m.passedWaypoint = true;
      next = world.fields.get(enemyHq, profile).next(cx, cy, e.owner === 1);
    }
  }
  if (next < 0) return { x: 0, y: 0 };
  const w = world.grid.width;
  const tx = (next % w) + 0.5;
  const ty = Math.floor(next / w) + 0.5;
  return normalize(tx - e.pos.x, ty - e.pos.y);
}

/** Dieselbe Entity, aber an ihrer Position vom Anfang des Ticks (für reihenfolgeunabhängige Entscheidungen). */
function startOfTick(t: Entity): Entity {
  return t.mover ? { ...t, pos: t.prev } : t;
}

const separationGrids = new WeakMap<World, SpatialGrid>();

/** Raster aller beweglichen Einheiten nach ihrer Position vom Tick-Anfang (pro Welt wiederverwendet). */
function separationIndex(world: World): SpatialGrid {
  let grid = separationGrids.get(world);
  if (!grid) {
    grid = new SpatialGrid(world.map.width, world.map.height, 2);
    separationGrids.set(world, grid);
  }
  grid.fill(world.entities, (e) => e.alive && !!e.mover, true);
  return grid;
}

/** Ab dieser Entfernung zum Formationsplatz geht es direkt dorthin (vorher über den Weg). */
const SLOT_STEER_RANGE = 7;

/** Rüstungsklasse einer Einheit (für den Platz je Verband). */
function unitArmor(e: Entity): 'infantry' | 'light' | 'heavy' | 'swarm' {
  if (e.defId === 'drone') return 'swarm';
  const a = UNITS[e.defId as UnitId]?.armor;
  return a === 'heavy' || a === 'light' ? a : 'infantry';
}

/** Ab diesem Abstand zum Commander schließt ein Begleiter mit vollem Tempo auf. */
const ESCORT_GAP = 3;
/** Wer weiter als das vor dem Commander ist, geht langsamer, bis er wieder auf einer Höhe ist. */
const ESCORT_LEAD = 1;

/** Commander, den diese Einheit begleitet (lebend, beide noch nicht ausgeschwärmt) – sonst null. */
function escortLeader(world: World, e: Entity): Entity | null {
  const m = e.mover!;
  if (!m.escortId) return null;
  const lead = world.get(m.escortId);
  if (!lead?.alive || lead.mover!.deployed || m.deployed) {
    m.escortId = 0; // Welle aufgelöst: ab jetzt jeder für sich
    return null;
  }
  return lead;
}

/**
 * Tempo in der Welle: Zurückliegende holen mit vollem Tempo auf, sonst geht es im Tempo des
 * Commanders – wer vor ihm ist, geht halb so schnell (stehen bleiben würde ihm den Weg versperren).
 */
function escortSpeed(world: World, e: Entity, lead: Entity): number {
  const m = e.mover!;
  const enemyHq = rectCenter(world.map.hq[otherPlayer(e.owner)]);
  const ahead = dist(lead.prev, enemyHq) - dist(e.pos, enemyHq);
  const pace = Math.min(m.speed, lead.mover!.speed);
  if (dist(e.pos, lead.prev) > ESCORT_GAP) return m.speed;
  return ahead > ESCORT_LEAD ? pace * 0.5 : pace;
}

/**
 * Warten auf die Front (rules.formation.wait, Nutzer 06.11.): Fernkämpfer im Vorstoß gehen langsamer, solange sie
 * vor dem vordersten eigenen Tank ihrer Route sind. Ohne Tank in der Nähe läuft jeder in seinem Tempo.
 */
function tankWait(world: World, e: Entity, near: SpatialGrid): number {
  const m = e.mover!;
  const W = world.rules.formation.wait;
  const range = e.weapon?.def.range ?? 0;
  if (!W.on || range <= W.tankRange || W.exempt.includes(e.defId) || UNITS[e.defId as UnitId]?.hero) return m.speed;
  if (unitOrder(world, e) !== 'push') return m.speed;
  const enemyHq = rectCenter(world.map.hq[otherPlayer(e.owner)]);
  const mine = dist(e.pos, enemyHq);
  let front: Entity | null = null;
  let frontD = Infinity;
  near.forEachNear(e.pos.x, e.pos.y, W.look, (o) => {
    if (o.owner !== e.owner || !o.alive || !o.mover || o.mover.route !== m.route || !isTank(world, o)) return;
    if (dist(o.prev, e.pos) > W.look) return;
    const d = dist(o.prev, enemyHq);
    if (d < frontD) { frontD = d; front = o; }
  });
  if (!front || mine >= frontD + W.lead) return m.speed;
  m.waitTick = world.tick;
  return Math.min(m.speed, (front as Entity).mover!.speed * W.factor);
}

/** So weit (Kacheln) bleiben waffenlose Unterstützer hinter dem vordersten bewaffneten Verband ihrer Lane. */
const SUPPORT_GAP = 1.5;

/** Steht dieser Unterstützer schon auf Höhe der eigenen Front (oder davor)? Ohne bewaffnete Kameraden auf der Lane: nein. */
function aheadOfFront(world: World, e: Entity): boolean {
  const enemyHq = rectCenter(world.map.hq[otherPlayer(e.owner)]);
  let front = Infinity;
  for (const o of world.entities) {
    if (!o.alive || o.owner !== e.owner || !o.weapon || !o.mover || o.mover.route !== e.mover!.route) continue;
    front = Math.min(front, dist(o.prev, enemyHq));
  }
  return front < Infinity && dist(e.pos, enemyHq) < front + SUPPORT_GAP;
}

/** Tank im Sinne der Warte-Regel: schwer, kein Held, Reichweite höchstens rules.formation.wait.tankRange. */
function isTank(world: World, e: Entity): boolean {
  return !!e.mover && unitArmor(e) === 'heavy' && (e.weapon?.def.range ?? Infinity) <= world.rules.formation.wait.tankRange && !UNITS[e.defId as UnitId]?.hero;
}

/** Ab diesem Abstand verlässt ein stehender Verband seinen Platz wieder (kleiner: stehen bleiben, auch wenn die Linie etwas wandert). */
const SETTLE_LEAVE = 0.9;
const SETTLE_AHEAD = 0.4;

/** Auf den Formationsplatz zu; einmal angekommen, ruhig stehen bleiben (kein Nachrücken um Haaresbreite). */
function settle(e: Entity, target: Vec2): Vec2 {
  const m = e.mover!;
  const d = dist(e.pos, target);
  // Rückt die eigene Grenze vor, rückt die Linie gleich mit (so schiebt Präsenz die Grenze weiter); zur Seite und zurück erst später.
  const ahead = (target.x - e.pos.x) * (e.owner === 0 ? 1 : -1);
  if (m.settled && d < SETTLE_LEAVE && ahead < SETTLE_AHEAD) return { x: 0, y: 0 };
  m.settled = d < 0.3;
  return m.settled ? { x: 0, y: 0 } : steer(e, target);
}

/** Direkt auf einen Punkt zu; dort angekommen stehen bleiben. */
function steer(e: Entity, target: Vec2): Vec2 {
  const dx = target.x - e.pos.x;
  const dy = target.y - e.pos.y;
  if (dx * dx + dy * dy < 0.3 * 0.3) return { x: 0, y: 0 };
  return normalize(dx, dy);
}

/** Ist die Strecke von a nach b für dieses Bewegungsprofil frei (in halben Kacheln geprüft)? */
export function lineClear(world: World, a: Vec2, b: Vec2, profile: MoveProfile, owner: PlayerId): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const steps = Math.ceil(Math.sqrt(dx * dx + dy * dy) / 0.5);
  for (let i = 1; i <= steps; i++) {
    const x = a.x + (dx * i) / steps;
    const y = a.y + (dy * i) / steps;
    if (!world.grid.isPassable(cellX(world, owner, x), Math.floor(y), profile)) return false;
  }
  return true;
}

/** So weit (Kacheln) eilen haltende Truppen Eindringlingen im eigenen Gebiet entgegen. */
const DEFEND_RADIUS = 10;
/** Verteidiger in der Basis reagieren auf Eindringlinge im ganzen eigenen Gebiet bis zu dieser Entfernung. */
const DEFEND_RADIUS_BASE = 18;

/**
 * Nächster sichtbarer Gegner im eigenen (oder umkämpften) Gebiet – oder null.
 * Mit `base` zählen nur Gegner innerhalb dieses Kreises (Verteidiger bleiben in der Basis).
 */
function nearestIntruder(world: World, e: Entity, near: SpatialGrid, radius: number, base?: { center: Vec2; r: number }): Entity | null {
  let best: Entity | null = null;
  let bestD = radius * radius;
  // Raster der beweglichen Einheiten (Positionen vom Tick-Anfang); bei Gleichstand gewinnt die kleinere ID.
  near.forEachNear(e.pos.x, e.pos.y, radius, (o) => {
    if (!o.alive || o.kind !== 'unit' || o.owner === e.owner) return;
    const dx = o.prev.x - e.pos.x;
    const dy = o.prev.y - e.pos.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > bestD || (d2 === bestD && (!best || o.id > best.id))) return;
    if (d2 === radius * radius && !best) return; // Rand gehört nicht dazu (wie bisher)
    const cell = world.grid.index(Math.floor(o.prev.x), Math.floor(o.prev.y));
    // Ein Eindringling macht seine Kachel selbst umkämpft – auch die zählt.
    if ((controllerAt(world, cell) !== e.owner && !world.contested[cell]) || !world.isVisibleTo(e.owner, o)) return;
    if (base && dist(o.prev, base.center) > base.r) return;
    best = o;
    bestD = d2;
  });
  return best;
}

/** Nächster sichtbarer Gegner, der höchstens `r` Kacheln von `center` entfernt ist (Sichern: Gegner an der Station). */
function nearestNear(world: World, e: Entity, near: SpatialGrid, center: Vec2, r: number): Entity | null {
  let best: Entity | null = null;
  let bestD = Infinity;
  near.forEachNear(center.x, center.y, r, (o) => {
    if (!o.alive || o.kind !== 'unit' || o.owner === e.owner) return;
    if (sq(o.prev.x - center.x) + sq(o.prev.y - center.y) > r * r || !world.isVisibleTo(e.owner, o)) return;
    const d2 = sq(o.prev.x - e.pos.x) + sq(o.prev.y - e.pos.y);
    if (d2 < bestD || (d2 === bestD && best && o.id < best.id)) {
      best = o;
      bestD = d2;
    }
  });
  return best;
}

/** Bewegt e nach (nx, ny); an Hindernissen wird entlanggerutscht statt gestoppt. */
function moveWithCollision(world: World, e: Entity, nx: number, ny: number, profile: MoveProfile): void {
  const grid = world.grid;
  const cx = (x: number): number => cellX(world, e.owner, x);
  if (grid.isPassable(cx(nx), Math.floor(ny), profile)) {
    e.pos.x = nx;
    e.pos.y = ny;
  } else if (grid.isPassable(cx(nx), Math.floor(e.pos.y), profile)) {
    e.pos.x = nx;
  } else if (grid.isPassable(cx(e.pos.x), Math.floor(ny), profile)) {
    e.pos.y = ny;
  }
}

function normalize(x: number, y: number): Vec2 {
  const l = Math.sqrt(x * x + y * y);
  return l < 1e-9 ? { x: 0, y: 0 } : { x: x / l, y: y / l };
}
