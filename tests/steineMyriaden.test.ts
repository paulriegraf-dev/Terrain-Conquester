import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { felsenpass } from '../src/data/maps/felsenpass';
import { UNITS } from '../src/data/units';
import type { UnitId } from '../src/data/units';
import type { Entity } from '../src/sim/entity';
import { hashWorld } from '../src/sim/hash';
import { applyHits } from '../src/sim/systems/combat';
import { factorySpeed } from '../src/sim/systems/production';
import { BUILDINGS } from '../src/data/buildings';
import type { Route } from '../src/sim/types';
import { World } from '../src/sim/world';
import { openMap, smallBases, stepTimes } from './fixtures';

const STONES = ['drone', 'bomber', 'hound', 'myrcannon', 'catapult', 'sphere'] as const;

function game(...stones: (typeof STONES)[number][]): World {
  const world = new World({ map: openMap, seed: 1, rules: smallBases, factions: ['myriaden', 'technoclan'] });
  for (const s of stones) world.players[0].research.push(`${s}-keystone`);
  for (const r of ['top', 'mid', 'bottom'] as const) world.players[0].stance[r] = 'push';
  return world;
}

/** Eigene Einheit, die nicht läuft (kämpfen darf sie). */
function own(world: World, unit: UnitId, x: number, y: number, route: Route = 'mid'): Entity {
  const u = world.addUnit(0, UNITS[unit], { x, y }, route);
  u.mover!.speed = 0;
  return u;
}

/** Gegner, der nur dasteht. */
function dummy(world: World, unit: UnitId, x: number, y: number, route: Route = 'mid'): Entity {
  const u = world.addUnit(1, UNITS[unit], { x, y }, route);
  u.mover!.speed = 0;
  u.weapon = undefined;
  return u;
}

const alive = (world: World, unit: UnitId): Entity[] => world.entities.filter((e) => e.alive && e.owner === 0 && e.defId === unit);

describe('Katapult „Doppelwurf“', () => {
  const throwAt = (foes: [number, number][], stone: boolean): World => {
    const world = stone ? game('catapult') : game();
    own(world, 'catapult', 6.5, 6.5);
    for (const [x, y] of foes) dummy(world, 'gunner', x, y);
    for (let k = 0; k < 100 && world.flights.length === 0; k++) world.step();
    return world;
  };

  it('ein Wurf kostet eine Ladung und schleudert zwei Verspotter: auf zwei Ziele, sonst 1,5 Kacheln daneben', () => {
    const two = throwAt([[12.5, 6.5], [12.5, 8.5]], true);
    assert.equal(two.flights.length, 2);
    assert.equal(alive(two, 'catapult')[0]!.launcher!.load, UNITS.catapult.launch!.load - 1);
    assert.deepEqual(two.flights.map((f) => Math.round(f.to.y * 2) / 2).sort(), [6.5, 8.5]);
    assert.equal(two.flights[1]!.land - two.flights[0]!.land, 5, '0,25 s später');
    const one = throwAt([[12.5, 6.5]], true);
    assert.equal(one.flights.length, 2);
    const [a, b] = one.flights;
    assert.ok(Math.abs(Math.hypot(a!.to.x - b!.to.x, a!.to.y - b!.to.y) - 1.5) < 1e-6);
    assert.equal(throwAt([[12.5, 6.5], [12.5, 8.5]], false).flights.length, 1, 'ohne Stein einer');
  });
});

