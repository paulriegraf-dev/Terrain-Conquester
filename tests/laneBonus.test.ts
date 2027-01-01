import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { RULES } from '../src/data/rules';
import type { Rules } from '../src/data/rules';
import { TERRAIN_INDEX } from '../src/data/terrain';
import type { TerrainId } from '../src/data/terrain';
import { World } from '../src/sim/world';
import { WALL } from '../src/data/abilities';
import { BUILDINGS } from '../src/data/buildings';
import { UNITS } from '../src/data/units';
import type { UnitId } from '../src/data/units';
import type { Entity } from '../src/sim/entity';
import { hashParts } from '../src/sim/hash';
import { laneCounts, laneStatus, SYNERGY_GROUNDS, synergyApBonus } from '../src/sim/systems/synergy';
import { checkSwap, checkSwapArea, swapCostAt } from '../src/sim/systems/abilities';
import { checkPrep } from '../src/sim/systems/prep';
import { formerGround, groundSpeedFactor } from '../src/sim/systems/terraform';
import { defenseOf } from '../src/sim/systems/hitmath';
import { cmd, noIncome, openMap, smallBases, stepTimes } from './fixtures';

/** Lane-Bonus der Terra-Former (Ausbau-Umbau Teil A, 01.01.2027): Zählen, Führen, Ruf und Ödland, Boni, Kauf. */
const tf = { factions: ['terraformer', 'technoclan'] as ['terraformer', 'technoclan'] };
/** Kleine Schwelle, damit die 20 Spalten breite Testkarte mehrere Böden je Lane trägt. */
const low = (laneMin: number): Partial<Rules> => ({ ...smallBases, synergy: { ...RULES.synergy, laneMin } });
const SECOND = 20;

/** n eigene Kacheln `ground` in der oberen Lane (Zeilen 0–2), ab Kachel `from` gezählt; gibt ihre Indizes zurück. */
function lay(world: World, ground: TerrainId, n: number, from = 0): number[] {
  const free: number[] = [];
  for (let y = 0; y < 3; y++) for (let x = 1; x < 19; x++) {
    const i = world.grid.index(x, y);
    if (world.grid.isFreeGround(x, y)) free.push(i);
  }
  const out = free.slice(from, from + n);
  assert.equal(out.length, n, 'genug Platz in der Lane');
  for (const i of out) {
    world.grid.setTerrain(i, TERRAIN_INDEX[ground]);
    world.formed[i] = 1;
  }
  return out;
}

const top = (world: World) => laneStatus(world, 0)[0]!;

