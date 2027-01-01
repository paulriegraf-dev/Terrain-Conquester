import { pixelFrames } from './ksFx';

/** Gemalte Pixelbilder der Myriaden-Schlusssteine (abgespielt von ksFxMyr). Farben: Magenta = Myriaden-Technik, Rot = Todeswut. */
const TAU = Math.PI * 2;
/** Farbrampen, hell nach dunkel. */
export const MAG = ['#ffffff', '#ffbef6', '#f66eeb', '#c828c8', '#7a1482'];
export const RED = ['#ffe6c8', '#ff9a5a', '#ff3b24', '#c3121c', '#6e0a18'];
export const DUST = ['#fff2d0', '#e2c492', '#b8935f', '#8a6a44', '#5c452e'];

export const clamp = (k: number): number => Math.max(0, Math.min(1, k));
const at = (ramp: string[], k: number): string => ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(k * ramp.length)))]!;

// ------------------------------------------------------------------ gemalte Bilder

/** Ring über ein Quadrat von `2r+2` Pixeln: `f(d, a)` gibt Farbe und Deckkraft für Abstand und Winkel (Umdrehungen). */
export function disc(r: number, n: number, f: (d: number, a: number, i: number, x: number, y: number) => [string, number] | null): HTMLCanvasElement[] {
  const s = 2 * r + 2;
  return pixelFrames(s, s, n, (px, i) => {
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const dx = x - s / 2 + 0.5, dy = y - s / 2 + 0.5;
      const c = f(Math.hypot(dx, dy), Math.atan2(dy, dx) / TAU + 1, i, x, y);
      if (c) px(x, y, c[0], c[1]);
    }
  });
}

/** Landepunkt: drehender Strichring, innen vier Pfeile, die zur Mitte wandern. */
export const targetFrames = (): HTMLCanvasElement[] => disc(40, 8, (d, a, i, x, y) => {
  if (d > 36.5 && d < 40) return (a * 10 + i / 8) % 1 < 0.62 ? [d > 38.5 ? MAG[3]! : MAG[2]!, 1] : null;
  const arm = Math.abs(((a * 4 + 0.5) % 1) - 0.5) * d * 1.57; // Abstand zur nächsten Achse
  const tip = 30 - ((i * 1.5) % 12);
  if (arm < 7 && Math.abs(d - tip - arm * 0.8) < 1.6) return [MAG[1]!, 1];
  return d < 36 && (x + y) % 2 === 0 && (x - y) % 4 === 0 ? [MAG[3]!, 0.55] : null;
});

/** Stoßwelle: schnell nach außen, wird dünner und dunkler. */
export const waveFrames = (ramp: string[], dashes = 0) => (): HTMLCanvasElement[] => disc(46, 12, (d, a, i) => {
  const k = (i + 1) / 12;
  const r = 46 * (1 - (1 - k) ** 3);
  const w = 7 * (1 - k) + 1.5;
  if (d > r || d < r - w) return null;
  if (dashes > 0 && (a * dashes + 0.1) % 1 > 0.8) return null;
  return [at(ramp, k * 0.75 + ((r - d) / w) * 0.25), 1 - k * k * 0.6];
});

/** Verschmelzen, Bild = Fortschritt: drei Arme strömen in die Mitte (den Kreis mit der Uhr zeichnet schon das Boden-Overlay). */
export const gatherFrames = (): HTMLCanvasElement[] => disc(46, 24, (d, a, i) => {
  const k = i / 23;
  const r = 45 - 20 * k;
  if (d > r || d < 5) return null;
  const arm = (a * 3 + d * 0.035 + k * 5) % 1;
  return arm < 0.2 ? [at(MAG, 0.25 + (d / 46) * 0.7), 0.5 + 0.5 * k] : null;
});

/** Verschmelzen, aufrecht: Funken fliegen in einen Kern, der dabei wächst. */
export const coreFrames = (): HTMLCanvasElement[] => pixelFrames(72, 52, 24, (px, i) => {
  const k = i / 23;
  for (let m = 0; m < 22; m++) {
    const q = (k * 2.2 + m * 0.381) % 1;
    const a = m * 2.4 + q * 3.2;
    const r = 34 * (1 - q);
    const x = 36 + Math.cos(a) * r, y = 30 + Math.sin(a) * r * 0.5 - q * 4;
    px(x, y, at(MAG, 0.7 * (1 - q)));
    px(x + 1, y, at(MAG, 0.85 * (1 - q)));
    if (q > 0.35) px(x, y + 1, at(MAG, 0.9 * (1 - q)));
  }
  const c = 1 + 8 * k * k;
  for (let y = -10; y <= 10; y++) for (let x = -10; x <= 10; x++) {
    const d = Math.hypot(x, y) + (i % 2) * 0.6;
    if (d <= c) px(36 + x, 26 + y, at(MAG, (d / (c + 0.01)) * 0.75));
  }
});

