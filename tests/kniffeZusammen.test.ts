import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SimpleAi } from '../src/ai/simpleAi';
import { FACTIONS } from '../src/data/factions';
import type { FactionId, UpgradeDef } from '../src/data/factions';
import { felsenpass } from '../src/data/maps/felsenpass';
import { UNITS } from '../src/data/units';
import { hashWorld } from '../src/sim/hash';
import { World } from '../src/sim/world';

/** Je Einheit der k-te Kniff (Drohnen haben drei, die anderen zwei). */
const choice = (f: FactionId, k: number): UpgradeDef[] => {
  const all = FACTIONS[f].upgrades.filter((u) => u.trick);
  return [...new Set(all.map((u) => u.unit))].map((unit) => {
    const options = all.filter((u) => u.unit === unit);
    return options[k % options.length]!;
  });
};

/** Alle Kniffe zusammen mit allen Schlusssteinen: jede Paarung zweimal gespielt, gleiche Prüfsumme, keine unmöglichen Werte. */
describe('Kniffe und Schlusssteine aller Fraktionen', () => {
  for (const [a, b] of [['technoclan', 'myriaden'], ['myriaden', 'terraformer'], ['terraformer', 'technoclan']] as [FactionId, FactionId][]) {
    for (const k of a === 'technoclan' ? [0, 1, 2] : [0, 1]) {
      it(`${a} gegen ${b}, Kniff ${k + 1}: zwei gleiche Partien enden gleich`, () => {
        const play = (): string => {
          const world = new World({ map: felsenpass, seed: 20 + k, factions: [a, b] });
          for (const p of [0, 1] as const) {
            const f = world.players[p].faction;
            const picks = choice(f.id, k);
            world.players[p].research.push(...picks.map((u) => u.id), ...f.upgrades.filter((u) => u.keystone).map((u) => u.id));
            for (const r of ['top', 'mid', 'bottom'] as const) {
              world.players[p].stance[r] = r === 'top' ? 'hold' : 'push';
              picks.flatMap((u) => [u.unit, u.unit, u.unit]).forEach((id, i) => world.addUnit(p, UNITS[id], { x: p === 0 ? 14.5 - (i % 5) : world.map.width - 14.5 + (i % 5), y: world.map.waypoints[r].y + (i % 3) - 1 }, r));
            }
          }
          const ais = [new SimpleAi(0, 3, 'normal'), new SimpleAi(1, 4, 'normal')];
          for (let i = 0; i < 30 * world.tps; i++) {
            world.step(ais.flatMap((ai, p) => ai.think(world).map((cmd) => ({ player: p as 0 | 1, cmd }))));
            if (i % 50 === 0) for (const e of world.entities) assert.ok(Number.isFinite(e.hp) && e.hp <= e.maxHp + 1e-6 && Number.isFinite(e.pos.x) && Number.isFinite(e.pos.y), `${e.defId} ${e.hp}/${e.maxHp}`);
          }
          return hashWorld(world);
        };
        assert.equal(play(), play());
      });
    }
  }
});
