import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BUILDINGS } from '../src/data/buildings';
import { FACTIONS } from '../src/data/factions';
import type { FactionId, TrickId } from '../src/data/factions';
import { keystoneId } from '../src/data/keystones';
import { felsenpass } from '../src/data/maps/felsenpass';
import { RULES } from '../src/data/rules';
import { UNITS } from '../src/data/units';
import type { UnitId } from '../src/data/units';
import { SimpleAi } from '../src/ai/simpleAi';
import type { Entity } from '../src/sim/entity';
import { hashWorld } from '../src/sim/hash';
import { giveHull, hullOf } from '../src/sim/systems/hull';
import { TRICK } from '../src/sim/systems/tricks';
import { surging } from '../src/sim/systems/trTechnoclan';
import { World } from '../src/sim/world';
import { openMap, smallBases, stepTimes } from './fixtures';

const TPS = RULES.ticksPerSecond;
/** Freie Zeile der Testkarte (untere Lane). */
const Y = 7.5;

const trickUpgrade = (id: TrickId): string => FACTIONS.technoclan.upgrades.find((u) => u.trick === id)!.id;

function setup(trick: TrickId | null, foe: FactionId = 'technoclan'): World {
  const world = new World({ map: openMap, seed: 1, rules: smallBases, factions: ['technoclan', foe] });
  if (trick) world.players[0].research.push(trickUpgrade(trick));
  return world;
}

/** Steht still. */
function unit(world: World, owner: 0 | 1, id: UnitId, x: number, y = Y): Entity {
  const u = world.addUnit(owner, UNITS[id], { x, y }, 'bottom');
  u.mover!.speed = 0;
  if (u.tech) u.tech.base.speed = 0;
  return u;
}

/** Steht still und schießt nicht. */
function dummy(world: World, owner: 0 | 1, id: UnitId, x: number, y = Y): Entity {
  const u = unit(world, owner, id, x, y);
  u.weapon = undefined;
  return u;
}

const run = (world: World, seconds: number): void => stepTimes(world, Math.round(seconds * TPS));
const tricks = (world: World, what: string): number => world.events.filter((e) => e.type === 'tcTrick' && e.what === what).length;
/** Dieselbe Szene mit und ohne Kniff. */
const both = <T>(trick: TrickId, scene: (world: World) => T, foe?: FactionId): [T, T] => [scene(setup(trick, foe)), scene(setup(null, foe))];

describe('Fangschuss', () => {
  const shoot = (world: World, id: UnitId, share: number): Entity => {
    unit(world, 0, 'sniper', 6.5);
    const t = dummy(world, 1, id, 9.5);
    t.hp = t.maxHp * share;
    run(world, 2);
    return t;
  };

  it('fällt einen Koloss unter 20 % mit dem nächsten Treffer, darüber und ohne Kniff nicht', () => {
    const [w, wo] = both('killShot', (world) => shoot(world, 'colossus', 0.19));
    assert.ok(!w.alive && wo.alive);
    assert.ok(shoot(setup('killShot'), 'colossus', 0.35).alive);
  });

  it('verschont Helden und Gebäude; ein Schild fängt ihn ab', () => {
    assert.ok(shoot(setup('killShot'), 'commander', 0.19).alive, 'Held');
    const world = setup('killShot');
    unit(world, 0, 'sniper', 11.5);
    const b = world.addBuilding(1, BUILDINGS.barracks, { x: 14, y: 7, w: 2, h: 2 });
    b.shieldUntil = 0;
    b.hp = b.maxHp * 0.15;
    run(world, 2);
    assert.ok(b.alive, 'Gebäude');
    const shielded = setup('killShot');
    unit(shielded, 0, 'sniper', 6.5);
    const t = dummy(shielded, 1, 'colossus', 9.5);
    t.hp = 30;
    giveHull(shielded, t, 'bulwark');
    run(shielded, 2);
    assert.equal(t.hp, 30);
  });

  it('gilt im Schienenschuss für jeden auf der Linie, am Energieschild prallt er ab', () => {
    const world = setup('killShot');
    world.players[0].research.push(keystoneId('sniper'));
    unit(world, 0, 'sniper', 6.5);
    dummy(world, 1, 'colossus', 9.5);
    const behind = dummy(world, 1, 'colossus', 12.5);
    behind.hp = behind.maxHp * 0.15;
    run(world, 2);
    assert.ok(!behind.alive, 'hinter dem Ziel');

    const mirror = setup('killShot');
    mirror.players[1].research.push(keystoneId('gunner'));
    const t = shoot(mirror, 'gunner', 0.1);
    assert.ok(t.alive && t.hp === t.maxHp * 0.1, 'abgeprallt');
  });
});