describe('Hund „Todeswut“', () => {
  it('ein Hund auf der Lane: alle feuern 1,5-mal so schnell und laufen schneller, auch 5 s nach seinem Tod; die Lebensuhr bleibt', () => {
    const shots = (stone: boolean, route: Route): { shots: number; age: number; world: World; hound: Entity } => {
      const world = stone ? game('hound') : game();
      const hound = own(world, 'hound', 1.5, 7.5, route);
      const d = own(world, 'drone', 9.5, 7.5);
      dummy(world, 'colossus', 10.9, 7.5).hp = 1e6;
      let n = 0;
      for (let k = 0; k < 20 * world.tps; k++) {
        world.step();
        n += world.events.filter((e) => e.type === 'shot' && e.tick === world.tick - 1 && e.shooter === d.id && e.group === 0).length;
      }
      return { shots: n, age: d.lifespan!.age, world, hound };
    };
    const calm = shots(false, 'mid');
    const fury = shots(true, 'mid');
    assert.ok(Math.abs(fury.shots / calm.shots - 1.5) < 0.1, `${calm.shots} → ${fury.shots}`);
    assert.equal(fury.age, calm.age, 'altert nicht schneller');
    assert.ok(Math.abs(shots(true, 'top').shots - calm.shots) <= 1, 'gilt nur auf seiner Lane');
    const { world, hound } = fury;
    const speed = (): number => {
      const u = world.addUnit(0, UNITS.sphere, { x: 4.5, y: 7.5 }, 'mid');
      const x = u.pos.x;
      stepTimes(world, 10);
      u.alive = false;
      return u.pos.x - x;
    };
    const raging = speed();
    world.destroy(hound, 1);
    stepTimes(world, 4 * world.tps);
    assert.ok(world.ksLane[0].mid.rage > world.tick, '4 s später noch wütend');
    stepTimes(world, 1.2 * world.tps);
    assert.ok(world.ksLane[0].mid.rage <= world.tick, 'nach 5 s vorbei');
    assert.ok(raging > speed() * 1.15, 'Tempo');
  });

  it('kein Gelege-Bonus mehr', () => {
    const world = game('hound');
    const b = world.addBuilding(0, BUILDINGS.barracks, { x: 3, y: 0, w: 2, h: 2 });
    const before = factorySpeed(world, b);
    for (let k = 0; k < 3; k++) own(world, 'hound', 4.5 + k, 7.5, b.producer!.route);
    stepTimes(world, world.tps);
    assert.ok(Math.abs(factorySpeed(world, b) - before) < 1e-9);
  });
});

describe('Myr-Kanone „Luftpost“', () => {
  const front = (): World => {
    const world = game('myrcannon');
    own(world, 'myrcannon', 7.5, 6.5);
    own(world, 'myrcannon', 7.5, 7.5);
    dummy(world, 'colossus', 12.5, 6.5);
    dummy(world, 'sniper', 14.5, 6.5).hp = 1e6;
    return world;
  };

  it('je Lane alle 30 s ein Paket: drei frische Drohnen-Verbände beim hintersten weichen Gegner, sonst kein Wurf', () => {
    const world = front();
    const packed = own(world, 'drone', 7.2, 7); // Munition für kleine Würfe läge bereit
    stepTimes(world, 10);
    assert.equal(world.flights.length, 1, 'zwei Kanonen, ein Paket');
    assert.ok(Math.abs(world.flights[0]!.to.x - 14.5) < 0.5, 'hinter dem Panzer');
    let landed = 0;
    for (let k = 0; k < 29 * world.tps; k++) {
      world.step();
      landed = Math.max(landed, alive(world, 'drone').filter((d) => d !== packed).length);
      assert.ok(world.flights.length <= 1);
    }
    assert.equal(landed, 3);
    assert.equal(world.players[0].stats.keystoneFires.myrcannon, 1);
    stepTimes(world, 2 * world.tps);
    assert.equal(world.players[0].stats.keystoneFires.myrcannon, 2, 'nach 30 s das nächste');
  });

  it('bei vollem Einheitenlimit fliegt keins', () => {
    const world = front();
    world.rules.unitCap = world.unitCount(0) + 1;
    stepTimes(world, 2 * world.tps);
    assert.equal(world.flights.length, 0);
  });
});

describe('Battlesphäre „Teilung“', () => {
  it('meldet die Teilung mit beiden Hälften; die Hälften haben den vollen Masse-Bonus', () => {
    const world = game('sphere');
    const s = own(world, 'sphere', 8.5, 7.5);
    applyHits(world, [{ target: s, wounds: 1, damage: s.maxHp * 0.55, attacker: 1 }]);
    const ev = world.events.find((e) => e.type === 'split');
    assert.ok(ev && ev.type === 'split');
    assert.deepEqual(ev.halves, alive(world, 'sphere').map((e) => e.id));
  });
});

