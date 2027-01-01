import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { felsenpass } from '../src/data/maps/felsenpass';
import type { TrickId } from '../src/data/factions';
import { UNITS } from '../src/data/units';
import type { UnitId } from '../src/data/units';
import type { Entity } from '../src/sim/entity';
import { hashWorld } from '../src/sim/hash';
import { applyHits } from '../src/sim/systems/combat';
import { lifeCap } from '../src/sim/systems/lifespan';
import { World } from '../src/sim/world';
import { openMap, smallBases, stepTimes } from './fixtures';

/** Partie mit erforschten Kniffen und Schlusssteinen (`drone-rest`, `hound-keystone`). Seite 0 stürmt. */
function game(...research: string[]): World {
  const world = new World({ map: openMap, seed: 1, rules: smallBases, factions: ['myriaden', 'technoclan'] });
  for (const r of research) {
    assert.ok(r.endsWith('-keystone') || world.players[0].faction.upgrades.some((u) => u.id === r), `${r} gibt es nicht`);
    world.players[0].research.push(r);
  }
  for (const r of ['top', 'mid', 'bottom'] as const) world.players[0].stance[r] = 'push';
  return world;
}

/** Eigene Einheit, die nicht läuft (kämpfen darf sie). */
function own(world: World, unit: UnitId, x: number, y: number): Entity {
  const u = world.addUnit(0, UNITS[unit], { x, y }, 'mid');
  u.mover!.speed = 0;
  return u;
}

/** Gegner, der nur dasteht. */
function dummy(world: World, unit: UnitId, x: number, y: number): Entity {
  const u = world.addUnit(1, UNITS[unit], { x, y }, 'mid');
  u.mover!.speed = 0;
  u.weapon = undefined;
  return u;
}

const tough = (e: Entity): Entity => Object.assign(e, { hp: 1e6, maxHp: 1e6, modelWounds: 1e6 });
const fallen = (world: World, e: Entity): void => applyHits(world, [{ target: e, wounds: 1, damage: 1e9, attacker: e.owner === 0 ? 1 : 0, whole: true }]);

describe('Drohnen', () => {
  const aged = (world: World, e: Entity, seconds: number): number => {
    const before = e.lifespan!.age;
    stepTimes(world, seconds * world.tps);
    return (e.lifespan!.age - before) / world.tps;
  };

  it('Ruhemodus: im eigenen Gebiet steht die Uhr, 5 s nach dem letzten Schuss oder Treffer, sonst läuft sie', () => {
    const at = (trick: boolean, x: number): number => {
      const world = trick ? game('drone-rest') : game();
      return aged(world, own(world, 'drone', x, 7.5), 4);
    };
    assert.equal(at(true, 2.5), 0);
    assert.equal(at(false, 2.5), 4);
    assert.equal(at(true, 12.5), 4, 'außerhalb des eigenen Gebiets');
    const world = game('drone-rest');
    const d = own(world, 'drone', 2.5, 7.5);
    d.combatTick = world.tick;
    assert.ok(Math.abs(aged(world, d, 10) - 5) < 0.11);
  });

  it('Übertakten: feuert ein Viertel schneller, mit Todeswut höchstens ×1,6; im Kampf altert er doppelt, mit Hund normal', () => {
    const fight = (...research: string[]): { shots: number; age: number } => {
      const world = game(...research);
      const d = own(world, 'drone', 8.5, 7.5);
      tough(dummy(world, 'colossus', 10.5, 7.5));
      if (research.includes('hound-keystone')) own(world, 'hound', 7.5, 7.5);
      stepTimes(world, 2 * world.tps);
      const age = d.lifespan!.age;
      let shots = 0;
      for (let k = 0; k < 20 * world.tps; k++) {
        world.events.length = 0;
        world.step();
        shots += world.events.filter((e) => e.type === 'shot' && e.shooter === d.id).length;
      }
      return { shots, age: (d.lifespan!.age - age) / world.tps };
    };
    const plain = fight();
    const fast = fight('drone-overclock');
    assert.ok(Math.abs(fast.shots / plain.shots - 1.25) < 0.07, `${fast.shots} gegen ${plain.shots}`);
    assert.deepEqual([plain.age, fast.age], [20, 40]);
    const rage = fight('hound-keystone');
    const both = fight('hound-keystone', 'drone-overclock');
    assert.ok(both.shots > rage.shots && both.shots <= 1.65 * plain.shots, `${both.shots}, ${rage.shots}, ${plain.shots}`);
    assert.deepEqual([rage.age, both.age], [10, 20], 'der Hund halbiert das Altern');
  });

  it('Übertakten: außerhalb des Kampfs läuft die Uhr normal', () => {
    const world = game('drone-overclock');
    assert.equal(aged(world, own(world, 'drone', 2.5, 7.5), 4), 4);
  });

  it('Ausschlachten: fällt ein Gegner in 3 Kacheln, läuft die Uhr 15 s zurück, nie unter null', () => {
    const run = (trick: boolean, foeX: number, age: number): number => {
      const world = trick ? game('drone-scavenge') : game();
      const d = own(world, 'drone', 8.5, 7.5);
      d.lifespan!.age = age * world.tps;
      fallen(world, dummy(world, 'sniper', foeX, 7.5));
      assert.equal(world.events.some((e) => e.type === 'parts' && e.what === 'scavenge' && e.entity === d.id), trick && foeX < 11.5);
      return d.lifespan!.age / world.tps;
    };
    assert.equal(run(true, 11, 60), 45);
    assert.equal(run(true, 11, 8), 0);
    assert.equal(run(true, 12, 60), 60, 'zu weit weg');
    assert.equal(run(false, 11, 60), 60);
  });
});

