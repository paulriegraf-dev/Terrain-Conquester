import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { BOARD_TUNING, newBoardMemory, powerOf, updateBoard } from '../src/ai/blackboard';
import { AI_LEVELS, AI_TUNING, SimpleAi } from '../src/ai/simpleAi';
import { getMap } from '../src/data/maps';
import { UNITS } from '../src/data/units';
import { rectCenter } from '../src/sim/math';
import { Rng } from '../src/sim/rng';
import { ROUTES } from '../src/sim/types';
import { World } from '../src/sim/world';
import { noIncome, openMap } from './fixtures';

const exact = { exactScout: false };

describe('Blackboard: Lane-Druck', () => {
  it('leere Karte: Druck 0 auf allen Lanes, kein Blick → nach blindAfter Richtung blindPressure', () => {
    const world = new World({ map: openMap, seed: 1, rules: noIncome });
    const mem = newBoardMemory();
    const rng = new Rng(5);
    let bb = updateBoard(world, 0, mem, rng, exact);
    for (const r of ROUTES) assert.equal(bb.lanes[r].pressure, 0, r);
    for (let i = 0; i < (BOARD_TUNING.blindAfter + 70) * world.tps; i++) world.step();
    bb = updateBoard(world, 0, mem, rng, exact);
    for (const r of ROUTES) assert.ok(Math.abs(bb.lanes[r].pressure - BOARD_TUNING.blindPressure) < 1e-9, `${r}: ${bb.lanes[r].pressure}`);
  });

  it('eigene Truppen auf einer Lane → positiver Druck, liegt in (−1, 1); gegnerische im Nebel zählen nicht', () => {
    const world = new World({ map: openMap, seed: 1, rules: noIncome });
    const hq0 = rectCenter(world.map.hq[0]);
    const hq1 = rectCenter(world.map.hq[1]);
    const y = world.map.waypoints.mid.y;
    for (let i = 0; i < 4; i++) world.addUnit(0, UNITS.gunner, { x: hq0.x + 3, y }, 'mid');
    // Gegner tief in seiner eigenen Hälfte, außerhalb jeder eigenen Sicht
    world.addUnit(1, UNITS.gunner, { x: hq1.x - 1, y: 0.5 }, 'top');
    world.step();
    const bb = updateBoard(world, 0, newBoardMemory(), new Rng(5), exact);
    assert.ok(bb.lanes.mid.pressure > 0.3 && bb.lanes.mid.pressure < 1, `mid ${bb.lanes.mid.pressure}`);
    assert.equal(bb.lanes.top.seenEnemyPower, 0, 'Gegner im Nebel bleibt unsichtbar');
  });

  it('gesehene Übermacht → negativer Druck, Panzerklasse wird gezählt', () => {
    const world = new World({ map: openMap, seed: 1, rules: noIncome });
    const hq0 = rectCenter(world.map.hq[0]);
    const y = world.map.waypoints.mid.y;
    world.addUnit(0, UNITS.gunner, { x: hq0.x + 2, y }, 'mid');
    for (let i = 0; i < 6; i++) world.addUnit(1, UNITS.gunner, { x: hq0.x + 4, y }, 'mid');
    world.step();
    const bb = updateBoard(world, 0, newBoardMemory(), new Rng(5), exact);
    assert.ok(bb.lanes.mid.pressure < -0.3, `mid ${bb.lanes.mid.pressure}`);
    assert.ok(bb.lanes.mid.enemyInOwnThird > 0, 'Gegner im eigenen Drittel');
    const armor = UNITS.gunner.armor as 'infantry' | 'light' | 'heavy';
    assert.ok(bb.lanes.mid.armor[armor] > 0);
  });

  it('Kampfkraft sinkt mit dem Leben (weniger Modelle, weniger Schaden)', () => {
    const world = new World({ map: openMap, seed: 1 });
    const a = world.addUnit(0, UNITS.gunner, { x: 3, y: 4 }, 'mid');
    const full = powerOf(a);
    a.hp /= 4;
    // Viertel Leben = auch nur noch ein Viertel der Modelle → Schaden ebenfalls geviertelt → √(¼·¼) = ¼ der Kraft.
    const quarter = powerOf(a);
    assert.ok(full > 0 && quarter > 0 && quarter <= full / 2, `${quarter} vs ${full}`);
  });
});

