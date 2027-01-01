import * as THREE from 'three';
import { frailFactor } from '../../sim/systems/ksTerraformer';
import { TRICK, hasTrick } from '../../sim/systems/tricks';
import { behindRock, inPack, lurking, resists, rooted, sheltered } from '../../sim/systems/trTerraformer';
import type { Entity } from '../../sim/entity';
import { dist } from '../../sim/math';
import type { World } from '../../sim/world';
import type { PlayerId } from '../../sim/types';
import { awayCanvas } from './anim';
import type { Away } from './anim';
import { pixelFrames, pixelTexture } from './ksFx';
import type { KsEffects, KsStage } from './ksFx';
import { TAU, across, burstLayer, disc, rnd, violetOf } from './ksFxTf';
import type { Px } from './ksFxTf';

/**
 * Kniff-Effekte der Terra-Former, in Code gemalt wie die Schlusssteine (ksFxTf.ts): Wurfklinge fliegt weiter und kehrt zurück,
 * Meute kreist die Beute ein, Hinterhalt lauert im Laub, Harzborke klappt Rinde auf, großer Klumpen platzt breit, Eissplitter
 * zerspringen, der weite Schirm zieht einen Ring, Granitkern wächst aus dem Boden, der Fels teilt die Brandung.
 * Dauerbilder sind ruhig und gibt es höchstens eins je Verband; Treffer-Bilder sind gedrosselt (GUARD).
 */

/** Schutz-Bilder an Getroffenen: je Verband höchstens eins in so vielen Sekunden, auf dem ganzen Feld höchstens so viele zugleich. */
const GUARD = { every: 1.2, most: 5 };

const flipped = (px: Px, w: number, flip: boolean): Px => (flip ? (x, y, c, a) => px(w - 1 - Math.round(x), y, c, a) : px);

// ------------------------------------------------------------------ Wiese

/** Sichelklinge, dreht sich. */
const bladeFrames = (): HTMLCanvasElement[] => pixelFrames(30, 30, 8, (px, i) => {
  const a = (i / 8) * TAU;
  for (let y = 0; y < 30; y++) for (let x = 0; x < 30; x++) {
    const u = (x - 14.5) * Math.cos(a) + (y - 14.5) * Math.sin(a);
    const v = (y - 14.5) * Math.cos(a) - (x - 14.5) * Math.sin(a);
    const out = Math.hypot(u, v);
    const cut = Math.hypot(u - 6, v);
    if (out > 14 || cut < 10) continue;
    px(x, y, out > 12.8 || cut < 11 ? '#173a10' : out > 10.8 ? '#f2ffd0' : out > 9 ? '#b6f06a' : '#5fa52c');
  }
});

/** Beute der Meute: Ring mit drei großen Reißzähnen, die zuschnappen. */
const preyFrames = (): HTMLCanvasElement[] => pixelFrames(108, 80, 12, (px, i) => {
  const near = 0.5 + 0.5 * Math.cos((i / 12) * TAU);
  for (let a = 0; a < 480; a++) if (a % 24 < 17) for (let w = 0; w < 7; w++) px(53.5 + Math.cos((a / 480) * TAU) * (51 - w), 39.5 + Math.sin((a / 480) * TAU) * (37.5 - w * 0.8), w === 0 || w === 6 ? '#173a10' : w < 3 ? '#eaffb8' : '#8be04a');
  for (let f = 0; f < 3; f++) {
    const a = ((f + i / 12) / 3) * TAU;
    for (let k = 0; k <= 22; k += 0.6) {
      const r = 53 - near * 6 - k;
      const half = (1 - k / 22) * 8;
      for (let q = -half - 1.5; q <= half + 1.5; q += 0.5) px(53.5 + Math.cos(a) * r - Math.sin(a) * q, 39.5 + (Math.sin(a) * r + Math.cos(a) * q) * 0.73, Math.abs(q) > half ? '#173a10' : q < 0 ? '#f6ffe0' : '#a8ec58');
    }
  }
});

/** Über der Beute: drei Krallenhiebe, die nacheinander aufleuchten. */
const clawFrames = (): HTMLCanvasElement[] => pixelFrames(29, 23, 9, (px, i) => {
  for (const grow of [1.3, 0]) for (let m = 0; m < 3; m++) for (let k = 0; k <= 17; k += 0.5) {
    const t = k / 17;
    const half = Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.92) * 2.1 + grow;
    for (let q = -half; q <= half; q += 0.5) px(20 + m * 4.6 - t * 12 - (1 - m) + q - 2, 3 + k, grow ? '#12300c' : Math.floor(i / 3) === m ? '#ffffff' : q < 0 ? '#eaffb8' : '#8be04a');
  }
});

/** Jäger der Meute: Wind wirbelt kräftig um die Füße. */
const hunterFrames = (): HTMLCanvasElement[] => pixelFrames(84, 60, 10, (px, i) => {
  for (let arm = 0; arm < 3; arm++) for (let k = 0; k < 48; k++) {
    const a = ((arm + i / 10) / 3) * TAU + k * 0.033;
    const t = k / 48;
    const wide = 2 + Math.round(t * 4);
    for (let w = -1; w <= wide; w++) px(41.5 + Math.cos(a) * (40 - w), 29.5 + Math.sin(a) * (28.5 - w * 0.75), w < 0 || w === wide ? '#173a10' : t > 0.7 ? '#f6ffe0' : '#8be04a', 0.3 + t * 0.7);
  }
});