describe('Lane-Bonus: zählen und führen', () => {
  it('Schwelle 45: der Boden mit den meisten eigenen Kacheln gibt den Bonus, 44 reichen nicht', () => {
    assert.equal(RULES.synergy.laneMin, 45);
    const world = new World({ map: openMap, seed: 1, rules: smallBases, ...tf });
    const cells = lay(world, 'snow', 44);
    world.step();
    assert.deepEqual({ active: top(world).active, lead: top(world).lead, count: top(world).count }, { active: null, lead: 'snow', count: 44 });
    lay(world, 'snow', 1, cells.length);
    stepTimes(world, 5 * SECOND);
    assert.equal(top(world).active, 'snow');
  });

  it('jeder eigene Boden zählt gleich – auch im Kampf geformter, sofort', () => {
    const world = new World({ map: openMap, seed: 1, rules: smallBases, ...tf });
    const [a, b] = lay(world, 'mud', 2);
    world.combatGround.set(a!, world.tick);
    world.boughtTiles.add(b!);
    assert.equal(laneCounts(world, 0)[0]![SYNERGY_GROUNDS.indexOf('mud')], 2);
  });

  it('Gleichstand flackert nicht: der amtierende Boden bleibt, bis ein anderer 4 Kacheln mehr hat', () => {
    const world = new World({ map: openMap, seed: 1, rules: low(10), ...tf });
    lay(world, 'snow', 12);
    world.step();
    assert.equal(top(world).active, 'snow');
    lay(world, 'mud', 15, 12);
    stepTimes(world, 5 * SECOND);
    assert.deepEqual([top(world).active, top(world).lead, top(world).count], ['snow', 'snow', 12], '3 Kacheln Vorsprung reichen nicht');
    lay(world, 'mud', 1, 27);
    assert.equal(top(world).lead, 'mud', 'die Anzeige folgt derselben Regel');
    stepTimes(world, 5 * SECOND);
    assert.equal(top(world).active, 'mud', 'ab 4 Kacheln sofort');
  });

  it('fällt der amtierende Boden unter die Schwelle, übernimmt ein anderer über der Schwelle sofort', () => {
    const world = new World({ map: openMap, seed: 1, rules: low(10), ...tf });
    const snow = lay(world, 'snow', 11);
    lay(world, 'mud', 10, 11);
    world.step();
    assert.equal(top(world).active, 'snow');
    for (const i of snow.slice(0, 2)) world.formed[i] = 0;
    stepTimes(world, 5 * SECOND);
    assert.deepEqual([top(world).active, top(world).fade], ['mud', null]);
  });

  it('ohne Nachfolger läuft der Bonus 30 s nach, der alte Boden führt solange weiter', () => {
    const world = new World({ map: openMap, seed: 1, rules: low(10), ...tf });
    const snow = lay(world, 'snow', 10);
    lay(world, 'mud', 9, 10);
    world.step();
    for (const i of snow.slice(0, 2)) world.formed[i] = 0;
    stepTimes(world, 10 * SECOND);
    assert.deepEqual([top(world).active, top(world).lead, top(world).count], ['snow', 'snow', 8]);
    assert.ok(top(world).fade! > 0 && top(world).fade! < 30);
    stepTimes(world, 30 * SECOND);
    assert.equal(top(world).active, null);
  });
});

