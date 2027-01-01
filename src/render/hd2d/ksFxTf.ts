import * as THREE from 'three';
import { hasKeystone } from '../../sim/systems/keystone';
import { gripped } from '../../sim/systems/ksTerraformer';
import type { Entity } from '../../sim/entity';
import type { World } from '../../sim/world';
import type { PlayerId } from '../../sim/types';
import { AWAY_VIOLET, awayCanvas } from './anim';
import type { Away } from './anim';
import { pixelFrames, pixelTexture } from './ksFx';
import type { KsEffects, KsStage, SquadView } from './ksFx';

/**
 * Schlussstein-Effekte der Terra-Former, alle in Code gemalt (rund 35 Pixel je Kachel wie die Figuren):
 * Wurzelgriff = Wurzeln umklammern die Figuren, Heimkehr = Laubwind auf dem Rückweg und heilendes Gras, Erschütterung = Ring mit
 * Rissen und hüpfenden Steinen, Versinken = Strudel, in dem die Figuren einsinken, Vereisung = Eiskruste, die am Ende zerspringt.
 * Im Spiegel-Duell ist alles, was die rechte Seite auslöst, violett (s. violetOf).
 */

export type Px = (x: number, y: number, color: string, alpha?: number) => void;
export const TAU = Math.PI * 2;
/** Streuung für die Malerei (0–1, immer gleich). */
export const rnd = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
export const disc = (px: Px, cx: number, cy: number, r: number, color: string, alpha = 1): void => {
  for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if (Math.hypot(x - cx, y - cy) <= r) px(x, y, color, alpha);
};
/** Auswärtsfarbe im Spiegel-Duell: `own` für Zeichen an eigenen Verbänden, `foe` für das, was ein Gegner an ihnen auslöst. */
export const violetOf = (stage: KsStage) => {
  const by = (w: World, owner: PlayerId): Away => stage.away(w, owner) && AWAY_VIOLET;
  return { by, own: (w: World, e: Entity): Away => by(w, e.owner), foe: (w: World, e: Entity): Away => by(w, e.owner === 0 ? 1 : 0) };
};
export const across = (v: SquadView): number => v.size * 0.95 + v.spread;

/** Eine Wurzel entlang einer Kurve (kubisch), unten dick, oben spitz; `sway` lässt sie zittern. */
function rootLine(px: Px, p: readonly number[], thick: number, sway: number, leaf: boolean): void {
  const at = (t: number): [number, number] => {
    const u = 1 - t;
    const f = (i: number): number => u * u * u * p[i]! + 3 * u * u * t * p[i + 2]! + 3 * u * t * t * p[i + 4]! + t * t * t * p[i + 6]!;
    return [f(0) + sway * t * t, f(1) + sway * 0.4 * t];
  };
  for (const pass of [0, 1, 2]) for (let k = 0; k <= 60; k++) {
    const t = k / 60;
    const [x, y] = at(t);
    const r = thick * (1 - t * 0.75) * 0.5;
    if (pass === 0) disc(px, x, y, r + 1, '#24150a');
    else if (pass === 1) disc(px, x, y, r, k % 8 < 2 ? '#46301c' : '#6f5032');
    else if (r > 0.9) {
      px(x - r * 0.5, y - r * 0.5, '#b39468');
      if (k % 11 < 4) px(x + r * 0.3, y - r * 0.6, '#79b83a'); // Moos
    }
  }
  if (leaf) {
    const [x, y] = at(1);
    // zwei Blätter
    for (const [side, rows] of [[1, [2, 4, 5, 4, 2]], [-1, [2, 3, 4, 2, 1]]] as const) rows.forEach((w, q) => {
      for (let d = -1; d <= w; d++) px(x + side * (q + d * 0.4), y - 1 - q * 0.5 - d + w * 0.5, d === -1 || d === w ? '#1d3a10' : d > w * 0.5 ? '#b6f06a' : '#5fa52c');
    });
  }
}

