import { UNITS } from '../../data/units';
import { flankFactor } from './flank';
import { stationActive } from './sites';
import { energyCap } from './economy';
import { TERRAIN_INDEX } from '../../data/terrain';
import type { UnitDef, UnitId, WeaponDef } from '../../data/units';
import type { Entity } from '../entity';
import { dist, distToRect, sq } from '../math';
import type { PlayerId, Vec2 } from '../types';
import type { FireStat, PendingProjectile, World } from '../world';
import { controllerAt } from './influence';
import { homeAdvantage, siegeMultiplier } from './front';
import { defenseOf, hitChance, woundsPerShot } from './hitmath';
import { commandBonus } from './hero';
import { aimPoint, rangeTo } from './targeting';
import { dugInFactor, onHit } from './terraform';
import { tryLaunch } from './myr';
import { synergyApBonus, synergyDamageFactor } from './synergy';
import { hasKeystone, trySplit } from './keystone';
import { bomberBlast, furyOf, throwsNothing } from './ksMyriaden';
import { ambushHits, packRate, screenRadius, terraWeapon } from './trTerraformer';
import { mudOnHit } from './mud';
import { deflects, emitRail, hitTechnoclan, railVictims, shielded } from './ksTechnoclan';
import { throughHull } from './hull';
import { frailFactor, gripped, hitTerraformer, quakeWeapon } from './ksTerraformer';
import { TRICK, hasTrick, onTrickShot, trickDamageTaken, warmupRate } from './tricks';
import { acidField, overclocked, volleySpread } from './trMyriaden';
import { hazeMalus, impactTechnoclan, killShot, landEchoes, salvoFactor, struckTechnoclan } from './trTechnoclan';

export interface Hit {
  target: Entity;
  /** So viele Wunden kommen durch – jede trifft ein Modell. */
  wounds: number;
  /** Schaden pro Wunde (Überschuss über ein Modell hinaus verfällt). */
  damage: number;
  attacker: PlayerId;
  /** Wer geschossen hat (Einheitenart, Gebäude, HQ) – für die Schadens-Statistik nach der Runde. */
  src?: string;
  /** Schaden am ganzen Verband: geht über Modelle hinweg, nichts verfällt (Orbitalschlag, Brand, Walze). */
  whole?: boolean;
}

/**
 * Kampf nach Tabletop-Vorbild (siehe hitmath.ts und WeaponDef):
 * Jede Salve feuert lebende Modelle × Schüsse; erwartet durchkommende Wunden werden pro Schütze
 * und Ziel gesammelt, ganze Wunden richten Schaden an – immer am angeschlagenen Modell zuerst,
 * Überschuss verfällt. Wer Modelle verliert, schießt mit weniger.
 *
 * Zwei Schritte: Erst schießen alle, dann wird der Schaden verteilt. So ist es egal, wer in
 * der Liste zuerst steht – kein Spieler hat einen Reihenfolge-Vorteil.
 */