describe('Abpraller', () => {
  const scene = (world: World): { world: World; near: Entity; far: Entity } => {
    unit(world, 0, 'plasma', 6.5);
    dummy(world, 1, 'colossus', 8.5);
    const near = dummy(world, 1, 'colossus', 10.9);
    const far = dummy(world, 1, 'colossus', 8.5, Y - 4.5);
    run(world, 12);
    return { world, near, far };
  };

  it('ein Überschlag je Salve auf den Nächsten außerhalb der Fläche, sonst niemand', () => {
    const [w, wo] = both('arc', scene);
    assert.ok(w.near.hp < w.near.maxHp);
    assert.equal(wo.near.hp, wo.near.maxHp);
    assert.equal(w.far.hp, w.far.maxHp);
    const at = w.world.events.filter((e) => e.type === 'tcTrick').map((e) => e.tick);
    assert.ok(at.length > 2);
    for (let i = 1; i < at.length; i++) assert.equal(at[i]! - at[i - 1]!, UNITS.plasma.weapon!.cooldown * TPS, 'einer je Salve');
  });

  it('entzündet den Zweiten nicht (Schmelzbrand) und macht ein Drittel der Wirkung', () => {
    const world = setup('arc');
    world.players[0].research.push(keystoneId('plasma'));
    const { near } = scene(world);
    assert.equal(near.burn, undefined);
    const plain = setup('arc');
    const p = unit(plain, 0, 'plasma', 6.5);
    const main = dummy(plain, 1, 'colossus', 8.5);
    const second = dummy(plain, 1, 'colossus', 10.9);
    main.maxHp = main.hp = second.maxHp = second.hp = 1e6;
    run(plain, 60);
    p.weapon = undefined;
    const share = (1e6 - second.hp) / (1e6 - main.hp);
    assert.ok(Math.abs(share - TRICK.arc.share) < 0.03, `${share}`);
  });
});

describe('Qualm', () => {
  it('nur das Hauptziel trifft 2 s lang schlechter, stapelt nicht', () => {
    const scene = (world: World): { world: World; t: Entity; side: Entity; lost: number } => {
      const p = unit(world, 0, 'plasma', 7);
      const t = unit(world, 1, 'colossus', 9.5);
      const side = dummy(world, 1, 'colossus', 9.5, Y - 1);
      p.maxHp = p.hp = p.modelWounds = 1e6;
      t.maxHp = t.hp = 1e6;
      run(world, 40);
      return { world, t, side, lost: 1e6 - p.hp };
    };
    const [w, wo] = both('smoke', scene);
    assert.ok(Math.abs(w.lost / wo.lost - 0.75) < 0.04, `3+ wird 4+: ${w.lost / wo.lost}`);
    assert.equal(w.side.haze, undefined);
    assert.ok(w.t.haze! - w.world.tick <= TRICK.smoke.seconds * TPS);
  });
});

describe('Heilwelle', () => {
  it('24 Leben für alle im Umkreis von 4 Kacheln, höchstens alle 8 s, bleibt ohne Verletzte geladen', () => {
    const scene = (world: World): { world: World; near: Entity; rim: Entity; far: Entity; healer: Entity } => {
      const healer = dummy(world, 0, 'nanomedic', 11.5);
      healer.support!.heal = 0;
      const near = dummy(world, 0, 'colossus', 12.5);
      const rim = dummy(world, 0, 'colossus', 15.4);
      const far = dummy(world, 0, 'colossus', 16.5);
      run(world, 3);
      assert.equal(tricks(world, 'wave'), 0, 'niemand verletzt');
      for (const e of [near, rim, far]) e.hp = 100;
      run(world, 7.5);
      return { world, near, rim, far, healer };
    };
    const [w, wo] = both('healWave', scene);
    assert.equal(w.near.hp - wo.near.hp, TRICK.healWave.heal);
    assert.equal(w.rim.hp - wo.rim.hp, TRICK.healWave.heal);
    assert.equal(w.far.hp, wo.far.hp);
    run(w.world, 1);
    run(wo.world, 1);
    assert.equal(w.near.hp - wo.near.hp, 2 * TRICK.healWave.heal, 'zweite Welle nach 8 s');
  });
});

