import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BUILDINGS } from '../src/data/buildings';
import type { FactionId } from '../src/data/factions';
import { keystoneId } from '../src/data/keystones';
import { felsenpass } from '../src/data/maps/felsenpass';
import { RULES } from '../src/data/rules';
import { TERRAIN_INDEX } from '../src/data/terrain';
import { UNITS } from '../src/data/units';
import type { UnitId } from '../src/data/units';
import { SimpleAi } from '../src/ai/simpleAi';
import type { Entity } from '../src/sim/entity';
import { hashWorld } from '../src/sim/hash';
import { rollDirection, shielded } from '../src/sim/systems/ksTechnoclan';
import { World } from '../src/sim/world';
import { openMap, smallBases, stepTimes } from './fixtures';

const TC = RULES.keystone.tc;
const TPS = RULES.ticksPerSecond;
/** Freie Zeile der Testkarte (untere Lane). */
const Y = 7.5;

function setup(stone: UnitId, foe: FactionId = 'technoclan'): World {
  const world = new World({ map: openMap, seed: 1, rules: smallBases, factions: ['technoclan', foe] });
  world.players[0].research.push(keystoneId(stone));
  return world;
}

/** Steht still. */
function unit(world: World, owner: 0 | 1, id: UnitId, x: number, y = Y): Entity {
  const u = world.addUnit(owner, UNITS[id], { x, y }, 'bottom');
  u.mover!.speed = 0;
  return u;
}

/** Steht still und schießt nicht. */
function dummy(world: World, owner: 0 | 1, id: UnitId, x: number, y = Y): Entity {
  const u = unit(world, owner, id, x, y);
  u.weapon = undefined;
  return u;
}

function wallAt(world: World, owner: 0 | 1, x: number, y = Math.floor(Y)): Entity {
  const index = world.grid.index(x, y);
  const original = world.grid.terrain[index]!;
  world.grid.setTerrain(index, TERRAIN_INDEX.wall);
  return world.addWall(owner, [{ index, original }], 80, 6, 6);
}

function run(world: World, seconds: number): void {
  stepTimes(world, Math.round(seconds * TPS));
}

const fired = (world: World, type: string): number => world.events.filter((e) => e.type === type).length;

describe('Schienenschuss', () => {
  it('trifft alle auf der Linie, auch hinter Ziel und Wall; der Wall bleibt heil, daneben passiert nichts', () => {
    const world = setup('sniper');
    unit(world, 0, 'sniper', 6.5);
    const front = dummy(world, 1, 'colossus', 9.5);
    const wall = wallAt(world, 1, 11);
    const behind = dummy(world, 1, 'colossus', 13.5);
    const beyond = dummy(world, 1, 'colossus', 16.6);
    const aside = dummy(world, 1, 'colossus', 9.5, Y - 1.5);
    run(world, 6);
    assert.ok(front.hp < front.maxHp, 'Ziel');
    assert.ok(Math.abs(behind.hp - front.hp) < 1e-6, `voller Schaden auch dahinter: ${behind.hp} statt ${front.hp}`);
    assert.equal(beyond.hp, beyond.maxHp, 'nach 9 Kacheln Schluss');
    assert.equal(aside.hp, aside.maxHp, 'neben der Linie');
    assert.equal(wall.hp, wall.maxHp, 'Wall heil');
  });

  it('schießt durch einen Wall auf ein sichtbares Ziel, ohne Stein nicht; je Salve ein Strahl', () => {
    const shoot = (stone: UnitId): World => {
      const world = setup(stone);
      unit(world, 0, 'sniper', 6.5);
      unit(world, 0, 'colossus', 8.9, Y - 1.5).weapon = undefined; // sieht über den Wall
      wallAt(world, 1, 8);
      dummy(world, 1, 'gunner', 10.2);
      run(world, UNITS.sniper.weapon!.cooldown + 0.5);
      return world;
    };
    const world = shoot('sniper');
    assert.ok(world.entities.find((e) => e.defId === 'gunner')!.hp < UNITS.gunner.hp);
    assert.equal(fired(world, 'rail'), new Set(world.events.filter((e) => e.type === 'shot').map((e) => e.tick)).size);
    assert.equal(shoot('battery').entities.find((e) => e.defId === 'gunner')!.hp, UNITS.gunner.hp);
  });
});

