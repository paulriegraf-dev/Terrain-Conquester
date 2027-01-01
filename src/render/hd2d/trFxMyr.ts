import type { Entity } from '../../sim/entity';
import { closeGuard, dashFactor, overclocking, resting } from '../../sim/systems/trMyriaden';
import { TRICK, hasTrick } from '../../sim/systems/tricks';
import type { Vec2 } from '../../sim/types';
import type { Flight, World } from '../../sim/world';
import { pixelFrames } from './ksFx';
import type { KsEffects, KsStage, SquadView } from './ksFx';
import { Stamps, lazy } from './ksFxMyr';
import { BURST_N, BURST_W, DUST, EARTH, FIRE, MAG, burstFrames, clamp, disc, dotFrames, waveFrames } from './ksPaintMyr';

/**
 * Kniff-Effekte der Myriaden (Regeln: trMyriaden.ts). Ein Zeichen je Verband, alles ruhig genug für 50 Verbände.
 * Farben: Bernstein = überdreht (Übertakten, Nahabwehr), Blau = Ruhe, Gelbgrün = Säure, Magenta = Myriaden-Technik.
 */
const TAU = Math.PI * 2;
const AMBER = ['#ffffff', '#fff3a8', '#ffc23c', '#ff7a1e'];
const BLUE = ['#eaf6ff', '#a6d6ff', '#5f9cff', '#3460d8'];
const ACID = ['#f8ffc0', '#d6f84a', '#98d424', '#5a9618', '#2d5614'];

// ------------------------------------------------------------------ gemalte Bilder

/** Ruhemodus: Lichtfleck am Boden, atmet langsam. */
const restFrames = (): HTMLCanvasElement[] => pixelFrames(40, 26, 16, (px, i) => {
  const b = 0.5 - 0.5 * Math.cos((i / 16) * TAU);
  for (let y = 0; y < 26; y++) for (let x = 0; x < 40; x++) {
    const d = Math.hypot((x - 19.5) / 20, (y - 12.5) / 13);
    if (d > 1) continue;
    if (d > 0.88) px(x, y, BLUE[1]!, 0.15 + 0.75 * b);
    else if (d < 0.35 + 0.5 * b || (x + y) % 2 === 0) px(x, y, BLUE[d < 0.4 ? 1 : 2]!, (1 - d) * (0.1 + 0.6 * b));
  }
});

/** Überdreht: Glutpunkt, aus dem alle paar Bilder ein Blitz und einzelne Funken springen. */
const crackleFrames = (): HTMLCanvasElement[] => pixelFrames(25, 25, 12, (px, i) => {
  const bolt = [0, 1, 6, 7].indexOf(i);
  if (bolt >= 0) for (const turn of [0, 2.3]) {
    const a = -0.7 + turn + bolt * 1.1;
    for (let r = 2; r < 11; r++) {
      const jag = ((r * 5 + i * 3) % 4) - 1.5;
      px(12 + Math.cos(a) * r - Math.sin(a) * jag, 12 + Math.sin(a) * r + Math.cos(a) * jag, AMBER[r < 5 ? 0 : 1]!);
    }
  }
  for (let m = 0; m < 4; m++) {
    const q = ((i / 12) * 2 + m * 0.25) % 1;
    const x = 12 + (m - 1.5) * 5 * q, y = 12 - 10 * q + 14 * q * q;
    px(x, y, AMBER[1 + Math.floor(q * 3)]!);
    if (q < 0.5) px(x + 1, y, AMBER[2]!);
  }
  const core = i % 3 === 0 ? 3 : 2;
  for (let y = -core; y <= core; y++) for (let x = -core; x <= core; x++) {
    const d = Math.abs(x) + Math.abs(y);
    if (d <= core) px(12 + x, 12 + y, AMBER[d]!);
  }
});