/** Wolfskopf als Geist über der Meute (halb gezeichnet, gespiegelt). */
const WOLF = ['..K..........', '.KgK.........', '.KgGK........', '.KgllK.......', '.KglGGKKKKKKK', '.KgGGGGgggggg', '.KgGGGGGGGGgg', 'KggGGGGGGGGGg', 'KgGGGGGGGGGGl', 'KgGKKKGGGGGGl', 'KgGKEEKKGGGGl', 'KggGKEEEKGGll', '.KggGKKKGGGll', '.KgGGGGGGGlll', '..KggGGGGllll', '...KKgGGlllll', '.....KgGlllKK', '......KglllKN', '......KgllllK', '.......KllKKK', '.......KlTKRR', '........KlTKK', '........KKlll', '..........KKK'];
const WOLF_COLOR: Record<string, string> = { K: '#12300c', g: '#3f8a24', G: '#6fc23a', l: '#c8ff7a', E: '#fff6a8', N: '#0b1a08', R: '#1f4a14', T: '#ffffff' };
const WOLF_N = 12;
const wolfFrames = (): HTMLCanvasElement[] => pixelFrames(44, 40, WOLF_N, (px, i) => {
  const t = (i + 0.5) / WOLF_N;
  const up = Math.round(Math.min(1, t * 4) * 9 + t * 3);
  const a = t < 0.15 ? t / 0.15 : t > 0.6 ? (1 - t) / 0.4 : 1;
  WOLF.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === '.' || (t > 0.6 && rnd(x * 7 + y * 13) < (t - 0.6) * 2)) return;
    for (const q of [x + 9, 34 - x]) px(q, y + 15 - up + 1, WOLF_COLOR[c]!, c === 'E' ? a : a * 0.75);
  }));
  for (let k = 0; k < 12; k++) px(6 + rnd(k) * 32, 39 - ((t + rnd(k + 9)) % 1) * 22, '#c8ff7a', a * 0.8); // Halme lösen sich auf
});

// ------------------------------------------------------------------ Wald

/** Ein Blatt: Spitze in Richtung a. */
function leaf(px: Px, x: number, y: number, a: number, len: number, dark: string, mid: string, lit: string, alpha = 1, fat = 0.3): void {
  for (let k = 0; k <= len; k++) {
    const half = Math.sin((k / len) * Math.PI) * len * fat;
    for (let q = -half - 1; q <= half + 1; q += 0.5) px(x + Math.cos(a) * k - Math.sin(a) * q, y + Math.sin(a) * k + Math.cos(a) * q, Math.abs(q) > half ? '#10260a' : Math.abs(q) < 0.5 ? dark : q < 0 ? lit : mid, alpha);
  }
}

/** Auf der Lauer: Laub vor den Figuren, wiegt sich kaum. */
const lurkFrames = (): HTMLCanvasElement[] => pixelFrames(78, 34, 6, (px, i) => {
  const sway = Math.sin((i / 6) * TAU) * 0.07;
  for (const back of [true, false]) for (let b = 0; b < 25; b++) {
    if ((b % 2 === 0) !== back) continue;
    const mid = Math.sin(((b + 0.5) / 25) * Math.PI);
    const x = 8 + b * 2.6;
    const y = 27 + mid * 5; // vorn gerundet
    const a = -Math.PI / 2 + (b - 12) * 0.07 + (rnd(b) - 0.5) * 1.1 + sway * (b % 3 === 0 ? -1 : 1);
    const len = (back ? 23 : 14) * (0.6 + rnd(b + 20) * 0.5) * (0.55 + 0.45 * mid);
    if (back) leaf(px, x, y, a, len, '#1a3a12', '#27501b', '#3a6c28', 1, 0.14);
    else leaf(px, x, y, a, len, '#2a5a1c', '#3f7a2a', b % 5 === 0 ? '#a08a3c' : '#6ea23e', 1, 0.2);
  }
});

/** Das Laub fliegt auf. */
const SPRING_N = 9;
const springFrames = (): HTMLCanvasElement[] => pixelFrames(112, 76, SPRING_N, (px, i) => {
  const t = (i + 0.5) / SPRING_N;
  const out = 1 - (1 - t) * (1 - t);
  for (let k = 0; k < 22; k++) {
    const a = -Math.PI * (0.02 + 0.96 * rnd(k + 40));
    const far = 6 + (12 + rnd(k + 3) * 40) * out;
    const tone = k % 3;
    leaf(px, 56 + Math.cos(a) * far, 60 + Math.sin(a) * far * 0.9 + 30 * t * t, a + t * 7 * (k % 2 ? 1 : -1), 4 + rnd(k + 8) * 4, '#1a3a12', ['#27501b', '#3f7a2a', '#7a6a2c'][tone]!, ['#3a6c28', '#6ea23e', '#a08a3c'][tone]!, t > 0.5 ? (1 - t) * 2 : 1);
  }
});

/** Einschlag aus dem Hinterhalt: greller grüner Stern. */
const STAR_N = 7;
const starFrames = (): HTMLCanvasElement[] => pixelFrames(72, 72, STAR_N, (px, i) => {
  const t = (i + 0.5) / STAR_N;
  const a = t > 0.5 ? (1 - t) * 2 : 1;
  for (let k = 0; k < 8; k++) {
    const q = (k / 8) * TAU + 0.2;
    const len = (k % 2 ? 20 : 35) * Math.min(1, t * 3);
    for (let r = len * Math.max(0, t * 1.3 - 0.35); r < len; r++) {
      const w = (1 - r / len) * (k % 2 ? 2 : 3.4) * (1 - t * 0.5);
      for (let s = -w; s <= w; s += 0.6) px(36 + Math.cos(q) * r - Math.sin(q) * s, 36 + Math.sin(q) * r + Math.cos(q) * s, Math.abs(s) < w * 0.45 ? '#fbffe8' : '#a4f04a', a);
    }
  }
  const ring = 8 + t * 24;
  for (let k = 0; k < 90; k++) if (k % 5 < 3) px(36 + Math.cos((k / 90) * TAU) * ring, 36 + Math.sin((k / 90) * TAU) * ring, '#c8ff7a', a);
});