describe('Schmelzbrand', () => {
  it('brennt genau 5 s nach dem letzten Treffer, ein Anteil am vollen Leben, stapelt nicht', () => {
    const world = setup('plasma');
    const p = unit(world, 0, 'plasma', 7.5);
    const t = dummy(world, 1, 'colossus', 9.5);
    run(world, 3);
    assert.ok(t.burn, 'brennt');
    p.weapon = undefined;
    run(world, 0.3); // letzte Geschosse landen
    const hp = t.hp;
    t.burn = { until: world.tick + TC.burnSeconds * TPS, owner: 0 };
    run(world, 8);
    assert.ok(Math.abs(hp - t.hp - TC.burnSeconds * TC.burnShare * t.maxHp) < 1e-6, `${hp - t.hp}`);
    assert.equal(t.burn, undefined);
  });

  it('trifft auch Flächenopfer, mindestens 4 je Sekunde, aber keine Gebäude', () => {
    const world = setup('plasma', 'myriaden');
    const p = unit(world, 0, 'plasma', 7.5);
    const a = dummy(world, 1, 'catapult', 9.5);
    const b = dummy(world, 1, 'catapult', 9.5, Y - 1);
    run(world, 2);
    assert.ok(a.burn && b.burn, 'beide brennen');
    p.weapon = undefined;
    run(world, 1.3);
    const hp = a.hp;
    run(world, 1);
    assert.ok(Math.abs(hp - a.hp - TC.burnMin) < 1e-6, `${hp - a.hp}`);
    a.frail = { until: 1e9, factor: RULES.keystone.tf.iceFactor };
    const cold = a.hp;
    run(world, 1);
    assert.ok(Math.abs(cold - a.hp - TC.burnMin * RULES.keystone.tf.iceFactor) < 1e-6, 'vereist brennt er stärker');
    assert.ok(world.entities.every((e) => e.kind === 'unit' || !e.burn));
  });
});

describe('Orbitalschlag', () => {
  it('erster Schlag nach 5 s, 1 s Vorwarnung, 90 Schaden ohne Rüstung, zwei Scouts ergeben einen Schlag je 20 s', () => {
    const world = setup('hoverscout', 'myriaden');
    dummy(world, 0, 'hoverscout', 8.5);
    dummy(world, 0, 'hoverscout', 8.5, Y - 1);
    const a = dummy(world, 1, 'sphere', 12.5);
    const b = dummy(world, 1, 'catapult', 13.5);
    b.frail = { until: 1e9, factor: 1.5 };
    const far = dummy(world, 1, 'sphere', 16.5);
    run(world, 5.9);
    assert.equal(fired(world, 'orbit'), 1);
    assert.equal(a.hp, a.maxHp, 'noch in der Vorwarnung');
    run(world, 0.3);
    assert.equal(a.maxHp - a.hp, TC.orbitDamage);
    assert.equal(b.maxHp - b.hp, Math.min(b.maxHp, TC.orbitDamage * 1.5), 'vereist');
    assert.equal(far.hp, far.maxHp);
    run(world, 18.6);
    assert.equal(world.players[0].stats.keystoneFires.hoverscout, 1);
    run(world, 0.5);
    assert.equal(world.players[0].stats.keystoneFires.hoverscout, 2);
  });

  it('wartet geladen auf ein sichtbares Ziel; ohne Scout hält die Uhr an; ein angekündigter Schlag fällt trotzdem', () => {
    const world = setup('hoverscout', 'myriaden');
    const scout = dummy(world, 0, 'hoverscout', 6.5);
    run(world, 8);
    assert.equal(fired(world, 'orbit'), 0);
    const t = dummy(world, 1, 'sphere', 10.5);
    run(world, 0.5);
    assert.equal(world.strikes.length, 1);
    world.destroy(scout, null);
    run(world, 1);
    assert.equal(t.maxHp - t.hp, TC.orbitDamage);
    const left = world.ksLane[0].bottom.orbit - world.tick;
    run(world, 30);
    assert.equal(world.ksLane[0].bottom.orbit - world.tick, left, 'Uhr steht');
    assert.equal(t.maxHp - t.hp, TC.orbitDamage);
  });
});

describe('Ferngeschütz', () => {
  it('Grundwert 15, Elite 17 statt 30', () => {
    const world = setup('battery');
    const b = dummy(world, 0, 'battery', 4.5);
    b.weapon = world.addUnit(0, UNITS.battery, { x: 4.5, y: 8.5 }, 'bottom').weapon;
    run(world, 1.1);
    assert.equal(b.weapon!.def.range, TC.batteryRange);
    b.elite = { print: null, since: world.tick };
    run(world, 1.1);
    assert.equal(b.weapon!.def.range, TC.batteryRange + 2);
  });
});

