import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BUILDINGS } from '../src/data/buildings';
import { RULES } from '../src/data/rules';
import { TERRAIN_INDEX } from '../src/data/terrain';
import { UNITS } from '../src/data/units';
import type { UnitId } from '../src/data/units';
import { felsenpass } from '../src/data/maps/felsenpass';
import type { Entity } from '../src/sim/entity';
import { hashWorld } from '../src/sim/hash';
import { applyHits } from '../src/sim/systems/combat';
import { hitTerraformer } from '../src/sim/systems/ksTerraformer';
import { addMud, mudLevel } from '../src/sim/systems/mud';
import { trickDamageTaken } from '../src/sim/systems/tricks';
import { World } from '../src/sim/world';
import { cmd, noIncome, openMap, smallBases, stepTimes } from './fixtures';

const KS = RULES.keystone.tf;
const LINES = ['wardForest', 'wardMeadow', 'wardRubble', 'wardMud', 'wardSnow'] as const;

/** Spieler 0 Terra-Former mit diesen Steinen gegen Technoclan, ohne Einkommen. */
function arena(stones: readonly string[], map = openMap): World {
  const world = new World({ map, seed: 1, rules: { ...smallBases, ...noIncome }, factions: ['terraformer', 'technoclan'] });
  for (const s of stones) world.players[0].research.push(`${s}-keystone`);
  return world;
}

/** Verband, der steht; `armed` false = schießt nicht. */
function put(world: World, owner: 0 | 1, id: UnitId, x: number, y: number, armed = true): Entity {
  const e = world.addUnit(owner, UNITS[id], { x, y }, 'mid');
  e.mover!.speed = 0;
  if (!armed) e.weapon = undefined;
  return e;
}

