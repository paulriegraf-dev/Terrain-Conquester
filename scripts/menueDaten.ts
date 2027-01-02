/**
 * Daten für das Bauplan-Menü (src/ui/menu/bauplan): alles, was die Blätter zeigen, als eine JSON-Datei.
 * Karten, Gelände, Einheiten, Konter, Ausbau, Kniffe und Schlusssteine kommen aus den Spieldaten; nur die zugeschnittenen
 * Bilder liegen fest in scripts/menue/. Aufruf über scripts/menue-daten.mjs (bündelt und startet dieses Skript).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { ARMOR_NAMES } from '../src/data/combat';
import { FACTION_IDS, FACTIONS, buildingIds } from '../src/data/factions';
import { KEYSTONE_OF } from '../src/data/keystones';
import { PLAYABLE_MAPS as MAPS } from '../src/data/maps/index';
import { MOVE_PROFILES, MOVE_PROFILE_IDS } from '../src/data/movement';
import { RULES } from '../src/data/rules';
import { STATIONS, STATION_KINDS } from '../src/data/stations';
import { TERRAIN_LIST } from '../src/data/terrain';
import { UNITS } from '../src/data/units';
import { UNIT_SPRITES } from '../src/render/hd2d/sprites';
import { parseMap } from '../src/sim/map';
import { ROMAN, counterLevel, factionEntries, renderCodex } from '../src/ui/codex';
import { CODEX_FACTION_COLOR, unitGroups, unitSheet } from '../src/ui/codexUnitData';

/* eslint-disable @typescript-eslint/no-explicit-any */
const U: any = UNITS;
const KO: any = KEYSTONE_OF;
const R: any = RULES;
const src = readFileSync('src/ui/codex.ts', 'utf8');
/** Kurztexte, die in codex.ts als Literal stehen (Gelände, Stationen). */
const lit = (name: string): any => {
  const m = src.match(new RegExp('const ' + name + '[^=]*= (\\{[\\s\\S]*?\\n\\});'));
  return m ? (0, eval)('(' + m[1] + ')') : {};
};
const TS = lit('TERRAIN_SHORT');
const SS = lit('STATION_SHORT');

// ---------------------------------------------------------------- Karten, Gelände, Figuren des Lageplans
const maps = MAPS.map((def) => {
  const p = parseMap(def);
  const rows: string[] = [];
  for (let y = 0; y < p.height; y++) {
    let s = '';
    for (let x = 0; x < p.width; x++) s += String.fromCharCode(97 + p.terrain[y * p.width + x]!);
    rows.push(s);
  }
  // Symmetrie für die Überschrift des Lageplans: gespiegelt, gedreht (Doppelpass) oder keins von beiden.
  const same = (at: (x: number, y: number) => number): boolean => p.terrain.every((t, i) => t === p.terrain[at(i % p.width, Math.floor(i / p.width))]);
  const sym = same((x, y) => y * p.width + (p.width - 1 - x)) ? 'spiegelsymmetrisch' : same((x, y) => (p.height - 1 - y) * p.width + (p.width - 1 - x)) ? 'drehsymmetrisch' : 'asymmetrisch';
  return { id: def.id, name: def.name, sym, w: p.width, h: p.height, rows, hq: p.hq, pads: p.pads.map((q) => q.rect), waypoints: p.waypoints };
});
const planUnits: Record<string, unknown> = {};
for (const k of ['colossus', 'myrcannon', 'specialForest']) {
  const u = U[k];
  const sp: any = (UNIT_SPRITES as any)[k];
  planUnits[k] = { name: u.name, armor: u.armor, range: u.weapon?.range ?? null, profile: u.profile ?? u.move ?? null, muzzle: sp.attack.muzzles[0] };
}
const game = {
  maps,
  terrain: TERRAIN_LIST.map((t) => ({ id: t.id, name: t.name })),
  profiles: Object.fromEntries(Object.values(MOVE_PROFILES).map((m: any) => [m.id, { name: m.name, speed: m.speed }])),
  units: planUnits,
};