const gripFrames = (): HTMLCanvasElement[] => pixelFrames(72, 54, 8, (px, i) => {
  const s = (n: number): number => Math.sin((i / 8) * TAU + n) * 1.4;
  rootLine(px, [9, 53, -4, 34, 6, 2, 31, 10], 9, s(0), true);
  rootLine(px, [64, 53, 78, 40, 66, 14, 44, 22], 8, s(2), true);
  rootLine(px, [24, 53, 10, 38, 34, 44, 50, 33], 7, s(4), true);
  rootLine(px, [47, 53, 66, 46, 44, 30, 26, 27], 6, s(1), false);
  rootLine(px, [14, 53, 20, 44, 8, 36, 17, 26], 5, s(5), true);
  rootLine(px, [56, 53, 50, 45, 62, 40, 57, 31], 5, s(6), false);
  rootLine(px, [3, 53, -2, 48, -1, 38, 4, 33], 4, s(5), true);
  rootLine(px, [69, 53, 73, 48, 72, 40, 66, 37], 4, s(3), true);
  for (let x = 1; x < 71; x++) { // aufgebrochene Erde am Fuß
    const h = 2 + 5 * (0.4 + 0.6 * rnd(x >> 2)) * Math.sin(((x - 1) / 70) * Math.PI);
    for (let y = 0; y < h; y++) px(x, 53 - y, y > h - 1.5 ? '#a87f4b' : (x * 3 + y * 5) % 7 === 0 ? '#70481f' : '#3a2412');
  }
});

/** Aufgerissener Boden mit grünem Leuchten in den Rissen. */
const soilFrames = (): HTMLCanvasElement[] => pixelFrames(72, 52, 8, (px, i) => {
  const glow = ['#3f7d22', '#5fb032', '#8fe04c', '#c4ff7c', '#8fe04c', '#5fb032', '#3f7d22', '#35691d'];
  for (let y = 0; y < 52; y++) for (let x = 0; x < 72; x++) {
    const d = Math.hypot((x - 35.5) / 35, (y - 25.5) / 25) + 0.1 * rnd((x >> 2) * 7 + (y >> 2) * 31);
    if (d < 0.95) px(x, y, d > 0.84 ? '#6b4a28' : '#2b1a0d', 0.9);
  }
  for (let c = 0; c < 9; c++) {
    let a = (c / 9) * TAU + rnd(c);
    let x = 35.5;
    let y = 25.5;
    for (let k = 0; k < 34; k++) {
      if (k % 5 === 4) a += (rnd(c * 17 + k) - 0.5) * 1.4;
      x += Math.cos(a);
      y += Math.sin(a) * 0.72;
      px(x, y, glow[(i + 8 - (k >> 2)) % 8]!);
      px(x + 1, y, glow[(i + 8 - (k >> 2)) % 8]!, 0.6);
    }
  }
});

/** Eiskristall: Zacke von (x, y) mit Höhe h und Neigung. */
function crystal(px: Px, x: number, y: number, h: number, w: number, lean: number): void {
  for (let k = 0; k <= h; k++) {
    const t = k / h;
    const half = Math.max(0.4, w * (t < 0.65 ? 1 : (1 - t) / 0.35)) / 2;
    const cx = x + lean * t;
    const a = Math.round(cx - half);
    const b = Math.round(cx + half);
    px(a - 1, y - k, '#1f4f86');
    px(b + 1, y - k, '#1f4f86');
    for (let q = a; q <= b; q++) px(q, y - k, q - a < (b - a) * 0.35 ? '#e6f9ff' : q - a < (b - a) * 0.7 ? '#9fdcfa' : '#5aa6de', 0.9);
  }
  px(x + lean, y - h - 1, '#1f4f86');
}

