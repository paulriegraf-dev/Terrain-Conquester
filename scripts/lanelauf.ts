/**
 * Messlauf Lane-Bonus der Terra-Former (01.01.2027): gleiche Regeln und Startwerte, nur die Boni unterscheiden sich.
 *   npx tsx scripts/lanelauf.ts run <Name> <alle|ohne|snow|mud|meadow|forest|rubble> <Teil> <Teile> [Startwerte=2]
 *   npx tsx scripts/lanelauf.ts sum <Name...>
 * „ohne“ = alle Boni neutral, ein Boden = nur dessen Bonus wirkt. Ein Startwert sind 24 Partien: 6 Karten × 2 Gegner × 2 Seiten.
 * Teil 1 bis Teile laufen nebeneinander, je eine Datei; eine Zeile je Partie, ein Neustart überspringt fertige Partien.
 * NM_LEVEL: KI-Stufe (wie nullmessung.ts) · LL_PREP=aus: KI ohne Vorbereitung auf zwei Lanes · LL_LAGE=an: Vorgabe auch nach Lage · LL_OUT: Zielordner.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { AI_TUNING, SimpleAi } from '../src/ai/simpleAi';
import type { AiLevel } from '../src/ai/simpleAi';
import type { FactionId } from '../src/data/factions';
import { getMap } from '../src/data/maps';
import { RULES } from '../src/data/rules';
import type { Rules } from '../src/data/rules';
import { TERRAIN_INDEX } from '../src/data/terrain';
import { aiSeed } from '../src/match';
import type { PlayerCommand } from '../src/sim/commands';
import { SYNERGY_GROUNDS, laneOfRow } from '../src/sim/systems/synergy';
import { World } from '../src/sim/world';

const OUT = process.env.LL_OUT ?? 'auswertung/lanelauf';
const LEVEL = (process.env.NM_LEVEL ?? 'normal') as AiLevel;
const PREP = process.env.LL_PREP !== 'aus';
const LAGE = process.env.LL_LAGE === 'an';
const MAPS = ['felsenpass', 'schluchttal', 'felsenpass-gross', 'schluchttal-gross', 'steilkueste', 'schluchtenland'];
const FOES: FactionId[] = ['technoclan', 'myriaden'];
const SOURCES = ['Vorbereitung', 'Kauf', 'Terraformer', 'Streifen', 'Ödland zurück', 'Kampf und Übriges'] as const;
const seedOf = (pair: number, g: number): number => (((Math.imul(pair + 91, 0x9e3779b1) ^ Math.imul(g + 7, 0x85ebca6b)) >>> 0) % 1000003) + 1;

type Synergy = Rules['synergy'];
/** Jeder Bonus mit seinem Regelwert und dem Wert ohne Wirkung. */
const BONUS: Record<string, { key: keyof Synergy; neutral: number }> = {
  snow: { key: 'snowSpeed', neutral: 1 }, mud: { key: 'mudDamage', neutral: 1 }, meadow: { key: 'meadowSpeed', neutral: 1 },
  forest: { key: 'forestEvasion', neutral: 0 }, rubble: { key: 'rubbleAp', neutral: 0 },
};
const VARIANTS = ['alle', 'ohne', ...Object.keys(BONUS)];

function synergyOf(variant: string): Synergy {
  const out = { ...RULES.synergy };
  for (const [ground, b] of Object.entries(BONUS)) if (variant !== 'alle' && variant !== ground) out[b.key] = b.neutral;
  return out;
}

interface Rec {
  key: string; variant: string; level: string; prep: boolean; lage: boolean; map: string; foe: FactionId; side: number; seed: number;
  win: boolean | null; seconds: number;
  /** Stichproben (alle 5 s je Lane) und wie viele davon mit Bonus dieses Bodens. */
  samples: number; bonus: Record<string, number>;
  /** Wechsel des Bonus-Bodens in einer Lane auf einen anderen. */
  flips: number; calls: Record<string, number>; tiles: number[];
}