describe('Sprengetopp „Ganz oder gar nicht“', () => {
  const bomber = (world: World, x: number, y: number): Entity => world.addUnit(0, UNITS.bomber, { x, y }, 'mid');

  it('zwei Verbände beisammen: rennt mit vollen Ladungen hinein und trifft beide voll, auf die Modelle verteilt', () => {
    const world = game('bomber');
    const b = bomber(world, 7.5, 7.5);
    const a = dummy(world, 'sniper', 10.5, 7.5);
    const c = dummy(world, 'sniper', 11.5, 8);
    stepTimes(world, 2.5 * world.tps);
    assert.equal(b.alive, false);
    assert.equal(world.players[0].stats.lost.bomber, 1);
    assert.ok(!a.alive && !c.alive, 'beide Verbände gefallen');
    assert.equal(world.flights.length, 0, 'keine Ladung geworfen');
  });

  it('ein Einzelner: wirft alle Ladungen und gräbt sich dort ein; gezieltes Feuer lässt ihn, Fläche räumt ihn ohne Explosion', () => {
    const world = game('bomber');
    const b = bomber(world, 7.5, 7.5);
    const t = dummy(world, 'sniper', 10.5, 7.5);
    t.hp = t.maxHp = 1e6;
    stepTimes(world, 12 * world.tps);
    assert.equal(b.charges, 0);
    assert.equal(b.mine?.state, 'idle');
    assert.ok(b.alive && t.alive);
    assert.equal(world.unitCount(0), 1, 'zählt aufs Limit');
    t.alive = false;
    const x = b.pos.x;
    const shooter = (unit: UnitId): Entity => {
      const g = world.addUnit(1, UNITS[unit], { x: x + 2.5, y: 7.5 }, 'mid');
      g.mover!.speed = 0;
      return g;
    };
    const g = shooter('sniper');
    stepTimes(world, 3 * world.tps);
    assert.equal(g.weapon!.targetId, 0, 'gezieltes Feuer geht darüber hinweg');
    assert.equal(b.hp, b.maxHp);
    const hp = g.hp;
    const p = shooter('plasma');
    p.weapon!.def = { ...p.weapon!.def, range: 5 };
    stepTimes(world, 15 * world.tps);
    assert.equal(b.alive, false, 'Flächenwaffe räumt sie');
    assert.equal(g.hp, hp, 'ohne Explosion');
  });

  it('Mine: ein Gegner auf 1 Kachel zündet sie nach 0,5 s; zieht die Front 8 Kacheln weiter, gräbt sie sich aus und folgt', () => {
    const mined = (): { world: World; b: Entity } => {
      const world = game('bomber');
      const b = bomber(world, 7.5, 7.5);
      b.charges = 0;
      stepTimes(world, world.tps);
      assert.equal(b.mine?.state, 'idle');
      return { world, b };
    };
    const one = mined();
    const foe = dummy(one.world, 'gunner', one.b.pos.x + 1.2, 7.5);
    one.world.step();
    assert.equal(one.b.mine?.state, 'fuse');
    stepTimes(one.world, 8);
    assert.ok(one.b.alive);
    stepTimes(one.world, 4);
    assert.ok(!one.b.alive && !foe.alive);
    const two = mined();
    const x = two.b.pos.x;
    own(two.world, 'drone', x + 8.5, 7.5);
    stepTimes(two.world, 2 * two.world.tps);
    assert.equal(two.b.mine, undefined, 'ausgegraben');
    stepTimes(two.world, two.world.tps);
    assert.ok(two.b.pos.x > x + 1, 'rückt nach');
  });
});