const iceFrames = (): HTMLCanvasElement[] => pixelFrames(72, 50, 8, (px, i) => {
  const list = [[10, 15, 6, -4], [62, 17, 6, 4], [20, 26, 7, -4], [53, 24, 7, 4], [3, 8, 4, -2], [69, 9, 4, 2], [30, 14, 6, -1], [43, 17, 6, 2], [36, 9, 5, 0]] as const;
  for (const [x, h, w, lean] of list) crystal(px, x, 49, h, w, lean);
  for (let x = 2; x < 70; x++) px(x, 49 - (rnd(x) < 0.4 ? 1 : 0), '#d9f4ff');
  // Glanz wandert von Kristall zu Kristall
  const [gx, gh, , gl] = list[(i >> 1) % 4]!;
  const r = i % 2 === 0 ? 2 : 3;
  for (let d = -r; d <= r; d++) {
    px(gx + gl * 0.7 + d, 49 - gh * 0.7, '#ffffff');
    px(gx + gl * 0.7, 49 - gh * 0.7 + d, '#ffffff');
  }
  for (let k = 0; k < 7; k++) { // Schneeflimmern
    const t = (i / 8 + rnd(k)) % 1;
    px(8 + rnd(k + 20) * 56, 6 + t * 34, '#ffffff', Math.sin(t * Math.PI));
  }
});

const frostFrames = (): HTMLCanvasElement[] => pixelFrames(64, 44, 1, (px) => {
  for (let y = 0; y < 44; y++) for (let x = 0; x < 64; x++) {
    const a = Math.atan2(y - 21.5, x - 31.5);
    const d = Math.hypot((x - 31.5) / 31, (y - 21.5) / 21) + 0.14 * Math.abs(Math.sin(a * 5 + 1)) + 0.05 * rnd(x * 3 + y * 91);
    if (d < 1) px(x, y, d > 0.9 ? '#ffffff' : (x * 5 + y * 3) % 13 === 0 ? '#ffffff' : d > 0.6 ? '#bfe6fb' : '#9fd2f2', d > 0.9 ? 0.9 : 0.7);
  }
});

const poolFrames = (): HTMLCanvasElement[] => pixelFrames(72, 52, 12, (px, i) => {
  for (let y = 0; y < 52; y++) for (let x = 0; x < 72; x++) {
    const dx = (x - 35.5) / 35;
    const dy = (y - 25.5) / 25;
    const d = Math.hypot(dx, dy) + 0.05 * Math.sin(Math.atan2(dy, dx) * 5);
    if (d > 1) continue;
    // Strudel: Arme drehen sich nach innen
    const arm = (Math.atan2(dy, dx) / TAU) * 3 + d * 2.2 + i / 12;
    const k = ((arm % 1) + 1) % 1;
    px(x, y, d > 0.93 ? '#d2a566' : d > 0.86 ? '#8c6236' : k < 0.16 ? '#c2935a' : k < 0.34 ? '#85592f' : d < 0.4 ? '#22140a' : '#4b2f18');
  }
});

/** Schlammrand vor den Füßen mit Blasen, die aufsteigen und platzen. */
const sinkFrames = (): HTMLCanvasElement[] => pixelFrames(72, 30, 12, (px, i) => {
  for (let x = 2; x < 70; x++) {
    const edge = Math.sin(((x - 2) / 68) * Math.PI);
    const h = 3 + edge * 5 + 2 * Math.sin(x * 0.35 + (i / 12) * TAU) + 1.2 * Math.sin(x * 0.8 - (i / 12) * TAU);
    for (let y = 0; y < h; y++) px(x, 29 - y, y > h - 1.5 ? '#d2a566' : y > h - 3 ? '#9a6c3c' : '#5b3a1d');
  }
  for (let b = 0; b < 6; b++) {
    const t = (i / 12 + b / 6) % 1;
    const x = 10 + ((b * 23) % 54);
    const y = 20 - t * 8;
    if (t < 0.7) {
      const r = 1.5 + t * 3.5;
      disc(px, x, y, r + 1, '#2f1c0d');
      disc(px, x, y, r, '#a3743f');
      disc(px, x - r * 0.3, y - r * 0.3, r * 0.45, '#eac892');
    } else for (let a = 0; a < 7; a++) { // geplatzt
      const q = (a / 7) * TAU;
      const r = 4 + (t - 0.7) * 22;
      disc(px, x + Math.cos(q) * r, y + Math.sin(q) * r * 0.8, 0.8, '#d2a566');
    }
  }
});