describe('Hund', () => {
  it('Witterung: was in seiner Sicht war, bleibt 8 s sichtbar – und verlängert sich nicht selbst', () => {
    const seconds = (trick: boolean): number => {
      const world = trick ? game('hound-scent') : game();
      const h = own(world, 'hound', 9.5, 7.5);
      const foe = dummy(world, 'sniper', 14.5, 7.5);
      stepTimes(world, world.tps);
      assert.ok(world.isVisibleTo(0, foe));
      h.pos = { x: 2.5, y: 7.5 };
      const spy = own(world, 'hound', 9.5, 1.5); // ein zweiter Hund, der den Aufgedeckten selbst nicht sieht
      spy.vision = 2;
      let t = 0;
      while (world.isVisibleTo(0, foe) && t < 20 * world.tps) {
        world.step();
        t++;
      }
      return t / world.tps;
    };
    assert.ok(Math.abs(seconds(true) - 8) <= 0.5);
    assert.ok(seconds(false) <= 0.5);
  });

  it('Weiter Kreis: Heilung und Altersschutz reichen 5 statt 3 Kacheln weit', () => {
    const run = (trick: boolean): number[] => {
      const world = trick ? game('hound-wideCircle') : game();
      own(world, 'hound', 8.5, 7.5);
      dummy(world, 'sniper', 11.5, 7.5); // Gegner nahe: der Hund heilt
      const s = own(world, 'sphere', 8.5, 3.2);
      s.weapon = undefined;
      s.hp = 100;
      const d = own(world, 'drone', 4.2, 7.5);
      stepTimes(world, 4 * world.tps);
      return [Math.round(s.hp) - 100, d.lifespan!.age / world.tps];
    };
    const [heal, age] = run(true);
    const [heal0, age0] = run(false);
    assert.ok(heal! - heal0! >= 14, `${heal} gegen ${heal0}`);
    assert.ok(age! < 2.2 && age0 === 4, `${age} gegen ${age0}`);
  });
});

