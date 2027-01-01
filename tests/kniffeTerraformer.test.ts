import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { felsenpass } from '../src/data/maps/felsenpass';
import { FACTIONS } from '../src/data/factions';
import { UNITS } from '../src/data/units';
import type { UnitId } from '../src/data/units';
import type { Entity } from '../src/sim/entity';
import { hashWorld } from '../src/sim/hash';
import { applyHits, damagePerWound } from '../src/sim/systems/combat';
import { defenseOf } from '../src/sim/systems/hitmath';
import { hullOf } from '../src/sim/systems/hull';
import { slowDown } from '../src/sim/systems/terraform';
import { TRICK, trickDamageTaken } from '../src/sim/systems/tricks';
import { inPack } from '../src/sim/systems/trTerraformer';
import { World } from '../src/sim/world';
import { cmd, noIncome, openMap, smallBases, stepTimes } from './fixtures';

const ALL = FACTIONS.terraformer.upgrades.filter((u) => u.trick).map((u) => u.id);

/** Spieler 0 Terra-Former mit diesen Kniffen gegen Technoclan (mit diesen Steinen), ohne Einkommen. */
function arena(tricks: readonly string[], foeStones: readonly string[] = []): World {
  const world = new World({ map: openMap, seed: 1, rules: { ...smallBases, ...noIncome }, factions: ['terraformer', 'technoclan'] });
  world.players[0].research.push(...tricks);
  for (const s of foeStones) world.players[1].research.push(`${s}-keystone`);
  return world;
}

/** Verband, der steht; `armed` false = schießt nicht. */
function put(world: World, owner: 0 | 1, id: UnitId, x: number, y: number, armed = true): Entity {
  const e = world.addUnit(owner, UNITS[id], { x, y }, 'bottom');
  e.mover!.speed = 0;
  if (!armed) e.weapon = undefined;
  return e;
}

const aim = (e: Entity, t: Entity): void => void (e.weapon!.targetId = t.id);
const hit = (world: World, t: Entity, damage: number): void => applyHits(world, [{ target: t, wounds: 1, damage, attacker: t.owner === 0 ? 1 : 0, whole: true }]);
const happened = (world: World, what: string): number => world.events.filter((e) => e.type === 'terraTrick' && e.what === what).length;