/** Auge in Todeswut: roter Kern mit flackerndem Lichtstreif. */
export const eyeFrames = (): HTMLCanvasElement[] => pixelFrames(21, 11, 6, (px, i) => {
  const len = [9, 7, 10, 6, 8, 5][i]!;
  for (let x = -len; x <= len; x++) px(10 + x, 5, at(RED, 0.2 + (Math.abs(x) / len) * 0.7));
  for (let y = -3; y <= 3; y++) if (y) px(10, 5 + y, at(RED, 0.3 + Math.abs(y) * 0.18), i % 2 ? 1 : 0.7);
  for (const [x, y] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [1, -1], [-1, 1]] as const) px(10 + x, 5 + y, x && y ? RED[2]! : RED[0]!);
});

/** Lunte brennt: Funkenkranz. */
export const sparkFrames = (): HTMLCanvasElement[] => pixelFrames(17, 17, 4, (px, i) => {
  for (let m = 0; m < 7; m++) {
    const a = m * 0.9 + i * 1.7;
    for (let r = 2; r < 4 + ((m * 3 + i * 5) % 5); r++) px(8 + Math.cos(a) * r, 8 + Math.sin(a) * r, at(['#ffffff', '#fff0a0', '#ffb040', '#ff5ad0'], r / 8));
  }
  for (const [x, y] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]] as const) px(8 + x, 8 + y, '#ffffff');
});

export const dotFrames = (): HTMLCanvasElement[] => pixelFrames(5, 5, 1, (px) => {
  for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
    const d = Math.abs(x) + Math.abs(y);
    if (d <= 2) px(2 + x, 2 + y, MAG[d + 1]!);
  }
});

/** Mine: Linse dunkel, glimmend oder grell mit Strahlen (0–2). */
export function mineFrame(img: HTMLImageElement, glow: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < d.data.length; i += 4) {
    const [r, gr, b] = [d.data[i]!, d.data[i + 1]!, d.data[i + 2]!];
    if (r < gr + 40 || b < gr + 40) continue;
    const k = [0.35, 1, 1.5][glow]!;
    d.data[i] = r * k;
    d.data[i + 1] = gr * k + (glow === 2 ? 70 : 0);
    d.data[i + 2] = b * k;
  }
  g.putImageData(d, 0, 0);
  if (glow === 2) for (let a = 0; a < 8; a++) for (let r = 5; r < (a % 2 ? 7 : 10); r++) {
    g.fillStyle = MAG[r < 7 ? 1 : 2]!;
    g.fillRect(Math.round(MINE_LENS[0] + Math.cos((a * TAU) / 8) * r), Math.round(MINE_LENS[1] + Math.sin((a * TAU) / 8) * r), 1, 1);
  }
  return c;
}
const MINE_LENS = [16, 13] as const;

