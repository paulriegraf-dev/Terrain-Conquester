/**
 * Messung: Wo bleiben Verbände stecken, und wie unruhig stehen sie? KI gegen KI auf allen Karten.
 * - „fest": will weiter (Front, kein Ziel in Reichweite, nicht betäubt …), kommt in 10 s aber keine 0,5 Kacheln voran.
 * - „Zappeln": Halten/Sichern/Verteidigen ohne Ziel: gelaufener Weg je Sekunde bei weniger als 0,5 Kacheln Netto-Weg in 10 s.
 * Aufruf: tsx scripts/stauLauf.ts [Partien je Karte] [Minuten]
 */
import { SimpleAi } from '../src/ai/simpleAi';
import { MAPS } from '../src/data/maps/index';
import { FACTION_IDS } from '../src/data/factions';
import { aiSeed } from '../src/match';
import { unitOrder } from '../src/sim/systems/movement';
import { World } from '../src/sim/world';

const N = Number(process.argv[2] ?? 3);
const MIN = Number(process.argv[3] ?? 12);
const only = process.argv[4];
let sumStuck = 0, sumMarch = 0, sumJit = 0, sumHold = 0, sumStill = 0;
for (const def of MAPS) {
  if (only && def.id !== only) continue;
  let stuck = 0, march = 0, jit = 0, hold = 0, still = 0, wins = [0, 0, 0];
  const where = new Map<string, number>();
  for (let g = 0; g < N; g++) {
    const seed = 7919 + g * 131;
    const fs = [FACTION_IDS[g % 3]!, FACTION_IDS[(g + 1 + Math.floor(g / 3)) % 3]!] as any;
    const w = new World({ map: def, seed, factions: fs });
    const ais = [0, 1].map((p) => new SimpleAi(p as 0 | 1, aiSeed(seed, p as 0 | 1), 'normal'));
    w.prepare(ais.flatMap((ai) => ai.prepare(w).map((cmd) => ({ player: ai.player, cmd }))));
    const last = new Map<number, { x: number; y: number; path: number; ok: boolean; order: string; t: number }>();
    while (!w.result && w.tick < MIN * 60 * w.tps) {
      w.step(ais.flatMap((ai) => ai.think(w).map((cmd) => ({ player: ai.player, cmd }))));
      for (const e of w.entities) {
        if (!e.alive || e.kind !== 'unit' || !e.mover) continue;
        let l = last.get(e.id);
        const order = unitOrder(w, e);
        if (!l || w.tick % (10 * w.tps) === 0) {
          // Nur volle 10-s-Fenster zählen: frisch aus der Fabrik gekommene Verbände sahen sonst wie festgefahren aus.
          if (l && l.ok && l.order === order && w.tick - l.t >= 10 * w.tps) {
            const net = Math.hypot(e.pos.x - l.x, e.pos.y - l.y);
            if (order === 'push') {
              march++;
              if (net < 0.5) { stuck++; const k = `${Math.round(e.pos.x / 2) * 2},${Math.round(e.pos.y / 2) * 2} ${e.defId}`; where.set(k, (where.get(k) ?? 0) + 1); }
            } else { hold++; if (net < 0.5) { still++; jit += l.path / 10; } }
          }
          l = { x: e.pos.x, y: e.pos.y, path: 0, ok: true, order, t: w.tick };
          last.set(e.id, l);
        }
        l.path += Math.hypot(e.pos.x - e.prev.x, e.pos.y - e.prev.y);
        if (e.weapon?.targetId || e.mine || e.mover.muster || e.mover.goal || e.ks?.retreat || (e.stunnedUntil ?? 0) > w.tick || (e.root?.until ?? 0) > w.tick || (!e.weapon && e.support) || e.tf) l.ok = false;
      }
    }
    wins[w.result ? (w.result.winner ?? 2) : 2]!++;
  }
  const top = [...where].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k}×${v}`).join(' | ');
  console.log(`${def.id.padEnd(18)} fest ${stuck}/${march} (${((100 * stuck) / Math.max(1, march)).toFixed(1)} %) · stehend ${still}/${hold}, Zappeln ${(jit / Math.max(1, still)).toFixed(3)} K/s · Siege ${wins.join('/')} · ${top}`);
  sumStuck += stuck; sumMarch += march; sumJit += jit; sumHold += hold; sumStill += still;
}
console.log(`GESAMT fest ${((100 * sumStuck) / sumMarch).toFixed(2)} % von ${sumMarch} · Zappeln ${(sumJit / sumStill).toFixed(3)} K/s bei ${sumStill} stehenden (${((100 * sumStill) / sumHold).toFixed(0)} % der Haltenden)`);