export function updateCombat(world: World): void {
  const hits: Hit[] = [];
  /** Kamikaze-Einheiten, die in diesem Tick eingeschlagen sind. */
  const sacrificed: Entity[] = [];
  /**
   * Als Munition verbrauchte Myr-Modelle (Verband → Anzahl). Sie verschwinden erst nach dem
   * Schießen – sonst hinge es von der Listen-Reihenfolge ab, wessen Schüsse ins Leere gehen.
   */
  const consumed = new Map<Entity, number>();
  shields = shieldMap(world);
  // Schaden beim Einschlag (rules.projectiles.impact): gelandete Geschosse zuerst einsammeln.
  if (world.projectiles.length > 0) landProjectiles(world, hits);
  landEchoes(world, hits); // Zweiter Schlag (Kniff Batterie)

  for (const e of world.entities) {
    const w = e.weapon;
    if (!e.alive || !w) continue;
    // Sprengetopp mit Schlussstein: geht am Ziel des Anlaufs oder als Mine mit voller Wucht hoch, nie an einem Einzelnen.
    const stoneBomber = e.defId === 'bomber' && hasKeystone(world, e.owner, 'bomber');
    const held = (e.stunnedUntil !== undefined && world.tick < e.stunnedUntil) || gripped(world, e);
    if (stoneBomber && (e.mine || !held) && bomberBlast(world, e, hits)) {
      sacrificed.push(e);
      continue;
    }
    if (e.mine || e.ks?.sprint !== undefined) continue;
    if (w.ready > 0) w.ready--;
    if (w.ready > 0 || w.targetId === 0) continue;
    if (held) {
      // betäubt (Notfallverlegung) oder im Wurzelgriff – nur gezählt, Ziel bleibt wie bisher
      const st = world.get(w.targetId);
      if (st && st.alive && rangeTo(e, st) <= w.def.range) fireStat(world, e).blockedTicks++;
      continue;
    }
    const t = world.get(w.targetId);
    if (!t || !t.alive) {
      w.targetId = 0;
      continue;
    }
    if (rangeTo(e, t) > w.def.range) continue;
    // Bauschutz: Neue Gebäude sind kurz unangreifbar.
    if (t.shieldUntil !== undefined && world.tick < t.shieldUntil) {
      fireStat(world, e).blockedTicks++;
      continue;
    }
    // Werfer (Myr-Kanone, -Katapult): statt eines Schusses eigene Myrs werfen, solange eine Ladung da ist.
    const udef = e.kind === 'unit' ? UNITS[e.defId as UnitId] : undefined;
    const fury = furyOf(world, e); // Todeswut: alte Drohnen und (Schlussstein Hund) die ganze Lane feuern und werfen schneller
    const haste = overclocked(world, e, fury ? fury.fireRate : 1); // Übertakten (Kniff Drohnen)
    // Sprengetopp (25.10.): erst die Sprengladungen werfen, danach Kamikaze.
    if (udef?.charges && (e.charges ?? 0) > 0) {
      throwCharge(world, e, t, udef.charges);
      w.ready = Math.max(1, Math.round((udef.charges.cooldown * world.tps) / haste));
      continue;
    }
    if (stoneBomber) continue; // leer: gräbt sich gleich ein
    // Werfer (Myr-Kanone, -Katapult) – die Kanone im Stein-Modus wirft keine Drohnen.
    const launch = udef?.launch;
    const launchRange = launch ? launch.range + (e.defId === 'catapult' && hasTrick(world, e.owner, 'longThrow') ? TRICK.longThrow.range : 0) : 0;
    if (launch && !e.stoneMode && !throwsNothing(world, e) && rangeTo(e, t) <= launchRange && tryLaunch(world, e, t, consumed)) {
      w.ready = Math.max(1, Math.round((launch.cooldown * world.tps) / haste));
      continue;
    }
    if (e.defId === 'catapult' && rangeTo(e, t) > w.baseDef.range) continue; // Weitwurf (Kniff) gilt nur für Verspotter, nicht für Steine
    let damage = damagePerWound(world, e, t);
    if (damage <= 0) continue;
    if (t.kind === 'wall') world.wallHitters[e.owner].add(e.id); // Messung: bricht statt umgeht
    if (e.weaken && world.tick < e.weaken.until) damage *= e.weaken.damage; // geschwächt (Schlammschleuder)
    if (e.power !== undefined) damage *= e.power; // Gerufener mit gemindertem Kraft-Pool des Beschwörers
    damage *= flankFactor(world, e); // Flankenangriff nach dem Überqueren einer gegnerischen Schlucht
    // Technoclan-Verbund/Elite (25.10.): Ansitz (still gestanden) und Kopfschuss (erster Treffer auf ein neues Ziel).
    const tech = e.tech;
    let techHit = 0;
    if (tech) {
      const still = tech.mods.still;
      if (still && world.tick - tech.still >= still.seconds * world.tps) {
        techHit = still.hit;
        damage *= still.damage;
      }
      if (tech.eliteFx && tech.eliteFx.headshot > 0 && tech.lastTarget !== t.id) damage *= 1 + tech.eliteFx.headshot;
      tech.lastTarget = t.id;
    }

    // Myriaden: Masse als Stärke, Munition wörtlich, Kamikaze.
    const def = e.kind === 'unit' ? UNITS[e.defId as UnitId] : undefined;
    let factor = ambushHits(world, e, t); // Hinterhalt (Kniff Borkenschützen)
    let swarmAp = 0;
    if (def?.swarm && def.swarm.perNeighbor > 0) {
      const sb = swarmBonus(world, e, def.swarm.perNeighbor, def.swarm.max, def.swarm.radius);
      factor *= 1 + sb;
      // Test-Schalter: Durchschlag im Schwarm – ab diesem Anteil des Höchstbonus +1 Durchschlag.
      if (world.rules.swarmAp > 0 && sb >= world.rules.swarmAp * def.swarm.max - 1e-9) swarmAp = 1;
    }
    // Munition: Drohnen – oder Felsen, wenn Geröll in der Nähe liegt (Bauwerke zuerst mit Felsen).
    let rock = false;
    if (def?.ammo) {
      const rocks = def.ammo.rocks && nearTerrain(world, e, RUBBLE, def.ammo.rocks.radius) ? def.ammo.rocks : null;
      if (rocks && t.kind !== 'unit') rock = true;
      else if (useAmmo(world, e, def.ammo.unit, def.ammo.radius, def.ammo.shotsPer, consumed)) rock = false;
      else if (rocks) rock = true;
      else factor *= def.ammo.emptyFactor;
      if (rock && rocks && t.kind !== 'unit') damage *= rocks.structureBonus;
    }

    factor *= salvoFactor(world, e); // Volle Ladung (Kniff Koloss)
    const shots = aliveModels(e) * w.def.shots;
    const bonus = commandBonus(world, e) + techHit - hazeMalus(world, e); // Qualm (Kniff Plasmawerfer)
    const blast = rock ? undefined : w.def.blast; // Felsen: kein Explosiv-Bonus gegen Masse
    const apBonus = swarmAp + synergyApBonus(world, e); // Lane-Bonus Geröll
    const wdef = terraWeapon(world, e, quakeWeapon(world, e, apBonus > 0 ? { ...w.def, ap: w.def.ap + apBonus } : w.def));
    const expected = (shots + blastShots(blast, t)) * woundsPerShot(wdef, defenseOf(world, t, e), bonus) * factor;
    const bounced = shielded(world, t, e.pos, wdef); // Energieschild: auch keine Zustände beim Abfeuern
    // Zersetzung: Drohnen-Schüsse weichen die Rüstung schwerer Einheiten auf (zählt für die nächsten Schüsse).
    const corrode = !bounced && e.kind === 'unit' && t.kind === 'unit' && t.armor === 'heavy' ? UNITS[e.defId as UnitId].corrode : undefined;
    if (corrode) {
      const c = t.corrosion && world.tick < t.corrosion.until ? t.corrosion : { shots: 0, level: 0, until: 0 };
      c.shots += shots;
      c.level = Math.min(corrode.max, Math.floor(c.shots / corrode.shotsPerLevel));
      c.until = world.tick + Math.round(corrode.seconds * world.tps);
      t.corrosion = c;
    }
    // Myr-Kanone im Stein-Modus (25.10.): Steintreffer auf Schwere zersetzen – voll nur mit Geröll in der Nähe.
    const sm = !bounced && e.stoneMode && t.kind === 'unit' && t.armor === 'heavy' ? def?.stoneMode : undefined;
    if (sm) {
      const rubble = nearTerrain(world, e, RUBBLE, sm.rubbleRadius);
      const c = t.corrosion && world.tick < t.corrosion.until ? t.corrosion : { shots: 0, level: 0, until: 0 };
      c.shots += shots * hitChance(w.def, defenseOf(world, t, e), bonus) * (rubble ? sm.perHit : sm.perHitPlain);
      c.level = Math.max(c.level, Math.min(rubble ? sm.max : sm.maxPlain, Math.floor(c.shots / sm.shotsPerLevel)));
      c.until = world.tick + Math.round(sm.seconds * world.tps);
      t.corrosion = c;
    }
    // Technoclan-Verbund/Elite (25.10.): Panzerriss, Zielmarkierung für alle.
    if (tech && !bounced) {
      const m = tech.mods;
      if (m.crack && t.kind === 'unit' && t.armor === 'heavy') {
        const c = t.corrosion && world.tick < t.corrosion.until ? t.corrosion : { shots: 0, level: 0, until: 0 };
        c.level = Math.max(c.level, m.crack.level);
        c.until = Math.max(c.until, world.tick + Math.round(m.crack.seconds * world.tps));
        t.corrosion = c;
      }
      if (tech.eliteFx?.mark && t.kind === 'unit') t.mark = { owner: e.owner, until: world.tick + 2 * world.tps };
    }
    // Hainhüter (25.10.): anhaltender Beschuss verwurzelt Schwere (mit Schlussstein Wald: jeder Treffer, siehe hitTerraformer).
    if (def?.root && !bounced && t.kind === 'unit' && t.armor === 'heavy' && !hasKeystone(world, e.owner, e.defId)) addRoot(world, t, def.root, w.cooldownTicks / world.tps);
    // Schlammmonster: Wer sie aus kurzer oder mittlerer Reichweite beschießt, den stürmen sie an.
    const charge = t.kind === 'unit' && e.kind === 'unit' ? UNITS[t.defId as UnitId].charge : undefined;
    if (charge && w.def.range <= charge.maxRange) t.charge = { target: e.id, until: world.tick + Math.round(charge.seconds * world.tps) };
    if (def?.kamikaze) {
      // Sprengetopp nach seinen Ladungen (25.10.): nur noch ein Teil der Explosion.
      if (def.charges) damage *= def.charges.kamikazeFactor;
      // Eine einzige Explosion: der erwartete Schaden in einem Schlag.
      const spread = t.kind === 'unit' ? Math.min(world.rules.kamikazeSpread, aliveModels(t)) : 0;
      hits.push({ target: t, ...blastHit(t, damage, expected, spread), attacker: e.owner, src: e.defId });
      sacrificed.push(e);
    }
    const salvoStart = hits.length;
    // Schaden beim Einschlag (Standard seit 05.11.): Ziel, Fläche und Durchschuss werden erst beim Einschlag bestimmt.
    const impact = world.rules.projectiles.impact && !def?.kamikaze;
    if (!def?.kamikaze && !impact && !bounced) collect(w.acc, t, expected, damage, e.owner, hits, e.defId);
    if (wdef.splash && !impact) splashHits(world, e, t, wdef, shots, factor, bonus, hits, blast);
    // Durchschuss: der nächste Gegner hinter dem Ziel bekommt einen Teil der Schüsse ab.
    if (wdef.pierce && t.kind === 'unit' && !impact) {
      const behind = nextBehind(world, e, t);
      if (behind) {
        const dmg = damagePerWound(world, e, behind);
        if (dmg > 0) collect(w.acc, behind, shots * wdef.pierce * factor * woundsPerShot(wdef, defenseOf(world, behind, e), bonus), dmg, e.owner, hits, e.defId);
      }
    }
    trimAccumulator(w.acc, t.id);
    // Netz-Aufstieg (Technoclan): kurz schnelleres Feuer.
    const rate = haste * warmupRate(world, e, t) * packRate(world, e) * (e.net && world.tick < e.net.ascendUntil ? world.rules.network.ascendFireRate : 1) * (e.stoneMode && def?.stoneMode ? def.stoneMode.rate : 1);
    // Drohnen nehmen Bruchteile eines Ticks mit: gerundet wäre Übertakten in Todeswut (7,5 statt 8 Ticks) wirkungslos.
    const reload = w.cooldownTicks / rate;
    w.ready = rate === 1 ? w.cooldownTicks : Math.max(1, e.defId === 'drone' ? reload + w.ready : Math.round(reload));
    e.combatTick = world.tick;
    if (e.tf && bounced) e.tf.lastShot = world.tick;
    else if (e.tf) onHit(world, e, t); // Terra-Former: letzter Schuss, Frost-Treffer
    if (!bounced) onTrickShot(world, e, t); // Kniffe (v2): Zielfunk
    const heavy = e.kind === 'hq' || w.def.damage >= 30;
    if (def?.kamikaze) world.emit({ type: 'shot', owner: e.owner, from: { x: e.pos.x, y: e.pos.y }, to: aimPoint(e, t), heavy });
    else {
      const payload = impact ? { shots: shots * factor, blast, bonus, wdef, dpw0: damagePerWound(world, e, t), wps0: woundsPerShot(wdef, defenseOf(world, t, e), bonus) } : undefined;
      fireSalvo(world, e, t, hits, salvoStart, expected, damage, shots + blastShots(blast, t), heavy, payload);
    }
  }

  for (const [squad, n] of consumed) {
    for (let k = 0; k < n && squad.alive; k++) {
      squad.hp -= currentModelWounds(squad);
      if (squad.hp <= 1e-6) world.destroy(squad, null); // ganz verbraucht – kein Verlust, kein Täter
    }
  }

  applyHits(world, hits);
  for (const e of sacrificed) world.destroy(e, e.owner);
}