describe('Blackboard: Spiegelbild', () => {
  it('dieselbe KI auf beiden Seiten: Lane-Druck seitengleich (oben ↔ oben)', () => {
    const world = new World({ map: getMap('felsenpass'), seed: 3, factions: ['technoclan', 'technoclan'] });
    const ais = [new SimpleAi(0, 4242, 'normal', 'balanced'), new SimpleAi(1, 4242, 'normal', 'balanced')];
    world.prepare(ais.flatMap((ai) => ai.prepare(world).map((cmd) => ({ player: ai.player, cmd }))));
    for (let t = 0; t < 80 * world.tps; t++) world.step(ais.flatMap((ai) => ai.think(world).map((cmd) => ({ player: ai.player, cmd }))));
    const a = ais[0]!.board!, b = ais[1]!.board!;
    for (const r of ROUTES) assert.ok(Math.abs(a.lanes[r].pressure - b.lanes[r].pressure) < 1e-6, `${r}: ${a.lanes[r].pressure} vs ${b.lanes[r].pressure}`);
  });
});

describe('Architektur-Wächter KI', () => {
  it('src/ai nutzt keinen Math.random und keine Uhrzeit (Lockstep, Replays)', () => {
    const dir = join(import.meta.dirname, '..', 'src', 'ai');
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.ts'))) {
      const src = readFileSync(join(dir, f), 'utf8');
      assert.ok(!/Math\.random/.test(src), `${f}: Math.random`);
      assert.ok(!/Date\.now|new Date\(|performance\.now/.test(src), `${f}: Uhrzeit`);
    }
  });
});

describe('Schwierigkeit (Patch 4)', () => {
  it('drei Stufen; Paulslike verschätzt sich am wenigsten und wählt nie die zweitbeste Option', () => {
    assert.deepEqual([...AI_LEVELS], ['easy', 'normal', 'paulslike']);
    const L = AI_TUNING.levels;
    assert.ok(L.paulslike.scoutError < L.normal.scoutError && L.normal.scoutError < L.easy.scoutError);
    assert.equal(L.paulslike.secondBest, 0);
    assert.ok(L.easy.thinkTicks > L.normal.thinkTicks);
  });

  it('Paulslike spielt deterministisch (zwei gleiche Partien, gleicher Ausgang nach 2 min)', () => {
    const run = (): string => {
      const world = new World({ map: getMap('felsenpass'), seed: 11, factions: ['myriaden', 'technoclan'] });
      const ais = [new SimpleAi(0, 77, 'paulslike'), new SimpleAi(1, 78, 'normal')];
      world.prepare(ais.flatMap((ai) => ai.prepare(world).map((cmd) => ({ player: ai.player, cmd }))));
      for (let t = 0; t < 120 * world.tps; t++) world.step(ais.flatMap((ai) => ai.think(world).map((cmd) => ({ player: ai.player, cmd }))));
      return JSON.stringify(world.log);
    };
    assert.equal(run(), run());
  });
});