const meadowFrames = (): HTMLCanvasElement[] => pixelFrames(64, 44, 8, (px, i) => {
  const glow = 0.5 + 0.5 * Math.sin((i / 8) * TAU);
  for (let y = 0; y < 44; y++) for (let x = 0; x < 64; x++) {
    const d = Math.hypot((x - 31.5) / 31, (y - 21.5) / 21);
    if (d > 1) continue;
    if (d > 0.9) px(x, y, '#e3ff9a', 0.95);
    else if (Math.abs(d - (0.25 + (i / 8) * 0.6)) < 0.05) px(x, y, '#c8ff7a', 0.8);
    else px(x, y, (x * 7 + y * 11) % 17 < 2 ? '#a8ec58' : '#56a82e', 0.45 + 0.2 * glow);
  }
});

/** Wogende Halme vor den Figuren und aufsteigende Heilzeichen. */
const healFrames = (): HTMLCanvasElement[] => pixelFrames(72, 62, 12, (px, i) => {
  for (let b = 0; b < 26; b++) {
    const x = 4 + b * 2.5 + rnd(b) * 1.5;
    const h = 7 + rnd(b + 40) * 9 * (0.6 + Math.abs(b - 12.5) / 20);
    for (let k = 0; k < h; k++) {
      const t = k / h;
      const sx = x + Math.sin((i / 12) * TAU + b * 0.7) * 2.2 * t * t;
      px(sx + 1, 61 - k, '#1f4a14');
      px(sx, 61 - k, t > 0.7 ? '#d6ff86' : t > 0.35 ? '#7fd03c' : '#3f8a24');
    }
  }
  for (let s = 0; s < 6; s++) {
    const t = (i / 12 + s / 6) % 1;
    const x = Math.round(9 + ((s * 29) % 54) + Math.sin(t * 5 + s) * 2);
    const y = Math.round(44 - t * 40);
    const a = Math.min(1, (1 - t) * 2.5);
    const big = s % 2 === 0 ? 3 : 2;
    for (let d = -big; d <= big; d++) for (const w of [-1, 0, 1]) {
      px(x + d, y + w, '#1d5a1a', a);
      px(x + w, y + d, '#1d5a1a', a);
    }
    for (let d = -big + 1; d < big; d++) {
      px(x + d, y, '#e9ffb0', a);
      px(x, y + d, '#e9ffb0', a);
    }
  }
});

/** Laubwind hinter einem Verband, der heimkehrt (läuft nach links; gespiegelt für die andere Seite). */
const windFrames = (flip: boolean): HTMLCanvasElement[] => pixelFrames(92, 46, 8, (raw, i) => {
  const px: Px = (x, y, c, a) => raw(flip ? 91 - Math.round(x) : x, y, c, a);
  for (let s = 0; s < 6; s++) {
    const t = (i / 8 + s * 0.37) % 1;
    const y0 = 6 + s * 6.5;
    const len = 16 + rnd(s) * 14;
    const x0 = 40 + t * 30;
    for (let k = 0; k < len; k++) {
      const a = Math.min(1, 1.6 * (1 - k / len)) * Math.min(1, 3 * (1 - t));
      const y = y0 + Math.sin((x0 + k) * 0.13 + s) * 2.5;
      px(x0 + k, y + 1, '#2f6a1a', a);
      px(x0 + k, y, k < len * 0.6 ? '#f2ffd0' : '#a8ec58', a);
    }
  }
  for (let l = 0; l < 10; l++) {
    const t = (i / 8 + l / 10) % 1;
    const x = 38 + t * 50;
    const y = 8 + rnd(l + 9) * 32 + Math.sin(t * 8 + l) * 4;
    const a = Math.min(1, 4 * (1 - t));
    const turn = (i + l) % 4 < 2 ? 1 : -1;
    for (const [dx, dy, c] of [[-2, 0, '#1d3a10'], [2, 0, '#1d3a10'], [0, 1, '#1d3a10'], [0, -1, '#1d3a10'], [-1, 0, '#5fa52c'], [0, 0, '#8be04a'], [1, 0, '#d6ff86'], [1, -1, '#8be04a'], [-1, 1, '#5fa52c']] as const) px(x + dx, y + dy * turn, c, a);
  }
});