const RUBBLE = TERRAIN_INDEX.rubble;

/** Messung je Einheitenart (nur Statistik). */
function fireStat(world: World, e: Entity): FireStat {
  const fire = world.players[e.owner].stats.fire;
  return (fire[e.defId] ??= { salvos: 0, projectiles: 0, shots: 0, theory: 0, potential: 0, dealt: 0, lostInFlight: 0, caught: 0, blockedTicks: 0 });
}

/**
 * Feuergruppen (05.11.): Wie viele Geschosse eine Salve hat und wie viele Modelle hinter jedem stehen.
 * Die Modelle eines vollen Verbands verteilen sich gleichmäßig auf `fireGroups` Gruppen (Gruppengröße aufgerundet).
 * Bei Verlusten schrumpfen erst die Gruppen; eine Gruppe entfällt, sobald die übrigen Modelle in weniger Gruppen
 * passen (8 Drohnen, 2 Gruppen: 5 Modelle → 3+2, 2 Modelle → 2). Mehr Gruppen als Modelle teilen ein Modell auf.
 * Rückgabe: Gewichte je Geschoss (Summe 1).
 */
export function fireGroupWeights(models: number, alive: number, fireGroups: number): number[] {
  const fg = Math.max(1, Math.floor(fireGroups));
  if (fg <= 1 || alive <= 0) return [1];
  if (fg >= models) {
    const n = Math.max(1, Math.ceil((alive * fg) / models - 1e-9));
    return Array.from({ length: n }, () => 1 / n);
  }
  const size = Math.ceil(models / fg);
  const n = Math.min(fg, Math.max(1, Math.ceil(alive / size - 1e-9)));
  const base = Math.floor(alive / n);
  const extra = alive - base * n;
  return Array.from({ length: n }, (_, i) => (base + (i < extra ? 1 : 0)) / alive);
}