describe('Myriaden-Plan (Patch 6)', () => {
  it('Aufbau bis 3:00: kein Spähen, keine Schmelze, Gelege früh, mindestens 4 Fabriken', () => {
    const world = new World({ map: getMap('felsenpass'), seed: 21, factions: ['myriaden', 'technoclan'] });
    const ais = [new SimpleAi(0, 91, 'normal'), new SimpleAi(1, 92, 'normal')];
    world.prepare(ais.flatMap((ai) => ai.prepare(world).map((cmd) => ({ player: ai.player, cmd }))));
    const myrCmds: string[] = [];
    for (let t = 0; t < 180 * world.tps; t++) {
      const cs = ais.flatMap((ai) => ai.think(world).map((cmd) => ({ player: ai.player, cmd })));
      for (const c of cs) if (c.player === 0) myrCmds.push(c.cmd.type === 'research' ? `research:${c.cmd.upgrade}` : c.cmd.type);
      world.step(cs);
    }
    assert.ok(!myrCmds.includes('scout'), 'kein Spähen im Aufbau');
    const mine = world.entities.filter((e) => e.alive && e.owner === 0 && e.kind === 'building' && e.producer);
    assert.ok(!mine.some((b) => b.defId === 'foundry'), 'keine Schmelze im Aufbau');
    assert.ok(myrCmds.includes('research:barracks-clutch-1'), 'Gelege früh');
    assert.ok(mine.length >= 4, `Fabriken bei 3:00: ${mine.length}`);
  });
});

describe('Myriaden (Patch 7)', () => {
  it('Sprengetopp-Beimischung: eine Brut wechselt auf Sprengetopp und später zurück auf Drohnen; keine Forschung vor 2 Fabriken', () => {
    const world = new World({ map: getMap('felsenpass'), seed: 23, factions: ['myriaden', 'terraformer'] });
    const ais = [new SimpleAi(0, 93, 'normal'), new SimpleAi(1, 94, 'normal')];
    world.prepare(ais.flatMap((ai) => ai.prepare(world).map((cmd) => ({ player: ai.player, cmd }))));
    const sel: string[] = [];
    let researchEarly = false;
    for (let t = 0; t < 600 * world.tps && !world.result; t++) {
      const cs = ais.flatMap((ai) => ai.think(world).map((cmd) => ({ player: ai.player, cmd })));
      for (const c of cs) {
        if (c.player !== 0) continue;
        if (c.cmd.type === 'selectUnit') sel.push(`${c.cmd.entityId}:${c.cmd.unit}`);
        const fac = world.entities.filter((e) => e.alive && e.owner === 0 && e.kind === 'building' && e.producer).length;
        if (c.cmd.type === 'research' && fac < 2) researchEarly = true;
      }
      world.step(cs);
    }
    const bomb = sel.find((x) => x.endsWith(':bomber'));
    assert.ok(bomb, `Sprengetopp gewählt (${sel.join(', ')})`);
    const id = bomb!.split(':')[0];
    assert.ok(sel.slice(sel.indexOf(bomb!)).includes(`${id}:drone`), 'zurück auf Drohnen');
    assert.ok(!researchEarly, 'keine Forschung vor 2 Fabriken');
  });
});

describe('Myriaden (Patch 8)', () => {
  it('gegen Technoclan: erste Fabrik ist eine Werkstatt, die ersten Fabriken stehen in der Mitte', () => {
    const world = new World({ map: getMap('felsenpass'), seed: 25, factions: ['myriaden', 'technoclan'] });
    const ais = [new SimpleAi(0, 95, 'normal'), new SimpleAi(1, 96, 'normal')];
    world.prepare(ais.flatMap((ai) => ai.prepare(world).map((cmd) => ({ player: ai.player, cmd }))));
    const builds: { building: string; y: number }[] = [];
    for (let t = 0; t < 120 * world.tps; t++) {
      const cs = ais.flatMap((ai) => ai.think(world).map((cmd) => ({ player: ai.player, cmd })));
      for (const c of cs) if (c.player === 0 && c.cmd.type === 'build') builds.push({ building: c.cmd.building, y: c.cmd.y });
      world.step(cs);
    }
    assert.ok(builds.length >= 2, `gebaut: ${JSON.stringify(builds)}`);
    assert.equal(builds[0]!.building, 'workshop');
    const h = world.map.height;
    const mid = builds.slice(0, 2).filter((b) => b.y + world.rules.building.size / 2 >= h / 3 && b.y + world.rules.building.size / 2 < (2 * h) / 3).length;
    assert.ok(mid >= 1, `Mitte: ${JSON.stringify(builds)}`);
  });
});

