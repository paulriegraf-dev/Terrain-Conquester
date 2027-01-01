import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SimpleAi } from '../src/ai/simpleAi';
import { BUILDINGS } from '../src/data/buildings';
import { felsenpass } from '../src/data/maps/felsenpass';
import type { FactionId } from '../src/data/factions';
import { UNITS } from '../src/data/units';
import type { UnitId } from '../src/data/units';
import type { Command } from '../src/sim/commands';
import type { Route } from '../src/sim/types';
import { World } from '../src/sim/world';

type Picker = { pickKeystone(world: World): Command | null };

/** Die KI nimmt den Stein, dessen Träger auf dem Feld stehen – sonst verpufft die kostenlose Wahl (Review 18.11.). */
describe('KI-Schlussstein', () => {
  type Troop = [UnitId, number, Route?];
  function pick(faction: FactionId, troops: Troop[], foe: FactionId = 'technoclan'): string {
    const world = new World({ map: felsenpass, seed: 1, factions: [faction, foe] });
    for (const [unit, n, route] of troops) for (let k = 0; k < n; k++) world.addUnit(0, UNITS[unit], { x: 10.5, y: 8.5 + k }, route ?? 'mid');
    world.players[0].gate.credits = 1;
    const cmd = (new SimpleAi(0, 1, 'normal') as unknown as Picker).pickKeystone(world);
    assert.ok(cmd && cmd.type === 'research', 'wählt einen Schlussstein');
    return cmd.upgrade;
  }

  it('Myriaden: ohne Katapult nicht den Katapult-Stein, Hunde zählen je Lane', () => {
    assert.equal(pick('myriaden', [['drone', 5]]), 'drone-keystone');
    assert.equal(pick('myriaden', [['drone', 5], ['catapult', 2]]), 'catapult-keystone');
    assert.equal(pick('myriaden', [['drone', 5], ['catapult', 2], ['hound', 1, 'top']]), 'hound-keystone');
  });

  it('Terra-Former: Linie mit den meisten Wächtern und Gerufenen, Terraformer und Schlammmonster zählen nicht', () => {
    assert.equal(pick('terraformer', [['wardSnow', 1], ['specialSnow', 1], ['terraformer', 4], ['mudling', 4]]), 'wardSnow-keystone');
  });

  it('Technoclan: Wiederaufbau zählt die Kasernen, denn sie schicken die Heiler mit', () => {
    const world = new World({ map: felsenpass, seed: 1, factions: ['technoclan', 'technoclan'] });
    for (let k = 0; k < 3; k++) world.addUnit(0, UNITS.sniper, { x: 10.5, y: 8.5 + k }, 'mid');
    const pickNow = (): string => {
      world.players[0].gate.credits = 1;
      const cmd = (new SimpleAi(0, 1, 'normal') as unknown as Picker).pickKeystone(world);
      assert.ok(cmd && cmd.type === 'research');
      return cmd.upgrade;
    };
    assert.equal(pickNow(), 'sniper-keystone');
    world.addBuilding(0, BUILDINGS.barracks, { x: 6, y: 8, w: 2, h: 2 });
    world.addBuilding(0, BUILDINGS.barracks, { x: 6, y: 12, w: 2, h: 2 });
    assert.equal(pickNow(), 'nanomedic-keystone');
  });

  it('Technoclan: gegen Myriaden eher nicht den Energieschild', () => {
    assert.equal(pick('technoclan', [['gunner', 3], ['sniper', 2]], 'myriaden'), 'sniper-keystone');
    assert.equal(pick('technoclan', [['gunner', 3], ['sniper', 2]], 'terraformer'), 'gunner-keystone');
  });
});