/** Ganze Wunden nach Gewichten aufteilen (größter Rest, bei Gleichstand die vordere Gruppe) – die Summe bleibt exakt. */
export function splitWounds(wounds: number, weights: number[]): number[] {
  const raw = weights.map((wt) => wounds * wt);
  const out = raw.map((x) => Math.floor(x + 1e-9));
  let left = wounds - out.reduce((a, b) => a + b, 0);
  const order = raw.map((x, i) => [x - Math.floor(x + 1e-9), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; left > 0 && k < order.length; k++, left--) out[order[k]![1]]!++;
  return out;
}

/**
 * Eine Salve als Geschosse ausgeben (05.11., Feuergruppen): Die Treffer, die diese Salve erzeugt hat (hits ab `from`),
 * werden auf die Feuergruppen verteilt; je Gruppe genau ein 'shot'-Ereignis mit Einschlag-Tick. Schaden beim Abfeuern
 * (Standard): Treffer bleiben, wie sie sind – an der Rechnung ändert sich nichts. Schaden beim Einschlag: die Treffer
 * fliegen als PendingProjectile mit und fallen zum Einschlag-Tick (Ziel tot → verfallen).
 */
function fireSalvo(world: World, e: Entity, t: Entity, hits: Hit[], from: number, expected: number, damage: number, shots: number, heavy: boolean, payload?: SalvoPayload): void {
  const w = e.weapon!;
  const weights = fireGroupWeights(e.models, aliveModels(e), w.def.fireGroups ?? 1);
  const at = aimPoint(e, t);
  const dx = at.x - e.pos.x;
  const dy = at.y - e.pos.y;
  const flight = Math.max(1, Math.round((Math.sqrt(dx * dx + dy * dy) / world.rules.projectiles.speed) * world.tps));
  const split = (w.def.fireGroups ?? 1) > e.models;
  const step = split ? Math.round(world.rules.projectiles.stagger * world.tps) : 0;
  const salvo = hits.slice(from);
  const parts = salvo.map((h) => splitWounds(h.wounds, weights));
  const st = fireStat(world, e);
  st.salvos++;
  st.projectiles += weights.length;
  st.shots += shots;
  st.theory += expected * damage;
  weights.forEach((wt, g) => {
    const spawn = world.tick + g * step;
    const land = spawn + flight;
    let wounds = 0;
    salvo.forEach((h, k) => {
      if (h.target === t) wounds += parts[k]![g]!;
    });
    if (payload) {
      wounds = expected * wt;
      world.projectiles.push({
        land,
        attacker: e.owner,
        src: e.defId,
        shooter: e.id,
        target: t.id,
        from: { x: e.pos.x, y: e.pos.y },
        point: { x: at.x, y: at.y },
        expected: expected * wt,
        damage,
        shots: payload.shots * wt,
        blast: payload.blast,
        bonus: payload.bonus,
        wdef: payload.wdef,
        dpw0: payload.dpw0,
        wps0: payload.wps0,
        share: wt,
      });
    }
    world.emit({
      type: 'shot',
      owner: e.owner,
      from: { x: e.pos.x, y: e.pos.y },
      to: at,
      heavy,
      shooter: e.id,
      target: t.id,
      unit: e.defId,
      group: g,
      groups: weights.length,
      budget: expected * wt,
      wounds,
      spawn,
      land,
      salvoShots: shots,
    });
  });
}

/** Was eine Salve für den Schaden beim Einschlag mitnimmt (Werte zum Zeitpunkt des Abfeuerns). */
interface SalvoPayload {
  /** Schüsse der Salve × Masse-/Munitionsfaktor (ohne Explosiv-Bonus). */
  shots: number;
  blast: number | undefined;
  bonus: number;
  wdef: WeaponDef;
  /** Schaden je Wunde gegen das Ziel ohne Schützen-Boni und erwartete Wunden je Schuss gegen das Ziel – Bezug zum Umrechnen. */
  dpw0: number;
  wps0: number;
}

/**
 * Schaden beim Einschlag (05.11., Standard): Zum Einschlag-Tick trifft das Geschoss sein Ziel, wenn es noch lebt. Ist es
 * tot, trifft es einen Nachrücker: den nächsten Gegner am Einschlagpunkt (rules.projectiles.catch + Einheitenradius),
 * neu gerechnet gegen dessen Rüstung und Panzerung. Steht dort niemand, verfällt der Schaden (Statistik lostInFlight).
 * Fläche und Durchschuss werden erst jetzt bestimmt – wer dann im Radius steht, wird getroffen.
 */
function landProjectiles(world: World, hits: Hit[]): void {
  const keep: PendingProjectile[] = [];
  /** Schützen, deren Strahl schon gemeldet ist (eine Salve = mehrere Feuergruppen = ein Strahl). */
  const rails = new Set<number>();
  for (const p of world.projectiles) {
    if (p.land > world.tick) {
      keep.push(p);
      continue;
    }
    const shooter = world.get(p.shooter);
    const live = shooter && shooter.alive && shooter.weapon ? shooter : undefined;
    const acc = live ? live.weapon!.acc : new Map<number, number>();
    const fire = world.players[p.attacker].stats.fire[p.src];
    const target = world.get(p.target);
    if (p.src === 'myrcannon') acidField(world, p.attacker, p.point); // Säuregeschoss (Kniff)
    // Wer sich inzwischen eingegraben hat (Mine), dem fliegt gezieltes Feuer über den Kopf.
    let struck: Entity | undefined = target && target.alive && (!target.mine || p.wdef.splash) ? target : undefined;
    let expected = p.expected;
    let damage = p.damage;
    const line = railVictims(world, p); // Schienenschuss: alle auf der Linie, das Ziel immer
    if (!struck && !line) {
      struck = catchTarget(world, p.attacker, p.point);
      if (struck) {
        // Nachrücker: Verwunden/Rüstung und Schaden je Wunde gegen das neue Ziel umrechnen.
        const wps = woundsPerShot(p.wdef, defenseOf(world, struck, live), p.bonus);
        expected = p.wps0 > 0 ? (p.expected * wps) / p.wps0 : p.shots * wps;
        if (live && p.dpw0 > 0) damage = (p.damage * damagePerWound(world, live, struck)) / p.dpw0;
        if (fire) fire.caught += expected * damage;
      } else if (fire) fire.lostInFlight += p.expected * p.damage;
    }
    const bounced = !!struck && deflects(world, struck, p.from, p.wdef);
    if (bounced) expected = 0; // Energieschild: abgeprallt heißt nicht getroffen
    if (struck && damage > 0 && expected > 0) {
      collect(acc, struck, expected, damage, p.attacker, hits, p.src);
      keystoneHit(world, p.attacker, p.src, struck);
      struckTechnoclan(world, p, struck, live, hits); // Fangschuss, Qualm, Abpraller
    }
    for (const o of line ?? []) {
      if (o === struck || deflects(world, o, p.from, p.wdef)) continue;
      const dmg = live && p.dpw0 > 0 ? (p.damage * damagePerWound(world, live, o)) / p.dpw0 : p.damage;
      collect(acc, o, p.shots * woundsPerShot(p.wdef, defenseOf(world, o, live), p.bonus), dmg, p.attacker, hits, p.src);
      keystoneHit(world, p.attacker, p.src, o);
      killShot(world, p, o, hits);
    }
    if (line && !rails.has(p.shooter)) {
      rails.add(p.shooter);
      emitRail(world, p, line);
    }
    if (live && p.wdef.splash) {
      for (const o of world.entities) {
        if (o === struck || line?.includes(o) || !o.alive || o.owner === p.attacker || !inSplash(world, p.wdef, p.point, o)) continue;
        const dmg = damagePerWound(world, live, o);
        if (dmg <= 0) continue;
        const n = (p.shots + blastShots(p.blast, o) * p.share) * (live.tech?.eliteFx?.splashFull ? 1 : 0.5);
        collect(acc, o, n * woundsPerShot(p.wdef, defenseOf(world, o, live), p.bonus), dmg, p.attacker, hits, p.src);
        keystoneHit(world, p.attacker, p.src, o);
        if (p.wdef.clump) mudOnHit(world, live, o);
        world.players[p.attacker].stats.splashHits++;
      }
    }
    if (live && p.wdef.pierce && struck && struck.kind === 'unit' && !line && !bounced) {
      const behind = nextBehind(world, live, struck);
      if (behind && !deflects(world, behind, p.from, p.wdef)) {
        const dmg = damagePerWound(world, live, behind);
        if (dmg > 0) {
          collect(acc, behind, p.shots * p.wdef.pierce * woundsPerShot(p.wdef, defenseOf(world, behind, live), p.bonus), dmg, p.attacker, hits, p.src);
          keystoneHit(world, p.attacker, p.src, behind);
          if (p.src === 'wardMeadow') world.emit({ type: 'terraTrick', owner: p.attacker, what: 'blade', entity: live.id, pos: { x: struck.pos.x, y: struck.pos.y }, to: { x: behind.pos.x, y: behind.pos.y } });
        }
      }
    }
    impactTechnoclan(world, p, live); // Leuchtmunition, Zweiter Schlag
    if (live) trimAccumulator(acc, struck?.id ?? -1);
  }
  world.projectiles = keep;
}

/** Steht o in der Fläche dieser Waffe um `at`? Bauwerke trifft nur die Erschütterung, der Bauschutz gilt auch dort. */
function inSplash(world: World, w: WeaponDef, at: Vec2, o: Entity): boolean {
  if (o.kind === 'unit') return dist(o.pos, at) - o.radius <= w.splash!;
  if (!w.quake || !o.rect || (o.shieldUntil !== undefined && world.tick < o.shieldUntil)) return false;
  return distToRect(at, o.rect) <= w.splash!;
}

/** Zustände der Schlusssteine am Getroffenen (Brand, Wurzeln, Eis). */
function keystoneHit(world: World, attacker: PlayerId, src: string, t: Entity): void {
  if (t.kind !== 'unit') return;
  hitTechnoclan(world, attacker, src, t);
  hitTerraformer(world, attacker, src, t);
}

/** Nachrücker am Einschlagpunkt: nächster lebender Gegner-Verband im Fangradius (bei Gleichstand die kleinere ID). */
function catchTarget(world: World, attacker: PlayerId, point: Vec2): Entity | undefined {
  const r = world.rules.projectiles.catch;
  if (r <= 0) return undefined;
  let best: Entity | undefined;
  let bestD = Infinity;
  for (const o of world.entities) {
    if (!o.alive || o.kind !== 'unit' || o.owner === attacker || o.mine) continue; // Minen räumt nur Fläche
    const d = dist(o.pos, point) - o.radius;
    if (d > r) continue;
    if (d < bestD || (d === bestD && best && o.id < best.id)) {
      bestD = d;
      best = o;
    }
  }
  return best;
}

/** Treffer anwenden: je Wunde ein Modell, Überschuss verfällt; Statistik, Tod, Beute (auch für Ladungen und Felder). */
export function applyHits(world: World, hits: Hit[]): void {
  for (const h of hits) {
    const t = h.target;
    if (!t.alive) continue;
    t.combatTick = world.tick;
    t.hitTick = world.tick;
    const fire = h.src ? world.players[h.attacker].stats.fire[h.src] : undefined;
    const damage = h.damage * frailFactor(world, t); // Vereisung: von allem mehr, auch von Schlamm und Brand
    if (fire) fire.potential += h.wounds * damage;
    for (let k = 0; k < h.wounds && t.alive; k++) {
      let dealt = Math.min(damage, h.whole ? t.hp : currentModelWounds(t));
      // Schild des Schildgenerators fängt zuerst ab.
      if (t.stationShield) {
        const absorbed = Math.min(t.stationShield, dealt);
        t.stationShield -= absorbed;
        dealt -= absorbed;
        if (dealt <= 0) continue;
      }
      if (t.hull) {
        dealt = throughHull(world, t, dealt);
        if (dealt <= 0) continue;
      }
      // Statistik nach der Runde: Schaden je eigener Einheitenart und je getroffener Art.
      const st = world.players[h.attacker].stats;
      const src = h.src ?? '?';
      const to = t.kind === 'unit' ? t.defId : t.kind;
      st.damageBy[src] = (st.damageBy[src] ?? 0) + dealt;
      st.damageTo[to] = (st.damageTo[to] ?? 0) + dealt;
      const split = `${src}>${t.kind === 'unit' ? 'unit' : t.kind}`;
      st.damageSplit[split] = (st.damageSplit[split] ?? 0) + dealt;
      if (fire) fire.dealt += dealt;
      t.hp -= dealt;
      if (t.kind === 'hq') world.players[h.attacker].stats.hqDamageDealt += dealt;
      if (t.hp > 1e-6) trySplit(world, t); // Teilung (Schlussstein Battlesphäre)
      if (t.hp <= 1e-6) {
        t.hp = 0;
        world.destroy(t, h.attacker);
        // Beute: Wer eine gegnerische Fabrik zerstört, bekommt einen Teil ihres Preises.
        if (t.kind === 'building' && h.attacker !== t.owner) {
          const amount = Math.floor((t.paid ?? 0) * world.rules.front.buildingBounty);
          const p = world.players[h.attacker];
          p.energy = Math.min(energyCap(world, p.id), p.energy + amount);
          p.stats.bounty += amount;
          world.emit({ type: 'bounty', owner: h.attacker, amount, name: t.name });
        }
      }
    }
  }
}

/** Sprengladung werfen (Myr-Sprengetopp): fliegt `flight` s, explodiert dann am Ziel (siehe landCharge in myr.ts). Bündelwurf (Kniff): alle auf einmal. */
function throwCharge(world: World, e: Entity, t: Entity, c: NonNullable<UnitDef['charges']>): void {
  const spots = volleySpread(world, e, t);
  e.charges = (e.charges ?? 0) - spots.length;
  const base = UNITS[e.defId as UnitId].weapon!;
  // Review 18.11.: die erforschte Waffe des Verbands (Ausrüstung: Stärke, Durchschlag, Schaden ×) statt der Stammdaten –
  // sonst erreichte die Brut-Ausrüstung die Ladungen nie. Der Ladungsschaden skaliert mit dem Schaden-Faktor der Forschung.
  const w = e.weapon?.def ?? base;
  const damage = c.damage * (base.damage > 0 ? w.damage / base.damage : 1) * synergyDamageFactor(world, e);
  for (const [k, to] of spots.entries()) world.flights.push({
    owner: e.owner,
    unit: e.defId as UnitId,
    models: 0,
    from: { x: e.pos.x, y: e.pos.y },
    to,
    start: world.tick,
    land: world.tick + Math.max(1, Math.round(c.flight * world.tps)),
    route: e.mover?.route ?? 'mid',
    charge: { target: t.id, damage, radius: c.radius, weapon: { ...w, damage } },
    volley: spots.length > 1 ? k + 1 : undefined,
  });
  const land = world.tick + Math.max(1, Math.round(c.flight * world.tps));
  world.emit({ type: 'shot', owner: e.owner, from: { x: e.pos.x, y: e.pos.y }, to: { x: t.pos.x, y: t.pos.y }, heavy: true, shooter: e.id, target: t.id, unit: e.defId, group: 0, groups: 1, spawn: world.tick, land });
  // Keine Ladung mehr: zurück zur Kamikaze-Reichweite.
  if (e.charges <= 0 && e.weapon) e.weapon.def = { ...e.weapon.def, range: base.range };
}

/** Verwurzelung sammeln (Hainhüter): Beschuss-Sekunden auf diesem Ziel; Lücken über `gap` s setzen zurück. */
function addRoot(world: World, t: Entity, r: NonNullable<UnitDef['root']>, seconds: number): void {
  const st = t.root ?? { seconds: 0, last: -1e9, until: 0, immuneUntil: 0, hitBonus: r.hitBonus };
  if (world.tick < st.until || world.tick < st.immuneUntil) {
    t.root = st;
    return;
  }
  if (world.tick - st.last > r.gap * world.tps) st.seconds = 0;
  st.seconds += seconds;
  st.last = world.tick;
  if (st.seconds >= r.after) {
    st.until = world.tick + Math.round(r.seconds * world.tps);
    st.immuneUntil = st.until + Math.round(r.immune * world.tps);
    st.hitBonus = r.hitBonus;
    st.seconds = 0;
    world.emit({ type: 'rooted', owner: t.owner, pos: { x: t.pos.x, y: t.pos.y } });
  }
  t.root = st;
}

/** Verwurzelt? (bewegt sich nicht, wird besser getroffen) */
export function isRooted(world: World, e: Entity): boolean {
  return !!e.root && world.tick < e.root.until;
}

/** Der nächste gegnerische Verband hinter dem Ziel (in Schussrichtung, höchstens 2 Kacheln dahinter, nah an der Linie). */
function nextBehind(world: World, shooter: Entity, target: Entity): Entity | null {
  const dx = target.pos.x - shooter.pos.x;
  const dy = target.pos.y - shooter.pos.y;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len < 1e-6) return null;
  const ux = dx / len;
  const uy = dy / len;
  let best: Entity | null = null;
  let bestAlong = Infinity;
  for (const o of world.entities) {
    if (o === target || !o.alive || o.kind !== 'unit' || o.owner === shooter.owner || o.mine) continue;
    const ox = o.pos.x - target.pos.x;
    const oy = o.pos.y - target.pos.y;
    const along = ox * ux + oy * uy;
    if (along <= 0 || along > 2) continue;
    const side = Math.abs(ox * uy - oy * ux);
    if (side > 0.8 + o.radius) continue;
    if (along < bestAlong || (along === bestAlong && best && o.id < best.id)) {
      bestAlong = along;
      best = o;
    }
  }
  return best;
}