describe('Myriaden (Patch 9)', () => {
  it('gegen Terra-Former: dritte Fabrik ist die Schmelze, ab 5:00 eine Werkstatt auf Stufe II mit Katapult', () => {
    const world = new World({ map: getMap('felsenpass'), seed: 27, factions: ['myriaden', 'terraformer'] });
    const ais = [new SimpleAi(0, 97, 'normal'), new SimpleAi(1, 98, 'normal')];
    world.prepare(ais.flatMap((ai) => ai.prepare(world).map((cmd) => ({ player: ai.player, cmd }))));
    const builds: string[] = [];
    let catapult = false;
    for (let t = 0; t < 420 * world.tps && !world.result; t++) {
      const cs = ais.flatMap((ai) => ai.think(world).map((cmd) => ({ player: ai.player, cmd })));
      for (const c of cs) {
        if (c.player !== 0) continue;
        if (c.cmd.type === 'build') builds.push(c.cmd.building);
        if (c.cmd.type === 'selectUnit' && c.cmd.unit === 'catapult') catapult = true;
      }
      world.step(cs);
    }
    assert.equal(builds[2], 'foundry', builds.join(', '));
    assert.ok(!builds.slice(0, 2).includes('foundry'), builds.join(', '));
    assert.ok(catapult, 'Katapult gewählt');
  });
});

describe('Lernen aus Partien von Menschen', () => {
  it('Terra-Former gegen Technoclan: die gelernte erste Fabrik steht unter den ersten beiden Bauten', async () => {
    const { REPLAY_PLANS } = await import('../src/ai/fromReplays');
    const plan = REPLAY_PLANS['terraformer>technoclan'];
    assert.ok(plan && plan.games >= AI_TUNING.replays.minGames, 'Plan vorhanden');
    const world = new World({ map: getMap('felsenpass'), seed: 29, factions: ['terraformer', 'technoclan'] });
    const ais = [new SimpleAi(0, 99, 'normal'), new SimpleAi(1, 100, 'normal')];
    world.prepare(ais.flatMap((ai) => ai.prepare(world).map((cmd) => ({ player: ai.player, cmd }))));
    const builds: string[] = [];
    for (let t = 0; t < 90 * world.tps; t++) {
      const cs = ais.flatMap((ai) => ai.think(world).map((cmd) => ({ player: ai.player, cmd })));
      for (const c of cs) if (c.player === 0 && c.cmd.type === 'build') builds.push(c.cmd.building);
      world.step(cs);
    }
    assert.ok(builds.slice(0, 2).includes(plan!.opening[0]!), `${builds.join(', ')} – Plan ${plan!.opening.join(', ')}`);
  });
});

describe('Stufen-Auswahl (18.11.)', () => {
  it('Fraktionswahl: nur „Normal“ (= intern easy, vorgewählt) und „Paulslike“; das alte Normal ist nicht wählbar', async () => {
    const { readFileSync } = await import('node:fs');
    const { AI_LEVEL_CHOICES } = await import('../src/ai/simpleAi');
    // Seit dem Menü-Umbau (02.12.) steht die Auswahl nicht mehr als Radioknöpfe in index.html: Die Fraktionswahl
    // (src/ui/faction.ts) baut ihre Chips aus AI_LEVEL_CHOICES und wählt den ersten Eintrag vor.
    assert.deepEqual(AI_LEVEL_CHOICES.map((c) => ({ level: c.level, name: c.name })), [{ level: 'easy', name: 'Normal' }, { level: 'paulslike', name: 'Paulslike' }]);
    const src = readFileSync('src/ui/faction.ts', 'utf8');
    assert.ok(src.includes('const LEVELS = AI_LEVEL_CHOICES.map('), 'Chips kommen aus AI_LEVEL_CHOICES');
    assert.ok(src.includes('private level: AiLevel = AI_LEVEL_CHOICES[0]!.level;'), 'der erste Eintrag ist vorgewählt');
    assert.ok(src.includes(`this.level = preset.level === 'paulslike' ? 'paulslike' : 'easy';`), 'eine Vorbelegung kann das alte Normal nicht einschleusen');
  });
});