// ---------------------------------------------------------------- Übersicht: Einheiten und Konter
const lex: any = { fac: [], unit: {}, counters: {} };
for (const f of FACTION_IDS) {
  const def: any = (FACTIONS as any)[f];
  const groups = unitGroups(f).map((g) => ({ name: g.name, units: g.units }));
  for (const g of groups) for (const u of g.units) {
    const s: any = unitSheet(f, u as any);
    const pick = (l: any) => ({ hard: l.hard.map((p: any) => p.unit), fast: l.fast.map((p: any) => p.unit), more: l.moreHard.length + l.moreFast.length });
    // Kniff: seit 01.01. wählt der Spieler einen von mehreren – auf dem Blatt stehen alle Namen.
    const tricks = def.upgrades.filter((x: any) => x.trick && x.unit === u);
    lex.unit[u] = {
      f, name: s.name, source: s.source, role: s.role, armor: ARMOR_NAMES[U[u].armor as keyof typeof ARMOR_NAMES],
      tags: s.tags.map((t: any) => [t.text, t.tip || '']), bars: s.bars.map((b: any) => [b.label, b.filled]),
      strong: s.strong, weak: s.weak, protocol: s.protocol || '', beats: pick(s.beats), fears: pick(s.fears),
      trick: s.trick ? [s.trick.name, s.trick.description] : tricks.length ? [tricks.map((x: any) => x.name).join(' · '), 'Kniff: einen davon wählst du in der Fabrik, für die ganze Partie.'] : null,
      gear: [s.gear.title, s.gear.items.map((i: any) => [i.name, i.steps.length])],
      key: s.keystone ? [s.keystone.name, s.keystone.short || s.keystone.rule] : null,
    };
  }
  lex.fac.push({ id: f, name: def.name, col: CODEX_FACTION_COLOR[f], groups });
}
for (const mine of FACTION_IDS) for (const enemy of FACTION_IDS) {
  const own = factionEntries(mine).map((e) => e.unit).filter((u) => U[u].weapon && !U[u].hero);
  lex.counters[mine + '>' + enemy] = factionEntries(enemy).map((e) => e.unit).filter((u) => U[u].hp > 0).map((en) => {
    const t = U[en];
    const rated = own.map((u) => ({ u, l: counterLevel(U[u], t), back: t.weapon ? counterLevel(t, U[u]) : 0 }));
    return {
      u: en,
      best: rated.filter((x) => x.l >= 2).sort((a, b) => b.l - a.l || a.back - b.back).slice(0, 3).map((x) => x.u),
      avoid: rated.filter((x) => x.l === 0 && x.back >= 2).sort((a, b) => b.back - a.back).slice(0, 2).map((x) => x.u),
    };
  });
}
lex.terrain = TERRAIN_LIST.map((t: any) => ({ id: t.id, name: t.name, short: TS[t.id] ?? t.hint, f: MOVE_PROFILE_IDS.map((m) => (MOVE_PROFILES as any)[m].speed[t.id]) }));
lex.movers = MOVE_PROFILE_IDS.map((m) => ({ id: m, name: (MOVE_PROFILES as any)[m].name, hint: (MOVE_PROFILES as any)[m].hint, units: FACTION_IDS.flatMap((f) => factionEntries(f).filter((e) => U[e.unit].move === m).map((e) => e.unit)) }));
lex.stations = STATION_KINDS.map((k) => ({ l: (STATIONS as any)[k].letter, name: (STATIONS as any)[k].name, short: SS[k] ?? (STATIONS as any)[k].text }));

// Grundlagen: die Kacheln des Reiters, wie das Spiel sie schreibt
const basics = renderCodex({ tab: 'basics', faction: 'technoclan', target: 'myriaden', unit: 'colossus' } as any);
lex.basics = [...basics.matchAll(/<section class="cx-tile"><h4><span>(.*?)<\/span>(.*?)<\/h4><ul>(.*?)<\/ul><\/section>/gs)]
  .map((m) => ({ icon: m[1] + '\ufe0e', title: m[2], lines: [...m[3]!.matchAll(/<li>(.*?)<\/li>/gs)].map((x) => x[1]) }));