describe('Sprengetopp', () => {
  /** Ticks, bis der leere Sprengetopp an einem Ziel in `gap` Kacheln hochgeht. */
  const rush = (gap: number, ...research: string[]): number => {
    const world = game(...research);
    const b = world.addUnit(0, UNITS.bomber, { x: 5.5, y: 7.5 }, 'mid');
    if (!research.includes('bomber-keystone')) {
      b.charges = 0;
      b.weapon!.def = b.weapon!.baseDef;
    }
    tough(dummy(world, 'colossus', 5.5 + gap, 7.5));
    let t = 0;
    while (b.alive && t < 400) {
      world.step();
      t++;
    }
    return t;
  };

  it('Anlauf: auf den letzten 4 Kacheln 1,8-mal so schnell – auch über den Deckel der Tempo-Boni hinaus und mit „Ganz oder gar nicht“', () => {
    const plain = rush(4.5);
    const fast = rush(4.5, 'bomber-dash');
    assert.ok(plain / fast > 1.55 && plain / fast < 1.95, `${plain} gegen ${fast}`);
    // Todeswut (+30 % Tempo) und Anlauf: der Deckel aller Tempo-Boni (×1,35) hält den Anlauf nicht auf.
    const world = game('bomber-dash', 'hound-keystone');
    own(world, 'hound', 1.5, 7.5);
    const b = world.addUnit(0, UNITS.bomber, { x: 8.5, y: 7.5 }, 'mid');
    b.charges = 0;
    b.weapon!.def = b.weapon!.baseDef;
    tough(dummy(world, 'colossus', 12, 7.5));
    stepTimes(world, 2);
    const x = b.pos.x;
    world.step();
    assert.ok((b.pos.x - x) * world.tps > 1.8 * UNITS.bomber.speed, `${(b.pos.x - x) * world.tps}`);
    const stone = rush(4.5, 'bomber-keystone');
    const both = rush(4.5, 'bomber-keystone', 'bomber-dash');
    assert.ok(stone / both > 1.4, `${stone} gegen ${both}`);
  });

  it('Anlauf: mit Ladungen rückt er normal an – erst wer sich opfert, rast', () => {
    const x = (trick: boolean): number => {
      const world = trick ? game('bomber-dash') : game();
      const b = world.addUnit(0, UNITS.bomber, { x: 7.5, y: 7.5 }, 'mid');
      tough(dummy(world, 'colossus', 11.8, 7.5));
      stepTimes(world, 5);
      return b.pos.x;
    };
    assert.equal(x(true), x(false));
  });

  it('Bündelwurf: alle vier Ladungen fliegen zugleich und treffen ein stehendes Ziel so hart wie vier einzelne', () => {
    const run = (trick: boolean, seconds: number): { flights: number; damage: number; b: Entity } => {
      const world = trick ? game('bomber-volley') : game();
      const b = own(world, 'bomber', 7.5, 7.5);
      const t = tough(dummy(world, 'colossus', 10.5, 7.5));
      let flights = 0;
      for (let k = 0; k < seconds * world.tps; k++) {
        world.step();
        flights = Math.max(flights, world.flights.length);
      }
      return { flights, damage: 1e6 - t.hp, b };
    };
    const all = run(true, 1.5);
    const one = run(false, 1.5);
    assert.deepEqual([all.flights, all.b.charges, one.flights, one.b.charges], [4, 0, 1, 3]);
    assert.ok(one.damage > 0 && Math.abs(all.damage / one.damage - 4) < 1e-6);
    assert.ok(Math.abs(run(false, 9).damage - all.damage) < 1e-6);
  });

  it('Bündelwurf mit „Ganz oder gar nicht“: ein Wurf, dann gräbt er sich ein', () => {
    const world = game('bomber-keystone', 'bomber-volley');
    const b = own(world, 'bomber', 7.5, 7.5);
    tough(dummy(world, 'sniper', 10.5, 7.5));
    stepTimes(world, 2 * world.tps);
    assert.equal(b.charges, 0);
    assert.equal(b.mine?.state, 'idle');
  });
});