function play(variant: string, map: string, foe: FactionId, side: 0 | 1, seed: number, key: string): Rec {
  const factions: [FactionId, FactionId] = side === 0 ? ['terraformer', foe] : [foe, 'terraformer'];
  const world = new World({ map: getMap(map), seed, factions, rules: { synergy: synergyOf(variant) } });
  const ais = [0, 1].map((p) => new SimpleAi(p as 0 | 1, aiSeed(seed, p as 0 | 1), LEVEL));
  world.prepare(ais.flatMap((ai) => ai.prepare(world).map((cmd) => ({ player: ai.player, cmd }))));
  const own = side + 1;
  const g = world.grid;
  const tiles = SOURCES.map(() => 0);
  const wasOwn = world.formed.map((f) => (f === own ? 1 : 0));
  const wasGround = Uint8Array.from(g.terrain);
  tiles[0] = wasOwn.reduce((a, b) => a + b, 0);
  const bonus: Record<string, number> = Object.fromEntries(SYNERGY_GROUNDS.map((t) => [t, 0]));
  const last: (string | null)[] = [null, null, null];
  let samples = 0;
  let flips = 0;
  while (!world.result && world.tick < 30 * 60 * world.tps) {
    const work = new Set(world.entities.filter((e) => e.alive && e.owner === side && e.tf).map((e) => e.tf!.workCell));
    const commands: PlayerCommand[] = ais.flatMap((ai) => ai.think(world).map((cmd) => ({ player: ai.player, cmd })));
    world.step(commands);
    for (let i = 0; i < wasOwn.length; i++) {
      const now = world.formed[i] === own ? 1 : 0;
      const t = g.terrain[i]!;
      if (now === wasOwn[i] && t === wasGround[i]) continue;
      if (now && t !== TERRAIN_INDEX.wall && wasGround[i] !== TERRAIN_INDEX.wall) {
        const row = Math.floor(i / g.width);
        const from = wasGround[i] === TERRAIN_INDEX.waste ? 4 : world.boughtTiles.has(i) ? 1 : work.has(i) ? 2
          : !world.combatGround.has(i) && Math.abs(row - Math.floor(world.map.waypoints[laneOfRow(world, row)].y)) <= 1 ? 3 : 5;
        tiles[from]!++;
      }
      wasOwn[i] = now;
      wasGround[i] = t;
    }
    if (world.tick % (5 * world.tps) !== 0) continue;
    world.synergy[side].lanes.forEach((ground, k) => {
      samples++;
      if (!ground) return;
      bonus[ground]!++;
      if (last[k] && last[k] !== ground) flips++;
      last[k] = ground;
    });
  }
  return {
    key, variant, level: LEVEL, prep: PREP, lage: LAGE, map, foe, side, seed, win: world.result ? world.result.winner === side : null,
    seconds: world.tick / world.tps, samples, bonus, flips, calls: { ...world.players[side].stats.summonsByGround }, tiles,
  };
}

const load = (name: string): Rec[] => (existsSync(OUT) ? readdirSync(OUT) : [])
  .filter((f) => f.startsWith(`${name}.`) && f.endsWith('.jsonl')).sort()
  .flatMap((f) => readFileSync(`${OUT}/${f}`, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Rec));

function run(name: string, variant: string, part: number, parts: number, seeds: number): void {
  if (!/^[\w-]+$/.test(name) || !VARIANTS.includes(variant) || !(part >= 1 && part <= parts) || !(seeds >= 1)) throw new Error('Aufruf: run <Name> <alle|ohne|snow|mud|meadow|forest|rubble> <Teil 1..Teile> <Teile> [Startwerte]');
  mkdirSync(OUT, { recursive: true });
  AI_TUNING.lane.prep = PREP;
  AI_TUNING.lane.lage = LAGE;
  const have = load(name);
  if (have.some((r) => r.variant !== variant || r.level !== LEVEL || r.prep !== PREP || r.lage !== LAGE)) throw new Error(`„${name}“ enthält schon Partien einer anderen Fassung, KI-Stufe oder KI-Variante`);
  const done = new Set(have.map((r) => r.key));
  let n = 0;
  for (let g = 0; g < seeds; g++) for (let m = 0; m < MAPS.length; m++) for (let f = 0; f < FOES.length; f++) for (const side of [0, 1] as const) {
    if (n++ % parts !== part - 1) continue;
    const key = `${g}-${MAPS[m]}-${FOES[f]}-${side}`;
    if (done.has(key)) continue;
    const r = play(variant, MAPS[m]!, FOES[f]!, side, seedOf(m * 2 + f, g), key);
    appendFileSync(`${OUT}/${name}.${part}.jsonl`, JSON.stringify(r) + '\n');
    console.log(`${name} ${key} → ${r.win === null ? 'offen' : r.win ? 'Sieg' : 'Niederlage'} ${(r.seconds / 60).toFixed(1)} min`);
  }
}