describe('Myriaden gegen die Schlusssteine der Terra-Former', () => {
  const versus = (foeStone: string, ...stones: (typeof STONES)[number][]): World => {
    const world = new World({ map: openMap, seed: 1, rules: smallBases, factions: ['myriaden', 'terraformer'] });
    for (const s of stones) world.players[0].research.push(`${s}-keystone`);
    world.players[1].research.push(`${foeStone}-keystone`);
    world.players[0].stance.mid = 'push';
    return world;
  };
  const grip = (world: World, e: Entity, seconds: number): void => {
    const until = world.tick + seconds * world.tps;
    e.root = { seconds: 0, last: world.tick, until, immuneUntil: until, hitBonus: 0, grip: true };
  };

  it('Wurzelgriff hält auch den anlaufenden Sprengetopp und die Brechstange fest – danach geht es weiter', () => {
    const world = versus('wardForest', 'bomber', 'drone');
    const b = world.addUnit(0, UNITS.bomber, { x: 7.5, y: 7.5 }, 'mid');
    const bar = world.addUnit(0, UNITS.breaker, { x: 6.5, y: 6.5 }, 'mid');
    bar.breaker = { models: 24, ages: Array<number>(24).fill(0), formed: 0 };
    dummy(world, 'wardMeadow', 10, 7.5);
    dummy(world, 'wardMeadow', 10.5, 8);
    grip(world, b, 3);
    grip(world, bar, 3);
    stepTimes(world, 2.5 * world.tps);
    assert.ok(b.alive && !b.mine && bar.alive);
    assert.deepEqual([b.pos.x, bar.pos.x, world.flights.length], [7.5, 6.5, 0]);
    stepTimes(world, 1.5 * world.tps);
    assert.equal(bar.alive, false, 'springt');
    stepTimes(world, 2 * world.tps);
    assert.ok(!b.alive || b.pos.x > 7.5, 'rennt los');
  });

  it('Vereisung verstärkt die Explosion der Mine', () => {
    const lost = (ice: boolean): number => {
      const world = versus('wardSnow', 'bomber');
      const b = world.addUnit(0, UNITS.bomber, { x: 7.5, y: 7.5 }, 'mid');
      const t = dummy(world, 'specialRubble', 8.7, 7.5);
      t.hp = t.maxHp = t.modelWounds = 1e5;
      if (ice) t.frail = { until: 1e6, factor: 1.6 };
      b.mine = { state: 'fuse', until: world.tick + 1 };
      stepTimes(world, 3);
      assert.equal(b.alive, false);
      return t.maxHp - t.hp;
    };
    assert.ok(lost(false) > 0);
    assert.ok(Math.abs(lost(true) / lost(false) - 1.6) < 1e-6);
  });

  it('Erschütterung räumt eine Mine, gezielte Borkenschützen treffen und verwurzeln sie nicht', () => {
    const mined = (stone: string, unit: UnitId, dx: number): { b: Entity; world: World } => {
      const world = versus(stone, 'bomber');
      const b = world.addUnit(0, UNITS.bomber, { x: 7.5, y: 7.5 }, 'mid');
      b.mine = { state: 'idle', until: 0 };
      const s = world.addUnit(1, UNITS[unit], { x: b.pos.x + dx, y: 7.5 }, 'mid');
      s.mover!.speed = 0;
      stepTimes(world, 15 * world.tps);
      return { b, world };
    };
    assert.equal(mined('wardRubble', 'wardRubble', 2.5).b.alive, false);
    const { b } = mined('wardForest', 'wardForest', 3);
    assert.deepEqual([b.hp, b.root, b.mine?.state], [b.maxHp, undefined, 'idle']);
  });
});

describe('Myriaden mit allen Schlusssteinen', () => {
  it('zwei gleiche Partien ergeben dieselbe Prüfsumme – und jeder Stein löst aus', () => {
    const run = (): { hash: string; fires: Record<string, number>; formed: number } => {
      const world = new World({ map: felsenpass, seed: 7, factions: ['myriaden', 'technoclan'] });
      for (const s of STONES) world.players[0].research.push(`${s}-keystone`);
      const mid = world.map.waypoints.mid;
      for (const p of [0, 1] as const) world.players[p].stance.mid = 'push';
      const line = (p: 0 | 1, unit: UnitId, n: number, back: number): void => {
        for (let k = 0; k < n; k++) world.addUnit(p, UNITS[unit], { x: mid.x + (p === 0 ? -1 : 1) * (back + Math.floor(k / 3)), y: mid.y + 1 + (k % 3) }, 'mid');
      };
      line(0, 'drone', 6, 7); line(0, 'bomber', 3, 6); line(0, 'hound', 1, 8); line(0, 'myrcannon', 2, 9); line(0, 'catapult', 2, 4); line(0, 'sphere', 2, 3);
      for (const e of world.entities) if (e.defId === 'sphere') e.hp = 0.55 * e.maxHp; // der nächste Treffer teilt sie
      line(1, 'sniper', 5, 5); line(1, 'gunner', 2, 6); line(1, 'plasma', 3, 7);
      for (let k = 0; k < 40 * world.tps; k++) world.step();
      return { hash: hashWorld(world), fires: world.players[0].stats.keystoneFires, formed: world.players[0].stats.breaker.formed ?? 0 };
    };
    const a = run();
    assert.equal(a.hash, run().hash);
    for (const s of ['bomber', 'hound', 'myrcannon', 'catapult', 'sphere']) assert.ok((a.fires[s] ?? 0) > 0, `${s} löst aus`);
    assert.ok(a.formed > 0, 'Brechstange entsteht');
  });
});