describe('Kniffe der Terra-Former: Angriff', () => {
  it('Wurfklinge: halbe Wirkung auch am Gegner dahinter, nie durch den Energieschild', () => {
    const lost = (tricks: string[], front: UnitId = 'colossus', stones: string[] = []): number[] => {
      const world = arena(tricks, stones);
      const w = put(world, 0, 'wardMeadow', 9.5, 7.5);
      const foes = [put(world, 1, front, 11.5, 7.5, false), put(world, 1, 'colossus', 13, 7.5, false), put(world, 1, 'colossus', 16, 7.5, false)];
      for (let i = 0; i < 12 * world.tps; i++) {
        aim(w, foes[0]!);
        world.step();
      }
      return foes.map((f) => f.maxHp - f.hp);
    };
    const on = lost(['wardMeadow-throwBlade']);
    assert.ok(on[0]! > 0);
    assert.ok(Math.abs(on[1]! - on[0]! / 2) <= 6, `dahinter halb (${on})`); // höchstens eine Wunde Unterschied
    assert.equal(on[2], 0, 'weiter als 2 Kacheln dahinter nicht');
    assert.equal(lost([])[1], 0, 'ohne Kniff nur das Ziel');
    assert.deepEqual(lost(['wardMeadow-throwBlade'], 'gunner', ['gunner']).slice(0, 2), [0, 0], 'abgeprallt fliegt sie nicht weiter');
  });

  it('Meute: ab drei Halmläufern am selben Ziel 25 % schneller, Heimkehrer zählen nicht', () => {
    const salvos = (tricks: string[], n: number, home = false): number => {
      const world = arena(tricks);
      const foe = put(world, 1, 'colossus', 11.5, 7.5, false);
      const pack = Array.from({ length: n }, (_, k) => put(world, 0, 'wardMeadow', 9.5, 6.5 + k * 0.7));
      if (home) pack[2]!.ks = { retreat: 'heal' };
      for (let i = 0; i < 60 * world.tps; i++) {
        foe.hp = foe.maxHp;
        for (const e of pack) aim(e, foe);
        if (home) assert.equal(inPack(world, pack[0]!), false);
        world.step();
      }
      return world.players[0].stats.fire.wardMeadow!.salvos / n;
    };
    const base = salvos([], 3);
    const on = salvos(['wardMeadow-pack'], 3);
    assert.ok(on / base > 1.2 && on / base < 1.3, `${on} statt ${base}`);
    assert.equal(salvos(['wardMeadow-pack'], 2), salvos([], 2), 'zwei sind keine Meute');
    salvos(['wardMeadow-pack'], 3, true);
  });

  it('Hinterhalt: nach 5 s ohne Schuss trifft die erste Salve dreifach, nur die erste', () => {
    const budgets = (id: UnitId, tricks: string[]): number[] => {
      const world = arena(tricks);
      const w = put(world, 0, id, 9.5, 7.5);
      const foe = put(world, 1, 'colossus', 11.5, 7.5, false);
      const out: number[] = [];
      const shoot = (ticks: number): void => {
        for (let i = 0; i < ticks; i++) {
          aim(w, foe);
          const seq = world.events.at(-1)?.seq ?? 0;
          world.step();
          const salvo = world.events.filter((e) => e.seq > seq && e.type === 'shot' && e.owner === 0);
          if (salvo.length) out.push(salvo.reduce((a, e) => a + (e.type === 'shot' ? e.budget! : 0), 0));
        }
      };
      shoot(3 * world.tps);
      const n = out.length;
      foe.pos.x = foe.prev.x = 18.5; // außer Reichweite
      stepTimes(world, TRICK.ambush.idle * world.tps);
      foe.pos.x = foe.prev.x = 11.5;
      shoot(2);
      return [out[0]! / out[1]!, out[n]! / out[1]!];
    };
    for (const k of budgets('wardForest', ['wardForest-ambush'])) assert.ok(Math.abs(k - 3) < 1e-9, `×${k}`);
    for (const k of budgets('wardForest', [])) assert.ok(Math.abs(k - 1) < 1e-9);
    for (const k of budgets('specialForest', ['wardForest-ambush'])) assert.ok(Math.abs(k - 1) < 1e-9, 'Hainhüter nie');
  });

  it('Großer Klumpen: jeder dritte Wurf trifft und verschlammt im Umkreis 2', () => {
    const run = (tricks: string[]): { near: number; far: number; mud: boolean; clumps: number; throws: number } => {
      const world = arena(tricks);
      const w = put(world, 0, 'wardMud', 9.5, 7.5);
      const foe = put(world, 1, 'colossus', 12.5, 7.5, false);
      const near = put(world, 1, 'colossus', 12.5, 5.3, false); // 2,2 minus eigener Radius: nur im großen Umkreis
      const far = put(world, 1, 'colossus', 12.5, 4.2, false);
      let mud = false;
      let clumps = 0;
      for (let i = 0; i < 12 * world.tps; i++) {
        aim(w, foe);
        const seq = world.events.at(-1)?.seq ?? 0;
        world.step();
        mud ||= !!near.mud;
        clumps += world.events.filter((e) => e.seq > seq && e.type === 'terraTrick' && e.what === 'clump').length;
      }
      return { near: near.maxHp - near.hp, far: far.maxHp - far.hp, mud, clumps, throws: world.players[0].stats.fire.wardMud!.salvos };
    };
    const on = run(['wardMud-bigClump']);
    assert.ok(on.near > 0 && on.mud, 'trifft und verschlammt ringsum');
    assert.equal(on.far, 0);
    assert.equal(on.clumps, Math.floor(on.throws / 3));
    const off = run([]);
    assert.deepEqual([off.near, off.mud, off.clumps], [0, false, 0]);
  });

  it('Eissplitter: gebremster Gegner fällt, Nachbarn verlieren 12 – ohne Kettenreaktion', () => {
    const world = arena(['wardSnow-iceShards']);
    const until = world.tick + 1000;
    const fallen = put(world, 1, 'sniper', 14.5, 7.5, false);
    const near = put(world, 1, 'colossus', 15.5, 7.5, false);
    const weak = put(world, 1, 'sniper', 14.5, 6.5, false);
    const far = put(world, 1, 'colossus', 14.5, 4.9, false); // nur in Reichweite von weak
    const mine = put(world, 0, 'wardSnow', 13.5, 7.5, false);
    for (const e of [fallen, weak]) e.chill = { until, owner: 0 };
    weak.hp = 5;
    hit(world, fallen, 1e4);
    assert.ok(!weak.alive, 'an den Splittern gefallen');
    assert.equal(near.maxHp - near.hp, TRICK.iceShards.damage);
    assert.equal(far.hp, far.maxHp, 'keine Kettenreaktion');
    assert.equal(mine.hp, mine.maxHp, 'eigene nie');
    assert.equal(happened(world, 'shards'), 1);

    const other = put(world, 1, 'sniper', 15.5, 6.5, false);
    slowDown(world, other, until, 0.7);
    const hp = near.hp;
    hit(world, other, 1e4);
    assert.equal(near.hp, hp, 'andere Bremsen zählen nicht');
  });

  it('Eissplitter: nur Treffer des Frostwächters zählen, am Energieschild abgeprallte nicht', () => {
    const chilled = (id: UnitId, tricks: string[], foe: UnitId = 'colossus', stones: string[] = []): boolean => {
      const world = arena(tricks, stones);
      const w = put(world, 0, id, 9.5, 7.5);
      const t = put(world, 1, foe, 11.5, 7.5, false);
      for (let i = 0; i < 3 * world.tps; i++) {
        aim(w, t);
        world.step();
      }
      return !!t.chill;
    };
    assert.ok(chilled('wardSnow', ['wardSnow-iceShards']));
    assert.ok(!chilled('wardSnow', []));
    assert.ok(!chilled('specialSnow', ['wardSnow-iceShards']));
    assert.ok(!chilled('wardSnow', ['wardSnow-iceShards'], 'gunner', ['gunner']));
  });
});