/** Harzborke: gewölbte Rindenplatte mit leuchtendem Harz klappt auf der Seite des Schützen auf, Splitter springen zurück. */
const BARK_N = 10;
const barkFrames = (flip: boolean): HTMLCanvasElement[] => pixelFrames(64, 60, BARK_N, (raw, i) => {
  const px = flipped(raw, 64, flip);
  const t = (i + 0.5) / BARK_N;
  const a = t > 0.7 ? (1 - t) / 0.3 : 1;
  const grow = Math.min(1, t * 5);
  const glow = Math.max(0, 1 - t * 1.6);
  const h = 46 * grow;
  for (let y = 0; y < h; y++) {
    const v = (y / 46) * 2 - 1;
    const bow = Math.sqrt(Math.max(0, 1 - v * v * 0.8)) * 13;
    const edge = y < 2 || y > h - 3;
    for (let w = 0; w < 13; w++) {
      const x = 14 + bow + w;
      const seam = (w * 3 + Math.floor(y / 3) * 5 + Math.floor(rnd(Math.floor(y / 7)) * 9)) % 9 === 0;
      const resin = Math.abs(w - 6 - Math.sin(y * 0.35) * 3) < 1.3;
      const c = edge || w === 0 || w === 12 ? '#22120a' : resin ? (glow > 0.3 ? '#fff0a0' : '#ffae38') : seam ? '#3f2614' : w > 9 ? '#c08a58' : w > 5 ? '#94643a' : '#6d4526';
      px(x, 58 - y, c, a);
    }
  }
  for (let k = 0; k < 11; k++) {
    const u = t * (0.8 + rnd(k) * 0.5);
    const x = 42 + u * (10 + rnd(k + 2) * 14);
    const y = 34 + (rnd(k + 5) - 0.6) * 34 * u + 30 * u * u - 4;
    const s = k % 3 === 0 ? 2.2 : 1.5;
    disc(px, x, y, s + 0.8, '#22120a', a);
    disc(px, x, y, s, k % 3 === 0 ? '#ffc04a' : '#94643a', a);
    px(x, y - 1, k % 3 === 0 ? '#fff0a0' : '#dcaa74', a);
  }
});

// ------------------------------------------------------------------ Matsch

/** Großer Klumpen im Flug: zäher Brocken, von dem es tropft. */
const ballFrame = (): HTMLCanvasElement[] => pixelFrames(44, 40, 1, (px) => {
  for (const [x, y, r] of [[11, 13, 3.6], [8, 20, 4.2], [12, 27, 3.4], [4, 15, 2], [2, 23, 1.8], [6, 28, 1.6]] as const) { // Tropfen hinterher
    disc(px, x, y, r, '#2a180b');
    disc(px, x, y, r - 1, '#5e3a1b');
  }
  for (let y = 0; y < 40; y++) for (let x = 0; x < 44; x++) {
    const a = Math.atan2(y - 20, x - 26);
    const d = Math.hypot(x - 26, y - 20) / (16 + Math.sin(a * 5) * 1.2 + Math.sin(a * 8 + 1));
    if (d > 1) continue;
    const lit = -(x - 26) * 0.35 - (y - 20) * 0.9 + Math.sin(x * 0.5) * Math.sin(y * 0.6) * 5;
    px(x, y, d > 0.92 ? '#2a180b' : lit > 12 ? '#a87a48' : lit > 5 ? '#8a5c32' : lit > -6 ? '#70491f' : '#4b2f18');
  }
});

/** Großer Klumpen: Schlamm bedeckt den ganzen Umkreis und sickert weg. */
const SPLAT_N = 12;
const splatFrames = (): HTMLCanvasElement[] => pixelFrames(132, 132, SPLAT_N, (px, i) => {
  const t = (i + 0.5) / SPLAT_N;
  const open = Math.min(1, t * 5);
  const a = t > 0.55 ? (1 - t) / 0.45 : 1;
  for (let y = 0; y < 132; y++) for (let x = 0; x < 132; x++) {
    const q = Math.atan2(y - 65.5, x - 65.5);
    const lobe = 0.8 + 0.1 * Math.sin(q * 7 + 1) + 0.07 * Math.sin(q * 11) + 0.04 * Math.sin(q * 19);
    const d = Math.hypot(x - 65.5, y - 65.5) / (65 * open * lobe);
    if (d > 1) continue;
    const wave = Math.sin(x * 0.17 + Math.sin(y * 0.13) * 2) + Math.sin(y * 0.21 + Math.sin(x * 0.11) * 2); // zäher Schlamm, kein Muster
    px(x, y, d > 0.95 ? '#2a180b' : d > 0.9 ? '#8d6136' : wave > 1.25 ? '#a87a48' : wave > 0.7 ? '#7a5028' : wave < -1.1 ? '#472b14' : '#5e3a1b', a * 0.92);
  }
  for (let k = 0; k < 16; k++) { // Spritzer am Rand
    const q = (k / 16) * TAU + rnd(k);
    const r = 62 * open * (0.9 + rnd(k + 4) * 0.16);
    disc(px, 65.5 + Math.cos(q) * r, 65.5 + Math.sin(q) * r, 2 + rnd(k + 2) * 2.5, '#70491f', a);
  }
});