function sum(names: string[]): void {
  const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
  const median = (xs: number[]): number => { const s = [...xs].sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2; };
  const pct = (n: number, d: number): string => (d ? `${Math.round((100 * n) / d)} %` : '–');
  const head = (cols: string[]): void => console.log(`\n| ${cols.join(' | ')} |\n|${cols.map(() => '---').join('|')}|`);
  const runs = names.map((name) => ({ name, games: load(name) })).filter((r) => r.games.length > 0 || (console.log(`${r.name}: keine Partien`), false));
  head(['Lauf', 'Fassung', 'KI', 'Vorbereitung', 'Vorgabe', 'Partien', 'offen', 'Siege gegen Technoclan', 'Siege gegen Myriaden', 'Median min', '13–20 min']);
  for (const { name, games } of runs) {
    const wins = FOES.map((foe) => { const d = games.filter((r) => r.foe === foe && r.win !== null); return `${pct(d.filter((r) => r.win).length, d.length)} (${d.length})`; });
    console.log(`| ${[name, games[0]!.variant, games[0]!.level, games[0]!.prep ? 'zwei Lanes' : 'aus', games[0]!.lage ? 'Konter und Lage' : 'nur Konter', games.length, games.filter((r) => r.win === null).length, ...wins,
      (median(games.map((r) => r.seconds)) / 60).toFixed(1), pct(games.filter((r) => r.seconds >= 780 && r.seconds <= 1200).length, games.length)].join(' | ')} |`);
  }
  head(['Lauf', 'Lane-Zeit mit Bonus', ...SYNERGY_GROUNDS, 'Bodenwechsel je Partie', 'Rufe je Partie', 'Rufe je 12 min', 'Rufe je Wesen']);
  for (const { name, games } of runs) {
    const samples = games.reduce((a, r) => a + r.samples, 0);
    const on = SYNERGY_GROUNDS.map((t) => games.reduce((a, r) => a + r.bonus[t]!, 0));
    const calls = games.map((r) => Object.values(r.calls).reduce((a, b) => a + b, 0));
    const kinds = [...new Set(games.flatMap((r) => Object.keys(r.calls)))].sort();
    console.log(`| ${[name, pct(on.reduce((a, b) => a + b, 0), samples), ...on.map((n) => pct(n, samples)), mean(games.map((r) => r.flips)).toFixed(1), mean(calls).toFixed(1),
      ((720 * calls.reduce((a, b) => a + b, 0)) / games.reduce((a, r) => a + r.seconds, 0)).toFixed(1), kinds.map((k) => `${k} ${mean(games.map((r) => r.calls[k] ?? 0)).toFixed(1)}`).join(', ')].join(' | ')} |`);
  }
  head(['Lauf', ...SOURCES.map((s) => `${s} je Partie`)]);
  for (const { name, games } of runs) console.log(`| ${[name, ...SOURCES.map((_, k) => mean(games.map((r) => r.tiles[k]!)).toFixed(0))].join(' | ')} |`);
}

const [mode, ...args] = process.argv.slice(2);
if (mode === 'run') run(args[0] ?? '', args[1] ?? '', Number(args[2]), Number(args[3]), Number(args[4] ?? 2));
else if (mode === 'sum') sum(args);
else throw new Error('Aufruf: run … oder sum …');