describe('Kniffe der Terra-Former: Schutz', () => {
  it('Harzborke: ein Drittel weniger von Schützen, die mehr als 4 Kacheln entfernt sind', () => {
    const world = arena(['wardForest-resinBark']);
    const w = put(world, 0, 'wardForest', 9.5, 7.5, false);
    const big = put(world, 0, 'specialForest', 9.5, 6.5, false);
    const far = put(world, 1, 'battery', 14.5, 7.5);
    const near = put(world, 1, 'sniper', 13, 7.5);
    assert.equal(trickDamageTaken(world, w, far), 0.67);
    assert.equal(trickDamageTaken(world, w, near), 1, 'nah voll');
    assert.equal(trickDamageTaken(world, big, far), 1, 'Hainhüter nie');
    assert.ok(Math.abs(damagePerWound(world, far, w) / UNITS.battery.weapon!.damage - 0.67) < 1e-9);
    world.players[0].research.length = 0;
    assert.equal(trickDamageTaken(world, w, far), 1);
  });

  it('Schlammkruste: trocknet nach 6 s ohne Treffer, fängt 20 Leben ab und wächst nach', () => {
    const world = arena(['wardMud-mudCrust']);
    const w = put(world, 0, 'wardMud', 9.5, 7.5);
    const sling = put(world, 0, 'specialMud', 8.5, 7.5, false);
    const foe = put(world, 1, 'colossus', 12.5, 7.5, false);
    const wait = (s: number): void => {
      for (let i = 0; i < s * world.tps; i++) {
        aim(w, foe); // er selbst darf schießen
        world.step();
      }
    };
    wait(5.5);
    assert.ok(!hullOf(world, w));
    wait(1);
    assert.equal(hullOf(world, w)?.left, TRICK.mudCrust.points);
    hit(world, w, 15);
    assert.equal(w.hp, w.maxHp);
    wait(3);
    assert.equal(hullOf(world, w)?.left, 5, 'angeschlagen');
    hit(world, w, 15);
    assert.equal(w.hp, w.maxHp - 10, 'der Rest kommt durch');
    wait(5.5);
    assert.ok(!hullOf(world, w));
    wait(1);
    assert.equal(hullOf(world, w)?.left, TRICK.mudCrust.points);
    assert.ok(!sling.hull, 'Schlammschleuder nie');

    const plain = arena([]);
    const bare = put(plain, 0, 'wardMud', 9.5, 7.5, false);
    stepTimes(plain, 8 * plain.tps);
    assert.ok(!bare.hull);
  });

  it('Weiter Schirm: deckt auch in 4 Kacheln, gleich stark', () => {
    const taken = (tricks: string[], gap: number): number => {
      const world = arena(tricks);
      put(world, 0, 'wardSnow', 5.5, 7.5, false);
      const friend = put(world, 0, 'wardForest', 5.5 + gap, 7.5, false);
      const foe = put(world, 1, 'colossus', 17.5, 7.5);
      world.step();
      return damagePerWound(world, foe, friend) / UNITS.colossus.weapon!.damage;
    };
    assert.equal(taken([], 3.5), 1);
    assert.ok(Math.abs(taken(['wardSnow-wideScreen'], 3.5) - 0.85) < 1e-9);
    assert.ok(Math.abs(taken(['wardSnow-wideScreen'], 2) - 0.85) < 1e-9, 'nah nicht stärker');
    assert.equal(taken(['wardSnow-wideScreen'], 4.5), 1);
  });

  it('Granitkern: nach 5 s Stillstand 20 % weniger Schaden statt Rüstung', () => {
    const world = arena(['wardRubble-graniteCore']);
    const w = put(world, 0, 'wardRubble', 9.5, 7.5, false);
    const big = put(world, 0, 'specialRubble', 9.5, 6, false);
    const foe = put(world, 1, 'colossus', 17.5, 7.5, false);
    const save = defenseOf(world, w).save;
    stepTimes(world, 4.5 * world.tps);
    assert.equal(trickDamageTaken(world, w, foe), 1);
    stepTimes(world, world.tps);
    assert.equal(trickDamageTaken(world, w, foe), 0.8);
    assert.equal(defenseOf(world, w).save, save);
    assert.equal(trickDamageTaken(world, big, foe), 1, 'Frontbrecher nie');
    w.pos.x += 0.1;
    world.step();
    assert.equal(trickDamageTaken(world, w, foe), 1, 'wer läuft, verliert ihn');
  });

  it('Fels in der Brandung: 15 % weniger für alle bis 2 Kacheln dahinter, stapelt nicht, Frostschirm kommt dazu', () => {
    const world = arena(['wardRubble-rockShelter']);
    const rock = put(world, 0, 'wardRubble', 9.5, 7.5, false);
    const behind = put(world, 0, 'wardForest', 8, 7.5, false);
    const front = put(world, 0, 'wardForest', 10.5, 7.5, false);
    const late = put(world, 0, 'wardForest', 7.2, 7.5, false);
    const foe = put(world, 1, 'colossus', 17.5, 7.5);
    assert.deepEqual([behind, front, late, rock].map((e) => trickDamageTaken(world, e, foe)), [0.85, 1, 1, 1]);
    put(world, 0, 'wardRubble', 9.5, 6.8, false);
    assert.equal(trickDamageTaken(world, behind, foe), 0.85, 'zwei Felsen wirken wie einer');
    put(world, 0, 'wardSnow', 7.5, 6.5, false);
    world.step();
    assert.ok(Math.abs(damagePerWound(world, foe, behind) / UNITS.colossus.weapon!.damage - 0.85 * 0.85) < 1e-9);
    rock.alive = false;
    world.players[0].research.length = 0;
    assert.equal(trickDamageTaken(world, behind, foe), 1);

    // rechte Seite: hinter ihm heißt rechts von ihm
    const mirror = new World({ map: openMap, seed: 1, rules: { ...smallBases, ...noIncome }, factions: ['technoclan', 'terraformer'] });
    mirror.players[1].research.push('wardRubble-rockShelter');
    put(mirror, 1, 'wardRubble', 10.5, 7.5, false);
    assert.equal(trickDamageTaken(mirror, put(mirror, 1, 'wardForest', 12, 7.5, false)), 0.85);
    assert.equal(trickDamageTaken(mirror, put(mirror, 1, 'wardForest', 9, 7.5, false)), 1);
  });
});