/** Die Krone, die der Klumpen hochwirft. */
const crownFrames = (): HTMLCanvasElement[] => pixelFrames(132, 84, SPLAT_N, (px, i) => {
  const t = ((i + 0.5) / SPLAT_N) * 1.25;
  if (t >= 1) return;
  const drops = Array.from({ length: 15 }, (_, k) => {
    const side = ((k + 0.5) / 15) * 2 - 1;
    const high = 26 + rnd(k) * 44 * (1 - Math.abs(side) * 0.6);
    const u = Math.min(1, t * (0.9 + rnd(k + 6) * 0.4));
    const at = (s: number): [number, number] => [66 + side * (14 + 46 * s), 80 - 4 * s * (1 - s) * high];
    return { at, u, r: (1.6 + rnd(k + 11) * 3) * (1 - u * 0.5) };
  });
  const strand = (grow: number, color: string): void => { // Tropfen mit dünnem Faden dahinter
    for (const { at, u, r } of drops) if (u < 1) for (let q = 0; q <= 6; q++) disc(px, ...at(Math.max(0, u - q * 0.011)), r * (1 - q / 9) + grow, color);
  };
  strand(1, '#2a180b');
  strand(0, '#6b4420');
  for (const { at, u, r } of drops) if (u < 1) disc(px, at(u)[0] - r * 0.3, at(u)[1] - r * 0.3, r * 0.45, '#b98a54');
});

// ------------------------------------------------------------------ Schnee

/** Vom Frostwächter gebremst: Reif an den Füßen, der beim Tod zersplittern wird. */
const chillFrames = (): HTMLCanvasElement[] => pixelFrames(72, 24, 6, (px, i) => {
  for (const [x, h, lean] of [[7, 9, -2], [15, 13, -2], [25, 8, 0], [45, 8, 1], [56, 14, 2], [65, 9, 2]] as const) for (let k = 0; k <= h; k++) {
    const half = (1 - k / h) * 2.6;
    for (let q = -half - 1; q <= half + 1; q++) px(x + lean * (k / h) + q, 23 - k, Math.abs(q) > half ? '#2f6fae' : q < 0 ? '#ffffff' : '#9fdcfa');
  }
  const g = [[15, 14], [56, 13], [7, 17], [65, 18], [25, 17], [45, 17]][i]!;
  for (let d = -2; d <= 2; d++) {
    px(g[0]! + d, g[1]!, '#ffffff');
    px(g[0]!, g[1]! + d, '#ffffff');
  }
});

/** Eissplitter am Boden: Zacken schießen bis zum Rand des Umkreises. */
const SHATTER_N = 12;
const spikeFrames = (): HTMLCanvasElement[] => pixelFrames(108, 108, SHATTER_N, (px, i) => {
  const t = (i + 0.5) / SHATTER_N;
  const a = t > 0.5 ? (1 - t) * 2 : 1;
  const open = Math.min(1, t * 4);
  for (let y = 0; y < 108; y++) for (let x = 0; x < 108; x++) {
    const d = Math.hypot(x - 53.5, y - 53.5) / (48 * open);
    if (d < 1) px(x, y, (x * 5 + y * 3) % 13 === 0 ? '#ffffff' : '#bfe6fb', a * (0.75 - d * 0.45));
  }
  for (let k = 0; k < 12; k++) {
    const q = (k / 12) * TAU + rnd(k) * 0.3;
    const len = (36 + rnd(k + 5) * 17) * open;
    for (let r = 4; r < len; r++) {
      const w = (1 - r / len) * 5;
      for (let s = -w - 1; s <= w + 1; s += 0.7) px(53.5 + Math.cos(q) * r - Math.sin(q) * s, 53.5 + Math.sin(q) * r + Math.cos(q) * s, Math.abs(s) > w ? '#2f6fae' : s < 0 ? '#ffffff' : '#8fd2f6', a);
    }
  }
});

/** Die Splitter selbst, groß und kantig. */
const splinterFrames = (): HTMLCanvasElement[] => pixelFrames(120, 84, SHATTER_N, (px, i) => {
  const t = (i + 0.5) / SHATTER_N;
  if (i < 2) { // Kern reißt
    for (const [x, h, half, lean] of [[-13, 26, 6, -0.25], [13, 29, 6, 0.25], [-5, 38, 7, -0.08], [6, 44, 8, 0.06]] as const) for (let y = 0; y < h; y++) {
      const w = half * Math.min(1, (h - y) / 12);
      for (let q = -w; q <= w; q += 0.5) {
        const crack = i === 1 && Math.abs(q + Math.sin(y * 0.7 + x) * 3) < 0.8;
        px(60 + x + lean * y + q, 80 - y, w - Math.abs(q) < 1 || crack ? '#1f4f86' : q < -w * 0.3 ? '#ffffff' : q < w * 0.35 ? '#bfe6fb' : '#7cc6f2', 0.92);
      }
    }
    return;
  }
  const out = 1 - (1 - t) * (1 - t);
  for (let k = 0; k < 20; k++) {
    const a = -Math.PI * (0.02 + 0.96 * ((k + rnd(k) * 0.7) / 20));
    const far = (28 + rnd(k + 3) * 32) * out;
    const x = 60 + Math.cos(a) * far;
    const y = 58 + Math.sin(a) * far * 0.9 + 30 * t * t;
    const turn = a + t * 4 * (k % 2 ? 1 : -1);
    const len = (6 + rnd(k + 11) * 6) * (1 - t * 0.5);
    for (let q = -len; q <= len; q += 0.7) {
      const w = (1 - Math.abs(q) / len) * 3;
      for (let s = -w - 1; s <= w + 1; s += 0.7) px(x + Math.cos(turn) * q - Math.sin(turn) * s, y + Math.sin(turn) * q + Math.cos(turn) * s, Math.abs(s) > w ? '#1f4f86' : s < 0 ? '#ffffff' : '#7cc6f2', t > 0.7 ? (1 - t) / 0.3 : 1);
    }
  }
});

