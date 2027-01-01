import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { pickTrick } from '../src/ai/trickPick';
import { BUILDINGS } from '../src/data/buildings';
import { FACTIONS, FACTION_IDS } from '../src/data/factions';
import { felsenpass } from '../src/data/maps/felsenpass';

import { checkResearch } from '../src/sim/systems/factory';
import { World } from '../src/sim/world';
import type { Entity } from '../src/sim/entity';
import { applyHits } from '../src/sim/systems/combat';
import { giveHull } from '../src/sim/systems/hull';
import { UNITS } from '../src/data/units';
import type { UnitId } from '../src/data/units';

describe('Kniffe: Auswahl', () => {
  it('je Einheit zwei Kniffe, Drohne drei: gleicher Preis, kurzer Satz, Gerufene keine', () => {
    let count = 0;
    for (const f of FACTION_IDS) {
      const byUnit = new Map<UnitId, { cost: number; fork?: string; description: string }[]>();
      for (const u of FACTIONS[f].upgrades) if (u.trick) byUnit.set(u.unit, [...(byUnit.get(u.unit) ?? []), u]);
      for (const [unit, options] of byUnit) {
        count += options.length;
        assert.equal(options.length, unit === 'drone' ? 3 : 2, unit);
        assert.ok(!unit.startsWith('special'), unit);
        for (const o of options) {
          assert.equal(o.cost, options[0]!.cost, unit);
          assert.equal(o.fork, options[0]!.fork, unit);
          assert.ok(o.description.length <= 80, `${unit}: ${o.description}`);
        }
      }
    }
    assert.equal(count, 37);
  });

  it('einer je Partie: der andere ist schon während der Forschung gesperrt, Abbrechen gibt ihn frei', () => {
    const world = new World({ map: felsenpass, seed: 1, factions: ['technoclan', 'technoclan'] });
    world.addBuilding(0, BUILDINGS.barracks, { x: 6, y: 10, w: 2, h: 2 });
    const p = world.players[0];
    p.energy = 1000;
    const other = (): ReturnType<typeof checkResearch> => checkResearch(world, 0, 'sniper-killShot');
    assert.ok(other().ok);
    world.step([{ player: 0, cmd: { type: 'research', upgrade: 'sniper-calmHand' } }]);
    assert.equal(p.labs.length, 1);
    const blocked = other();
    assert.ok(!blocked.ok && blocked.reason.includes('Ruhige Hand'));
    world.step([{ player: 0, cmd: { type: 'cancelResearch', upgrade: 'sniper-calmHand' } }]);
    assert.ok(other().ok, 'nach dem Abbrechen wieder frei');
    p.research.push('sniper-calmHand');
    assert.ok(!other().ok, 'nach der Wahl für die Partie gesperrt');
  });

  it('die KI wählt für jede Einheit einen Kniff, den es gibt', () => {
    for (const f of FACTION_IDS) for (const foe of FACTION_IDS) {
      const world = new World({ map: felsenpass, seed: 1, factions: [f, foe] });
      for (const unit of new Set(FACTIONS[f].upgrades.filter((u) => u.trick).map((u) => u.unit))) {
        for (const heavy of [0, 9]) {
          const pick = pickTrick(world, 0, unit, { infantry: 3, light: 1, heavy });
          assert.ok(FACTIONS[f].upgrades.some((u) => u.unit === unit && u.trick === pick), `${unit}: ${pick}`);
        }
      }
    }
  });
});

describe('Kniffe: Schutzhülle', () => {
  const arena = (): { world: World; e: Entity } => {
    const world = new World({ map: felsenpass, seed: 1, factions: ['technoclan', 'myriaden'] });
    return { world, e: world.addUnit(0, UNITS.sniper, { x: 10, y: 15 }, 'mid') };
  };
  const hit = (world: World, e: Entity, damage: number): void => applyHits(world, [{ target: e, attacker: 1, wounds: 1, damage }]);

  it('fängt Schaden ab, bis sie verbraucht ist; zweite Hülle gibt es nicht dazu', () => {
    const { world, e } = arena();
    const hp = e.hp;
    assert.ok(giveHull(world, e, 'rescue', 5, 6));
    assert.ok(!giveHull(world, e, 'crust', 20));
    hit(world, e, 3);
    assert.equal(e.hp, hp);
    hit(world, e, 3);
    assert.equal(Math.round((hp - e.hp) * 100) / 100, 1);
    assert.equal(e.hull, undefined);
  });

  it('Bollwerk macht unverwundbar, läuft aber ab', () => {
    const { world, e } = arena();
    const hp = e.hp;
    giveHull(world, e, 'bulwark', undefined, 0.2);
    hit(world, e, 999);
    assert.equal(e.hp, hp);
    for (let i = 0; i < 5; i++) world.step();
    hit(world, e, 1);
    assert.ok(e.hp < hp);
  });
});