/** Gras, das hinter den Heimkehrern aufschießt und wieder vergeht. */
const TUFT_N = 10;
const tuftFrames = (): HTMLCanvasElement[] => pixelFrames(34, 20, TUFT_N, (px, i) => {
  const t = (i + 0.5) / TUFT_N;
  const grow = t < 0.25 ? t / 0.25 : t > 0.6 ? (1 - t) / 0.4 : 1;
  for (let b = 0; b < 13; b++) {
    const x = 3 + b * 2.3;
    const h = (6 + rnd(b + 2) * 11 * (1 - Math.abs(b - 6) / 10)) * grow;
    for (let k = 0; k < h; k++) {
      const q = k / h;
      const sx = x + (b - 6) * 0.35 * q + Math.sin(i * 0.9 + b) * q;
      px(sx + 1, 19 - k, '#1f4a14');
      px(sx, 19 - k, q > 0.7 ? '#e3ff9a' : q > 0.35 ? '#7fd03c' : '#3f8a24');
    }
    if (b % 4 === 1 && grow > 0.8) disc(px, x + (b - 6) * 0.35, 19 - h, 1.2, '#fff7c2');
  }
});

/** Erschütterung am Boden: Ring läuft nach außen, Risse bleiben kurz stehen. */
const QUAKE_N = 12;
const quakeFrames = (): HTMLCanvasElement[] => pixelFrames(112, 112, QUAKE_N, (px, i) => {
  const t = (i + 1) / QUAKE_N;
  const fade = t < 0.6 ? 1 : (1 - t) / 0.4;
  const open = Math.min(1, t * 2.4);
  for (let c = 0; c < 9; c++) {
    let a = (c / 9) * TAU + rnd(c) * 0.5;
    let x = 55.5;
    let y = 55.5;
    const len = (34 + rnd(c + 5) * 18) * open;
    for (let k = 0; k < len; k++) {
      if (k % 7 === 6) a += (rnd(c * 31 + k) - 0.5) * 1.3;
      x += Math.cos(a);
      y += Math.sin(a);
      const w = k < len * 0.5 ? 1 : 0;
      for (let q = -w; q <= w; q++) px(x + q, y, '#1a120c', fade);
      px(x + w + 1, y, '#a89878', fade * 0.8);
    }
  }
  const r = 54 * (1 - (1 - t) * (1 - t));
  const band = 13 * (1 - t) + 3;
  for (let y = 0; y < 112; y++) for (let x = 0; x < 112; x++) {
    const d = Math.hypot(x - 55.5, y - 55.5) + 1.5 * Math.sin(Math.atan2(y - 55.5, x - 55.5) * 9);
    if (d > r || d < r - band) continue;
    const q = (r - d) / band;
    if (q > 0.55 && (x + y) % 2 === 0) continue;
    px(x, y, q < 0.25 ? '#fff3d2' : q < 0.6 ? '#dcc59a' : '#a68c64', Math.min(1, (1 - t) * 2.8) * (1 - q * 0.3));
  }
});

/** Steine, die der Ring hochwirft. */
const rockFrames = (): HTMLCanvasElement[] => pixelFrames(112, 60, QUAKE_N, (px, i) => {
  const t = (i + 0.5) / QUAKE_N;
  for (let k = 0; k < 13; k++) {
    const side = (k / 12) * 2 - 1;
    const delay = Math.abs(side) * 0.25;
    const u = (t - delay) / (1 - delay);
    if (u <= 0 || u >= 1) continue;
    const x = 56 + side * (26 + 26 * u);
    const y = 54 - 4 * u * (1 - u) * (16 + rnd(k) * 30) + (k % 3) * 2;
    const r = 1.6 + rnd(k + 7) * 2.2;
    const turn = u * 5 + k;
    for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) { // kantiger Brocken, dreht sich
      const a = Math.atan2(dy, dx) + turn;
      const d = Math.hypot(dx, dy) * (1 + 0.22 * Math.cos(a * 3) + 0.12 * Math.cos(a * 5 + k));
      if (d <= r + 1) px(x + dx, y + dy, d > r ? '#1f1a14' : dx + dy < -r * 0.7 ? '#b3a892' : dx + dy > r * 0.6 ? '#4f483e' : '#7d7466');
    }
  }
});