/** Uhr, deren Zeiger rückwärts läuft. */
const clockFrames = (): HTMLCanvasElement[] => pixelFrames(19, 19, 12, (px, i) => {
  for (let y = 0; y < 19; y++) for (let x = 0; x < 19; x++) {
    const d = Math.hypot(x - 9, y - 9);
    if (d > 9) continue;
    px(x, y, d > 7.9 ? '#2a1030' : d > 6.3 ? MAG[1]! : '#3a1744');
  }
  const a = -Math.PI / 2 - (i / 12) * TAU;
  for (let r = 0; r < 6; r++) {
    px(9 + Math.cos(a) * r, 9 + Math.sin(a) * r, '#ffffff');
    if (r < 4) px(9 + Math.cos(a / 3) * r, 9 + Math.sin(a / 3) * r, MAG[2]!);
  }
});

/** Zahnrad (Bild 0–3) und Blech (4–7), die sich im Flug drehen. */
const chunkFrames = (): HTMLCanvasElement[] => pixelFrames(13, 13, 8, (px, i) => {
  const turn = (i % 4) * (i < 4 ? Math.PI / 12 : Math.PI / 4);
  const inside = (x: number, y: number): boolean => {
    const u = x * Math.cos(turn) + y * Math.sin(turn), v = y * Math.cos(turn) - x * Math.sin(turn);
    if (i >= 4) return Math.abs(u) < 4.6 && Math.abs(v) < 2.1;
    const d = Math.hypot(u, v);
    return d > 1.3 && d < (Math.cos(Math.atan2(v, u) * 6) > 0 ? 5.4 : 3.9);
  };
  for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) {
    if (inside(x, y)) px(6 + x, 6 + y, !inside(x, y - 1) ? '#fff0c8' : x + y > 2 ? '#8a5a2c' : '#d99a48');
    else if (inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1)) px(6 + x, 6 + y, '#2a1510');
  }
});

/** Sprengladung mit glimmender Lunte. */
const bombFrames = (): HTMLCanvasElement[] => pixelFrames(13, 13, 2, (px, i) => {
  for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) {
    const d = Math.hypot(x, y - 1);
    if (d < 5.3) px(6 + x, 6 + y, d > 4.3 ? '#1c0c1e' : d > 3.4 ? MAG[3]! : x < -1 && y < 0 ? '#c9a2d6' : '#4a2452');
  }
  for (const [x, y] of [[6, 1], [7, 0], [6, 0], [5, 0], [6, 2]] as const) px(x, y, AMBER[i ? 1 : 2]!);
});

/** Säurelache: zackiger Rand, Blasen wachsen und platzen. */
const acidFrames = (): HTMLCanvasElement[] => pixelFrames(60, 60, 16, (px, i) => {
  for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) {
    const dx = x - 29.5, dy = y - 29.5;
    const a = Math.atan2(dy, dx);
    const d = Math.hypot(dx, dy) / (26.5 + 2 * Math.sin(3 * a + 1) + 1.6 * Math.sin(7 * a + 4));
    if (d > 1) continue;
    const swirl = Math.sin(dx * 0.33 + Math.sin(dy * 0.28 + (i / 16) * TAU) * 1.8);
    px(x, y, ACID[d > 0.93 ? 4 : d > 0.84 ? 1 : swirl > 0.72 ? 1 : swirl < -0.6 ? 3 : 2]!, d > 0.84 ? 0.95 : 0.78);
  }
  for (let m = 0; m < 9; m++) {
    const q = (i / 16 + m * 0.37) % 1;
    const a = m * 2.4, r = 5 + ((m * 7) % 17);
    const cx = 29.5 + Math.cos(a) * r, cy = 29.5 + Math.sin(a) * r;
    const size = q < 0.75 ? 1 + q * 4 : 4.6;
    for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) {
      const d = Math.hypot(x, y);
      if (q < 0.75 ? d <= size : Math.abs(d - size) < 0.6 && (x + y + m) % 2 === 0) px(cx + x, cy + y, d > size - 1 ? ACID[4]! : x < 0 && y < 0 ? ACID[0]! : ACID[1]!);
    }
  }
});