/** Schneeflocke, Mitte (x, y), Armlänge r. */
function flake(px: Px, x: number, y: number, r: number, color: string, alpha: number): void {
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + Math.PI / 6;
    for (let q = 0; q <= r; q++) px(x + Math.cos(a) * q, y + Math.sin(a) * q, color, alpha);
    if (r > 4) for (const s of [-1, 1]) for (let q = 1; q < r * 0.4; q++) px(x + Math.cos(a) * r * 0.6 + Math.cos(a + s * 0.9) * q, y + Math.sin(a) * r * 0.6 + Math.sin(a + s * 0.9) * q, color, alpha);
  }
}

/** Weiter Schirm: blasser Ring über den ganzen Umkreis, Flocken wandern auf ihm. */
const SCREEN_PX = 224;
const screenFrames = (): HTMLCanvasElement[] => pixelFrames(SCREEN_PX, SCREEN_PX, 8, (px, i) => {
  const c = SCREEN_PX / 2 - 0.5;
  for (let y = 0; y < SCREEN_PX; y++) for (let x = 0; x < SCREEN_PX; x++) {
    const d = Math.hypot(x - c, y - c) / (c - 6);
    if (d > 1) continue;
    if (d > 0.985) px(x, y, '#ffffff', 0.9);
    else if (d > 0.965) px(x, y, '#8fd2f6', 0.7);
    else if (d > 0.72 && (x + y * 2) % 4 === 0) px(x, y, '#cfefff', (d - 0.72) * 1.3);
  }
  for (let k = 0; k < 12; k++) {
    const a = ((k + i / 8) / 12) * TAU;
    flake(px, c + Math.cos(a) * (c - 6), c + Math.sin(a) * (c - 6), 6, '#e4f6ff', 1);
  }
});

/** Der Schirm fängt etwas ab: eine große Flocke blitzt auf. */
const FLAKE_N = 7;
const flakeFrames = (): HTMLCanvasElement[] => pixelFrames(44, 44, FLAKE_N, (px, i) => {
  const t = (i + 0.5) / FLAKE_N;
  const a = t > 0.4 ? (1 - t) / 0.6 : 1;
  const r = 9 + Math.min(1, t * 3) * 10;
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) flake(px, 21.5 + dx, 21.5 + dy, r, '#2f6fae', a * 0.7);
  flake(px, 21.5, 21.5, r, '#ffffff', a);
  for (let k = 0; k < 60; k++) px(21.5 + Math.cos((k / 60) * TAU) * (r + 2), 21.5 + Math.sin((k / 60) * TAU) * (r + 2), '#9fdcfa', a);
});

// ------------------------------------------------------------------ Geröll

/** Kantiger Steinblock, steht auf y. */
function slab(px: Px, x: number, y: number, w: number, h: number, lean: number, seed: number): void {
  for (let k = 0; k < h; k++) {
    const top = k > h - 4 ? (k - h + 4) * 1.2 : 0;
    const shift = (lean * k) / 10;
    for (let u = Math.ceil(top * 0.4); u < w - top; u++) {
      const rim = u < top * 0.4 + 1 || u >= w - top - 1 || k >= h - 1;
      const crack = Math.abs(u - w * 0.45 - Math.sin(k * 0.5 + seed) * 2) < 0.7 && k > 2 && k < h - 3;
      px(x + u + shift, y - k, rim ? '#1c211f' : crack ? '#39413d' : k > h - 4 ? '#b9c3bd' : u < w * 0.4 ? '#8b9691' : u < w * 0.75 ? '#6c7672' : '#4b5450');
    }
  }
}

/** Granitkern: Blöcke wachsen aus dem Boden und schließen sich um die Füße. */
const GRANITE_N = 10;
const graniteFrames = (): HTMLCanvasElement[] => pixelFrames(84, 36, GRANITE_N, (px, i) => {
  const t = (i + 1) / GRANITE_N;
  const list = [[2, 11, 17, -1], [72, 11, 18, 1], [11, 13, 25, -1], [60, 13, 23, 1], [22, 12, 15, 0], [50, 12, 16, 0], [34, 16, 12, 0]] as const;
  list.forEach(([x, w, h, lean], k) => {
    const up = Math.max(0, Math.min(1, (t - k * 0.07) * 2.4));
    if (up > 0) slab(px, x, 35, w, Math.max(5, Math.round(h * up)), lean, k);
  });
  if (t < 1) for (let k = 0; k < 14; k++) disc(px, 4 + rnd(k) * 76, 33 - t * 14 * rnd(k + 5), 2.4 * (1 - t) + 0.6, '#cfc4ac', (1 - t) * 0.9); // Staub setzt sich
});