/** Liegt eine Kachel dieser Bodenart im Radius um e (Kachelmitten)? */
export function nearTerrain(world: World, e: Entity, terrain: number, radius: number): boolean {
  const grid = world.grid;
  const r2 = radius * radius;
  const x0 = Math.max(0, Math.floor(e.pos.x - radius));
  const x1 = Math.min(grid.width - 1, Math.floor(e.pos.x + radius));
  const y0 = Math.max(0, Math.floor(e.pos.y - radius));
  const y1 = Math.min(grid.height - 1, Math.floor(e.pos.y + radius));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - e.pos.x;
      const dy = y + 0.5 - e.pos.y;
      if (dx * dx + dy * dy <= r2 && grid.terrain[y * grid.width + x] === terrain) return true;
    }
  }
  return false;
}

/** Explosiv: +1 Schuss je `blast` lebende Modelle des Ziels (0 ohne Explosiv-Waffe). */
export function blastShots(blast: number | undefined, t: Entity): number {
  return blast ? Math.floor(aliveModels(t) / blast) : 0;
}

/** Lebende Modelle eines Verbands (Einzelmodelle und Gebäude: 1). */
export function aliveModels(e: Entity): number {
  if (e.models <= 1) return 1;
  return Math.max(1, Math.min(e.models, Math.ceil(e.hp / e.modelWounds - 1e-9)));
}