/** Dampf und Staub: ein Wölkchen, das aufgeht und zerfasert. */
const puffFrames = (ramp: string[]) => (): HTMLCanvasElement[] => pixelFrames(16, 14, 6, (px, i) => {
  const k = i / 5;
  for (const [x0, y0, r0] of [[5, 8, 3], [10, 7, 3.6], [7, 5, 2.6]] as const) {
    const r = r0 * (0.6 + 0.7 * k);
    for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) {
      if (Math.hypot(x, y) > r || (k > 0.5 && (x + y + i) % 2 === 0)) continue;
      px(x0 + x + (x0 - 7) * k * 0.5, y0 + y - k, ramp[y < -r * 0.3 ? 0 : y > r * 0.4 ? 2 : 1]!, 1 - k * 0.7);
    }
  }
});

/** Witterung: Spurring, der über die 8 s schmaler und blasser wird. */
const SCENT_FPS = 2;
const scentFrames = (): HTMLCanvasElement[] => disc(24, TRICK.scent.seconds * SCENT_FPS, (d, a, i) => {
  const k = i / (TRICK.scent.seconds * SCENT_FPS);
  return d > 21 + 2 * k && d < 24.5 && (a * 6 + i * 0.25) % 1 < 0.7 - 0.35 * k ? [MAG[k < 0.5 ? 1 : 2]!, 1 - k * 0.75] : null;
});

/** Weiter Kreis: dünner Strichring im Umkreis der Heilung, dreht sich langsam. */
const circleFrames = (): HTMLCanvasElement[] => disc(118, 4, (d, a, i) => (d > 114.5 && d < 117.8 && (a * 32 + i / 4) % 1 < 0.6 ? [MAG[1]!, 1] : null));

/** Rollschild: Lichtbogen auf der getroffenen Seite (rechts). */
const arcFrames = (): HTMLCanvasElement[] => pixelFrames(20, 40, 6, (px, i) => {
  const k = i / 5;
  for (let y = 0; y < 40; y++) for (let x = 0; x < 20; x++) {
    const d = Math.hypot(x, y - 19.5);
    const edge = Math.abs(y - 19.5) / 19.5;
    const w = (1 - edge) * (5 - 3 * k);
    if (d < 18.5 && d > 18.5 - w) px(x, y, d > 17.3 ? '#ffffff' : MAG[1 + Math.floor(k * 2)]!, 1 - k * 0.8);
  }
});

// ------------------------------------------------------------------ Effekte