describe('Lane-Bonus: Vorgabe ruft, der führende Boden breitet sich aus', () => {
  /** 48 Kacheln Schnee, Vorgabe Wiese, ein Terraformer mit einem Ruf. Läuft bis nach dem Ruf. */
  const scene = () => {
    const world = new World({ map: openMap, seed: 1, rules: { ...smallBases, ...noIncome }, ...tf });
    lay(world, 'snow', 48);
    world.step([cmd(0, { type: 'setLaneGround', route: 'top', ground: 'meadow' })]);
    const f = world.addUnit(0, UNITS.terraformer, { x: 8.5, y: 1.5 }, 'top');
    f.tf!.store = 1;
    f.hp = f.maxHp = 1e6;
    const called = () => world.entities.filter((e) => e.defId.startsWith('special')).map((e) => e.defId);
    while (called().length === 0 && world.tick < 60 * SECOND) world.step();
    return { world, f, called };
  };

  it('Abnahme: Schnee über der Schwelle, Vorgabe Wiese → Steppenjäger; der Schnee-Bonus bleibt durch Ruf und Ödland', () => {
    const { world, called } = scene();
    assert.deepEqual(called(), ['specialMeadow'], 'die Vorgabe bestimmt das Wesen, nicht der Block');
    const waste = [...world.grid.terrain.keys()].filter((i) => world.grid.terrain[i] === TERRAIN_INDEX.waste);
    assert.equal(waste.length, 4);
    const end = world.tick + 170 * SECOND;
    while (world.tick < end) {
      stepTimes(world, 5 * SECOND);
      assert.deepEqual([top(world).active, top(world).fade], ['snow', null], `Sekunde ${world.tick / SECOND}`);
    }
    for (const i of waste) assert.deepEqual([world.grid.terrain[i], world.formed[i], world.wasteUntil[i], world.wasteGround[i]], [TERRAIN_INDEX.snow, 1, 0, 0], 'zurück als eigener Schnee');
  });

  it('ohne Vorgabe ruft er weiter das Wesen des Blocks', () => {
    const world = new World({ map: openMap, seed: 1, rules: smallBases, ...tf });
    lay(world, 'snow', 48);
    world.addUnit(0, UNITS.terraformer, { x: 8.5, y: 1.5 }, 'top').tf!.store = 1;
    while (!world.entities.some((e) => e.defId.startsWith('special')) && world.tick < 60 * SECOND) world.step();
    assert.ok(world.entities.some((e) => e.defId === 'specialSnow'));
  });

  it('Terraformer formen den führenden Boden, auch unter der Schwelle; ohne eigenen Boden die Vorgabe', () => {
    const world = new World({ map: openMap, seed: 1, rules: smallBases, ...tf });
    const f = world.addUnit(0, UNITS.terraformer, { x: 8.5, y: 1.5 }, 'top');
    world.step([cmd(0, { type: 'setLaneGround', route: 'top', ground: 'meadow' })]);
    assert.equal(formerGround(world, f), TERRAIN_INDEX.meadow);
    lay(world, 'snow', 10);
    stepTimes(world, 5 * SECOND);
    assert.equal(formerGround(world, f), TERRAIN_INDEX.snow);
  });

  it('Streifen legen den führenden Boden, sonst den ihrer Fabrik – nie die Vorgabe', () => {
    const grown = (snow: number): string[] => {
      const world = new World({ map: openMap, seed: 1, rules: smallBases, ...tf });
      const before = new Set(snow > 0 ? lay(world, 'snow', snow) : []);
      const pit = world.addBuilding(0, BUILDINGS.mudpit, { x: 0, y: 6, w: 2, h: 2 });
      pit.producer!.paused = true;
      pit.producer!.route = 'top';
      pit.producer!.level = 2;
      world.step([cmd(0, { type: 'setLaneGround', route: 'top', ground: 'meadow' })]);
      stepTimes(world, 31 * SECOND);
      const out = [...world.formed.keys()].filter((i) => world.formed[i] === 1 && !before.has(i));
      assert.ok(out.length > 0, 'der Streifen wächst');
      return [...new Set(out.map((i) => world.grid.terrain[i]!))].map((t) => Object.keys(TERRAIN_INDEX).find((k) => TERRAIN_INDEX[k as TerrainId] === t)!);
    };
    assert.deepEqual(grown(10), ['snow']);
    assert.deepEqual(grown(0), ['mud']);
  });

  it('Ödland unter einem Erdwall: erst wenn der Wall fällt, kehrt der vorherige eigene Boden zurück', () => {
    const world = new World({ map: openMap, seed: 1, rules: smallBases, ...tf });
    world.players[0].energy = 400;
    const cells = [6, 7, 8].map((y) => world.grid.index(4, y));
    for (const i of cells) {
      world.grid.setTerrain(i, TERRAIN_INDEX.waste);
      world.wasteUntil[i] = world.tick + 20 * SECOND;
      world.wasteOwner[i] = 1;
      world.wasteGround[i] = TERRAIN_INDEX.snow + 1;
    }
    world.step([cmd(0, { type: 'castWall', x: 4, y: 7, vertical: true })]);
    stepTimes(world, WALL.raiseSeconds * SECOND + 25 * SECOND);
    for (const i of cells) assert.equal(world.grid.terrain[i], TERRAIN_INDEX.wall);
    world.step([cmd(0, { type: 'fillWall', x: 4, y: 7 })]);
    for (const i of cells) assert.deepEqual([world.grid.terrain[i], world.formed[i], world.wasteUntil[i]], [TERRAIN_INDEX.snow, 1, 0]);
  });

  it('ein Umbau, der beim Ruf schon lief, gewinnt: das Ende des Ödlands legt dort nichts zurück', () => {
    const world = new World({ map: openMap, seed: 1, rules: smallBases, ...tf });
    const i = world.grid.index(6, 1);
    world.grid.setTerrain(i, TERRAIN_INDEX.mud); // gekaufter Matsch ist nach dem Ruf fertig geworden
    world.formed[i] = 1;
    world.wasteUntil[i] = 2 * SECOND;
    world.wasteOwner[i] = 1;
    world.wasteGround[i] = TERRAIN_INDEX.snow + 1;
    stepTimes(world, 3 * SECOND);
    assert.deepEqual([world.grid.terrain[i], world.formed[i], world.wasteUntil[i]], [TERRAIN_INDEX.mud, 1, 0]);
  });

  it('Prüfsumme: gleicher Lauf, gleiche Summe; Besitz des Bodens und Boden unter dem Ödland zählen mit', () => {
    const a = scene().world;
    const b = scene().world;
    assert.deepEqual(hashParts(a), hashParts(b));
    const ground = hashParts(b).gelaende;
    const i = [...b.formed.keys()].find((k) => b.formed[k] === 1)!;
    b.formed[i] = 2;
    assert.notEqual(hashParts(b).gelaende, ground);
    b.formed[i] = 1;
    const w = [...b.wasteGround.keys()].find((k) => b.wasteGround[k] !== 0)!;
    b.wasteGround[w] = TERRAIN_INDEX.mud + 1;
    assert.notEqual(hashParts(b).gelaende, ground);
  });
});

