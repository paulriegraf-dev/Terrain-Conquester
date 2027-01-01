import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SimpleAi } from '../src/ai/simpleAi';
import type { FactionId } from '../src/data/factions';
import { FACTIONS } from '../src/data/factions';
import { KEYSTONES, keystoneId } from '../src/data/keystones';
import { felsenpass } from '../src/data/maps/felsenpass';
import { UNITS } from '../src/data/units';
import { hashWorld } from '../src/sim/hash';
import { World } from '../src/sim/world';
import { openMap, smallBases, stepTimes } from './fixtures';

const stonesOf = (f: FactionId): (typeof KEYSTONES)[number][] => KEYSTONES.filter((k) => FACTIONS[f].upgrades.some((u) => u.id === keystoneId(k.unit)));

/** Alle 18 Schlusssteine gegeneinander: jede Paarung zweimal gespielt, gleiche Prüfsumme, keine unmöglichen Werte. */
describe('Schlusssteine aller Fraktionen', () => {
  for (const [a, b] of [['technoclan', 'myriaden'], ['myriaden', 'terraformer'], ['terraformer', 'technoclan']] as [FactionId, FactionId][]) {
    it(`${a} gegen ${b}: zwei gleiche Partien enden gleich`, () => {
      const play = (): { hash: string; fires: number[] } => {
        const world = new World({ map: felsenpass, seed: 11, factions: [a, b] });
        for (const p of [0, 1] as const) {
          const stones = stonesOf(world.players[p].faction.id);
          for (const k of stones) world.players[p].research.push(keystoneId(k.unit));
          for (const r of ['top', 'mid', 'bottom'] as const) {
            world.players[p].stance[r] = 'push';
            stones.flatMap((k) => [k.unit, k.unit]).forEach((id, k) => world.addUnit(p, UNITS[id], { x: p === 0 ? 14.5 - (k % 4) : world.map.width - 14.5 + (k % 4), y: world.map.waypoints[r].y + (k % 3) - 1 }, r));
          }
        }
        const ais = [new SimpleAi(0, 3, 'normal'), new SimpleAi(1, 4, 'normal')];
        for (let i = 0; i < 80 * world.tps; i++) {
          world.step(ais.flatMap((ai, p) => ai.think(world).map((cmd) => ({ player: p as 0 | 1, cmd }))));
          if (i % 100 === 0) for (const e of world.entities) assert.ok(Number.isFinite(e.hp) && e.hp <= e.maxHp + 1e-6 && Number.isFinite(e.pos.x) && Number.isFinite(e.pos.y), `${e.defId} ${e.hp}/${e.maxHp}`);
        }
        return { hash: hashWorld(world), fires: world.players.map((p) => Object.values(p.stats.keystoneFires).filter((n) => (n ?? 0) > 0).length) };
      };
      const first = play();
      assert.equal(first.hash, play().hash);
      assert.ok(first.fires.every((n) => n >= 3), `auf beiden Seiten wirken mehrere Steine: ${first.fires}`);
    });
  }

  it('Schienenschuss fliegt über eine Mine hinweg', () => {
    const world = new World({ map: openMap, seed: 1, rules: smallBases, factions: ['technoclan', 'myriaden'] });
    for (const p of [0, 1] as const) for (const k of stonesOf(world.players[p].faction.id)) world.players[p].research.push(keystoneId(k.unit));
    const still = (p: 0 | 1, id: 'sniper' | 'sphere' | 'bomber', x: number): ReturnType<World['addUnit']> => {
      const u = world.addUnit(p, UNITS[id], { x, y: 7.5 }, 'bottom');
      u.mover!.speed = 0;
      if (p === 1) u.weapon = undefined;
      return u;
    };
    still(0, 'sniper', 5.5);
    const mine = still(1, 'bomber', 8);
    mine.mine = { state: 'idle', until: 1e9 };
    const target = still(1, 'sphere', 9.5);
    stepTimes(world, 6 * world.tps);
    assert.ok(target.hp < target.maxHp);
    assert.equal(mine.hp, mine.maxHp);
  });
});
