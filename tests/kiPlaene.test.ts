import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AI_TUNING, SimpleAi } from '../src/ai/simpleAi';
import { COUNTER_LINE, dominant, mapKind } from '../src/ai/plans';
import { UNITS } from '../src/data/units';
import { World } from '../src/sim/world';
import type { Command } from '../src/sim/commands';
import { felsenpass } from '../src/data/maps/felsenpass';
import { laneStatus } from '../src/sim/systems/synergy';
import { openMap, smallBases } from './fixtures';

describe('KI-Pläne (26.10.)', () => {
  it('Kartenart und vorherrschende Klasse (ab 40 %)', () => {
    assert.equal(mapKind('felsenpass'), 'korridor');
    assert.equal(mapKind('schluchttal-gross'), 'normal');
    assert.equal(dominant({ infantry: 1, light: 1, heavy: 3, mass: 0 }), 'heavy');
    assert.equal(dominant({ infantry: 1, light: 1, heavy: 1, mass: 1 }), null, 'gemischt');
    assert.equal(COUNTER_LINE.heavy, 'rubble');
  });

  it('Terra-Former gegen Technoclan: Matsch-Doppel als Plan (oben/unten Matsch, Mitte Wald)', () => {
    const world = new World({ map: openMap, seed: 1, rules: smallBases, factions: ['terraformer', 'technoclan'] });
    const ai = new SimpleAi(0, 5);
    world.tick = 60; // Vielfaches beider Denk-Takte (20 und 30 Ticks)
    ai.think(world);
    assert.deepEqual(ai.laneGround, { top: 'mud', mid: 'forest', bottom: 'mud' });
  });

  it('Technoclan gegen Terra-Former: Panzerjagd-Paar auf der ersten Lane', () => {
    const world = new World({ map: openMap, seed: 1, rules: smallBases, factions: ['technoclan', 'terraformer'] });
    const ai = new SimpleAi(0, 5);
    world.tick = 60; // Vielfaches beider Denk-Takte (20 und 30 Ticks)
    ai.think(world);
    assert.deepEqual(ai.lanePair?.top, ['sniper', 'gunner']);
  });

  it('Konter-Linie: zweimal gesehene Schwere auf einer Lane → Geröll dort', () => {
    const world = new World({ map: openMap, seed: 1, rules: smallBases, factions: ['terraformer', 'technoclan'] });
    for (let k = 0; k < 4; k++) {
      const u = world.addUnit(1, UNITS.colossus, { x: 9.5, y: 4.5 + k * 0.3 }, 'mid');
      u.mover!.speed = 0;
    }
    const ai = new SimpleAi(0, 5);
    for (let t = 0; t < 140 * world.tps; t += 30) {
      world.tick = t;
      ai.think(world);
    }
    const lane = (['top', 'mid', 'bottom'] as const).find((r) => ai.laneGround![r] === 'rubble');
    assert.ok(lane, `eine Lane kontert mit Geröll (${JSON.stringify(ai.laneGround)})`);
    assert.ok(ai.stats.counterSwitches >= 1);
  });
});

describe('KI: Lane-Bonus der Terra-Former (01.01.2027)', () => {
  const tf = { factions: ['terraformer', 'technoclan'] as ['terraformer', 'technoclan'] };
  /** Partie gegen einen untätigen Gegner; `prep` = zwei Lanes in der Vorbereitung füllen. */
  const start = (prep: boolean): { world: World; ai: SimpleAi } => {
    const before = AI_TUNING.lane.prep;
    AI_TUNING.lane.prep = prep;
    try {
      const world = new World({ map: felsenpass, seed: 1, ...tf });
      const ai = new SimpleAi(0, 5);
      world.prepare(ai.prepare(world).map((cmd) => ({ player: 0, cmd })));
      return { world, ai };
    } finally {
      AI_TUNING.lane.prep = before;
    }
  };

  it('Vorbereitung: zwei Lanes liegen vor dem ersten Tick über der Schwelle – mit dem Schalter aus keine', () => {
    const { world } = start(true);
    const ready = laneStatus(world, 0).filter((l) => l.count >= l.min);
    assert.equal(ready.length, 2, JSON.stringify(laneStatus(world, 0)));
    assert.equal(laneStatus(start(false).world, 0).filter((l) => l.count >= l.min).length, 0);
  });

  it('kauft ab der dritten Fabrik eine Lane nach der anderen auf die Schwelle', () => {
    const { world, ai } = start(false);
    const first: (number | null)[] = [null, null, null];
    while (world.seconds < 240 && !world.result) {
      world.step(ai.think(world).map((cmd) => ({ player: 0, cmd })));
      if (world.tick % 100 === 1) laneStatus(world, 0).forEach((l, k) => { if (l.active) first[k] ??= world.seconds; });
    }
    assert.ok(world.players[0].stats.synergyBuys >= 8, `${world.players[0].stats.synergyBuys} Käufe`);
    assert.ok(first.filter((t) => t !== null).length >= 2, `Lanes mit Bonus nach 4 min (erstmals, s): ${JSON.stringify(first)}`);
  });

  it('Vorgabe nach Konter: zweimal gesehene Schwere → Ruf Geröll auf dieser Lane, der Boden bleibt', () => {
    const world = new World({ map: openMap, seed: 1, rules: smallBases, ...tf });
    for (let k = 0; k < 4; k++) world.addUnit(1, UNITS.colossus, { x: 9.5, y: 4.5 + k * 0.3 }, 'mid').mover!.speed = 0;
    const ai = new SimpleAi(0, 5);
    const calls: Command[] = [];
    for (let t = 0; t < 110 * world.tps; t += 20) {
      world.tick = t;
      calls.push(...ai.think(world).filter((c) => c.type === 'setLaneGround'));
    }
    assert.deepEqual(calls, [{ type: 'setLaneGround', route: 'mid', ground: 'rubble' }, ...calls.slice(1)]);
  });
});