/** Fels in der Brandung: ruhige Zone hinter ihm (hier links), außen strömt es vorbei. */
const LEE_PX = 140;
const leeFrames = (flip: boolean): HTMLCanvasElement[] => pixelFrames(LEE_PX, LEE_PX, 8, (raw, i) => {
  const px = flipped(raw, LEE_PX, flip);
  const c = LEE_PX / 2 - 0.5;
  for (let y = 0; y < LEE_PX; y++) for (let x = 0; x <= c; x++) {
    const d = Math.hypot(x - c, y - c) / (c - 1);
    if (d > 1) continue;
    px(x, y, d > 0.955 ? '#fff3d2' : d > 0.92 ? '#6b6252' : '#e0d3b4', (d > 0.92 ? 1 : 0.14 + 0.22 * d) * Math.min(1, (c - x) / 16)); // läuft zum Fels hin aus
  }
  for (const side of [-1, 1]) for (let s = 0; s < 3; s++) for (let k = 0; k < 22; k++) { // Strömung läuft am Rand nach hinten
    const q = ((s + i / 8) / 3 + k * 0.007) % 1;
    const a = Math.PI / 2 + q * (Math.PI / 2);
    const r = (c - 9) * (1 - 0.05 * Math.sin(k));
    const fade = Math.sin(q * Math.PI);
    for (const w of [0, 1, 2]) px(c + Math.cos(a) * (r - w), c + side * Math.sin(a) * (r - w), w === 2 ? '#6b6252' : k > 13 ? '#ffffff' : '#e0d3b4', fade);
  }
});

/** Steinsplitter springen zum Schützen zurück. */
const CHIP_N = 8;
const chipFrames = (flip: boolean): HTMLCanvasElement[] => pixelFrames(56, 48, CHIP_N, (raw, i) => {
  const px = flipped(raw, 56, flip);
  const t = (i + 0.5) / CHIP_N;
  const a = t > 0.6 ? (1 - t) / 0.4 : 1;
  for (let k = -15; k <= 15; k++) { // kurzer Bogen, an dem es abprallt
    const q = k / 15;
    for (let w = 0; w < 3; w++) px(20 + Math.sqrt(1 - q * q * 0.8) * 9 + w, 24 + k, w === 1 ? '#fff3d2' : '#8a7f6c', Math.max(0, 1 - t * 1.8));
  }
  for (let k = 0; k < 9; k++) {
    const u = t * (0.7 + rnd(k) * 0.5);
    const x = 30 + u * (12 + rnd(k + 3) * 12);
    const y = 24 + (rnd(k + 6) - 0.65) * 40 * u + 30 * u * u;
    disc(px, x, y, 2.4 * (1 - t * 0.5) + 0.6, '#26211c', a);
    disc(px, x, y, 1.8 * (1 - t * 0.5), k % 2 ? '#b5aa96' : '#e6ddc8', a);
  }
});

/** Klinge unterwegs: vom Ziel zum Gegner dahinter und zurück zum Werfer. */
interface Blade {
  ghosts: THREE.Sprite[];
  tex: THREE.Texture[];
  at: THREE.Vector3;
  far: THREE.Vector3;
  home: THREE.Vector3;
  start: number;
}
const BLADE = { out: 0.16, back: 0.38, ghosts: 4, size: 0.72 };