/** Leben des Modells, das gerade Schaden nimmt (das angeschlagene zuerst). */
/**
 * Eine einzelne Explosion (Kamikaze, Sprengladung) als Treffer: `expected` erwartete Wunden zu je `damage`. Wie im normalen
 * Kampf verfällt Schaden über ein Modell hinaus – also erst je Wunde auf das Modell deckeln, dann mit der Erwartung
 * multiplizieren: expected · min(damage, Leben je Modell). 18.11.: vorher min(expected · damage, Modell) – gegen weiche Ziele
 * bis +44 % zu viel (Ladung gegen Halmläufer: 20 statt 13,9). `spread` > 1 verteilt auf so viele Wunden (rules.kamikazeSpread).
 */
export function blastHit(t: Entity, damage: number, expected: number, spread = 0): { wounds: number; damage: number } {
  // Test-Schalter kamikazeSpread (Standard aus): die Explosion bewusst auf mehrere Modelle verteilen – wie bisher.
  if (spread > 1) return { wounds: spread, damage: (damage * expected) / spread };
  const perWound = t.kind === 'unit' && t.models > 1 ? Math.min(damage, t.modelWounds) : damage;
  const total = perWound * expected;
  const wounds = Math.max(1, Math.ceil(expected - 1e-9));
  return { wounds, damage: total / wounds };
}

