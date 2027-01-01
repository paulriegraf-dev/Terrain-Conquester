import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BUILDINGS } from '../src/data/buildings';
import { TERRAIN_INDEX } from '../src/data/terrain';
import { UNITS } from '../src/data/units';
import { applyHits } from '../src/sim/systems/combat';
import type { Entity } from '../src/sim/entity';
import type { Route } from '../src/sim/types';
import { World } from '../src/sim/world';
import { openMap, smallBases, stepTimes } from './fixtures';

function game(stone = true): World {
  const world = new World({ map: openMap, seed: 1, rules: smallBases, factions: ['myriaden', 'technoclan'] });
  if (stone) world.players[0].research.push('drone-keystone');
  for (const r of ['top', 'mid', 'bottom'] as const) world.players[0].stance[r] = 'push';
  return world;
}

const drones = (world: World, at: [number, number][], route: Route = 'mid'): Entity[] => at.map(([x, y]) => world.addUnit(0, UNITS.drone, { x, y }, route));
const TRIO: [number, number][] = [[4.5, 7.5], [5.5, 7.5], [4.5, 8.3]];

function breakerAt(world: World, x: number, y: number, models: number): Entity {
  const b = world.addUnit(0, UNITS.breaker, { x, y }, 'mid');
  b.maxHp = models * world.rules.breaker.hpPerModel;
  b.hp = b.maxHp;
  b.modelWounds = b.maxHp;
  b.breaker = { models, ages: Array.from({ length: models }, () => 0), formed: world.tick };
  b.mover!.speed = 0;
  return b;
}

/** Gegner, der nur dasteht. */
function dummy(world: World, unit: keyof typeof UNITS, x: number, y: number): Entity {
  const u = world.addUnit(1, UNITS[unit], { x, y }, 'mid');
  u.mover!.speed = 0;
  u.weapon = undefined;
  return u;
}

const breakers = (world: World): Entity[] => world.entities.filter((e) => e.alive && !!e.breaker);

