import { ROUTES } from './types';
import type { World } from './world';

/** Bereiche des Fingerabdrucks (Desync-Diagnose, 22.11.): weicht nur einer ab, steht dort die Ursache. */
export const HASH_PARTS = ['spieler', 'einheiten', 'fabriken', 'stationen', 'einfluss', 'gelaende', 'zufall'] as const;
export type HashPart = (typeof HASH_PARTS)[number];

/**
 * Fingerabdruck des Spielzustands, nach Bereichen. Zwei Partien mit gleichem Seed und gleichen
 * Befehlen müssen dieselben Werte haben – so prüfen Tests den Determinismus, und im Online-Spiel
 * vergleichen beide Rechner alle 2 s ihren Fingerabdruck.
 *
 * 22.11.: zusätzlich Zufallszustand, Produktion (Fortschritt, Umbau) und Forschung – Abweichungen dort
 * fallen sonst erst auf, wenn sie Positionen, Leben oder Energie verändern.
 */
export function hashParts(world: World): Record<HashPart, string> {
  const f64 = new Float64Array(1);
  const u32 = new Uint32Array(f64.buffer);
  let h = 0x811c9dc5;
  const mix = (n: number): void => {
    h = Math.imul(h ^ (n >>> 0), 0x01000193) >>> 0;
  };
  const mixFloat = (x: number): void => {
    f64[0] = x;
    mix(u32[0]!);
    mix(u32[1]!);
  };
  const mixStr = (s: string): void => {
    mix(s.length);
    for (let i = 0; i < s.length; i++) mix(s.charCodeAt(i));
  };
  const take = (): string => {
    const out = h.toString(16).padStart(8, '0');
    h = 0x811c9dc5;
    return out;
  };

  mix(world.tick);
  for (const p of world.players) {
    mixFloat(p.energy);
    mix(p.wallReadyTick);
    mix(p.emergency.pressure);
    mix(p.emergency.used.length);
    mix(p.emergency.bonusUntil);
    mix(p.hero ? p.hero.entityId + 1 : 0);
    mix(p.research.length);
    for (const r of p.research) mixStr(r);
  }
  const spieler = take();

  for (const e of world.entities) {
    mix(e.id);
    mix(e.owner);
    mixFloat(e.pos.x);
    mixFloat(e.pos.y);
    mixFloat(e.hp);
    mix(e.weapon ? e.weapon.targetId : 0);
    mix(e.weapon ? e.weapon.charges : 0);
    mix(e.net ? e.net.id * 16 + e.net.protocols.length : 0);
    // Zustände der Schlusssteine (01.01.2027): eine Abweichung fiele sonst erst über Leben oder Ort auf.
    if (e.mud) mixFloat(e.mud.n);
    mix((e.root?.until ?? 0) ^ (e.frail?.until ?? 0) * 3 ^ (e.burn?.until ?? 0) * 5 ^ (e.rolledAt ?? 0) * 7 ^ (e.stunnedUntil ?? 0) * 11);
    if (e.facing) {
      mixFloat(e.facing.x);
      mixFloat(e.facing.y);
    }
    if (e.mine) mix('dig idle fuse rise'.indexOf(e.mine.state) * 16384 + e.mine.until);
    mix((e.charges ?? 0) ^ (e.launcher?.load ?? 0) * 8 ^ (e.fuse ?? 0) * 64 ^ (e.ks?.sprint ?? 0) * 7 ^ (e.breaker?.models ?? 0) * 1024 ^ (e.ks?.follow ? 1 << 20 : 0));
    mix((e.mud?.sink ? 1 : 0) + (e.rebuilt ? 2 : 0) + (e.ks?.retreat ? 4 : 0) + (e.ks?.half ? 8 : 0));
    if (e.hull) {
      mixFloat(e.hull.left);
      mix(e.hull.until);
    }
    mix((e.hitTick ?? 0) ^ (e.throws ?? 0) * 3 ^ (e.chill?.until ?? 0) * 5 ^ (e.tf?.lastShot ?? 0) * 7 ^ (e.trk?.still ?? 0) * 11); // Kniffe
    // Kniffe der Myriaden: Lebensuhr, Witterung, Ersatzteile
    if (e.lifespan) mixFloat(e.lifespan.age);
    mix((e.revealed?.[0] ?? 0) ^ (e.revealed?.[1] ?? 0) * 3 ^ (e.trk?.nextParts ?? 0) * 5);
    mix((e.root?.immuneUntil ?? 0) ^ (e.root?.grip ? 1 : 0) ^ (e.ks?.retreat === 'heal' ? 2 : 0));
    // Kniffe des Technoclans
    mix((e.haze ?? 0) ^ (e.mark?.until ?? 0) * 3 ^ (e.trk?.nextCall ?? 0) * 5 ^ (e.trk?.surge ?? 0) * 7 ^ (e.trk?.shotAt ?? 0) * 11);
  }
  for (const p of world.ksLane) for (const r of ROUTES) mix(p[r].orbit ^ p[r].rage * 3 ^ p[r].breaker * 5 ^ p[r].parcel * 7);
  for (const s of world.strikes) {
    mix(s.land * 2 + s.owner);
    mixFloat(s.pos.x);
    mixFloat(s.pos.y);
  }
  for (const s of [...world.flares, ...world.echoes]) {
    mix(('land' in s ? s.land : s.until) * 2 + s.owner);
    mixFloat(s.pos.x);
    mixFloat(s.pos.y);
  }
  for (const s of world.rebuilds) {
    mix(s.healer);
    mix(s.start);
    mixStr(s.unit);
    mixFloat(s.pos.x);
    mixFloat(s.pos.y);
  }
  for (const f of world.fusions) mix(f.id * 65536 + f.end);
  for (const f of world.flights) mix(f.land * 8 + f.owner);
  for (const f of world.groundFields) {
    mix(f.until * 2 + f.owner);
    mixFloat(f.pos.x);
    mixFloat(f.pos.y);
  }
  const einheiten = take();

  for (const e of world.entities) {
    const pr = e.producer;
    if (!pr) continue;
    mix(e.id);
    mixStr(pr.unit);
    mix(pr.level);
    mixFloat(pr.progress);
    mix(pr.paused ? 1 : 0);
    if (pr.job) {
      mixStr(pr.job.kind);
      mix(pr.job.doneTick);
    }
  }
  const fabriken = take();

  for (const s of world.siteStates) {
    mixFloat(s.progress);
    mix(s.owner === null ? 9 : s.owner);
  }
  const stationen = take();

  for (let i = 0; i < world.influence.length; i++) mixFloat(world.influence[i]!);
  const einfluss = take();

  mix(world.grid.version);
  for (let i = 0; i < world.dug.length; i++) if (world.dug[i]) mix(i * 4 + world.dug[i]!);
  const terrain = world.grid.terrain;
  for (let i = 0; i < terrain.length; i++) mix(terrain[i]!);
  // Besitz des Bodens und Boden unter dem Ödland: eine Abweichung fiele sonst erst beim nächsten Ruf oder nach dem Ödland auf.
  for (let i = 0; i < terrain.length; i++) if (world.formed[i] || world.wasteGround[i]) mix(i * 64 + world.formed[i]! * 16 + world.wasteGround[i]!);
  const gelaende = take();

  mix(world.rng.current);
  const zufall = take();

  return { spieler, einheiten, fabriken, stationen, einfluss, gelaende, zufall };
}

/** Ein Fingerabdruck über alle Bereiche. */
export function hashWorld(world: World): string {
  const parts = hashParts(world);
  return combineParts(HASH_PARTS.map((k) => parts[k]));
}

/** Gesamt-Fingerabdruck aus den Teilen (Reihenfolge HASH_PARTS). */
export function combineParts(parts: readonly string[]): string {
  let h = 0x811c9dc5;
  for (const s of parts) for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}