export function currentModelWounds(e: Entity): number {
  if (e.models <= 1) return e.hp;
  return e.hp - (aliveModels(e) - 1) * e.modelWounds;
}

/** Schaden pro durchgekommener Wunde – mit allen Zu- und Abschlägen (0 = darf dieses Ziel nicht angreifen). */
export function damagePerWound(world: World, e: Entity, t: Entity): number {
  const w = e.weapon!;
  let damage = w.def.damage * synergyDamageFactor(world, e); // Lane-Bonus Matsch
  if (t.kind === 'unit' && w.def.vs) damage *= w.def.vs[t.armor] ?? 1; // Schadensfaktor gegen diese Panzerung
  // Technoclan (25.10.): Gebäudeschaden des Schützen; erlittener Schaden des Ziels (Panzerung, Schutz).
  if (e.tech) {
    if ((t.kind === 'building' || t.kind === 'hq') && e.tech.mods.structure) damage *= e.tech.mods.structure;
  }
  damage *= trickDamageTaken(world, t, e); // Rollschild, Harzborke, Granitkern, Fels
  if (t.tech) {
    if (t.tech.mods.damageTaken) damage *= t.tech.mods.damageTaken;
    if (t.tech.guardOn && t.tech.mods.guard) damage *= t.tech.mods.guard.damageTaken;
  }
  if (t.kind !== 'unit') {
    damage *= w.def.structureDamage ?? 1;
    // Belagerungsdruck: Wer mehr Gebiet hält, trifft HQ und Gebäude härter.
    damage *= siegeMultiplier(world, t.owner);
    // Belagerungsturm (Station): Einheiten seiner Lane ab der Eskalation härter gegen Bauwerke.
    if (e.mover && world.phaseIndex >= 1 && stationActive(world, e.owner, e.mover.route, 'siegeTower')) damage *= world.rules.sites.siegeTower;
  }
  if (t.kind === 'hq') damage *= world.hqDamageMult;
  // Schild-Aura (Frostwächter in der Nähe des Ziels)
  const shield = shields.get(t.id);
  if (shield !== undefined) damage *= shield;
  // Gebäude in der eigenen Basis sind befestigt, vorgeschobene nicht.
  if (t.kind === 'building' && t.fortified) damage *= world.rules.baseBuildingDamageTaken;
  // Eingegraben (Felsbastion auf eigenem Geröll)
  if (t.tf) damage *= dugInFactor(t);
  // Heimvorteil: im eigenen Einflussgebiet halten Einheiten mehr aus.
  const home = t.kind === 'unit' ? homeAdvantage(world) : 0;
  const bonus = t.kind === 'unit' && world.tick < world.players[t.owner].emergency.bonusUntil;
  if ((home > 0 || bonus) && controllerAt(world, world.grid.index(Math.floor(t.pos.x), Math.floor(t.pos.y))) === t.owner) {
    damage *= 1 - (1 - world.rules.homeDamageTaken) * home;
    // Nach der Notfallverlegung: kurz noch mehr Schutz im eigenen Gebiet.
    if (bonus) damage *= world.rules.emergency.bonusDamageTaken;
  }
  return damage;
}

