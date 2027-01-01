import type * as THREE from 'three';
import type { Entity } from '../../sim/entity';
import { closeGuard, dashFactor, overclocking, resting } from '../../sim/systems/trMyriaden';
import { TRICK, hasTrick } from '../../sim/systems/tricks';
import type { PlayerId, Vec2 } from '../../sim/types';
import type { Flight, World } from '../../sim/world';
import { AWAY_GREEN, awayCanvas } from './anim';
import { pixelFrames } from './ksFx';
import type { KsEffects, KsStage, SquadView } from './ksFx';
import { Stamps, lazy, twin } from './ksFxMyr';
import { BURST_N, BURST_W, DUST, EARTH, FIRE, MAG, burstFrames, clamp, disc, dotFrames, waveFrames } from './ksPaintMyr';

/**
 * Kniff-Effekte der Myriaden (Regeln: trMyriaden.ts). Ein Zeichen je Verband, alles ruhig genug für 50 Verbände.
 * Farben: Gelb = Strom (Übertakten), Glutrot = heiße Rohre (Nahabwehr), Blau = Ruhe, Gelbgrün = Säure, Magenta = Myriaden-Technik.
 * Im Spiegel-Duell trägt die Technik der rechten Seite Grün; damit ihre Säure davon zu trennen ist, ist die linke dort magenta.
 */
const TAU = Math.PI * 2;
const AMBER = ['#ffffff', '#fff3a8', '#ffc23c', '#ff7a1e'];
const BLUE = ['#eaf6ff', '#a6d6ff', '#5f9cff', '#3460d8'];
/** Farbton der linken Säure im Spiegel-Duell. */
const ACID_HOME = 0.85;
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

/** Übertakten: gezackte Blitze schlagen aus dem Körper nach außen, dazwischen Pausen. */
const surgeFrames = (): HTMLCanvasElement[] => pixelFrames(52, 40, 12, (px, i) => {
  const beat = [0, 0, 1, -1, 2, 2, 3, -1, 4, 4, 5, -1][i]!;
  if (beat < 0) return;
  const bolts = [0, 1, 2].map((m) => {
    const a = beat * 1.9 + m * 2.2;
    return [0, 1, 2, 3, 4].map((k) => {
      const side = k === 0 ? 0 : (k % 2 ? 1 : -1) * (k === 4 ? 1 : 3.6);
      return [26 + Math.cos(a) * (4 + k * 5.2) - Math.sin(a) * side, 21 + (Math.sin(a) * (4 + k * 5.2) + Math.cos(a) * side) * 0.75] as const;
    });
  });
  for (const r of [1.7, 0.6]) for (const points of bolts) for (let k = 0; k < 4; k++) for (let t = 0; t < 1; t += 0.1) {
    const x = points[k]![0] + (points[k + 1]![0] - points[k]![0]) * t, y = points[k]![1] + (points[k + 1]![1] - points[k]![1]) * t;
    for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) if (Math.hypot(u, v) <= r) px(x + u, y + v, r > 1 ? '#a84a00' : k < 2 ? '#ffffff' : AMBER[1]!);
  }
});

/** Nahabwehr: glutroter Warnring am Rand des Umkreises, Keile zeigen nach innen und rücken vor. */
const zoneFrames = (): HTMLCanvasElement[] => disc(100, 8, (d, a, i) => {
  if (d > 99.5) return null;
  if (d > 94) return [d > 98 || d < 95.3 ? '#4a1206' : '#ff7a3a', 1];
  const at = Math.abs(((a * 16) % 1) - 0.5) * 39; // Abstand zur Keilmitte in Pixeln
  const tip = 91 - (i / 8) * 7;
  const rise = d - (tip - 9);
  if (rise > 0 && rise < 9 && at < rise * 0.75) return [at > rise * 0.75 - 1.3 ? '#4a1206' : '#ffb35a', 1 - (i / 8) * 0.55];
  return d > 78 ? ['#ff5a26', ((d - 78) / 16) * 0.28] : null;
});