describe('Notschild', () => {
  it('der schwächste Kämpfende unter 30 % bekommt ihn, je Heiler einer alle 10 s', () => {
    const scene = (world: World): Entity[] => {
      dummy(world, 0, 'nanomedic', 11.5).support!.heal = 0;
      const a = dummy(world, 0, 'colossus', 12.5);
      const b = dummy(world, 0, 'gunner', 12.5, Y - 1);
      const calm = dummy(world, 0, 'colossus', 10.5);
      a.hp = a.maxHp * 0.25;
      b.hp = b.maxHp * 0.2;
      calm.hp = 20;
      a.combatTick = b.combatTick = world.tick;
      world.step();
      return [a, b, calm];
    };
    const [[a, b, calm], without] = both('rescueShield', scene);
    assert.equal(b!.hull?.left, TRICK.rescueShield.points);
    assert.ok(!a!.hull && !calm!.hull, 'der andere kämpft nicht oder ist weniger verletzt');
    assert.ok(without.every((e) => !e.hull));
  });

  it('hält 6 s und kommt nach 10 s wieder', () => {
    const world = setup('rescueShield');
    dummy(world, 0, 'nanomedic', 11.5).support!.heal = 0;
    const a = dummy(world, 0, 'colossus', 12.5);
    const on: boolean[] = [];
    for (let s = 0; s < 12; s++) {
      a.hp = 50;
      for (let i = 0; i < TPS; i++) {
        a.combatTick = world.tick;
        world.step();
      }
      on.push(!!hullOf(world, a));
    }
    assert.deepEqual(on.map(Number), [1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1]);
  });
});

describe('Hover Scout', () => {
  it('Letztes Signal: wo er fällt, ist 15 s offen, auch hinter Fels; ohne Kniff nicht', () => {
    const scene = (world: World): { world: World; spy: Entity } => {
      const s = dummy(world, 0, 'hoverscout', 14.5, 1.5);
      const spy = dummy(world, 1, 'sniper', 17.5, 1.5);
      spy.vision = 0;
      world.destroy(s, 1);
      run(world, 0.5);
      return { world, spy };
    };
    const [w, wo] = both('lastSignal', scene);
    assert.ok(w.world.isVisibleTo(0, w.spy) && !wo.world.isVisibleTo(0, wo.spy));
    run(w.world, 14);
    assert.ok(w.world.isVisibleTo(0, w.spy));
    run(w.world, 1);
    assert.ok(!w.world.isVisibleTo(0, w.spy));
    assert.equal(w.world.flares.length, 0);
  });

  it('am Energieschild abgeprallt: keine Markierung, kein Aufdecken', () => {
    const shot = (shield: boolean): Entity => {
      const world = setup('spotter');
      if (shield) world.players[1].research.push(keystoneId('gunner'));
      unit(world, 0, 'hoverscout', 6.5).elite = { print: null, since: 0 };
      const t = dummy(world, 1, 'gunner', 9);
      run(world, 1.5);
      return t;
    };
    assert.ok(shot(false).mark && shot(false).revealed);
    assert.ok(!shot(true).mark && !shot(true).revealed);
  });

  it('Elite-Scout deckt sein Ziel 5 s im Nebel auf, ein einfacher nicht', () => {
    const scene = (elite: boolean): { world: World; t: Entity } => {
      const world = setup(null);
      const s = unit(world, 0, 'hoverscout', 12.5, 1.5);
      if (elite) s.elite = { print: null, since: 0 };
      const t = dummy(world, 1, 'gunner', 15.5, 1.5);
      run(world, 1);
      world.destroy(s, null);
      run(world, 4);
      return { world, t };
    };
    const a = scene(true);
    assert.ok(a.world.isVisibleTo(0, a.t) && !a.world.players[0].vision.isVisible(15, 1));
    run(a.world, 1.2);
    assert.ok(!a.world.isVisibleTo(0, a.t));
    const b = scene(false);
    assert.ok(!b.world.isVisibleTo(0, b.t));
  });
});

