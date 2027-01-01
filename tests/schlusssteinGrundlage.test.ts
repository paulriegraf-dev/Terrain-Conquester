import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { KEYSTONES } from '../src/data/keystones';
import { felsenpass } from '../src/data/maps/felsenpass';
import { UNITS } from '../src/data/units';
import { hashWorld } from '../src/sim/hash';
import { densest } from '../src/sim/systems/cluster';
import { World } from '../src/sim/world';

describe('Schlusssteine: gemeinsame Grundlage', () => {
  it('18 Steine, jede Regel ein bis zwei kurze Sätze', () => {
    assert.equal(KEYSTONES.length, 18);
    for (const k of KEYSTONES) assert.ok(k.rule.length <= 125, `${k.name}: ${k.rule.length} Zeichen`);
  });

  it('dichteste Gruppe: meiste Verbände, bei Gleichstand mehr Leben, nur Sichtbares', () => {
    const world = new World({ map: felsenpass, seed: 1, factions: ['technoclan', 'myriaden'] });
    const at = (x: number, y: number, unit: 'drone' | 'sphere' = 'drone') => world.addUnit(1, UNITS[unit], { x, y }, 'mid');
    at(12.5, 10.5);
    at(13.5, 10.5);
    const big = at(12.5, 15.5, 'sphere');
    at(13.5, 15.5);
    world.isVisibleTo = () => true;
    const hit = densest(world, 0, 2, (e) => e.kind === 'unit', (e) => (e.kind === 'unit' ? 1 : 0))!;
    assert.equal(hit.weight, 2);
    assert.equal(hit.pos.y, big.pos.y);
    world.isVisibleTo = () => false;
    assert.equal(densest(world, 0, 2, () => true), null);
  });

  it('Heiler bleiben im Vorstoß hinter dem vordersten bewaffneten Verband', () => {
    const world = new World({ map: felsenpass, seed: 1, factions: ['technoclan', 'technoclan'] });
    const y = world.map.waypoints.mid.y;
    world.players[0].stance.mid = 'push';
    const gunner = world.addUnit(0, UNITS.gunner, { x: 16.5, y }, 'mid');
    gunner.mover!.speed = 0;
    const medic = world.addUnit(0, UNITS.nanomedic, { x: 9.5, y }, 'mid');
    for (let i = 0; i < 20 * world.tps; i++) world.step();
    assert.ok(medic.pos.x > 12, `Heiler rückt auf: ${medic.pos.x.toFixed(1)}`);
    assert.ok(medic.pos.x < gunner.pos.x, `Heiler ${medic.pos.x.toFixed(1)} vor dem Gunner ${gunner.pos.x.toFixed(1)}`);
  });

  it('Zustände und Lane-Uhren stehen in der Prüfsumme', () => {
    const world = new World({ map: felsenpass, seed: 1 });
    const e = world.addUnit(0, UNITS.gunner, { x: 10.5, y: 10.5 }, 'mid');
    const before = hashWorld(world);
    e.burn = { until: 50, owner: 1 };
    const burning = hashWorld(world);
    assert.notEqual(burning, before);
    world.ksLane[0].top.orbit = 400;
    assert.notEqual(hashWorld(world), burning);
  });
});