describe('Lane-Bonus: die fünf Boni', () => {
  /** Jeder Wert ohne Wirkung – so stellt der Messlauf einzelne Boni ab. */
  const neutral = { snowSpeed: 1, mudDamage: 1, meadowSpeed: 1, forestEvasion: 0, rubbleAp: 0 };
  const enemies = { myr: { factions: ['terraformer', 'myriaden'] as ['terraformer', 'myriaden'] }, tech: tf };
  /** Obere Lane mit Bonus: 12 Kacheln am linken Rand (Schwelle 12), ohne Heilung. `on` false = Bonus neutral. */
  const field = (ground: TerrainId, on: boolean, foe: 'myr' | 'tech' = 'tech'): World => {
    const rules = { ...low(12), front: { ...RULES.front, regenPerSecond: 0 } };
    const world = new World({ map: openMap, seed: 1, rules: on ? rules : { ...rules, synergy: { ...rules.synergy!, ...neutral } }, ...enemies[foe] });
    lay(world, ground, 12);
    world.step();
    assert.equal(top(world).active, ground);
    return world;
  };
  const put = (world: World, owner: 0 | 1, id: UnitId, x: number, y: number, speed = false): Entity => {
    const u = world.addUnit(owner, UNITS[id], { x, y }, y < 3 ? 'top' : y < 6 ? 'mid' : 'bottom');
    if (!speed) u.mover!.speed = 0;
    return u;
  };
  /** Weg eines unbewaffneten Verbands in der oberen Lane in 3 s. */
  const walked = (world: World, owner: 0 | 1, id: UnitId, x: number): number => {
    const u = put(world, owner, id, x, 1.5, true);
    u.weapon = undefined;
    world.players[owner].stance.top = 'push';
    stepTimes(world, 3 * SECOND);
    return Math.hypot(u.pos.x - x, u.pos.y - 1.5);
  };
  const near = (a: number, b: number, tol: number, text: string) => assert.ok(Math.abs(a - b) <= tol, `${text}: ${a.toFixed(3)} statt ${b}`);

  it('Startwerte', () => {
    const { snowSpeed, mudDamage, meadowSpeed, forestEvasion, rubbleAp } = RULES.synergy;
    assert.deepEqual([snowSpeed, mudDamage, meadowSpeed, forestEvasion, rubbleAp], [0.7, 0.8, 1.25, 0.5, 1]);
  });

  it('Schnee: Gegner 30 % langsamer, auch weit weg vom Schnee – alle Bremsen zusammen nie unter 40 %', () => {
    near(walked(field('snow', true), 1, 'gunner', 16.5) / walked(field('snow', false), 1, 'gunner', 16.5), 0.7, 0.03, 'Weg mit / ohne');
    const world = field('snow', true);
    const foe = put(world, 1, 'gunner', 16.5, 1.5);
    const otherLane = put(world, 1, 'gunner', 16.5, 7.5);
    const own = put(world, 0, 'wardSnow', 12.5, 1.5);
    near(groundSpeedFactor(world, foe), 0.7, 1e-9, 'Gegner');
    near(groundSpeedFactor(world, otherLane), 1, 1e-9, 'andere Lane');
    near(groundSpeedFactor(world, own), 1, 1e-9, 'eigene');
    foe.slow = { until: world.tick + 100, factor: 0.8 };
    near(groundSpeedFactor(world, foe), 0.56, 1e-9, 'Bremsen multiplizieren sich');
    foe.slow.factor = 0.5;
    near(groundSpeedFactor(world, foe), 0.4, 1e-9, 'Untergrenze');
  });

  it('Wiese: eigene 25 % schneller, auch über dem Tempo-Deckel (Halmläufer auf Wiese); Gegner nicht', () => {
    near(walked(field('meadow', true), 0, 'wardForest', 7.5) / walked(field('meadow', false), 0, 'wardForest', 7.5), 1.25, 0.05, 'Schütze');
    const runner = (on: boolean): number => {
      const world = field('meadow', on);
      for (let x = 6; x < 18; x++) for (let y = 0; y < 3; y++) if (world.grid.isFreeGround(x, y)) world.grid.setTerrain(world.grid.index(x, y), TERRAIN_INDEX.meadow);
      return walked(world, 0, 'wardMeadow', 7.5);
    };
    near(runner(true) / runner(false), 1.25, 0.05, 'Halmläufer auf Wiese');
    near(walked(field('meadow', true), 1, 'gunner', 16.5) / walked(field('meadow', false), 1, 'gunner', 16.5), 1, 1e-9, 'Gegner');
  });

  it('Matsch: gegnerische Einheiten machen 20 % weniger Schaden, auch geworfene Ladungen', () => {
    const lost = (on: boolean): number => {
      const world = field('mud', on);
      const t = put(world, 0, 'wardRubble', 11.5, 1.5);
      t.weapon = undefined;
      t.hp = t.maxHp = t.modelWounds = 1e5; // kein Überschuss am Modell
      t.models = 1;
      put(world, 1, 'sniper', 14.5, 1.5);
      const hp = t.hp;
      stepTimes(world, 15 * SECOND);
      return hp - t.hp;
    };
    near(lost(true) / lost(false), 0.8, 0.03, 'Schaden mit / ohne');
    const charge = (on: boolean): number => {
      const world = field('mud', on, 'myr');
      put(world, 0, 'wardRubble', 11.5, 1.5).weapon = undefined;
      put(world, 1, 'bomber', 14.5, 1.5);
      for (let k = 0; k < 20 * SECOND; k++) {
        const f = world.flights.find((x) => x.charge);
        if (f) return f.charge!.damage;
        world.step();
      }
      throw new Error('keine Ladung geworfen');
    };
    near(charge(true) / charge(false), 0.8, 1e-9, 'Ladung');
  });

  it('Wald: eigene eine halbe Stufe schwerer zu treffen – überall in der Lane, auf jede Entfernung', () => {
    const ev = (on: boolean, y: number, owner: 0 | 1 = 0): number => {
      const world = field('forest', on);
      const t = put(world, owner, owner === 0 ? 'wardRubble' : 'gunner', 11.5, y);
      return defenseOf(world, t, put(world, owner === 0 ? 1 : 0, owner === 0 ? 'gunner' : 'wardRubble', 12.5, y)).evasion;
    };
    assert.equal(ev(true, 1.5) - ev(false, 1.5), 0.5);
    assert.equal(ev(true, 7.5) - ev(false, 7.5), 0, 'andere Lane');
    assert.equal(ev(true, 1.5, 1) - ev(false, 1.5, 1), 0, 'Gegner');
  });

  it('Geröll: alle eigenen Einheiten +1 Durchschlag, auch Schlammmonster', () => {
    const dealt = (on: boolean): number => {
      const world = field('rubble', on);
      const t = put(world, 1, 'colossus', 14.5, 1.5);
      t.weapon = undefined;
      put(world, 0, 'wardForest', 11.5, 1.5);
      const hp = t.hp;
      stepTimes(world, 15 * SECOND);
      return hp - t.hp;
    };
    assert.ok(dealt(true) > dealt(false) * 1.05, `${dealt(false).toFixed(1)} → ${dealt(true).toFixed(1)}`);
    const world = field('rubble', true);
    assert.equal(synergyApBonus(world, put(world, 0, 'mudling', 11.5, 1.5)), 1);
    assert.equal(synergyApBonus(world, put(world, 0, 'mudling', 11.5, 7.5)), 0);
    assert.equal(synergyApBonus(world, put(world, 1, 'gunner', 11.5, 1.5)), 0);
  });
});