describe('Batterie', () => {
  const salvo = (world: World, target: (w: World) => Entity): { world: World; t: Entity } => {
    const b = unit(world, 0, 'battery', 6.5);
    unit(world, 0, 'colossus', 9.5, Y - 1).weapon = undefined; // sieht das Ziel
    const t = target(world);
    while (!world.projectiles.length) world.step();
    run(world, 1);
    b.weapon!.targetId = 0;
    b.weapon!.ready = 1e9;
    return { world, t };
  };
  const tough = (w: World): Entity => {
    const t = dummy(w, 1, 'colossus', 12.5);
    t.maxHp = t.hp = 1e6;
    t.toughness = 1;
    t.save = 7;
    return t;
  };

  it('Zweiter Schlag: einer je Salve, ein Drittel auf alles, was noch dort steht', () => {
    const [w, wo] = both('secondStrike', (world) => {
      const s = salvo(world, tough);
      // Rest der Wunden vorladen, damit ein Drittel einer Salve als ganze Wunde zu sehen ist
      const b = world.entities.find((e) => e.defId === 'battery')!;
      b.weapon!.acc.set(s.t.id, 0.9);
      const hp = s.t.hp;
      run(world, 1.5);
      return { ...s, dealt: hp - s.t.hp };
    });
    assert.ok(w.dealt > 0);
    assert.equal(wo.dealt, 0);
    assert.equal(tricks(w.world, 'echo'), 1);
  });

  it('Zweiter Schlag: wer weiterläuft, entgeht ihm; Gebäude trifft er', () => {
    const run2 = (move: boolean): number => {
      const { world, t } = salvo(setup('secondStrike'), tough);
      world.entities.find((e) => e.defId === 'battery')!.weapon!.acc.set(t.id, 0.9);
      if (move) t.pos.y -= 2;
      const hp = t.hp;
      run(world, 1.5);
      return hp - t.hp;
    };
    assert.ok(run2(false) > 0);
    assert.equal(run2(true), 0);
    const house = (trick: TrickId | null): number => {
      const world = setup(trick);
      unit(world, 0, 'battery', 8.5);
      unit(world, 0, 'colossus', 12.5, Y).weapon = undefined;
      const b = world.addBuilding(1, BUILDINGS.barracks, { x: 14, y: 7, w: 2, h: 2 });
      b.shieldUntil = 0;
      const hp = (b.maxHp = b.hp = 1e6);
      run(world, 31);
      return hp - b.hp;
    };
    const ratio = house('secondStrike') / house(null);
    assert.ok(ratio > 1.25 && ratio < 1.4, `${ratio}`);
  });

  it('Leuchtmunition: der Einschlag deckt 3 Kacheln für 4 s auf, je Stelle ein Licht', () => {
    const scene = (world: World): { world: World; hidden: Entity } => {
      const hidden = dummy(world, 1, 'sniper', 14.5);
      const { world: w } = salvo(world, tough);
      for (const e of w.entities) if (e.owner === 0 && e.kind === 'unit') w.destroy(e, null);
      run(w, 0.5);
      return { world: w, hidden };
    };
    const [w, wo] = both('flare', scene);
    assert.ok(w.world.isVisibleTo(0, w.hidden) && !wo.world.isVisibleTo(0, wo.hidden));
    assert.equal(w.world.flares.length, 1);
    assert.equal(tricks(w.world, 'flare'), 1);
    run(w.world, 4);
    assert.ok(!w.world.isVisibleTo(0, w.hidden));
  });
});

describe('Nachsetzen', () => {
  it('fällt sein Ziel, ist er 3 s lang ein Drittel schneller; fällt ein anderer, nicht', () => {
    const scene = (world: World): { world: World; g: Entity; walked: number } => {
      const g = world.addUnit(0, UNITS.gunner, { x: 6.5, y: Y }, 'bottom');
      world.players[0].stance.bottom = 'push';
      const other = dummy(world, 1, 'drone', 6.5, 0.5);
      const t = dummy(world, 1, 'drone', 8.5);
      t.hp = 1;
      world.step();
      assert.equal(g.weapon!.targetId, t.id);
      world.destroy(other, 0);
      assert.ok(!surging(world, g), 'fremdes Ziel');
      world.destroy(t, 0);
      let walked = 0;
      for (let i = 0; i < 2.9 * TPS; i++) {
        world.step();
        walked += Math.hypot(g.pos.x - g.prev.x, g.pos.y - g.prev.y);
      }
      return { world, g, walked };
    };
    const [w, wo] = both('followUp', scene, 'myriaden');
    assert.ok(Math.abs(w.walked / wo.walked - TRICK.followUp.speed) < 0.03, `${w.walked / wo.walked}`);
    assert.ok(surging(w.world, w.g));
    run(w.world, 0.2);
    assert.ok(!surging(w.world, w.g));
  });
});