export function myriadenTrickEffects(stage: KsStage): KsEffects {
  const stamps = new Stamps(stage.scene);
  const crackle = lazy(crackleFrames);
  const clock = lazy(clockFrames);
  const chunk = lazy(chunkFrames);
  const acid = lazy(acidFrames);
  const steam = lazy(puffFrames([ACID[0]!, ACID[1]!, ACID[2]!]));
  const dust = lazy(puffFrames(DUST));
  const circle = lazy(circleFrames);
  const bomb = lazy(bombFrames);
  const shield = lazy(arcFrames);
  const dot = lazy(dotFrames);
  const wave = lazy(waveFrames(DUST));
  const pop = lazy(() => burstFrames(36, FIRE, { n: 22, rise: 0.3 }));
  const earth = lazy(() => burstFrames(50, EARTH, { n: 28, rise: 0.12, shards: ['#8a6541', '#c79a5b'] }));
  const warm = [crackle, clock, chunk, acid, steam, dust, circle, bomb, shield, wave, pop, earth];

  let acts: { start: number; life: number; paint(k: number, s: number): void }[] = [];
  const act = (start: number, seconds: number, paint: (k: number, s: number) => void): void => void acts.push({ start, life: seconds * stage.tps(), paint });
  /** Zuletzt (Tick) je Verband: Teile geflogen, Staub aufgewirbelt, Schild geblitzt. */
  const last = new Map<string, number>();
  const ready = (key: string, now: number, seconds: number): boolean => {
    if (now - (last.get(key) ?? -1e9) < seconds * stage.tps()) return false;
    last.set(key, now);
    return true;
  };
  /** Treffer auf rollende Sphären, die noch unterwegs sind. */
  let hits: { at: number; id: number; from: Vec2 }[] = [];
  /** Säurelache → Bildzeit, in der sie zuerst zu sehen war. */
  const pools = new WeakMap<object, number>();

  /** Bild an einem Punkt der ersten Figur (Anteil ihrer Größe: in Blickrichtung, über dem Fußpunkt). */
  const pin = (v: SquadView, t: ReturnType<typeof crackle>[number] | undefined, fx: number, fy: number, w: number, add = false): void =>
    stamps.up(t, v.x, v.ground + v.fly, v.y + 0.06, w, { add, side: 0.5 - (fx * v.dir * v.size) / w, foot: 0.5 - (fy * v.size) / w });

  /** Teile fliegen zum Verband (folgen ihm), danach `done`. */
  const fly = (from: Vec2, id: number, n: number, start: number, world: World): void => {
    for (let m = 0; m < n; m++) act(start + m * 1.5, 0.5, (k) => {
      const v = stage.squad(id);
      if (!v) return;
      const x0 = from.x + Math.cos(m * 2.4 + id) * 0.45, y0 = from.y + Math.sin(m * 2.4 + id) * 0.45;
      const h0 = stage.height(world, from.x, from.y) + 0.25;
      const q = k * k * (3 - 2 * k);
      stamps.up(chunk()[(m % 2) * 4 + (Math.floor(k * 9) % 4)], x0 + (v.cx - x0) * q, h0 + (v.ground + v.fly + v.size * 0.4 - h0) * q + (0.55 + 0.25 * ((m + id) % 3)) * 4 * k * (1 - k), y0 + (v.front - y0) * q + 0.1, 0.32);
    });
  };

  /** Ort einer Ladung des Bündelwurfs: die vier Bögen fächern quer zum Wurf auf. */
  const fan = (f: Flight, k: number): [number, number, number] => {
    const dx = f.to.x - f.from.x, dy = f.to.y - f.from.y;
    const len = Math.hypot(dx, dy) || 1;
    const side = (f.volley! - 2.5) * 0.75 * 4 * k * (1 - k);
    return [f.from.x + dx * k - (dy / len) * side, 0.5 + 4 * (1 + len * 0.08) * k * (1 - k) * (1 - 0.13 * (f.volley! - 2.5)), f.from.y + dy * k + (Math.abs(dx) / len) * side];
  };

  const viewer = (e: Entity): 0 | 1 => (e.owner === 0 ? 1 : 0);

  return {
    looks: [
      {
        id: 'myrRest', active: resting, frames: restFrames, fps: 5, where: 'ground', width: (v) => v.size + v.spread * 1.6, inS: 1.2, outS: 0.4,
        body: { tint: '#b4ccff' },
      },
      {
        // Witterung: nur, solange man ihn ohne den Hund nicht mehr sähe.
        id: 'myrScent', active: (w, e) => !!e.revealed && w.tick < e.revealed[viewer(e)] && !stage.visible(w, e.pos.x, e.pos.y),
        from: (w, e) => e.revealed && e.revealed[viewer(e)] - TRICK.scent.seconds * w.tps,
        frames: scentFrames, fps: SCENT_FPS, where: 'ground', width: (v) => v.size * 1.3 + v.spread, inS: 0.3, outS: 0.5, body: { tint: '#f4b0f0' },
      },
      {
        id: 'myrGuard', active: closeGuard, frames: () => [], fps: 1, where: 'body', width: (v) => v.size, inS: 0.3, outS: 0.5, body: { tint: '#ffd2a0' },
      },
    ],

    event(ev, world) {
      const t = ev.tick;
      if (ev.type === 'parts') {
        if (!stage.visible(world, ev.to.x, ev.to.y) || !ready(`parts${ev.entity}`, t, 1)) return;
        const spare = ev.what === 'spare';
        fly(ev.from, ev.entity, spare ? 7 : 2, t, world);
        const arrive = t + 0.6 * stage.tps();
        if (spare) {
          // Die Teile werden angeschweißt: Funken an drei Stellen.
          for (let m = 0; m < 3; m++) act(arrive + m * 3, 0.5, (_k, s) => {
            const v = stage.squad(ev.entity);
            if (v) pin(v, crackle()[Math.floor(s * 20) % 12], [0.18, -0.2, 0.02][m]!, [0.3, 0.42, 0.62][m]!, 0.7, true);
          });
          stage.sound('myr-clank', world, ev.to.x, ev.to.y);
        } else if (ready(`clock${Math.round(ev.to.x / 2)},${Math.round(ev.to.y / 2)}`, t, 1)) {
          // Eine Uhr je 2×2 Kacheln: im dichten Schwarm gingen sonst zehn auf einmal auf.
          act(arrive, 1, (k, s) => {
            const v = stage.squad(ev.entity);
            if (v) stamps.up(clock()[Math.floor(s * 14) % 12], v.cx, v.ground + v.fly + v.size * 1.6 + k * 0.2, v.front + 0.1, 0.44, { alpha: clamp((1 - k) * 4) });
          });
        }
      } else if (ev.type === 'land' && ev.unit === 'taunter' && hasTrick(world, ev.owner, 'longThrow')) {
        // Weitwurf: schlägt hart auf.
        const h = stage.height(world, ev.pos.x, ev.pos.y);
        act(t, BURST_N / 15, (_k, s) => stamps.up(earth()[Math.min(BURST_N - 1, Math.floor(s * 15))], ev.pos.x, h, ev.pos.y - 0.2, 1.3 * BURST_W, { foot: 0 }));
        act(t, 0.55, (k) => stamps.flat(wave()[Math.min(11, Math.floor(k * 12))], ev.pos.x, h, ev.pos.y, 3.8));
        stage.sound('hit-boom', world, ev.pos.x, ev.pos.y, true);
      } else if (ev.type === 'land' && ev.unit === 'bomber' && hasTrick(world, ev.owner, 'volley')) {
        const h = stage.height(world, ev.pos.x, ev.pos.y);
        const late = ((ev.pos.x * 7 + ev.pos.y * 13) % 1) * 3;
        act(t + late, BURST_N / 18, (_k, s) => stamps.up(pop()[Math.min(BURST_N - 1, Math.floor(s * 18))], ev.pos.x, h, ev.pos.y + 0.2, 0.75 * BURST_W, { foot: 0 }));
      } else if (ev.type === 'shot' && ev.target !== undefined) {
        const s = world.get(ev.target);
        if (s?.defId === 'sphere' && hasTrick(world, s.owner, 'rollShield')) hits.push({ at: ev.land ?? t, id: s.id, from: ev.from });
      }
    },

    shot(world, ev, shot) {
      // Bündelwurf: die vier Ladungen zeichnet update, das einzelne Geschoss des Ereignisses entfällt.
      if (ev.unit === 'bomber' && hasTrick(world, ev.owner, 'volley')) shot.obj.scale.setScalar(1e-3);
    },

    update(world, now, shown) {
      const tps = stage.tps();
      if (warm.length > 0 && world.players.some((p) => p.faction.id === 'myriaden')) warm.pop()!();
      stamps.begin();
      acts = acts.filter((a) => now < a.start + a.life);
      const due = hits.filter((h) => now >= h.at);
      if (due.length > 0) hits = hits.filter((h) => now < h.at);
      if (shown) {
        for (const h of due) {
          const e = world.get(h.id);
          if (!e?.alive || Math.hypot(e.pos.x - e.prev.x, e.pos.y - e.prev.y) < 1e-3 || !ready(`roll${h.id}`, now, 0.3)) continue;
          const dir = h.from.x < e.pos.x ? -1 : 1;
          act(now, 0.35, (k) => {
            const v = stage.squad(h.id);
            if (v) stamps.up(shield()[Math.min(5, Math.floor(k * 6))], v.x + dir * v.size * (0.3 + 0.08 * k), v.ground + v.size * 0.42, v.y + 0.3, v.size * 0.42, { rot: dir < 0 ? Math.PI : 0 });
          });
          stage.pfx({ name: 'spark_mag', lift: 0, scale: 0.5 }, world, e.pos.x + dir * 0.6, e.pos.y + 0.3, now, 0.7, dir < 0);
        }
        for (const a of acts) if (now >= a.start) a.paint(clamp((now - a.start) / a.life), (now - a.start) / tps);
        for (const f of world.groundFields) {
          if (!stage.visible(world, f.pos.x, f.pos.y)) continue;
          if (!pools.has(f)) pools.set(f, now);
          const left = (f.until - now) / tps;
          const grow = clamp((now - pools.get(f)!) / (0.25 * tps));
          const h = stage.height(world, f.pos.x, f.pos.y);
          stamps.flat(acid()[Math.floor((now / tps) * 10) % 16], f.pos.x, h, f.pos.y, f.radius * 2 * (0.35 + 0.65 * grow) * (0.75 + 0.25 * clamp(left / 0.7)), { alpha: clamp(left / 0.7) });
          // Blasen spritzen hoch; am Ende verdampft die Lache.
          const fading = left < 0.9;
          for (let m = 0; m < (fading ? 5 : 3); m++) {
            const q = (now / tps / 0.8 + m * (fading ? 0.2 : 0.33)) % 1;
            const a = m * 2.1 + Math.floor(now / tps / 0.8 + m * (fading ? 0.2 : 0.33)) * 1.7;
            stamps.up(steam()[Math.floor(q * 6)], f.pos.x + Math.cos(a) * 0.6, h + 0.1 + q * (fading ? 0.9 : 0.45), f.pos.y + Math.sin(a) * 0.5 + 0.1, fading ? 0.5 : 0.3, { alpha: 0.85 * (1 - q * 0.6) * clamp(1 + left * 2) });
          }
        }
        for (const f of world.flights) {
          if (!f.volley) continue;
          const k = clamp((now - f.start) / (f.land - f.start));
          for (let i = 1; i <= 5; i++) if (k - i * 0.05 > 0) {
            const [x, h, y] = fan(f, k - i * 0.05);
            stamps.up(dot()[0], x, h, y, 0.3 * (1 - i * 0.14), { alpha: 0.85 - i * 0.14 });
          }
          const [x, h, y] = fan(f, k);
          stamps.up(bomb()[Math.floor(now) % 2], x, h, y + 0.02, 0.42, { rot: (f.to.x > f.from.x ? -1 : 1) * k * 7 });
        }
        for (const e of world.entities) {
          if (!e.alive || e.kind !== 'unit') continue;
          if (e.defId === 'drone' ? overclocking(world, e) : e.defId === 'myrcannon' && closeGuard(world, e)) {
            const v = stage.squad(e.id);
            const t = crackle()[Math.floor((now / tps) * 12 + e.id * 5) % 12];
            if (v) pin(v, t, e.defId === 'drone' ? 0.42 : 0.45, e.defId === 'drone' ? 0.36 : 0.62, e.defId === 'drone' ? 0.75 : 1.2, true);
          } else if (e.defId === 'hound' && e.support && hasTrick(world, e.owner, 'wideCircle')) {
            const v = stage.squad(e.id);
            if (v) stamps.flat(circle()[Math.floor((now / tps) * 3) % 4], v.x, v.ground, v.y, e.support.radius * 2, { alpha: 0.5 });
          } else if (e.defId === 'bomber' && !e.mine && dashFactor(world, e, e.weapon && world.get(e.weapon.targetId)) > 1 && (e.pos.x !== e.prev.x || e.pos.y !== e.prev.y)) {
            const v = stage.squad(e.id);
            if (!v || !ready(`dash${e.id}`, now, 0.07)) continue;
            const { x, y, ground } = v;
            const up = (e.id + Math.floor(now)) % 3;
            act(now, 0.55, (k) => stamps.up(dust()[Math.min(5, Math.floor(k * 6))], x, ground + 0.12 + k * 0.25 + up * 0.05, y - 0.05 + up * 0.08, 0.5 + 0.35 * k));
          }
        }
      }
      stamps.end();
    },

    clear() {
      acts = [];
      hits = [];
      last.clear();
      stamps.begin();
      stamps.end();
    },
  };
}