const SHARD_N = 9;
const shardFrames = (): HTMLCanvasElement[] => pixelFrames(96, 64, SHARD_N, (px, i) => {
  const t = (i + 0.5) / SHARD_N;
  for (let k = 0; k < 18; k++) {
    const a = -Math.PI * (0.05 + 0.9 * ((k + rnd(k) * 0.8) / 18));
    const far = (22 + rnd(k + 3) * 22) * (1 - (1 - t) * (1 - t));
    const x = 48 + Math.cos(a) * far * 1.1 + Math.cos(a) * 12;
    const y = 50 + Math.sin(a) * far + 34 * t * t;
    const len = Math.max(1, (4 + rnd(k + 11) * 4) * (1 - t * 0.6));
    const turn = a + t * 5 * (k % 2 ? 1 : -1);
    for (let q = -len; q <= len; q++) for (const w of [-1, 0, 1]) px(x + Math.cos(turn) * q - Math.sin(turn) * w, y + Math.sin(turn) * q + Math.cos(turn) * w, w === -1 ? '#ffffff' : w === 0 ? '#a8e0fb' : '#2f6fae', t > 0.75 ? (1 - t) * 4 : 1);
  }
});

const BLOOM_N = 9;
const bloomFrames = (): HTMLCanvasElement[] => pixelFrames(96, 72, BLOOM_N, (px, i) => {
  const t = (i + 0.5) / BLOOM_N;
  for (let k = 0; k < 16; k++) { // Lichtstrahlen aus dem Gras
    const x = 48 + ((k - 7.5) / 8) * 40 + (rnd(k + 2) - 0.5) * 5;
    const foot = 71 - 9 * Math.sin((k / 15) * Math.PI) * rnd(k + 6);
    const h = (14 + rnd(k) * 44) * Math.sin(Math.min(1, t * 1.4 + rnd(k + 1) * 0.2) * Math.PI);
    for (let y = 0; y < h; y++) for (let w = 0; w < (k % 3 === 0 ? 3 : 2); w++) px(x + w, foot - y, w === 1 ? '#f4ffd0' : '#a8ec58', (1 - y / h) * 0.85);
  }
  for (let k = 0; k < 14; k++) {
    const x = 48 + (rnd(k) - 0.5) * 84;
    const y = 60 - t * (20 + rnd(k + 4) * 44);
    disc(px, x, y, 1.3 * (1 - t) + 0.4, k % 2 ? '#e9ffb0' : '#8be04a', 1 - t);
  }
});

/** Einmaliger Effekt an einem Ort. */
interface Burst {
  obj: THREE.Mesh | THREE.Sprite;
  tex: THREE.Texture[];
  start: number;
  seconds: number;
}

/** Einmalige Effekte: `add` stellt einen auf (flach am Boden oder aufrecht), `update` blättert weiter und räumt auf. */
export function burstLayer(stage: KsStage): { add(id: string, frames: () => HTMLCanvasElement[], flat: boolean, x: number, y: number, z: number, width: number, start: number, seconds: number, away?: Away): void; update(world: World, now: number, shown: boolean): void; clear(): void } {
  const bursts: Burst[] = [];
  const cache = new Map<string, THREE.Texture[]>();
  const plane = new THREE.PlaneGeometry(1, 1);
  const end = (b: Burst): void => {
    stage.scene.remove(b.obj);
    (b.obj.material as THREE.Material).dispose();
  };
  return {
    add(id, frames, flat, x, y, z, width, start, seconds, away = false) {
      const key = `${id}:${away}`;
      let tex = cache.get(key);
      if (!tex) cache.set(key, (tex = frames().map((c) => pixelTexture(away === false ? c : awayCanvas(c, away)))));
      const img = tex[0]!.image as HTMLCanvasElement;
      const opts = { map: tex[0]!, transparent: true, depthWrite: false };
      let obj: THREE.Mesh | THREE.Sprite;
      if (flat) {
        obj = new THREE.Mesh(plane, new THREE.MeshBasicMaterial(opts));
        obj.rotation.x = -Math.PI / 2;
        obj.position.set(x, z + 0.04, y);
        obj.renderOrder = 1;
      } else {
        obj = new THREE.Sprite(new THREE.SpriteMaterial(opts));
        (obj as THREE.Sprite).center.set(0.5, 0);
        obj.position.set(x, z, y + 0.06);
        obj.renderOrder = 5;
      }
      obj.scale.set(width, (width * img.height) / img.width, 1);
      stage.scene.add(obj);
      bursts.push({ obj, tex, start, seconds });
    },
    update(world, now, shown) {
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i]!;
        const k = Math.floor(((now - b.start) / world.tps / b.seconds) * b.tex.length);
        if (k < 0 || k >= b.tex.length || !shown) {
          end(b);
          bursts.splice(i, 1);
        } else (b.obj.material as THREE.SpriteMaterial).map = b.tex[k]!;
      }
    },
    clear() {
      for (const b of bursts) end(b);
      bursts.length = 0;
    },
  };
}

