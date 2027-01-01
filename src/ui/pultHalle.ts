/**
 * Fertigungshalle (01.01.): das Bild im Fabrik-Fenster der Pult-Oberfläche. Vor dem Raum der Fraktion baut sich die
 * Einheit, die gerade entsteht, von unten nach oben auf – so weit, wie die Fabrik wirklich ist. Ist sie fertig, bleibt sie
 * kurz stehen und blendet sanft aus; niemand läuft. Die nächste Stufe steht als dunkle Silhouette daneben.
 * Gezeichnet wird in halber Größe (528 × 130), das Bild steht verdoppelt im Fenster.
 */
import type { UnitId } from '../data/units';
import { UNIT_SPRITES } from '../render/hd2d/sprites';
import { sheetImage, spriteBounds } from './unitPortrait';
import { PULT_IMG, type PultKey } from './pultAssets';

const ACCENT: Record<PultKey, string> = { tc: '#4fe6ee', myr: '#ff7ad0', tf: '#d9f25c' };
/** Bodenlinie im Raumbild (Zeile), je Fraktion. */
const FLOOR: Record<PultKey, number> = { tc: 186, myr: 184, tf: 191 };
const LIGHT = 'brightness(1.32) saturate(1.2)';
/** So lange blendet die fertige Einheit aus (ms). */
const FADE = 1200;

const rooms = new Map<PultKey, HTMLImageElement>();
function room(key: PultKey): HTMLImageElement {
  let im = rooms.get(key);
  if (!im) {
    im = new Image();
    im.src = PULT_IMG[key].raum;
    rooms.set(key, im);
  }
  return im;
}

const buf = typeof document === 'undefined' ? null : document.createElement('canvas');
/** Ein Standbild der Einheit, ganz in einer Farbe (für Schimmer und Silhouette). */
function tint(im: HTMLImageElement, cell: number, color: string): HTMLCanvasElement {
  const c = buf!;
  c.width = cell;
  c.height = cell;
  const g = c.getContext('2d')!;
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, cell, cell);
  g.drawImage(im, 0, 0, cell, cell, 0, 0, cell, cell);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = color;
  g.fillRect(0, 0, cell, cell);
  return c;
}

export interface HallState {
  key: PultKey;
  /** Was die Fabrik gerade baut. */
  unit: UnitId;
  /** Nächste, noch gesperrte Einheit (Silhouette) – oder null. */
  next: UnitId | null;
  /** Baufortschritt 0–1. */
  share: number;
  /** false: Fabrik rüstet um oder wird ausgebaut – die Figur bleibt blass. */
  building: boolean;
}

export class Halle {
  private lastShare = 0;
  private lastUnit: UnitId | null = null;
  private fadeFrom = -1e9;
  private readonly still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(private readonly canvas: HTMLCanvasElement) {}

  paint(s: HallState, now: number): void {
    const c = this.canvas;
    const g = c.getContext('2d');
    if (!g) return;
    const H = c.height;
    const W = c.width;
    const fy = H - 16;
    const a = ACCENT[s.key];
    g.imageSmoothingEnabled = false;
    g.globalAlpha = 1;
    g.filter = 'none';
    g.fillStyle = '#08070c';
    g.fillRect(0, 0, W, H);
    const R = room(s.key);
    if (R.complete && R.naturalWidth > 0) g.drawImage(R, 0, FLOOR[s.key] - fy, W, H, 0, 0, W, H);

    // Einheit gewechselt: ohne Ausblenden neu anfangen. Fortschritt springt zurück: die fertige blendet aus.
    if (this.lastUnit !== s.unit) {
      this.lastUnit = s.unit;
      this.fadeFrom = -1e9;
    } else if (s.share < this.lastShare - 0.3 && !this.still) this.fadeFrom = now;
    this.lastShare = s.share;

    const nx = s.next;
    const x0 = 196;
    if (nx) this.silhouette(g, nx, 330, fy, a);
    const spr = UNIT_SPRITES[s.unit];
    const im = sheetImage(s.unit);
    if (!spr || !im || !im.complete || im.naturalWidth === 0) return;
    const w = spr.cell;
    const x = Math.round(x0 - w / 2);
    const y = fy - w + 2;
    const b = spriteBounds(s.unit);
    const foot = b ? b.y0 + b.h : w; // unterste Zeile der Figur
    const top = b ? b.y0 : 0;
    const dy = w - foot; // Figur auf die Bodenlinie stellen
    // Plattform mit Fortschrittsstrich
    g.fillStyle = a;
    g.globalAlpha = 0.22;
    g.fillRect(x0 - 28, fy, 56, 3);
    g.globalAlpha = 0.8;
    g.fillRect(x0 - 28, fy + 3, Math.round(56 * s.share), 1);
    g.globalAlpha = 1;
    const fade = (now - this.fadeFrom) / FADE;
    if (fade >= 0 && fade < 1) {
      // die eben fertig gewordene Einheit: steht und blendet aus
      const k = Math.floor(now / 240) % Math.max(1, spr.frames.idle);
      g.globalAlpha = 1 - fade;
      g.filter = LIGHT;
      g.drawImage(im, k * w, 0, w, w, x, y + dy, w, w);
      g.filter = 'none';
      g.globalAlpha = 1;
      return;
    }
    const share = s.building ? s.share : 0;
    const cut = Math.round(foot - (foot - top) * share);
    g.globalAlpha = s.building ? 0.24 : 0.14;
    g.drawImage(tint(im, w, a), 0, 0, w, cut, x, y + dy, w, cut);
    g.globalAlpha = 1;
    if (cut < w) {
      g.filter = LIGHT;
      g.drawImage(im, 0, cut, w, w - cut, x, y + dy + cut, w, w - cut);
      g.filter = 'none';
      g.fillStyle = a;
      g.globalAlpha = 0.75;
      g.fillRect(x0 - 24, y + dy + cut, 48, 1);
      g.globalAlpha = 1;
    }
  }

  private silhouette(g: CanvasRenderingContext2D, unit: UnitId, cx: number, fy: number, a: string): void {
    const spr = UNIT_SPRITES[unit];
    const im = sheetImage(unit);
    if (!spr || !im || !im.complete || im.naturalWidth === 0) return;
    const w = spr.cell;
    const b = spriteBounds(unit);
    const dy = w - (b ? b.y0 + b.h : w);
    const x = Math.round(cx - w / 2);
    const y = fy - w + 2 + dy;
    const edge = tint(im, w, a);
    g.globalAlpha = 0.3;
    for (const [X, Y] of [[1, 0], [-1, 0], [0, -1]] as const) g.drawImage(edge, x + X, y + Y);
    g.globalAlpha = 1;
    g.drawImage(tint(im, w, 'rgba(8,7,12,0.86)'), x, y);
  }
}