describe('Koloss', () => {
  it('Volle Ladung: nach 3 s ohne Schuss doppelt, die nächste Salve normal', () => {
    const budgets = (trick: TrickId | null): number[] => {
      const world = setup(trick);
      unit(world, 0, 'colossus', 8.5);
      const t = dummy(world, 1, 'colossus', 10.5);
      t.maxHp = t.hp = 1e6;
      const k = world.entities.find((e) => e.owner === 0 && e.defId === 'colossus')!;
      k.weapon!.ready = 3.2 * TPS;
      const shots: number[] = [];
      for (let i = 0; i < 9 * TPS; i++) {
        world.step();
        for (const e of world.events) if (e.type === 'shot' && e.tick === world.tick - 1 && e.shooter === k.id) shots.push(e.budget!);
      }
      return shots;
    };
    const w = budgets('fullCharge');
    const wo = budgets(null);
    assert.deepEqual(w.map((b, i) => Math.round((b / wo[i]!) * 100) / 100), [2, 1, 1]);
  });

  it('Stampfer: 18 Schaden an allen im Umkreis von 1,8, alle 6 s, ohne Rückstoß', () => {
    const scene = (world: World): Entity[] => {
      dummy(world, 0, 'colossus', 8.5);
      const a = dummy(world, 1, 'sphere', 10.2);
      const b = dummy(world, 1, 'gunner', 8.5, Y - 1.5);
      const far = dummy(world, 1, 'gunner', 10.5, Y - 1);
      const at = { x: b.pos.x, y: b.pos.y };
      world.step();
      assert.ok(Math.hypot(b.pos.x - at.x, b.pos.y - at.y) < 0.1, 'kein Rückstoß');
      run(world, 5.9);
      return [a, b, far];
    };
    const lost = (es: Entity[]): number[] => es.map((e) => e.maxHp - e.hp);
    const [w, wo] = both('stomp', scene, 'myriaden');
    assert.deepEqual(lost(w), [TRICK.stomp.damage, TRICK.stomp.damage, 0]);
    assert.deepEqual(lost(wo), [0, 0, 0]);
  });
});

describe('Kniffe des Technoclans zusammen', () => {
  const SETS: TrickId[][] = [
    ['killShot', 'arc', 'healWave', 'lastSignal', 'secondStrike', 'followUp', 'fullCharge'],
    ['calmHand', 'smoke', 'rescueShield', 'spotter', 'flare', 'warmup', 'stomp'],
  ];

  it('zwei gleiche Gefechte ergeben dieselbe Prüfsumme, jeder Kniff löst aus', () => {
    const fight = (): { hash: string; seen: Set<string> } => {
      const world = new World({ map: felsenpass, seed: 7, factions: ['technoclan', 'technoclan'] });
      const wp = world.map.waypoints.mid;
      for (const p of [0, 1] as const) {
        world.players[p].research.push(...SETS[p]!.map(trickUpgrade));
        world.players[p].stance.mid = 'push';
        (['colossus', 'colossus', 'gunner', 'gunner', 'plasma', 'plasma', 'sniper', 'sniper', 'hoverscout', 'battery', 'battery', 'nanomedic'] as UnitId[])
          .forEach((id, i) => world.addUnit(p, UNITS[id], { x: wp.x + (p === 0 ? -1 : 1) * (6 + Math.floor(i / 4)), y: wp.y + (i % 4) - 1.5 }, 'mid'));
      }
      const seen = new Set<string>();
      let seq = 0;
      for (let i = 0; i < 60 * TPS; i++) {
        world.step();
        for (const e of world.events) {
          if (e.seq <= seq) continue;
          seq = e.seq;
          if (e.type === 'tcTrick') seen.add(e.what);
          if (e.type === 'hull') seen.add(e.kind);
        }
        for (const e of world.entities) {
          if (e.haze) seen.add('haze');
          if (e.mark) seen.add('mark');
          if (surging(world, e)) seen.add('surge');
        }
      }
      return { hash: hashWorld(world), seen };
    };
    const a = fight();
    assert.equal(a.hash, fight().hash);
    assert.deepEqual([...a.seen].sort(), ['arc', 'charged', 'echo', 'flare', 'haze', 'kill', 'mark', 'rescue', 'signal', 'stomp', 'surge', 'wave']);
  });

  it('zwei gleiche KI-Partien mit allen Kniffen ergeben dieselbe Prüfsumme', () => {
    const play = (): string => {
      const world = new World({ map: felsenpass, seed: 11, factions: ['technoclan', 'technoclan'] });
      for (const p of [0, 1] as const) world.players[p].research.push(...SETS[p]!.map(trickUpgrade));
      const ais = [new SimpleAi(0, 3, 'normal'), new SimpleAi(1, 4, 'normal')];
      for (let i = 0; i < 240 * TPS && !world.result; i++) world.step(ais.flatMap((ai, p) => ai.think(world).map((cmd) => ({ player: p as 0 | 1, cmd }))));
      return hashWorld(world);
    };
    assert.equal(play(), play());
  });
});