describe('Energieschild', () => {
  const duel = (x: number): Entity => {
    const world = setup('gunner');
    const g = unit(world, 0, 'gunner', 8.5);
    g.weapon = undefined;
    unit(world, 1, 'sniper', x);
    run(world, 6);
    return g;
  };

  it('von vorn null, von hinten voll', () => {
    assert.equal(duel(12).hp, UNITS.gunner.hp);
    assert.ok(duel(5).hp < UNITS.gunner.hp);
  });

  it('Abgepralltes trägt keine Zustände; Fläche wirkt voll', () => {
    const world = setup('gunner');
    world.players[1].research.push(keystoneId('plasma'));
    const g = dummy(world, 0, 'gunner', 8.5);
    const scout = unit(world, 1, 'hoverscout', 11);
    scout.elite = { print: null, since: 0 };
    run(world, 4);
    assert.ok(fired(world, 'deflect') > 0);
    assert.equal(g.mark, undefined);
    unit(world, 1, 'plasma', 11, Y - 1);
    run(world, 3);
    assert.ok(g.hp < g.maxHp && g.burn, 'Plasma wirkt');
  });

  for (const [id, state] of [['wardForest', 'root'], ['wardSnow', 'frail'], ['wardMud', 'mud'], ['plasma', 'burn']] as const) {
    it(`abgeprallt heißt nicht getroffen: kein ${state} von vorn`, () => {
      const hit = (x: number, splash: boolean): boolean => {
        const world = setup('gunner', id === 'plasma' ? 'technoclan' : 'terraformer');
        world.players[1].research.push(keystoneId(id));
        const g = dummy(world, 0, 'gunner', 8.5);
        const u = unit(world, 1, id, x);
        u.weapon!.ready = 5;
        world.step(); // der Verbund setzt die Waffe im ersten Tick
        if (!splash) u.weapon!.def = { ...u.weapon!.def, splash: undefined };
        run(world, 4);
        return g[state] !== undefined;
      };
      assert.equal(hit(10.5, false), false, 'vorn gezielt');
      assert.equal(hit(6.5, false), true, 'hinten gezielt');
      // Schlamm und Plasma sind Flächenwaffen: Fläche geht durch den Schild (B5)
      if (UNITS[id].weapon!.splash) assert.equal(hit(10.5, true), true, 'vorn Fläche');
    });
  }

  it('Erschütterung ist Fläche und geht durch', () => {
    const world = setup('gunner', 'terraformer');
    const g = dummy(world, 0, 'gunner', 8.5);
    unit(world, 1, 'wardRubble', 10);
    run(world, 4);
    const before = g.hp;
    world.players[1].research.push(keystoneId('wardRubble'));
    run(world, 4);
    assert.equal(before, g.maxHp, 'ohne Stein prallt er ab');
    assert.ok(g.hp < before);
  });

  it('dreht sich mit der Zeit zum Ziel', () => {
    const world = setup('gunner');
    const g = unit(world, 0, 'gunner', 8.5);
    run(world, 0.2);
    const t = dummy(world, 1, 'colossus', 6.5);
    const w = UNITS.sniper.weapon!;
    run(world, 0.1);
    assert.ok(shielded(world, g, { x: 12, y: Y }, w), 'noch nach vorn');
    run(world, 2);
    assert.ok(shielded(world, g, t.pos, w) && !shielded(world, g, { x: 12, y: Y }, w), 'nach hinten gedreht');
  });

  it('schützt den Gunner vor dem Schienenschuss, hält die Linie aber nicht auf', () => {
    const world = setup('gunner');
    world.players[1].research.push(keystoneId('sniper'));
    const g = dummy(world, 0, 'gunner', 9.5);
    const c = dummy(world, 0, 'colossus', 7.5);
    unit(world, 1, 'sniper', 13);
    run(world, 6);
    assert.equal(g.hp, g.maxHp);
    assert.ok(c.hp < c.maxHp);
  });
});