/** Glühende Mündung, flackert leicht. */
const hotFrames = (): HTMLCanvasElement[] => disc(13, 4, (d, a, i) => {
  const e = d + Math.sin(a * 25 + i * 1.6) * 0.9;
  return e > 12.5 ? null : e < 4 ? ['#fff3c0', 1] : e < 6.5 ? ['#ffb04a', 0.95] : e < 9.5 ? ['#ff5a26', 0.6] : ['#c8321e', 0.3];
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
    px(x, y, ACID[d > 0.95 ? 4 : d > 0.84 ? 0 : swirl > 0.72 ? 1 : swirl < -0.6 ? 3 : 2]!, d > 0.84 ? 0.95 : 0.78);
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

/** In der Säure: Tropfen rinnen an den Figuren herunter, an den Füßen schäumt es. */
const drenchFrames = (): HTMLCanvasElement[] => pixelFrames(56, 48, 12, (px, i) => {
  for (let m = 0; m < 7; m++) {
    const q = (i / 12 + m * 0.37) % 1;
    const x = 7 + m * 6.8 + ((m * 5) % 3);
    const y = 16 + ((m * 7) % 9) + q * q * 18;
    for (let v = -6; v <= 3; v++) for (let u = -3; u <= 3; u++) {
      const w = v < 0 ? 0.3 + (v + 6) * 0.3 : 2.1 - v * 0.55;
      if (Math.abs(u) <= w + 1) px(x + u, y + v, Math.abs(u) > w || v === 3 ? ACID[4]! : u < 0 ? ACID[0]! : ACID[1]!, Math.min(1, (1 - q) * 3));
    }
  }
  for (let m = 0; m < 11; m++) {
    const q = (i / 12 + m * 0.29) % 1;
    const r = 1.5 + q * 3;
    const cx = 4 + m * 4.8, cy = 43 - ((m * 3) % 4) - q * 3;
    for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) {
      const d = Math.hypot(x, y);
      if (d <= r) px(cx + x, cy + y, d > r - 1.1 ? ACID[3]! : x < 0 && y < 0 ? ACID[0]! : ACID[1]!, q > 0.8 ? (1 - q) * 5 : 1);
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

/** Rollschild: Lichtbogen über die ganze getroffene Seite (rechts). */
const arcFrames = (): HTMLCanvasElement[] => pixelFrames(30, 60, 7, (px, i) => {
  const k = i / 6;
  for (let y = 0; y < 60; y++) for (let x = 0; x < 30; x++) {
    const d = Math.hypot(x + 1, y - 29.5);
    const edge = Math.abs(y - 29.5) / 29.5;
    const w = (1 - edge * edge) * (10 - 5 * k);
    if (d < 29.5 && d > 29.5 - w) px(x, y, d > 27.5 ? '#ffffff' : d > 29.5 - w * 0.6 ? MAG[1]! : MAG[2]!, 1 - k * k * 0.9);
  }
});

/** Rollschild: Panzerband aus Schildplatten, das vorn um die rollende Sphäre läuft. */
const beltFrames = (): HTMLCanvasElement[] => pixelFrames(72, 64, 8, (px, i) => {
  for (let x = 0; x < 72; x++) {
    const u = (x - 35.5) / 35;
    if (Math.abs(u) >= 1) continue;
    const a = Math.acos(u) / Math.PI; // 0 … 1 über die Vorderseite
    const mid = 30 + Math.sqrt(1 - u * u) * 11;
    const half = 2.5 + Math.sqrt(1 - u * u) * 2.6;
    const seam = (a * 6 + i / 8) % 1;
    for (let v = -Math.ceil(half); v <= half; v++) {
      const rim = v < -half + 1.4 || v > half - 1.4;
      px(x, mid + v, seam < 0.13 || v > half - 0.9 ? MAG[4]! : rim ? '#ffffff' : seam < 0.35 ? MAG[1]! : MAG[3]!, Math.min(1, (1 - Math.abs(u)) * 7));
    }
  }
});

// ------------------------------------------------------------------ Effekte

export function myriadenTrickEffects(stage: KsStage): KsEffects {
  const stamps = new Stamps(stage.scene);
  const crackle = lazy(crackleFrames);
  const hot = lazy(hotFrames);
  const clock = twin(clockFrames);
  const chunk = lazy(chunkFrames);
  const acids = [acidFrames, puffFrames([ACID[0]!, ACID[1]!, ACID[2]!])].map((make) => ({ plain: lazy(make), home: lazy(() => make().map((c) => awayCanvas(c, ACID_HOME))), away: lazy(() => make().map((c) => awayCanvas(c, AWAY_GREEN))) }));
  /** Wessen Säure? Ohne Spiegel-Duell immer gelbgrün. */
  const acidOf = (world: World, owner: PlayerId): 'plain' | 'home' | 'away' => (stage.away(world, owner) ? 'away' : stage.away(world, owner === 0 ? 1 : 0) ? 'home' : 'plain');
  const dust = lazy(puffFrames(DUST));
  const circle = twin(circleFrames);
  const bomb = twin(bombFrames);
  const shield = twin(arcFrames);
  const dot = twin(dotFrames);
  const wave = lazy(waveFrames(DUST));
  const pop = twin(() => burstFrames(36, FIRE, { n: 22, rise: 0.3 }));
  const earth = lazy(() => burstFrames(50, EARTH, { n: 28, rise: 0.12, shards: ['#8a6541', '#c79a5b'] }));
  const warm = [crackle, hot, () => clock(false), chunk, acids[0]!.plain, acids[1]!.plain, dust, () => circle(false), () => bomb(false), () => shield(false), wave, () => pop(false), earth];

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
  /** Kanonen mit Warnring und Drohnen mit Blitzen: wer dicht neben einem anderen steht, zeigt kein zweites Bild. */
  let zones: Entity[] = [];
  let surges: Entity[] = [];
  const apart = (list: Entity[], e: Entity, r: number): boolean => !list.some((o) => o.owner === e.owner && Math.hypot(o.pos.x - e.pos.x, o.pos.y - e.pos.y) < r);
  let tick = -1;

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
  const green = (w: World, owner: PlayerId) => stage.away(w, owner) && AWAY_GREEN;
  const soaked = (w: World, e: Entity): boolean => e.kind === 'unit' && w.groundFields.some((f) => f.owner !== e.owner && w.tick < f.until && Math.hypot(e.pos.x - f.pos.x, e.pos.y - f.pos.y) <= f.radius);
  const rolling = (w: World, e: Entity): boolean => e.defId === 'sphere' && Math.hypot(e.pos.x - e.prev.x, e.pos.y - e.prev.y) > 1e-3 && hasTrick(w, e.owner, 'rollShield');

  return {
    looks: [
      {
        id: 'myrRest', active: resting, frames: restFrames, fps: 5, where: 'ground', width: (v) => v.size + v.spread * 1.6, inS: 1.2, outS: 0.4,
        body: { tint: '#b4ccff' },
      },
      {
        // Witterung: nur, solange man ihn ohne den Hund nicht mehr sähe.
        id: 'myrScent', away: (w, e) => green(w, viewer(e)), active: (w, e) => !!e.revealed && w.tick < e.revealed[viewer(e)] && !stage.visible(w, e.pos.x, e.pos.y),
        from: (w, e) => e.revealed && e.revealed[viewer(e)] - TRICK.scent.seconds * w.tps,
        frames: scentFrames, fps: SCENT_FPS, where: 'ground', width: (v) => v.size * 1.3 + v.spread, inS: 0.3, outS: 0.5, body: { tint: '#f4b0f0' },
      },
      {
        id: 'myrGuard', active: closeGuard, frames: () => [], fps: 1, where: 'body', width: (v) => v.size, inS: 0.3, outS: 0.5, body: { tint: '#ffb48a' },
      },
      { id: 'myrZone', active: (_w, e) => zones.includes(e), frames: zoneFrames, fps: 10, where: 'ground', width: () => TRICK.closeGuard.radius * 2, inS: 0.25, outS: 0.4, alpha: 0.9 },
      { id: 'myrOver', active: overclocking, frames: () => [], fps: 1, where: 'body', width: (v) => v.size, inS: 0.1, outS: 0.3, body: { tint: '#ffc850' } },
      { id: 'myrSurge', active: (_w, e) => surges.includes(e), frames: surgeFrames, fps: 12, where: 'body', width: (v) => v.size * 1.2 + v.spread, inS: 0.1, outS: 0.3 },
      { id: 'myrSoaked', active: soaked, away: (w, e) => ({ plain: false, home: ACID_HOME, away: AWAY_GREEN })[acidOf(w, viewer(e))], frames: drenchFrames, fps: 12, where: 'body', width: (v) => v.size * 0.9 + v.spread, foot: 0.08, inS: 0.15, outS: 0.5, body: { tint: '#b4f04a' } },
      { id: 'myrBelt', active: rolling, away: (w, e) => green(w, e.owner), frames: beltFrames, fps: 14, where: 'body', width: (v) => v.size * 1.02, inS: 0.15, outS: 0.35 },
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
            if (v) stamps.up(clock(stage.away(world, ev.owner))[Math.floor(s * 14) % 12], v.cx, v.ground + v.fly + v.size * 1.6 + k * 0.2, v.front + 0.1, 0.44, { alpha: clamp((1 - k) * 4) });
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
        act(t + late, BURST_N / 18, (_k, s) => stamps.up(pop(stage.away(world, ev.owner))[Math.min(BURST_N - 1, Math.floor(s * 18))], ev.pos.x, h, ev.pos.y + 0.2, 0.75 * BURST_W, { foot: 0 }));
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
      if (world.tick !== tick) {
        tick = world.tick;
        // wer schon eins zeigt, behält es: sonst spränge das Bild im Schwarm hin und her
        zones = zones.filter((e) => e.alive && closeGuard(world, e));
        surges = surges.filter((e) => e.alive && overclocking(world, e));
        for (const e of world.entities) {
          if (!e.alive) continue;
          if (closeGuard(world, e) && !zones.includes(e) && apart(zones, e, 1.6)) zones.push(e);
          else if (overclocking(world, e) && !surges.includes(e) && apart(surges, e, 1.3)) surges.push(e);
        }
      }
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
          act(now, 0.5, (k) => {
            const v = stage.squad(h.id);
            if (v) stamps.up(shield(stage.away(world, e.owner))[Math.min(6, Math.floor(k * 7))], v.x + dir * v.size * (0.34 + 0.1 * k), v.ground + v.size * 0.46, v.y + 0.3, v.size * 0.56, { rot: dir < 0 ? Math.PI : 0 });
          });
          stage.pfx({ name: 'spark_mag', lift: 0, scale: 0.8, away: green(world, e.owner) }, world, e.pos.x + dir * 0.6, e.pos.y + 0.3, now, 0.7, dir < 0);
        }
        for (const a of acts) if (now >= a.start) a.paint(clamp((now - a.start) / a.life), (now - a.start) / tps);
        for (const f of world.groundFields) {
          if (!stage.visible(world, f.pos.x, f.pos.y)) continue;
          if (!pools.has(f)) pools.set(f, now);
          const left = (f.until - now) / tps;
          const [acid, steam] = acids.map((a) => a[acidOf(world, f.owner)]()) as [THREE.Texture[], THREE.Texture[]];
          const grow = clamp((now - pools.get(f)!) / (0.25 * tps));
          const h = stage.height(world, f.pos.x, f.pos.y);
          stamps.flat(acid[Math.floor((now / tps) * 10) % 16], f.pos.x, h, f.pos.y, f.radius * 2 * (0.35 + 0.65 * grow) * (0.75 + 0.25 * clamp(left / 0.7)), { alpha: clamp(left / 0.7) });
          // Blasen spritzen hoch; am Ende verdampft die Lache.
          const fading = left < 0.9;
          for (let m = 0; m < (fading ? 5 : 3); m++) {
            const q = (now / tps / 0.8 + m * (fading ? 0.2 : 0.33)) % 1;
            const a = m * 2.1 + Math.floor(now / tps / 0.8 + m * (fading ? 0.2 : 0.33)) * 1.7;
            stamps.up(steam[Math.floor(q * 6)], f.pos.x + Math.cos(a) * 0.6, h + 0.1 + q * (fading ? 0.9 : 0.8), f.pos.y + Math.sin(a) * 0.5 + 0.1, fading ? 0.5 : 0.42, { alpha: 0.85 * (1 - q * 0.6) * clamp(1 + left * 2) });
          }
        }
        for (const f of world.flights) {
          if (!f.volley) continue;
          const guest = stage.away(world, f.owner);
          const k = clamp((now - f.start) / (f.land - f.start));
          for (let i = 1; i <= 5; i++) if (k - i * 0.05 > 0) {
            const [x, h, y] = fan(f, k - i * 0.05);
            stamps.up(dot(guest)[0], x, h, y, 0.3 * (1 - i * 0.14), { alpha: 0.85 - i * 0.14 });
          }
          const [x, h, y] = fan(f, k);
          stamps.up(bomb(guest)[Math.floor(now) % 2], x, h, y + 0.02, 0.42, { rot: (f.to.x > f.from.x ? -1 : 1) * k * 7 });
        }
        for (const e of world.entities) {
          if (!e.alive || e.kind !== 'unit') continue;
          if (e.defId === 'myrcannon' && closeGuard(world, e)) {
            const v = stage.squad(e.id);
            if (v) pin(v, hot()[Math.floor((now / tps) * 12 + e.id) % 4], 0.45, 0.62, 0.62 + 0.06 * Math.sin(now * 0.7), true);
          } else if (e.defId === 'hound' && e.support && hasTrick(world, e.owner, 'wideCircle')) {
            const v = stage.squad(e.id);
            if (v) stamps.flat(circle(stage.away(world, e.owner))[Math.floor((now / tps) * 3) % 4], v.x, v.ground, v.y, e.support.radius * 2, { alpha: 0.5 });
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
      zones = [];
      surges = [];
      tick = -1;
      stamps.begin();
      stamps.end();
    },
  };
}