describe('Myr-Kanone', () => {
  it('Säuregeschoss: die Lache entsteht erst beim Einschlag, frisst Rüstung und verdampft nach 3 s – auch unter geworfenen Drohnen', () => {
    for (const unit of ['colossus', 'sniper'] as const) {
      const world = game('myrcannon-acid');
      const c = own(world, 'myrcannon', 7.5, 7.5);
      const t = tough(dummy(world, unit, 12.5, 7.5));
      const fired = (): boolean => world.projectiles.length > 0 || world.flights.length > 0;
      while (!fired() && world.tick < 200) world.step();
      assert.ok(fired() && world.groundFields.length === 0, `${unit}: beim Abwurf noch keine Säure`);
      c.weapon = undefined;
      while (fired() && world.tick < 400) world.step();
      assert.equal(world.groundFields.length, 1, unit);
      stepTimes(world, world.tps);
      assert.ok(t.corrosion && t.corrosion.level >= 1, unit);
      stepTimes(world, 3 * world.tps);
      assert.equal(world.groundFields.length, 0, 'verdampft');
    }
  });

  it('Säuregeschoss: Treffer auf dieselbe Stelle frischen die Lache auf statt sie zu stapeln; ohne Kniff keine', () => {
    const run = (...research: string[]): number => {
      const world = game(...research);
      own(world, 'myrcannon', 7.5, 7.5);
      tough(dummy(world, 'colossus', 12.5, 7.5));
      let most = 0;
      for (let k = 0; k < 15 * world.tps; k++) {
        world.step();
        most = Math.max(most, world.groundFields.length);
      }
      return most;
    };
    assert.deepEqual([run('myrcannon-acid'), run()], [1, 0]);
    assert.equal(run('myrcannon-acid', 'myrcannon-keystone'), 1, 'Luftpost: die Säure haftet an den Steinen');
  });

  it('Nahabwehr: Gegner näher als 3 Kacheln – Würfe und Steine doppelt so oft', () => {
    const shots = (gap: number, unit: UnitId, type: 'shot' | 'launch', ...research: string[]): number => {
      const world = game(...research);
      const c = own(world, 'myrcannon', 7.5, 7.5);
      tough(dummy(world, unit, 7.5 + gap, 7.5));
      let n = 0;
      for (let k = 0; k < 40 * world.tps; k++) {
        c.launcher!.load = 3;
        world.burrows.length = 0; // schlüpfende Drohnen schöben das Ziel weg
        world.events.length = 0;
        world.step();
        n += world.events.filter((e) => e.type === type && e.owner === 0 && (e.type !== 'shot' || e.shooter === c.id)).length;
      }
      return n;
    };
    for (const [unit, type] of [['colossus', 'shot'], ['sniper', 'launch']] as const) {
      const near = shots(2.5, unit, type, 'myrcannon-closeGuard');
      const plain = shots(2.5, unit, type);
      assert.ok(plain > 5 && Math.abs(near / plain - 2) < 0.15, `${type}: ${near} gegen ${plain}`);
      assert.equal(shots(5, unit, type, 'myrcannon-closeGuard'), shots(5, unit, type), 'weiter weg wie immer');
    }
  });
});