/** Schlussstein-Effekte der Terra-Former. */
export function terraformerEffects(stage: KsStage): KsEffects {
  const bursts = burstLayer(stage);
  const burst = bursts.add;
  const violet = violetOf(stage);
  /** Einschläge der Erschütterung, die noch fliegen, und wo zuletzt ein Ring lief. */
  let quakes: { land: number; x: number; y: number; radius: number; owner: PlayerId }[] = [];
  const lastQuake = new Map<string, number>();
  const iced = new Set<number>();
  const healing = new Set<number>();
  /** Heimkehrer: wo zuletzt Gras aufschoss. */
  const trail = new Map<number, number>();

  const leftward = (world: World, e: Entity): boolean => world.map.hq[e.owner].x < world.map.width / 2;
  const frozen = (world: World, e: Entity): boolean => !!e.frail && world.tick < e.frail.until;

  return {
    looks: [
      {
        // Verschlammt (auch ohne Schlussstein): flache Lache mit Spritzern, war in HD-2D bisher unsichtbar.
        id: 'mud', away: violet.foe,
        active: (_w, e) => !!e.mud && e.mud.n >= 1 && !e.mud.sink,
        frames: () => pixelFrames(40, 22, 6, (px, i) => {
          for (let y = 0; y < 22; y++) for (let x = 0; x < 40; x++) {
            const d = Math.hypot((x - 19.5) / 19, (y - 10.5) / 10) + 0.12 * Math.sin(x * 0.9 + y * 0.5);
            if (d < 1) px(x, y, d > 0.82 ? '#4a3420' : (x * 7 + y * 13) % 11 === 0 ? '#7a5a36' : '#5f4328', 0.85);
          }
          for (const [bx, by, o] of [[12, 8, 0], [25, 12, 2], [18, 15, 4]] as const) {
            const k = (i + o) % 6;
            if (k < 4) for (let a = 0; a < 8; a++) px(bx + Math.cos(a * 0.785) * (k * 0.6), by + Math.sin(a * 0.785) * (k * 0.4), '#a07a4c');
          }
        }),
        fps: 5, where: 'ground', width: (v) => v.size * 0.9 + v.spread, inS: 0.5, outS: 0.5,
      },
      { id: 'sink-pool', away: violet.foe, active: (_w, e) => !!e.mud?.sink, frames: poolFrames, fps: 14, where: 'ground', width: (v) => across(v) * 1.35, inS: 0.5, outS: 0.6, body: { tint: '#cfa67a', sink: 0.26 } },
      { id: 'sink-rim', away: violet.foe, active: (_w, e) => !!e.mud?.sink, frames: sinkFrames, fps: 12, where: 'body', width: (v) => across(v) * 1.15, foot: 0.12, inS: 0.5, outS: 0.6 },
      { id: 'grip-soil', away: violet.foe, active: gripped, frames: soilFrames, fps: 12, where: 'ground', width: (v) => across(v) * 1.3, inS: 0.1, outS: 0.5 },
      { id: 'grip', away: violet.foe, active: gripped, frames: gripFrames, fps: 9, where: 'body', width: (v) => across(v) * 1.05, foot: 0.06, inS: 0.16, outS: 0.35 },
      { id: 'frost', away: violet.foe, active: frozen, frames: frostFrames, fps: 1, where: 'ground', width: (v) => across(v) * 1.2, inS: 0.2, outS: 0.5 },
      { id: 'ice', away: violet.foe, active: frozen, frames: iceFrames, fps: 7, where: 'body', width: (v) => across(v) * 1.1, foot: 0.04, inS: 0.18, outS: 0.1, body: { tint: '#92c8ff' } },
      { id: 'home-l', away: violet.own, active: (w, e) => e.ks?.retreat === 'back' && leftward(w, e), frames: () => windFrames(false), fps: 12, where: 'body', width: (v) => across(v) * 2, inS: 0.15, outS: 0.3 },
      { id: 'home-r', away: violet.own, active: (w, e) => e.ks?.retreat === 'back' && !leftward(w, e), frames: () => windFrames(true), fps: 12, where: 'body', width: (v) => across(v) * 2, inS: 0.15, outS: 0.3 },
      { id: 'heal-ground', away: violet.own, active: (_w, e) => e.ks?.retreat === 'heal', frames: meadowFrames, fps: 8, where: 'ground', width: (v) => across(v) * 1.3, inS: 0.5, outS: 0.5 },
      { id: 'heal', away: violet.own, active: (_w, e) => e.ks?.retreat === 'heal', frames: healFrames, fps: 10, where: 'body', width: (v) => across(v) * 1.15, foot: 0.03, inS: 0.5, outS: 0.5 },
    ],

    event(ev, world) {
      if (ev.type !== 'shot' || (ev.unit !== 'wardRubble' && ev.unit !== 'specialRubble') || !hasKeystone(world, ev.owner, ev.unit)) return;
      const r = world.rules.keystone.tf;
      quakes.push({ land: ev.land ?? ev.tick, x: ev.to.x, y: ev.to.y, radius: ev.unit === 'wardRubble' ? r.quakeWard : r.quakeSummon, owner: ev.owner });
    },

    update(world, now, shown) {
      quakes = quakes.filter((q) => {
        if (now < q.land) return true;
        const key = `${Math.round(q.x / 1.5)}:${Math.round(q.y / 1.5)}`;
        // je Ort höchstens ein Ring je halber Sekunde
        if (!shown || now - q.land > world.tps || now - (lastQuake.get(key) ?? -1e9) < world.tps / 2 || !stage.visible(world, q.x, q.y)) return false;
        lastQuake.set(key, now);
        const z = stage.height(world, q.x, q.y);
        burst('quake', quakeFrames, true, q.x, q.y, z, q.radius * 2, now, 0.6, violet.by(world, q.owner));
        burst('rocks', rockFrames, false, q.x, q.y, z, q.radius * 2, now, 0.6, violet.by(world, q.owner));
        return false;
      });
      for (const e of world.entities) {
        if (e.kind !== 'unit') continue;
        const v = e.alive && shown ? stage.squad(e.id) : undefined;
        if (e.alive && frozen(world, e)) iced.add(e.id);
        else if (iced.delete(e.id) && v) burst('shards', shardFrames, false, v.cx, v.front, v.ground, across(v) * 1.5, now, 0.5, violet.foe(world, e));
        if (!e.alive || e.ks?.retreat !== 'back') trail.delete(e.id);
        else if (v && Math.abs(v.x - (trail.get(e.id) ?? 1e9)) > 1) {
          trail.set(e.id, v.x);
          burst('tuft', tuftFrames, false, v.cx, v.y - 0.1 + 0.25 * Math.sin(v.x * 2.6), v.ground, 0.7, now, 1.4, violet.own(world, e));
        }
        if (e.alive && e.ks?.retreat === 'heal') healing.add(e.id);
        else if (healing.delete(e.id) && v && !e.ks?.retreat) burst('bloom', bloomFrames, false, v.cx, v.front, v.ground, across(v) * 1.4, now, 0.7, violet.own(world, e));
      }
      bursts.update(world, now, shown);
    },

    clear() {
      bursts.clear();
      quakes = [];
      lastQuake.clear();
      iced.clear();
      healing.clear();
      trail.clear();
    },
  };
}