describe('Kniffe der Terra-Former: alle zusammen', () => {
  it('Zwei gleiche Partien mit allen Kniffen und Steinen ergeben denselben Fingerabdruck', () => {
    const play = (): string => {
      const world = new World({ map: felsenpass, seed: 7, factions: ['terraformer', 'technoclan'] });
      const y = felsenpass.waypointsY;
      world.players[0].research.push(...ALL);
      for (const l of ['wardForest', 'wardMeadow', 'wardRubble', 'wardMud', 'wardSnow']) world.players[0].research.push(`${l}-keystone`);
      const mine: UnitId[] = ['wardRubble', 'wardMeadow', 'wardMeadow', 'wardMeadow', 'wardSnow', 'wardSnow', 'wardSnow', 'wardForest', 'wardMud', 'wardRubble'];
      const foes: UnitId[] = ['gunner', 'plasma', 'hoverscout', 'sniper', 'colossus', 'plasma', 'sniper', 'battery'];
      const c = felsenpass.halfRows![0]!.length;
      for (const r of ['top', 'mid', 'bottom'] as const) {
        mine.forEach((id, k) => world.addUnit(0, UNITS[id], { x: c - 4.5 - (k >> 2), y: y[r] + (k % 4) * 0.7 - 1 }, r));
        foes.forEach((id, k) => world.addUnit(1, UNITS[id], { x: c + 4.5 + (k >> 2), y: y[r] + (k % 4) * 0.7 - 1 }, r));
      }
      for (const route of ['top', 'mid', 'bottom'] as const) world.step([cmd(0, { type: 'setStance', route, stance: 'push' }), cmd(1, { type: 'setStance', route, stance: 'push' })]);
      const seen = new Set<string>();
      for (let i = 0; i < 60 * world.tps; i++) {
        world.step();
        for (const e of world.events) if (e.type === 'terraTrick') seen.add(e.what);
        if (world.entities.some((e) => e.hull?.kind === 'crust')) seen.add('crust');
      }
      assert.deepEqual([...seen].sort(), ['ambush', 'blade', 'clump', 'crust', 'shards'], 'alle haben gewirkt');
      return hashWorld(world);
    };
    assert.equal(play(), play());
  });
});