describe('Myr-Katapult', () => {
  it('Weitwurf: Verspotter fliegen 9,5 Kacheln weit und schlagen härter auf, Steine weiter nur 7,5', () => {
    const run = (trick: boolean, gap: number, load: number): { launched: boolean; stones: boolean; impact: number } => {
      const world = trick ? game('catapult-longThrow') : game();
      const c = own(world, 'catapult', 3.5, 7.5);
      c.launcher!.load = load;
      c.launcher!.nextRegen = 1e9;
      tough(dummy(world, 'sniper', 3.5 + gap, 7.5));
      own(world, 'hound', 3.5 + gap - 4, 7.5); // sieht das Ziel
      let impact = 0;
      let stones = false;
      for (let k = 0; k < 8 * world.tps; k++) {
        world.step();
        impact = Math.max(impact, world.flights[0]?.impact?.damage ?? 0);
        stones ||= world.projectiles.some((p) => p.src === 'catapult');
      }
      return { launched: c.launcher!.load < load, stones, impact };
    };
    assert.deepEqual(run(true, 9, 4), { launched: true, stones: false, impact: 37 });
    assert.deepEqual(run(false, 9, 4), { launched: false, stones: false, impact: 0 });
    assert.deepEqual(run(true, 9, 0), { launched: false, stones: false, impact: 0 }, 'ohne Verspotter keine weiten Steine');
    assert.deepEqual(run(true, 7, 0).stones, true);
    assert.equal(run(false, 7, 4).impact, 25);
  });

  it('Bollwerk: 3 s unverwundbar nach der Landung – mit Doppelwurf beide', () => {
    const run = (...research: string[]): Entity[] => {
      const world = game(...research);
      own(world, 'catapult', 6.5, 6.5);
      tough(dummy(world, 'gunner', 12.5, 6.5));
      tough(dummy(world, 'gunner', 12.5, 8.5));
      const landed = (): Entity[] => world.entities.filter((e) => e.defId === 'taunter');
      const n = research.includes('catapult-keystone') ? 2 : 1;
      while (landed().length < n && world.tick < 200) world.step();
      const before = landed().map((e) => e.hp);
      for (const e of landed()) applyHits(world, [{ target: e, wounds: 1, damage: 50, attacker: 1 }]);
      const held = landed().map((e, k) => e.hp === before[k]);
      stepTimes(world, 3 * world.tps);
      for (const e of landed()) applyHits(world, [{ target: e, wounds: 1, damage: 50, attacker: 1 }]);
      assert.ok(landed().every((e) => e.hp < 130 - 45), 'danach wieder verwundbar');
      assert.deepEqual(held, Array<boolean>(n).fill(research.includes('catapult-bulwark')));
      return landed();
    };
    run();
    run('catapult-bulwark');
    run('catapult-bulwark', 'catapult-keystone');
  });
});

describe('Battlesphäre', () => {
  it('Rollschild: in Fahrt prallt ein Drittel ab', () => {
    const lost = (trick: boolean, speed: number): number => {
      const world = trick ? game('sphere-rollShield') : game();
      const s = world.addUnit(0, UNITS.sphere, { x: 6.5, y: 7.5 }, 'mid');
      s.mover!.speed = speed;
      s.weapon = undefined;
      const b = world.addUnit(1, UNITS.battery, { x: 13.5, y: 7.5 }, 'mid');
      b.mover!.speed = 0;
      world.addUnit(1, UNITS.sniper, { x: 12.5, y: 7.5 }, 'mid').mover!.speed = 0;
      world.players[1].vision.visible.fill(1);
      let hp = s.hp;
      for (let k = 0; k < 400 && hp === s.maxHp; k++) {
        world.step();
        world.players[1].vision.visible.fill(1);
        hp = s.hp;
      }
      return s.maxHp - hp;
    };
    assert.ok(lost(false, 0) > 0);
    assert.ok(Math.abs(lost(true, 0.3) / lost(false, 0.3) - 2 / 3) < 0.01, `${lost(true, 0.3)} gegen ${lost(false, 0.3)}`);
    assert.equal(lost(true, 0), lost(false, 0), 'im Stand nicht');
  });

  const parts = (world: World, hp: number): { s: Entity; old: Entity; older: Entity; young: Entity } => {
    const s = own(world, 'sphere', 8.5, 7.5);
    s.hp = hp * s.maxHp;
    const squad = (y: number, age: number): Entity => {
      const d = own(world, 'drone', 9, y);
      d.lifespan!.age = age * world.tps;
      d.hp = Math.min(d.hp, lifeCap(world, d));
      return d;
    };
    return { s, old: squad(7, 50), older: squad(8, 70), young: squad(8.5, 10) };
  };

  it('Ersatzteile: unter 80 % Leben baut sie alle 5 s den ältesten Verband ein, nie frische', () => {
    const world = game('sphere-spareParts');
    const { s, old, older, young } = parts(world, 0.5);
    const hp = s.hp;
    const gain = older.hp;
    world.step();
    assert.deepEqual([older.alive, old.alive, young.alive], [false, true, true]);
    assert.ok(Math.abs(s.hp - hp - gain) < 1);
    assert.equal(world.players[0].stats.lost.drone, 0, 'kein Verlust');
    stepTimes(world, 4.5 * world.tps);
    assert.ok(old.alive);
    stepTimes(world, world.tps);
    assert.deepEqual([old.alive, young.alive], [false, true]);
  });

  it('Ersatzteile: über 80 % Leben, ohne Kniff und an einer Brechstange in Arbeit passiert nichts', () => {
    const left = (hp: number, fuse: boolean, ...research: string[]): boolean => {
      const world = game(...research);
      const { old, older } = parts(world, hp);
      if (fuse) old.fuse = older.fuse = 99;
      world.step();
      return old.alive && older.alive;
    };
    assert.ok(left(0.9, false, 'sphere-spareParts') && left(0.5, false) && left(0.5, true, 'sphere-spareParts'));
  });

  it('Ersatzteile verschieben die Teilung, verhindern sie aber nicht', () => {
    const world = game('sphere-spareParts', 'sphere-keystone');
    const { s } = parts(world, 0.55);
    world.step();
    assert.ok(s.alive && s.hp > 0.6 * s.maxHp);
    applyHits(world, [{ target: s, wounds: 1, damage: s.hp - 0.45 * s.maxHp, attacker: 1 }]);
    assert.ok(world.events.some((e) => e.type === 'split'));
  });
});