// ---------------------------------------------------------------- Übersicht: Ausbau und Eigenheiten
const pilOf = (u: any): string => (u.kind === 'gear' || u.kind === 'warden' || u.kind === 'nature' ? 'kampf' : 'verh');
const chain = (ups: any[]): any[] => {
  const groups = new Map<string, any[]>();
  for (const u of ups) groups.set(u.kind, [...(groups.get(u.kind) ?? []), u]);
  return [...groups.values()].map((g) => g.length === 1 ? { n: g[0].name, c: [g[0].cost], d: g[0].description }
    : { n: `${g[0].name.replace(/ I$/, '')} ${ROMAN[1]}–${ROMAN[g.length]}`, c: g.map((x) => x.cost), d: g[0].description.replace(/nächster /, 'je Stufe ein ') });
};
lex.tree = {};
lex.traits = {};
for (const f of FACTION_IDS) {
  const def: any = (FACTIONS as any)[f];
  const wide = def.buildingUpgrades.filter((u: any) => u.anyBuilding);
  const cards = buildingIds(def).map((bid: any) => {
    const fb = def.buildings[bid];
    const units: any[] = fb.tiers.map((u: string, k: number) => ({ u, tag: fb.tiers.length > 1 || (fb.levels ?? 1) > 1 ? `Stufe ${ROMAN[k + 1]}` : '' }));
    if (fb.mix) units.push({ u: fb.mix.unit, tag: `Beimischung ab ${ROMAN[fb.mix.level]}` });
    if (fb.former) {
      units.push({ u: fb.former, tag: 'formt Boden' });
      const sp = ({ meadow: 'specialMeadow', forest: 'specialForest', mud: 'specialMud', snow: 'specialSnow', rubble: 'specialRubble' } as any)[U[fb.tiers[0]].ground];
      if (sp) units.push({ u: sp, tag: 'gerufen' });
    }
    const own = def.buildingUpgrades.filter((u: any) => u.building === bid && !u.anyBuilding);
    const ids = units.map((x) => x.u);
    const tricks = def.upgrades.filter((u: any) => u.trick && ids.includes(u.unit)).map((u: any) => ({ n: u.name, c: [u.cost], d: `${U[u.unit].name}: ${u.description}` }));
    const keys = def.upgrades.filter((u: any) => u.keystone && ids.includes(u.unit)).map((u: any) => ({ i: KO[u.unit]?.icon ?? '◆', n: u.name.replace(/^Schlussstein:? ?/, ''), d: KO[u.unit]?.rule ?? u.description }));
    const levels = def.levelUpgrades.slice(0, Math.max(0, (fb.levels ?? fb.tiers.length) - 1)).map((l: any, k: number) => `Stufe ${ROMAN[k + 2]} ${l.cost}`).join(' · ');
    return { name: fb.name, levels, units, kampf: chain(own.filter((u: any) => pilOf(u) === 'kampf')), verh: chain(own.filter((u: any) => pilOf(u) === 'verh')), spez: tricks, ks: keys };
  });
  lex.tree[f] = {
    wide: wide.length ? { kampf: chain(wide.filter((u: any) => pilOf(u) === 'kampf')), verh: chain(wide.filter((u: any) => pilOf(u) === 'verh')) } : null,
    cards, hero: def.hero ? { u: def.hero.unit, cost: def.hero.cost } : null,
  };
  const html = renderCodex({ tab: 'traits', faction: f, enemy: f } as any);
  const traits = [...html.matchAll(/<(?:details|div) class="cx-trait[^"]*"[^>]*>(?:<summary>)?<span>(.*?)<\/span><div><b>(.*?)<\/b><small>(.*?)<\/small><\/div>(?:<\/summary><div class="cx-trait-more">(.*?)<\/div><\/details>|<\/div>)/gs)].map((m) => {
    const more = m[4] || '';
    return {
      i: m[1], t: m[2]!.replace(/ ?<i[^>]*>mehr<\/i>/, ''), d: m[3], p: [...more.matchAll(/<p>(.*?)<\/p>/gs)].map((x) => x[1]!.replace(/\s+/g, ' ').trim()),
      lists: [...more.matchAll(/<ul class="cx-blist">(.*?)<\/ul>/gs)].map((l) => [...l[1]!.matchAll(/<li>.*?<span><b>(.*?)<\/b> <em>(.*?)<\/em><small>(.*?)<\/small><\/span><\/li>/gs)].map((x) => [x[1], x[2], x[3]])),
    };
  });
  const keys = def.upgrades.filter((u: any) => u.keystone).map((u: any) => { const k = KO[u.unit]; return { u: k.unit, i: k.icon, n: k.name, d: k.rule }; });
  lex.traits[f] = { traits, keys };
}
lex.keyLede = `Ab ${Math.round(R.keystoneGate.first / 60)}:00 alle ${R.keystoneGate.every / 60} Minuten eine Wahl (Taste K).`;

// ---------------------------------------------------------------- Bilder (fest) und Ausgabe
const spr = JSON.parse(readFileSync('scripts/menue/spr.json', 'utf8'));
const idle = JSON.parse(readFileSync('scripts/menue/idle.json', 'utf8'));
const missing = Object.keys(lex.unit).filter((u) => !idle[u]);
if (missing.length) console.warn('Bauplan-Menü: ohne Bild in scripts/menue/idle.json:', missing.join(', '));
const out = { game, spr, lex, idle, port: { order: Object.keys(lex.unit) } };
writeFileSync('src/ui/menu/bauplan/daten.json', JSON.stringify(out));
console.log(`Bauplan-Menü: ${maps.length} Karten, ${Object.keys(lex.unit).length} Einheiten, ${FACTION_IDS.map((f) => `${lex.traits[f].keys.length} Schlusssteine`).join(' / ')} → src/ui/menu/bauplan/daten.json`);