describe('Lane-Bonus: natürlichen Boden zum eigenen machen', () => {
  const rich = { ...smallBases, ...noIncome, startEnergy: 400, maxEnergy: 400 };

  it('Terra-Former kaufen Wiese auf Wiese zum normalen Preis – eigene Wiese nicht noch einmal; andere Fraktionen gar nicht', () => {
    const world = new World({ map: openMap, seed: 1, rules: rich, ...tf });
    const i = world.grid.index(4, 1);
    assert.equal(world.grid.terrain[i], TERRAIN_INDEX.meadow, 'natürliche Wiese');
    const { cost } = swapCostAt(world, 0, 4, 'meadow');
    assert.equal(cost, swapCostAt(world, 0, 4, 'snow').cost, 'normaler Preis');
    const energy = world.players[0].energy;
    world.step([cmd(0, { type: 'swapTerrain', x: 4, y: 1, terrain: 'meadow' })]);
    assert.ok(Math.abs(world.players[0].energy - (energy - cost)) < 1e-6);
    stepTimes(world, 5 * SECOND);
    assert.deepEqual([world.grid.terrain[i], world.formed[i]], [TERRAIN_INDEX.meadow, 1]);
    assert.equal(laneCounts(world, 0)[0]![SYNERGY_GROUNDS.indexOf('meadow')], 4);
    assert.equal(checkSwapArea(world, 0, 4, 1, 'meadow').ok, false, 'schon eigene');
    assert.equal(checkSwap(world, 1, 15, 1, 'meadow').ok, false, 'Technoclan: ist schon diese Bodenart');
  });

  it('auch in der Vorbereitung', () => {
    const world = new World({ map: openMap, seed: 1, rules: rich, ...tf });
    assert.equal(checkPrep(world, 0, 4, 1, 'meadow').ok, true);
    world.step([cmd(0, { type: 'prepTerrain', x: 4, y: 1, terrain: 'meadow' })]);
    assert.equal(laneCounts(world, 0)[0]![SYNERGY_GROUNDS.indexOf('meadow')], 9);
    const techno = new World({ map: openMap, seed: 1, rules: rich });
    assert.equal(checkPrep(techno, 0, 4, 1, 'meadow').ok, false);
  });

  it('acht Flächen gleichzeitig für Terra-Former, vier für die anderen', () => {
    const running = (faction: 'terraformer' | 'technoclan'): number => {
      const world = new World({ map: openMap, seed: 1, rules: rich, factions: [faction, 'technoclan'] });
      world.step([2, 4, 6, 8].flatMap((x) => [0, 7].map((y) => cmd(0, { type: 'swapTerrain', x, y, terrain: 'snow' }))).concat(cmd(0, { type: 'swapTerrain', x: 6, y: 4, terrain: 'snow' })));
      return new Set(world.swaps.map((s) => s.batch)).size;
    };
    assert.equal(running('terraformer'), 8);
    assert.equal(running('technoclan'), 4);
  });
});