describe('Schlusssteine der Terra-Former', () => {
  it('Wurzelgriff: Treffer hält 2 s fest (kein Schritt, kein Schuss), danach 4 s Ruhe – auch bei mehreren Schützen', () => {
    const world = arena(['wardForest']);
    const mine = [put(world, 0, 'wardForest', 8.5, 6.5), put(world, 0, 'specialForest', 8.5, 7.5)];
    const foe = world.addUnit(1, UNITS.colossus, { x: 12.5, y: 7.5 }, 'mid');
    const caught: number[] = [];
    let shots = 0;
    for (let i = 0; i < 20 * world.tps; i++) {
      const held = !!foe.root?.grip && world.tick < foe.root.until;
      const before = { ...foe.pos };
      for (const e of [...mine, foe]) e.hp = e.maxHp; // keiner fällt
      const seq = world.events.at(-1)?.seq ?? 0;
      world.step();
      const now = world.events.filter((e) => e.seq > seq);
      if (now.some((e) => e.type === 'rooted')) caught.push(world.tick);
      if (now.some((e) => e.type === 'shot' && e.owner === 1)) {
        assert.ok(!held, 'schießt nicht');
        shots++;
      }
      if (held) assert.ok(Math.abs(foe.pos.x - before.x) < 1e-9, 'läuft nicht');
    }
    assert.ok(caught.length >= 2, 'mehrmals gepackt');
    assert.ok(shots > 0, 'dazwischen schießt er');
    for (let i = 1; i < caught.length; i++) assert.ok(caught[i]! - caught[i - 1]! >= (KS.gripSeconds + KS.gripFree) * world.tps, 'dazwischen Ruhe');
    assert.ok(world.players[0].stats.keystoneFires.wardForest! >= 2);
  });

  it('Heimkehr: unter 50 % zurück statt vor, heilt voll, kommt wieder – jedes Mal', () => {
    const world = arena(['wardMeadow'], felsenpass);
    world.step([cmd(0, { type: 'setStance', route: 'mid', stance: 'push' })]);
    const mid = felsenpass.waypointsY.mid;
    const mate = put(world, 0, 'wardRubble', 24.5, mid);
    mate.weapon!.def = { ...mate.weapon!.def, range: 0.1 };
    for (const id of ['wardMeadow', 'specialMeadow'] as const) {
      const e = world.addUnit(0, UNITS[id], { x: 24.5, y: mid + 1 }, 'mid');
      for (let round = 1; round <= 2; round++) {
        e.hp = e.maxHp * 0.4;
        e.pos = { x: 24.5, y: mid + 1 };
        const x0 = e.pos.x;
        let back = x0;
        let ticks = 0;
        world.step();
        assert.equal(e.ks?.retreat, 'back', `${id} kehrt um (Runde ${round})`);
        while (e.ks?.retreat && ticks++ < 60 * world.tps) {
          world.step();
          assert.ok(e.pos.x <= x0 + 0.5, 'läuft nie nach vorn');
          back = Math.min(back, e.pos.x);
        }
        assert.equal(e.ks?.retreat, null, 'fertig');
        assert.equal(e.hp, e.maxHp, 'voll geheilt');
        assert.ok(mate.pos.x - back >= KS.homeBehind - 0.5, `hinter der Front (${(mate.pos.x - back).toFixed(1)})`);
        stepTimes(world, 4 * world.tps);
        assert.ok(e.pos.x > back + 1, 'geht wieder vor');
      }
      world.destroy(e, null);
    }
  });

  it('Erschütterung: Fläche trifft Verbände, Wall, Gebäude und HQ – nie eigene', () => {
    for (const id of ['wardRubble', 'specialRubble'] as const) {
      for (const stone of [true, false]) {
        const world = arena(stone ? ['wardRubble'] : []);
        const shooter = put(world, 0, id, 13.5, 4.5);
        const mate = put(world, 0, 'wardForest', 15.2, 3.4, false);
        const target = put(world, 1, 'colossus', 15.5, 4.5, false);
        const bar = world.addBuilding(1, BUILDINGS.barracks, { x: 15, y: 5, w: 2, h: 2 });
        bar.shieldUntil = undefined;
        const wall = world.addWall(1, [{ index: world.grid.index(15, 2), original: TERRAIN_INDEX.meadow }], 200, 5, 4);
        wall.shieldUntil = undefined;
        const hq = world.entities.find((o) => o.kind === 'hq' && o.owner === 1)!;
        shooter.weapon!.targetId = target.id;
        const before = { mate: mate.hp, bar: bar.hp, wall: wall.hp, hq: hq.hp, target: target.hp };
        for (let i = 0; i < 12 * world.tps && target.alive; i++) world.step();
        assert.ok(target.hp < before.target, 'Ziel getroffen');
        assert.equal(mate.hp, before.mate, 'eigene nie');
        assert.equal(bar.hp < before.bar, stone, `${id}: Gebäude nur mit Stein`);
        assert.equal(wall.hp < before.wall, stone, `${id}: Wall nur mit Stein`);
        if (id === 'specialRubble') assert.equal(hq.hp < before.hq, stone, 'HQ nur mit Stein');
      }
    }
  });

  it('Versinken: ab 6 Stufen 15 Leben je Sekunde, bis der letzte Schlamm weg ist; zählt in der Statistik', () => {
    const lost = (stones: readonly string[], stacks: number): { hp: number; sink: boolean } => {
      const world = arena(stones);
      const w = put(world, 0, 'wardMud', 2.5, 7.5, false);
      const foe = put(world, 1, 'colossus', 17.5, 7.5, false);
      addMud(world, w, foe, stacks, 1);
      const hp = foe.hp;
      stepTimes(world, 2 * world.tps);
      const sink = !!foe.mud?.sink;
      const two = hp - foe.hp;
      if (sink) {
        for (let i = 0; i < 20 * world.tps && foe.mud; i++) {
          assert.ok(foe.mud.sink, 'sinkt bis zum Schluss');
          world.step();
        }
        assert.equal(mudLevel(foe), 0);
        const free = foe.hp;
        stepTimes(world, 2 * world.tps);
        assert.equal(foe.hp, free, 'danach Ruhe');
      }
      return { hp: two, sink };
    };
    const on = lost(['wardMud'], 6);
    assert.ok(on.sink);
    assert.ok(Math.abs(on.hp - 2 * KS.sinkDps) < 1e-6, `verliert ${on.hp}`);
    assert.equal(lost(['wardMud'], 5).sink, false, 'erst bei voller Stufe');
    assert.equal(lost([], 6).sink, false, 'nur mit Stein');

    const world = arena(['wardMud']);
    put(world, 0, 'wardMud', 13.5, 7.5);
    const foe = put(world, 1, 'colossus', 16.0, 7.5, false);
    for (let i = 0; i < 30 * world.tps && !foe.mud?.sink; i++) world.step();
    assert.ok(foe.mud?.sink, 'auch im Kampf');
    stepTimes(world, 2 * world.tps);
    assert.ok(Math.abs(world.players[0].stats.fire.wardMud!.dealt - (foe.maxHp - foe.hp)) < 1e-6, 'aller Schaden steht in der Statistik');
  });

  it('Versinken: eine Battlesphäre teilt sich auch daran', () => {
    const world = new World({ map: openMap, seed: 1, rules: { ...smallBases, ...noIncome }, factions: ['terraformer', 'myriaden'] });
    world.players[0].research.push('wardMud-keystone');
    world.players[1].research.push('sphere-keystone');
    const w = put(world, 0, 'wardMud', 2.5, 7.5, false);
    const s = put(world, 1, 'sphere', 16.5, 7.5, false);
    s.hp = s.maxHp * 0.5 + 1;
    addMud(world, w, s, 6, 1);
    stepTimes(world, 2 * world.tps);
    assert.ok(world.entities.some((e) => e.alive && e.ks?.half), 'geteilt');
  });

  it('Vereisung: +60 % von allen Quellen für 5 s, stapelt nicht, erneuert sich', () => {
    const world = arena(['wardSnow']);
    const w = put(world, 0, 'wardMud', 2.5, 7.5, false);
    const foe = put(world, 1, 'colossus', 16.5, 7.5, false);
    const hurt = (): number => {
      const hp = foe.hp;
      applyHits(world, [{ target: foe, wounds: 1, damage: 10, attacker: 0 }]);
      return hp - foe.hp;
    };
    assert.equal(hurt(), 10);
    hitTerraformer(world, 0, 'wardSnow', foe);
    hitTerraformer(world, 0, 'specialSnow', foe);
    assert.ok(Math.abs(hurt() - 16) < 1e-9, 'einmal, nicht doppelt');
    addMud(world, w, foe, 3, 1);
    let hp = foe.hp;
    stepTimes(world, world.tps);
    const mudIce = hp - foe.hp;
    stepTimes(world, 3 * world.tps);
    hitTerraformer(world, 0, 'wardSnow', foe);
    stepTimes(world, 2 * world.tps);
    assert.ok(Math.abs(hurt() - 16) < 1e-9, 'neuer Treffer erneuert');
    stepTimes(world, KS.iceSeconds * world.tps);
    assert.equal(hurt(), 10, 'vorbei');
    foe.mud = undefined;
    addMud(world, w, foe, 3, 1);
    hp = foe.hp;
    stepTimes(world, world.tps);
    assert.ok(Math.abs(mudIce - (hp - foe.hp) * KS.iceFactor) < 1e-6, 'auch Schlamm tut mehr weh');
  });

  it('Ohne Stein legt kein Treffer einen Zustand', () => {
    const world = arena([]);
    const foe = put(world, 1, 'colossus', 16.5, 7.5, false);
    for (const id of ['wardForest', 'specialForest', 'wardSnow', 'specialSnow']) hitTerraformer(world, 0, id, foe);
    assert.equal(foe.root, undefined);
    assert.equal(foe.frail, undefined);
  });

  it('Harzborke: Borkenschützen und Hainhüter nehmen auf eigenem Wald 25 % weniger Schaden', () => {
    const world = arena([]);
    world.players[0].research.push(world.players[0].faction.upgrades.find((u) => u.trick === 'resinBark')!.id);
    for (const id of ['wardForest', 'specialForest'] as const) {
      const e = put(world, 0, id, 4.5, 7.5);
      const i = world.grid.index(4, 7);
      assert.equal(trickDamageTaken(world, e), 1);
      world.grid.setTerrain(i, TERRAIN_INDEX.forest);
      world.formed[i] = 1;
      assert.equal(trickDamageTaken(world, e), 0.75);
      world.grid.setTerrain(i, TERRAIN_INDEX.meadow);
      world.formed[i] = 0;
    }
  });

  it('Zwei gleiche Partien mit allen fünf Steinen ergeben denselben Fingerabdruck', () => {
    const play = (): string => {
      const world = new World({ map: felsenpass, seed: 7, factions: ['terraformer', 'myriaden'] });
      const y = felsenpass.waypointsY;
      for (const l of LINES) world.players[0].research.push(`${l}-keystone`);
      const mine: UnitId[] = ['wardForest', 'specialForest', 'wardMeadow', 'specialMeadow', 'wardRubble', 'specialRubble', 'wardMud', 'specialMud', 'wardSnow', 'specialSnow'];
      const foes: UnitId[] = ['sphere', 'drone', 'drone', 'sphere', 'drone', 'drone', 'sphere', 'drone', 'drone', 'drone'];
      const c = felsenpass.halfRows![0]!.length;
      for (const r of ['top', 'mid', 'bottom'] as const) {
        mine.forEach((id, k) => world.addUnit(0, UNITS[id], { x: c - 4.5 - (k >> 2), y: y[r] + (k % 4) * 0.7 - 1 }, r));
        foes.forEach((id, k) => world.addUnit(1, UNITS[id], { x: c + 4.5 + (k >> 2), y: y[r] + (k % 4) * 0.7 - 1 }, r));
      }
      for (const route of ['top', 'mid', 'bottom'] as const) world.step([cmd(0, { type: 'setStance', route, stance: 'push' }), cmd(1, { type: 'setStance', route, stance: 'push' })]);
      stepTimes(world, 60 * world.tps);
      const fires = world.players[0].stats.keystoneFires;
      for (const l of LINES.filter((l) => l !== 'wardRubble')) assert.ok(fires[l]! > 0, `${l} hat gewirkt`);
      return String(hashWorld(world));
    };
    assert.equal(play(), play());
  });
});