describe('Myr-Brechstange (neu 01.01.2027)', () => {
  it('drei Drohnen-Verbände im Vormarsch verschmelzen in 2 s, ohne stehen zu bleiben, zur Brechstange mit 25 Leben je Modell', () => {
    const world = game();
    const ds = drones(world, TRIO);
    stepTimes(world, 1);
    assert.equal(world.fusions.length, 1, 'verschmilzt');
    const from = world.fusions[0]!.center.x;
    stepTimes(world, 1.5 * world.tps);
    assert.ok(world.fusions[0]!.center.x > from + 1, 'läuft dabei weiter');
    stepTimes(world, world.tps);
    const [b] = breakers(world);
    assert.ok(b, 'Brechstange steht');
    assert.equal(b.breaker!.models, 24);
    assert.equal(b.maxHp, 600);
    assert.ok(ds.every((d) => !d.alive), 'Drohnen geschluckt');
  });

  it('nicht ohne Schlussstein, nicht beim Halten, nicht unter 16 Modellen', () => {
    for (const change of ['stein', 'halten', 'modelle'] as const) {
      const world = game(change !== 'stein');
      if (change === 'halten') world.players[0].stance.mid = 'hold';
      const ds = drones(world, TRIO);
      if (change === 'modelle') for (const d of ds) d.hp = 5 * d.modelWounds;
      stepTimes(world, 2 * world.tps);
      assert.equal(world.fusions.length, 0, change);
    }
  });

  it('höchstens eine je Lane, die nächste frühestens 30 s nach dem Sprung – andere Lanes unabhängig', () => {
    const world = game();
    drones(world, [...TRIO, [5.5, 8.3], [6.2, 7.5], [6.2, 8.3]]);
    drones(world, [[4.5, 0.5], [5.5, 0.5], [4.5, 1.3]], 'top');
    stepTimes(world, 2.8 * world.tps);
    assert.deepEqual(breakers(world).map((b) => b.mover!.route).sort(), ['mid', 'top']);
    const b = breakers(world).find((x) => x.mover!.route === 'mid')!;
    dummy(world, 'sniper', b.pos.x + 3, b.pos.y);
    dummy(world, 'sniper', b.pos.x + 3, b.pos.y + 0.6);
    stepTimes(world, 4);
    assert.equal(b.alive, false, 'springt');
    assert.ok(world.ksLane[0].mid.breaker >= world.tick + 29 * world.tps);
    assert.equal(world.fusions.length, 0);
  });

  it('fällt die Summe unter 16 Modelle, bricht die Verschmelzung ab', () => {
    const world = game();
    const ds = drones(world, TRIO);
    stepTimes(world, 11);
    applyHits(world, [{ target: ds[0]!, wounds: 8, damage: 20, attacker: 1 }]);
    stepTimes(world, 1);
    assert.equal(world.players[0].stats.breaker.aborted, 1);
    stepTimes(world, 3 * world.tps);
    assert.equal(breakers(world).length, 0);
  });

  it('springt über die Schlucht auf zwei Verbände, nicht auf einen einzelnen; die Drohnen greifen sofort an', () => {
    const world = game();
    for (let y = 0; y < world.map.height; y++) world.grid.setTerrain(world.grid.index(11, y), TERRAIN_INDEX.gorge);
    const b = breakerAt(world, 8.9, 4.5, 24);
    const foe = dummy(world, 'sniper', 12.5, 4.5);
    stepTimes(world, 8);
    assert.ok(b.alive, 'ein Verband allein lohnt nicht');
    const hp = foe.hp;
    dummy(world, 'sniper', 12.5, 5.5);
    stepTimes(world, 4);
    assert.equal(b.alive, false, 'abgesprungen');
    stepTimes(world, 1.3 * world.tps);
    assert.ok(foe.hp < hp || !foe.alive, 'Einschlag trifft');
    assert.equal(world.players[0].stats.breaker.spawned, 24, 'volles Leben: alle 24 Modelle');
    assert.ok(world.entities.filter((e) => e.alive && e.owner === 0 && e.defId === 'drone').every((e) => e.mover!.committed));
  });

  it('trifft Gebäude und HQ voll, auch in der Basis', () => {
    const world = game();
    const house = world.addBuilding(1, BUILDINGS.barracks, { x: 15, y: 6, w: 2, h: 2 });
    house.shieldUntil = undefined;
    const b = breakerAt(world, 12.5, 7.5, 24);
    stepTimes(world, 1.5 * world.tps);
    assert.equal(b.alive, false);
    const hq = world.hq(1)!;
    const lost = Math.max(house.maxHp - house.hp, hq.maxHp - hq.hp);
    assert.ok(lost >= 24 * 18 - 1, `24 × 18 Schaden am Bauwerk (${lost})`);
  });

  it('Leben-Anteil beim Sprung zählt, mindestens 40 %', () => {
    const world = game();
    const b = breakerAt(world, 8.9, 4.5, 20);
    b.hp = b.maxHp * 0.1;
    dummy(world, 'gunner', 11.5, 4.5); // ein Schwerer lohnt allein
    stepTimes(world, 1.5 * world.tps);
    assert.equal(world.players[0].stats.breaker.spawned, 8, 'ceil(20 × 0,4)');
  });

  it('fällt sie vorher, kommen 40 % der Drohnen frei – ohne Explosion', () => {
    const world = game();
    const b = breakerAt(world, 4.5, 4.5, 24);
    const foe = dummy(world, 'sniper', 5.2, 4.5);
    const hp = foe.hp;
    applyHits(world, [{ target: b, wounds: 1, damage: 10000, attacker: 1 }]);
    assert.equal(b.alive, false);
    assert.equal(foe.hp, hp, 'kein Schaden');
    const models = world.entities.filter((e) => e.alive && e.defId === 'drone').reduce((n, e) => n + Math.ceil(e.hp / e.modelWounds - 1e-9), 0);
    assert.equal(models, Math.ceil(24 * 0.4));
    assert.ok(world.ksLane[0].mid.breaker > world.tick, 'auch der Tod startet die Pause der Lane');
  });
});