describe('Myriaden mit allen Kniffen und Schlusssteinen', () => {
  it('zwei gleiche Partien ergeben dieselbe Prüfsumme – mit beiden Auswahlen', () => {
    const picks: TrickId[][] = [
      ['rest', 'scent', 'dash', 'acid', 'longThrow', 'rollShield'],
      ['overclock', 'wideCircle', 'volley', 'closeGuard', 'bulwark', 'spareParts'],
      ['scavenge', 'scent', 'volley', 'acid', 'bulwark', 'spareParts'],
    ];
    const run = (tricks: TrickId[], stones: boolean): { hash: string; seen: Set<string> } => {
      const world = new World({ map: felsenpass, seed: 7, factions: ['myriaden', 'myriaden'] });
      for (const p of [0, 1] as const) {
        const pl = world.players[p];
        pl.stance.mid = 'push';
        for (const u of pl.faction.upgrades) if (u.trick ? tricks.includes(u.trick) : stones && u.keystone) pl.research.push(u.id);
        const line = (unit: UnitId, n: number, back: number): void => {
          const mid = world.map.waypoints.mid;
          for (let k = 0; k < n; k++) world.addUnit(p, UNITS[unit], { x: mid.x + (p === 0 ? -1 : 1) * (back + Math.floor(k / 3)), y: mid.y + 1 + (k % 3) }, 'mid');
        };
        line('drone', 6, 7); line('bomber', 3, 6); line('hound', 1, 8); line('myrcannon', 2, 9); line('catapult', 2, 4); line('sphere', 2, 3);
      }
      for (const e of world.entities) if (e.defId === 'drone') e.lifespan!.age = 50 * world.tps;
      const seen = new Set<string>();
      for (let k = 0; k < 40 * world.tps; k++) {
        world.step();
        for (const e of world.events) if (e.type === 'parts') seen.add(e.what);
        if (world.groundFields.length > 0) seen.add('acid');
        world.events.length = 0;
      }
      return { hash: hashWorld(world), seen };
    };
    const hashes = new Set<string>();
    for (const [k, tricks] of picks.entries()) {
      const a = run(tricks, k > 0);
      assert.equal(a.hash, run(tricks, k > 0).hash);
      hashes.add(a.hash);
      if (k === 2) assert.ok(a.seen.has('scavenge') && a.seen.has('acid'), [...a.seen].join());
    }
    assert.equal(hashes.size, 3);
  });
});