/** Explosion aus Feuerballen (`calm` = nur aufgewirbelte Erde, ohne Blitz und Funken): Blitz, Ballen fliegen auseinander und kühlen ab, Funken und Brocken fallen. Umkreis `r` Pixel. */
export function burstFrames(r: number, ramp: string[], o: { n: number; rise: number; shards?: string[]; calm?: boolean }): HTMLCanvasElement[] {
  const w = Math.ceil(r * 3), h = Math.ceil(r * 2.7), cx = w / 2, base = h - Math.ceil(r * 0.48);
  const rnd = (i: number): number => { const v = Math.sin(i * 127.1 + r) * 43758.5453; return v - Math.floor(v); };
  const out = (q: number): number => 1 - (1 - q) ** 3;
  return Array.from({ length: BURST_N }, (_, i) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d')!;
    const ball = (x: number, y: number, rad: number, color: string): void => {
      g.fillStyle = color;
      for (let dy = -Math.floor(rad); dy <= rad; dy++) {
        const half = Math.round(Math.sqrt(Math.max(0, rad * rad - dy * dy)));
        g.fillRect(Math.round(x) - half, Math.round(y) + dy, half * 2 + 1, 1);
      }
    };
    const t = i / (BURST_N - 1);
    // Ballen, die kältesten zuerst (hinten).
    const balls = Array.from({ length: o.n }, (_u, j) => ({
      a: (j / o.n + rnd(j) * 0.06) * TAU, reach: 0.25 + 0.75 * rnd(j + 50), size: (0.2 + 0.2 * rnd(j + 200)) * r,
      q: (t - rnd(j + 99) * 0.08) / (0.45 + 0.55 * rnd(j + 150)),
    })).filter((p) => p.q > 0 && p.q < 1).sort((p, q) => q.q - p.q);
    for (const p of balls) {
      const x = cx + Math.cos(p.a) * r * p.reach * out(p.q);
      const y = base - (Math.abs(Math.sin(p.a)) * 0.9 + 0.1) * r * p.reach * out(p.q) - o.rise * r * p.q * p.q;
      const rad = p.size * (p.q < 0.15 ? 0.6 + (p.q / 0.15) * 0.4 : 1 - ((p.q - 0.15) / 0.85) ** 1.7);
      const k = p.q * 1.15;
      if (rad < 0.8) continue;
      ball(x, y, rad, at(ramp, k + 0.28));
      if (rad > 2) ball(x - rad * 0.14, y - rad * 0.16, rad * 0.74, at(ramp, k + 0.08));
      if (rad > 4) ball(x - rad * 0.24, y - rad * 0.28, rad * 0.4, at(ramp, k - 0.12));
    }
    // Funken: kurze Striche nach außen.
    if (!o.calm) for (let j = 0; j < 16; j++) {
      const q = t / (0.35 + 0.3 * rnd(j + 300));
      if (q <= 0 || q >= 1) continue;
      const a = Math.PI + (j + rnd(j + 320)) * (Math.PI / 16);
      for (let m = 0; m < 4 * (1 - q) + 1; m++) {
        const d = r * (0.5 + 0.9 * rnd(j + 340)) * out(q) - m;
        g.fillStyle = at(ramp, q * 0.5 + m * 0.08);
        g.fillRect(Math.round(cx + Math.cos(a) * d * 1.1), Math.round(base + Math.sin(a) * d + q * q * r * 0.5), 1, 1);
      }
    }
    // Brocken: fliegen im Bogen, bleiben kurz liegen.
    if (o.shards) for (let j = 0; j < 12; j++) {
      const q = t / (0.45 + 0.25 * rnd(j + 400));
      if (q > 1.5) continue;
      const k = Math.min(1, q);
      const x = Math.round(cx + ((j / 11) * 2 - 1) * r * 1.25 * k);
      const y = Math.round(base + 2 - 4 * k * (1 - k) * r * (0.6 + 0.9 * rnd(j + 420)));
      const big = rnd(j + 440) > 0.5 ? 3 : 2;
      g.fillStyle = o.shards[j % o.shards.length]!;
      g.fillRect(x, y - big, big + 1, big);
      g.fillStyle = '#2a1812';
      g.fillRect(x, y - 1, big + 1, 1);
    }
    // Blitz in den ersten drei Bildern, im zweiten mit Strahlen.
    if (i < 3 && !o.calm) {
      const y = base - r * 0.3;
      ball(cx, y, r * [0.45, 0.64, 0.55][i]!, ramp[2]!);
      ball(cx, y, r * [0.38, 0.55, 0.4][i]!, ramp[i < 2 ? 0 : 1]!);
      if (i === 1) for (let j = 0; j < 12; j++) for (let d = r * 0.6; d < r * (j % 2 ? 0.95 : 1.3); d++) {
        g.fillStyle = ramp[1]!;
        g.fillRect(Math.round(cx + Math.cos((j * TAU) / 12) * d), Math.round(y + Math.sin((j * TAU) / 12) * d * 0.8), 1, 1);
      }
    }
    return c;
  });
}
export const BURST_N = 22;
/** Bildbreite in Umkreisen. */
export const BURST_W = 3;
/** Magenta-Feuer, das zu dunklem Rauch abkühlt; aufgewirbelte Erde mit Glut. */
export const FIRE = ['#ffffff', '#ffd6fa', '#ff8cf0', '#e048d8', '#a01ca8', '#5f1668', '#3a2340', '#2b2030'];
export const EARTH = ['#fff6dc', '#ffd98a', '#d9a866', '#b08453', '#8a6541', '#6b4d33', '#523b29', '#42301f'];