/** Kniff-Effekte der Terra-Former. */
export function terraTrickEffects(stage: KsStage): KsEffects {
  const bursts = burstLayer(stage);
  const blades: Blade[] = [];
  const violet = violetOf(stage);
  /** Klinge und Klumpen, je Trikot einmal gemalt. */
  const painted = new Map<string, THREE.Texture[]>();
  const paint = (id: string, frames: () => HTMLCanvasElement[], away: Away): THREE.Texture[] => {
    const key = `${id}:${away}`;
    let t = painted.get(key);
    if (!t) painted.set(key, (t = frames().map((c) => pixelTexture(away === false ? c : awayCanvas(c, away)))));
    return t;
  };
  /** Schützen, deren nächste Geschosse groß sind (Ereignis kommt vor den Geschossen derselben Salve). */
  const ambushers = new Map<number, number>();
  const throwers = new Map<number, number>();
  /** Einschläge, die noch fliegen. */
  let landings: { land: number; what: 'clump' | 'star' | 'guard'; x: number; y: number; target: number; fromX: number; kind?: Guard; away: Away }[] = [];
  type Guard = 'bark' | 'chips' | 'flake';
  const guarded = new Map<number, number>();
  let guards: number[] = [];
  let tick = -1;
  const prey = new Set<number>();
  /** Halmläufer → zuletzt in der Meute (Tick). */
  const hunters = new Map<number, number>();
  /** Frostwächter mit Ring: wer im Ring eines anderen steht, zeigt keinen zweiten. */
  let rings: Entity[] = [];
  const rocks = new Set<number>();

  const leftward = (world: World, e: Entity): boolean => world.map.hq[e.owner].x < world.map.width / 2;
  const wide = (world: World, e: Entity): boolean => e.defId === 'wardSnow' && hasTrick(world, e.owner, 'wideScreen');
  const rock = (world: World, e: Entity): boolean => e.defId === 'wardRubble' && hasTrick(world, e.owner, 'rockShelter') && world.entities.some((o) => o.alive && o.kind === 'unit' && o.owner === e.owner && behindRock(world, e, o));
  const graniteAt = (world: World, e: Entity): number => (e.trk?.still ?? world.tick) + TRICK.graniteCore.still * world.tps;

  /** Welcher Schutz-Kniff hilft t gegen diesen Schützen? */
  const guardOf = (world: World, t: Entity, from: Entity): Guard | null => {
    if (resists(world, t, from)) return 'bark';
    if (sheltered(world, t)) return 'chips';
    return world.entities.some((s) => s.alive && s !== t && s.owner === t.owner && wide(world, s) && dist(s.pos, t.pos) <= TRICK.wideScreen.radius) ? 'flake' : null;
  };

  const drop = (b: Blade): void => {
    for (const s of b.ghosts) {
      stage.scene.remove(s);
      s.material.dispose();
    }
  };
  const throwBlade = (world: World, owner: PlayerId, shooter: number, at: { x: number; y: number }, far: { x: number; y: number }, now: number): void => {
    const home = stage.squad(shooter);
    if (!home) return;
    const tex = paint('blade', bladeFrames, violet.by(world, owner));
    const ghosts = Array.from({ length: BLADE.ghosts }, (_, k) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex[0]!, transparent: true, depthWrite: false, opacity: [1, 0.5, 0.3, 0.15][k]! }));
      s.scale.set(BLADE.size, BLADE.size, 1);
      s.renderOrder = 6;
      s.visible = false;
      stage.scene.add(s);
      return s;
    });
    const point = (p: { x: number; y: number }): THREE.Vector3 => new THREE.Vector3(p.x, stage.height(world, p.x, p.y) + 0.55, p.y + 0.1);
    blades.push({ ghosts, tex, at: point(at), far: point(far), home: point({ x: home.cx, y: home.y }), start: now });
  };
  const flyBlades = (world: World, now: number, shown: boolean): void => {
    for (let i = blades.length - 1; i >= 0; i--) {
      const b = blades[i]!;
      const age = (now - b.start) / world.tps;
      if (age < 0 || age > BLADE.out + BLADE.back || !shown) {
        drop(b);
        blades.splice(i, 1);
        continue;
      }
      b.ghosts.forEach((s, k) => {
        const t = age - k * 0.022;
        s.visible = t >= 0;
        if (t < 0) return;
        if (t < BLADE.out) s.position.lerpVectors(b.at, b.far, t / BLADE.out);
        else {
          const u = (t - BLADE.out) / BLADE.back;
          s.position.lerpVectors(b.far, b.home, u);
          s.position.y += Math.sin(u * Math.PI) * 0.9; // im Bogen zurück
        }
        s.material.map = b.tex[Math.floor(t * 34) % b.tex.length]!;
      });
    }
  };

  return {
    looks: [
      { id: 'pack-prey', away: violet.foe, active: (_w, e) => prey.has(e.id), frames: preyFrames, fps: 9, where: 'ground', width: (v) => across(v) * 1.75, inS: 0.2, outS: 0.25 },
      { id: 'pack-head', away: violet.foe, active: (_w, e) => prey.has(e.id), frames: clawFrames, fps: 9, where: 'body', width: () => 0.85, lift: 1.06, inS: 0.15, outS: 0.25 },
      { id: 'pack-hunter', away: violet.own, active: (w, e) => w.tick - (hunters.get(e.id) ?? -1e9) < 3, frames: hunterFrames, fps: 12, where: 'ground', width: (v) => across(v) * 1.45, inS: 0.25, outS: 0.3, body: { tint: '#dcffa8' } },
      { id: 'lurk', away: violet.own, active: (w, e) => lurking(w, e) && dist(e.pos, e.prev) < 0.002, frames: lurkFrames, fps: 3, where: 'body', width: (v) => across(v) * 0.95, foot: 0.08, inS: 0.5, outS: 0.06, body: { tint: '#c3d8b4' } },
      { id: 'chill', away: violet.foe, active: (w, e) => !!e.chill && w.tick < e.chill.until && frailFactor(w, e) === 1, frames: chillFrames, fps: 5, where: 'body', width: (v) => across(v), foot: 0.1, inS: 0.12, outS: 0.25, body: { tint: '#c4e4ff' } },
      { id: 'screen', away: violet.own, active: (_w, e) => rings.includes(e), frames: screenFrames, fps: 4, where: 'ground', width: () => (TRICK.wideScreen.radius * 2 * SCREEN_PX) / (SCREEN_PX - 12), inS: 0.6, outS: 0.4, alpha: 0.6 },
      { id: 'granite', away: violet.own, active: rooted, frames: graniteFrames, fps: GRANITE_N / 0.6, from: graniteAt, where: 'body', width: (v) => across(v) * 1.1, foot: 0.12, inS: 0.05, outS: 0.25, body: { tint: '#c9bfae' } },
      { id: 'lee-l', away: violet.own, active: (w, e) => rocks.has(e.id) && leftward(w, e), frames: () => leeFrames(false), fps: 7, where: 'ground', width: () => TRICK.rockShelter.behind * 2, inS: 0.4, outS: 0.4, alpha: 0.85 },
      { id: 'lee-r', away: violet.own, active: (w, e) => rocks.has(e.id) && !leftward(w, e), frames: () => leeFrames(true), fps: 7, where: 'ground', width: () => TRICK.rockShelter.behind * 2, inS: 0.4, outS: 0.4, alpha: 0.85 },
    ],

    event(ev, world, now) {
      if (ev.type !== 'terraTrick' || !stage.visible(world, ev.to.x, ev.to.y)) return;
      if (ev.what === 'blade') {
        // eine Klinge je Verband, auch wenn zwei Feuergruppen zugleich treffen
        if (!blades.some((b) => b.start === now && stage.squad(ev.entity)?.cx === b.home.x)) throwBlade(world, ev.owner, ev.entity, ev.pos, ev.to, now);
      } else if (ev.what === 'clump') throwers.set(ev.entity, ev.tick);
      else if (ev.what === 'ambush') {
        ambushers.set(ev.entity, ev.tick);
        const v = stage.squad(ev.entity);
        if (v) bursts.add('spring', springFrames, false, v.cx, v.front, v.ground, across(v) * 1.6, now, 0.55, violet.by(world, ev.owner));
      } else {
        const z = stage.height(world, ev.pos.x, ev.pos.y);
        const d = TRICK.iceShards.radius * 2;
        bursts.add('spikes', spikeFrames, true, ev.pos.x, ev.pos.y, z, d, now, 0.9, violet.by(world, ev.owner));
        bursts.add('splinter', splinterFrames, false, ev.pos.x, ev.pos.y, z, d * 1.1, now, 0.7, violet.by(world, ev.owner));
        stage.sound('tf-ice', world, ev.pos.x, ev.pos.y, true);
      }
    },

    shot(world, ev, shot) {
      const from = world.get(ev.shooter!);
      const big = throwers.get(ev.shooter!) === ev.tick;
      const sudden = ambushers.get(ev.shooter!) === ev.tick;
      if (big || sudden) {
        if (big && shot.obj instanceof THREE.Sprite) {
          shot.obj.material.map = paint('ball', ballFrame, violet.by(world, ev.owner))[0]!;
          shot.obj.scale.set(1.25, 1.14, 1);
          shot.arc *= 1.6;
        } else shot.obj.scale.multiplyScalar(2.2);
        if (big || (ev.group ?? 0) === 0) landings.push({ land: shot.land, what: big ? 'clump' : 'star', x: shot.to.x, y: shot.to.z, target: ev.target ?? 0, fromX: shot.from.x, away: violet.by(world, ev.owner) });
      }
      const t = world.get(ev.target ?? 0);
      if (!from || !t || t.kind !== 'unit' || (ev.group ?? 0) > 0 || world.players[t.owner].faction.id !== 'terraformer') return;
      if (shot.land - (guarded.get(t.id) ?? -1e9) < GUARD.every * world.tps) return;
      const kind = guardOf(world, t, from);
      if (!kind) return;
      guarded.set(t.id, shot.land);
      landings.push({ land: shot.land, what: 'guard', x: shot.to.x, y: shot.to.z, target: t.id, fromX: shot.from.x, kind, away: violet.own(world, t) });
    },

    update(world, now, shown) {
      if (world.tick !== tick) {
        tick = world.tick;
        rings = [];
        rocks.clear();
        for (const e of world.entities) if (e.alive) {
          if (wide(world, e) && !rings.some((o) => o.owner === e.owner && dist(o.pos, e.pos) < TRICK.wideScreen.radius)) rings.push(e);
          if (rock(world, e)) rocks.add(e.id);
        }
        prey.clear();
        const packs = new Map<number, Entity[]>();
        for (const e of world.entities) if (e.alive && e.defId === 'wardMeadow' && inPack(world, e)) packs.set(e.weapon!.targetId, [...(packs.get(e.weapon!.targetId) ?? []), e]);
        for (const [target, pack] of packs) {
          prey.add(target);
          // Neue Meute: der Geist erscheint einmal, nicht bei jedem Zielwechsel.
          const fresh = pack.every((e) => tick - (hunters.get(e.id) ?? -1e9) > 6 * world.tps);
          for (const e of pack) hunters.set(e.id, tick);
          const v = fresh && shown ? stage.squad(pack[1]!.id) : undefined;
          if (v) bursts.add('wolf', wolfFrames, false, v.cx, v.front, v.ground + v.size * 0.55, 1.5, now, 1.1, violet.own(world, pack[1]!));
        }
      }
      guards = guards.filter((at) => now - at < 0.5 * world.tps && at <= now);
      landings = landings.filter((l) => {
        if (now < l.land) return true;
        if (!shown || now - l.land > world.tps || !stage.visible(world, l.x, l.y)) return false;
        const z = stage.height(world, l.x, l.y);
        if (l.what === 'clump') {
          const d = TRICK.bigClump.radius * 2;
          bursts.add('splat', splatFrames, true, l.x, l.y, z, d, now, 1.3, l.away);
          bursts.add('crown', crownFrames, false, l.x, l.y + 0.2, z, d, now, 0.8, l.away);
          stage.sound('tf-mudheavy', world, l.x, l.y, true);
        } else if (l.what === 'star') bursts.add('star', starFrames, false, l.x, l.y + 0.3, z - 0.3, 1.9, now, 0.35, l.away);
        else {
          const v = stage.squad(l.target);
          if (!v || guards.length >= GUARD.most) return false;
          guards.push(now);
          const flip = l.fromX < v.cx;
          const side = flip ? -1 : 1;
          if (l.kind === 'bark') bursts.add(`bark-${flip}`, () => barkFrames(flip), false, v.cx + side * v.size * 0.22, v.front, v.ground, v.size * 0.85, now, 0.6, l.away);
          else if (l.kind === 'chips') bursts.add(`chips-${flip}`, () => chipFrames(flip), false, v.cx + side * v.size * 0.3, v.front, v.ground + v.size * 0.05, v.size * 0.85, now, 0.45, l.away);
          else bursts.add('flake', flakeFrames, false, v.cx + side * v.size * 0.2, v.front, v.ground + v.size * 0.15, v.size * 0.5, now, 0.45, l.away);
        }
        return false;
      });
      for (const m of [throwers, ambushers, guarded, hunters]) for (const [id, at] of m) if (now - at > 10 * world.tps) m.delete(id);
      flyBlades(world, now, shown);
      bursts.update(world, now, shown);
    },

    clear() {
      for (const b of blades) drop(b);
      blades.length = 0;
      bursts.clear();
      landings = [];
      guards = [];
      tick = -1;
      for (const m of [throwers, ambushers, guarded, hunters]) m.clear();
      prey.clear();
      rings = [];
      rocks.clear();
    },
  };
}