describe('Walze', () => {
  const drive = (stance: 'push' | 'hold', foe: UnitId, factions: FactionId = 'technoclan'): { world: World; c: Entity; t: Entity } => {
    const world = setup('colossus', factions);
    world.players[0].stance.bottom = stance;
    const c = world.addUnit(0, UNITS.colossus, { x: 6.5, y: Y }, 'bottom');
    c.weapon!.ready = 1e9; // nur das Überrollen zählt
    const t = dummy(world, 1, foe, 9.5);
    return { world, c, t };
  };

  it('fährt durch Infanterie: einmal halbes Leben, kein Tod, danach 3 s geschützt', () => {
    const { world, c, t } = drive('push', 'sniper');
    for (let i = 0; i < 12 * TPS && c.pos.x < 11.5; i++) world.step();
    assert.ok(c.pos.x >= 11.5, `bleibt nicht stehen: ${c.pos.x}`);
    assert.ok(Math.abs(t.hp - t.maxHp * (1 - TC.rollShare)) < 1e-6, `${t.hp}/${t.maxHp}`);
    assert.equal(fired(world, 'rolled'), 1);
  });

  it('tötet Angeschlagene nicht sofort', () => {
    const { world, c, t } = drive('push', 'sniper');
    t.hp = 10;
    for (let i = 0; i < 12 * TPS && c.pos.x < 11.5; i++) world.step();
    assert.equal(t.hp, 1);
  });

  it('Vereiste trifft es härter, auch sie überleben die erste Überfahrt', () => {
    for (const hp of [1, 0.2]) {
      const { world, c, t } = drive('push', 'sniper');
      t.hp = t.maxHp * hp;
      t.frail = { until: 1e9, factor: RULES.keystone.tf.iceFactor };
      for (let i = 0; i < 12 * TPS && c.pos.x < 11.5; i++) world.step();
      const want = hp === 1 ? t.maxHp * (1 - TC.rollShare * RULES.keystone.tf.iceFactor) : 1;
      assert.ok(t.alive && Math.abs(t.hp - want) < 1e-6, `${t.hp} statt ${want}`);
    }
  });

  it('lenkt an der Front auf Infanterie, die schräg vor ihr steht, nicht auf solche hinter ihr', () => {
    const world = setup('colossus');
    world.players[0].stance.bottom = 'push';
    const c = world.addUnit(0, UNITS.colossus, { x: 6.5, y: Y }, 'bottom');
    const flow = { x: 1, y: 0 };
    const aside = dummy(world, 1, 'sniper', 6.9, Y + 1.2); // gut 70° neben der Fahrtrichtung
    const behind = dummy(world, 1, 'sniper', 5.5, Y);
    const d = rollDirection(world, c, aside, flow);
    assert.ok(d.y > 0.9 && d.x > 0, `${d.x}, ${d.y}`);
    assert.deepEqual(rollDirection(world, c, behind, flow), flow);
  });

  it('Wurzeln halten auch die Walze fest', () => {
    const { world, c, t } = drive('push', 'sniper');
    run(world, 0.5);
    const x = c.pos.x;
    c.root = { seconds: 0, last: world.tick, until: world.tick + 2 * TPS, immuneUntil: 1e9, hitBonus: 0, grip: true };
    run(world, 2);
    assert.equal(c.pos.x, x);
    run(world, 6);
    assert.ok(c.pos.x > x && t.rolledAt !== undefined, 'danach rollt er weiter');
  });

  it('bleibt vor Schweren stehen und überrollt bei „Halten“ niemanden', () => {
    const heavy = drive('push', 'gunner');
    run(heavy.world, 8);
    assert.ok(heavy.c.pos.x < 9.5 - UNITS.colossus.weapon!.range + UNITS.gunner.radius + 0.2, `${heavy.c.pos.x}`);
    const hold = drive('hold', 'sniper');
    hold.t.pos.x = 15.5;
    run(hold.world, 12);
    assert.equal(hold.t.hp, hold.t.maxHp);
  });

  it('gegnerische Wälle brechen bei Berührung, eigene bleiben stehen; er fährt geradeaus hindurch', () => {
    const world = setup('colossus');
    world.players[0].stance.bottom = 'push';
    const c = world.addUnit(0, UNITS.colossus, { x: 5.5, y: 8.5 }, 'bottom');
    const own = wallAt(world, 0, 7, 8);
    const foe = wallAt(world, 1, 9, 8);
    let y = c.pos.y;
    for (let i = 0; i < 12 * TPS && c.pos.x < 10.5; i++) {
      world.step();
      if (foe.alive) y = c.pos.y;
    }
    assert.ok(c.pos.x >= 10.5 && Math.floor(y) === 8, `${c.pos.x} ${y}`);
    assert.ok(own.alive);
    assert.equal(foe.alive, false);
  });
});