/** Schild-Auren dieses Ticks: Entity-ID → Schadensfaktor (der stärkste Schild zählt). */
let shields = new Map<number, number>();

/** Wer steht im Schild eines eigenen Frostwächters (UnitDef.shieldAura)? Einmal je Tick. */
function shieldMap(world: World): Map<number, number> {
  const out = new Map<number, number>();
  for (const s of world.entities) {
    if (!s.alive || s.kind !== 'unit') continue;
    const aura = UNITS[s.defId as UnitId].shieldAura;
    if (!aura) continue;
    const r2 = sq(screenRadius(world, s, aura.radius));
    for (const o of world.entities) {
      if (!o.alive || o.kind !== 'unit' || o.owner !== s.owner || o === s) continue;
      const dx = o.pos.x - s.pos.x;
      const dy = o.pos.y - s.pos.y;
      if (dx * dx + dy * dy > r2) continue;
      out.set(o.id, Math.min(out.get(o.id) ?? 1, aura.factor));
    }
  }
  return out;
}

/** So viele Ziele mit angebrochenen Wunden merkt sich ein Schütze höchstens. */
const ACC_LIMIT = 24;

/** Erwartete Wunden sammeln; ganze Wunden werden zu Treffern. */
export function collect(acc: Map<number, number>, t: Entity, expected: number, damage: number, attacker: PlayerId, hits: Hit[], src?: string): void {
  const sum = (acc.get(t.id) ?? 0) + expected;
  const wounds = Math.floor(sum + 1e-9);
  const rest = sum - wounds;
  // Neu einsortieren: Zuletzt beschossene Ziele stehen hinten (siehe trimAccumulator).
  acc.delete(t.id);
  if (rest > 1e-9) acc.set(t.id, rest);
  if (wounds > 0) hits.push({ target: t, wounds, damage, attacker, src });
}

/**
 * Zu viele angebrochene Ziele gemerkt (Fläche trifft viele): die am längsten nicht beschossenen
 * vergessen – nie das aktuelle Ziel. Deterministisch, weil die Map ihre Reihenfolge behält.
 */
function trimAccumulator(acc: Map<number, number>, keep: number): void {
  if (acc.size <= ACC_LIMIT) return;
  for (const id of acc.keys()) {
    if (acc.size <= ACC_LIMIT) break;
    if (id !== keep) acc.delete(id);
  }
}

/** Masse-Bonus: Anteil Zusatzwirkung für jede eigene Myr-Einheit in der Nähe (gedeckelt). */
export function swarmBonus(world: World, e: Entity, perNeighbor: number, max: number, radius: number): number {
  const r2 = radius * radius;
  let n = 0;
  for (const o of world.entities) {
    if (o === e || !o.alive || o.kind !== 'unit' || o.owner !== e.owner || !UNITS[o.defId as UnitId].swarm) continue;
    const dx = o.pos.x - e.pos.x;
    const dy = o.pos.y - e.pos.y;
    if (dx * dx + dy * dy <= r2) n++;
  }
  return Math.min(max, n * perNeighbor);
}

/**
 * Munition: Ist die Waffe leer, zieht sie ein Modell aus dem nächsten eigenen Drohnen-Verband
 * im Radius ein und hat danach `shotsPer` Schüsse. Gibt zurück, ob dieser Schuss geladen ist.
 */
function useAmmo(world: World, e: Entity, unit: UnitId, radius: number, shotsPer: number, consumed: Map<Entity, number>): boolean {
  const w = e.weapon!;
  if (w.charges <= 0) {
    let best: Entity | null = null;
    let bestD = radius * radius;
    for (const o of world.entities) {
      if (!o.alive || o.owner !== e.owner || o.defId !== unit) continue;
      if ((consumed.get(o) ?? 0) >= aliveModels(o)) continue; // schon alle Modelle verplant
      const dx = o.pos.x - e.pos.x;
      const dy = o.pos.y - e.pos.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD || (d2 === bestD && best && o.id < best.id)) {
        best = o;
        bestD = d2;
      }
    }
    if (!best) return false;
    consumed.set(best, (consumed.get(best) ?? 0) + 1);
    world.emit({ type: 'ammo', owner: e.owner, from: { x: best.pos.x, y: best.pos.y }, to: { x: e.pos.x, y: e.pos.y } });
    w.charges = shotsPer;
  }
  w.charges--;
  return true;
}

/**
 * Flächenschaden: weitere gegnerische Einheiten rund ums Ziel bekommen halb so viele Schüsse ab.
 * `factor` (Masse, Munition) wirkt wie beim Hauptziel auf alle Schüsse, auch die explosiven.
 */
function splashHits(world: World, shooter: Entity, target: Entity, wdef: WeaponDef, shots: number, factor: number, bonus: number, hits: Hit[], blast: number | undefined): void {
  const w = shooter.weapon!;
  const center = aimPoint(shooter, target);
  for (const o of world.entities) {
    if (o === target || !o.alive || o.owner === shooter.owner || !inSplash(world, wdef, center, o)) continue;
    const damage = damagePerWound(world, shooter, o);
    if (damage <= 0) continue;
    const n = (shots + blastShots(blast, o)) * factor * (shooter.tech?.eliteFx?.splashFull ? 1 : 0.5); // Elite-Fläche: alle Schüsse
    collect(w.acc, o, n * woundsPerShot(wdef, defenseOf(world, o, shooter), bonus), damage, shooter.owner, hits, shooter.defId);
    world.players[shooter.owner].stats.splashHits++; // Messung (Nachtrag G.3g)
  }
}