describe('Wiederaufbau', () => {
  const fallen = (): { world: World; medic: Entity; lost: Entity[] } => {
    const world = setup('nanomedic');
    const medic = dummy(world, 0, 'nanomedic', 5.5);
    const lost = [dummy(world, 0, 'colossus', 6.5), dummy(world, 0, 'sniper', 7.5)];
    lost[0]!.elite = { print: null, since: 0 };
    lost[0]!.net!.protocols = ['plating', 'area'];
    run(world, 1.1);
    for (const e of lost) world.destroy(e, 1);
    return { world, medic, lost };
  };
  const back = (world: World): Entity[] => world.entities.filter((e) => e.alive && e.rebuilt);

  it('der Reihe nach je 8 s, halbes Leben, mit Bausteinen und Elite', () => {
    const { world, lost } = fallen();
    run(world, TC.rebuildSeconds - 0.5);
    assert.equal(back(world).length, 0);
    run(world, 0.7);
    const [c] = back(world);
    assert.equal(c!.defId, 'colossus');
    assert.equal(c!.maxHp, lost[0]!.maxHp);
    assert.ok(c!.elite && c!.net!.protocols.includes('area'));
    assert.ok(c!.hp <= c!.maxHp * TC.rebuildHp + 5, `${c!.hp}/${c!.maxHp}`);
    run(world, TC.rebuildSeconds + 0.2);
    assert.deepEqual(back(world).map((e) => e.defId), ['colossus', 'sniper']);
  });

  it('nur einmal je Verband, und die Bauplätze verfallen mit dem Heiler', () => {
    const { world, medic } = fallen();
    run(world, TC.rebuildSeconds + 0.3);
    world.destroy(back(world)[0]!, 1);
    assert.deepEqual(world.rebuilds.map((s) => s.unit), ['sniper']);
    world.destroy(medic, 1);
    run(world, 1);
    assert.equal(world.rebuilds.length, 0);
    assert.ok(world.events.some((e) => e.type === 'rebuild' && e.what === 'lost'));
  });

  it('blockierte Stelle: nächste freie Kachel; außer Reichweite kein Bauplatz', () => {
    const world = setup('nanomedic');
    dummy(world, 0, 'nanomedic', 5.5);
    world.destroy(dummy(world, 0, 'sniper', 9.9), 1);
    assert.equal(world.rebuilds.length, 0);
    world.destroy(dummy(world, 0, 'sniper', 7.5), 1);
    wallAt(world, 0, 7);
    run(world, TC.rebuildSeconds + 0.2);
    const [s] = back(world);
    assert.ok(s && Math.floor(s.prev.x) !== 7 || Math.floor(s!.prev.y) !== 7, 'nicht im Wall');
  });

  it('eine Kaserne ohne lebenden Heiler schickt zusätzlich einen mit', () => {
    const world = setup('nanomedic');
    const k = world.addBuilding(0, BUILDINGS.barracks, { x: 3, y: 6, w: 2, h: 2 });
    k.producer!.progress = k.producer!.intervalTicks;
    run(world, 0.1);
    const made = (): string[] => world.entities.filter((e) => e.alive && e.fromBuilding === k.id).map((e) => e.defId).sort();
    assert.deepEqual(made(), ['nanomedic', 'sniper']);
    k.producer!.progress = k.producer!.intervalTicks;
    run(world, 0.1);
    assert.deepEqual(made(), ['nanomedic', 'sniper', 'sniper']);
  });
});

describe('Technoclan-Steine zusammen', () => {
  it('zwei gleiche Partien mit allen Steinen haben dieselbe Prüfsumme', () => {
    const play = (): { hash: string; fires: Record<string, number> } => {
      const world = new World({ map: felsenpass, seed: 7, factions: ['technoclan', 'myriaden'] });
      const mine: UnitId[] = ['sniper', 'plasma', 'nanomedic', 'hoverscout', 'battery', 'gunner', 'colossus'];
      const foes: UnitId[] = ['drone', 'drone', 'drone', 'sphere', 'hound', 'catapult', 'myrcannon'];
      for (const id of mine) world.players[0].research.push(keystoneId(id));
      for (const [p, ids] of [[0, mine], [1, foes]] as const) {
        for (const r of ['top', 'mid', 'bottom'] as const) {
          world.players[p].stance[r] = 'push';
          ids.forEach((id, k) => world.addUnit(p, UNITS[id], { x: p === 0 ? 14.5 - (k % 3) : world.map.width - 14.5 + (k % 3), y: world.map.waypoints[r].y + (k % 3) - 1 }, r));
        }
      }
      const ais = [new SimpleAi(0, 3, 'normal'), new SimpleAi(1, 4, 'normal')];
      for (let i = 0; i < 90 * TPS; i++) world.step(ais.flatMap((ai, p) => ai.think(world).map((cmd) => ({ player: p as 0 | 1, cmd }))));
      return { hash: hashWorld(world), fires: world.players[0].stats.keystoneFires };
    };
    const a = play();
    assert.equal(a.hash, play().hash);
    for (const id of ['sniper', 'plasma', 'nanomedic', 'hoverscout', 'gunner', 'colossus']) assert.ok((a.fires[id] ?? 0) > 0, `${id} wirkt: ${JSON.stringify(a.fires)}`);
  });
});
