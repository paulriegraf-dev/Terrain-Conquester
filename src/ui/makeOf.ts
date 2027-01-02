/**
 * „Make-of" einer Einheit (Nutzer 02.01.): Die Figur wird vor den Augen gezeichnet – Umriss skizzieren, grobe Farbblöcke
 * setzen, feiner werden, fertig pixeln. Für Ladezeiten (Ladebildschirm; überall nutzbar, wo kurz gewartet wird).
 * `drawMaking` zeichnet den Stand `q` (0 … 1) mit den Füßen auf (x, floor); ab 1 steht das fertige Bild.
 */
import type { UnitId } from '../data/units';
import { UNIT_SPRITES } from '../render/hd2d/sprites';
import { sheetImage } from './unitPortrait';

/** Anteile der vier Schritte an der Gesamtzeit. */
const STEP = { outline: 0.24, coarse: 0.5, mid: 0.72, fine: 0.96 } as const;
const LINE = '#a9bfcf';
const PEN = '#ffffff';

interface Making {
  cell: number;
  /** Umriss-Pixel in Zeichenreihenfolge (einmal um die Figur herum). */
  edge: Int16Array;
  /** Grobe Blöcke (6 px) in der Reihenfolge, in der sie gesetzt werden. */
  blocks: { x: number; y: number; c: string }[];
  mid: HTMLCanvasElement;
  full: HTMLCanvasElement;
  top: number;
  bottom: number;
  left: number;
  right: number;
}

const made = new Map<UnitId, Making | null>();

function mosaic(doc: Document, d: ImageData, size: number): { cv: HTMLCanvasElement; blocks: { x: number; y: number; c: string }[] } {
  const n = d.width;
  const cv = doc.createElement('canvas');
  cv.width = cv.height = n;
  const g = cv.getContext('2d')!;
  const blocks: { x: number; y: number; c: string }[] = [];
  for (let by = 0; by < n; by += size) for (let bx = 0; bx < n; bx += size) {
    let r = 0, gr = 0, b = 0, k = 0;
    for (let y = by; y < Math.min(n, by + size); y++) for (let x = bx; x < Math.min(n, bx + size); x++) {
      const i = (y * n + x) * 4;
      if (d.data[i + 3]! < 128) continue;
      r += d.data[i]!; gr += d.data[i + 1]!; b += d.data[i + 2]!; k++;
    }
    if (k * 3 < size * size) continue; // fast leerer Block: weglassen, sonst wird die Figur klobig
    const c = `rgb(${Math.round(r / k)},${Math.round(gr / k)},${Math.round(b / k)})`;
    g.fillStyle = c;
    g.fillRect(bx, by, size, size);
    blocks.push({ x: bx, y: by, c });
  }
  return { cv, blocks };
}

/** Vorbereiten (einmal je Einheit, sobald ihr Blatt geladen ist). null = Bild noch nicht da oder nicht lesbar. */
function prepare(doc: Document, unit: UnitId): Making | null {
  const hit = made.get(unit);
  if (hit) return hit;
  const spr = UNIT_SPRITES[unit];
  const im = sheetImage(unit);
  if (!spr || !im?.complete || im.naturalWidth === 0) return null;
  const n = spr.cell;
  const full = doc.createElement('canvas');
  full.width = full.height = n;
  const g = full.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(im, 0, n, n, n, 0, 0, n, n); // erstes Laufbild: daraus läuft die Figur gleich los
  let d: ImageData;
  try {
    d = g.getImageData(0, 0, n, n);
  } catch {
    made.set(unit, null);
    return null;
  }
  const solid = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < n && y < n && d.data[(y * n + x) * 4 + 3]! >= 128;
  const pts: [number, number][] = [];
  let sx = 0, sy = 0, top = n, bottom = 0, left = n, right = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!solid(x, y)) continue;
    top = Math.min(top, y);
    left = Math.min(left, x);
    right = Math.max(right, x + 1);
    bottom = Math.max(bottom, y);
    if (solid(x - 1, y) && solid(x + 1, y) && solid(x, y - 1) && solid(x, y + 1)) continue;
    pts.push([x, y]);
    sx += x;
    sy += y;
  }
  const cx = sx / Math.max(1, pts.length);
  const cy = sy / Math.max(1, pts.length);
  // Einmal um die Figur herum, oben beginnend – wie ein Stift, der den Umriss zieht.
  const ang = (p: [number, number]): number => (Math.atan2(p[0] - cx, cy - p[1]) + Math.PI * 2) % (Math.PI * 2);
  pts.sort((a, b) => ang(a) - ang(b));
  const coarse = mosaic(doc, d, 6);
  // Blöcke von unten nach oben setzen, in der Zeile mit etwas Unordnung (wirkt wie von Hand).
  coarse.blocks.sort((a, b) => b.y - a.y || ((a.x * 7 + a.y * 3) % 5) - ((b.x * 7 + b.y * 3) % 5));
  const m: Making = { cell: n, edge: Int16Array.from(pts.flat()), blocks: coarse.blocks, mid: mosaic(doc, d, 3).cv, full, top, bottom: bottom + 1, left, right };
  made.set(unit, m);
  return m;
}

/** Stand `q` zeichnen. Liefert false, solange das Bild noch nicht bereit ist. */
export function drawMaking(g: CanvasRenderingContext2D, doc: Document, unit: UnitId, q: number, x: number, floor: number, flip: boolean): boolean {
  const m = prepare(doc, unit);
  if (!m) return false;
  const n = m.cell;
  g.save();
  g.translate(x, floor);
  if (flip) g.scale(-1, 1);
  g.translate(-Math.round(n / 2), -n);
  const part = (a: number, b: number): number => Math.max(0, Math.min(1, (q - a) / (b - a)));
  const rows = m.bottom - m.top;
  // 4 Feinschliff: echte Pixel, Zeile für Zeile von oben
  const fine = Math.round(part(STEP.mid, STEP.fine) * rows);
  // 3 feinere Blöcke, ebenfalls von oben
  const mid = Math.round(part(STEP.coarse, STEP.mid) * rows);
  if (q >= STEP.fine) {
    g.drawImage(m.full, 0, 0);
  } else {
    // 2 grobe Blöcke
    const nb = Math.round(part(STEP.outline, STEP.coarse) * m.blocks.length);
    if (mid < rows) {
      g.save();
      g.beginPath();
      g.rect(0, m.top + mid, n, rows - mid);
      g.clip();
      for (let k = 0; k < nb; k++) {
        const b = m.blocks[k]!;
        g.fillStyle = b.c;
        g.fillRect(b.x, b.y, 6, 6);
      }
      g.restore();
    }
    if (mid > fine) g.drawImage(m.mid, 0, m.top + fine, n, mid - fine, 0, m.top + fine, n, mid - fine);
    if (fine > 0) g.drawImage(m.full, 0, m.top, n, fine, 0, m.top, n, fine);
    // 1 Umriss: bleibt stehen, bis der Feinschliff ihn überzeichnet
    const ne = Math.round(part(0, STEP.outline) * (m.edge.length / 2));
    g.fillStyle = LINE;
    for (let k = 0; k < ne; k++) {
      const py = m.edge[k * 2 + 1]!;
      if (py >= m.top + fine) g.fillRect(m.edge[k * 2]!, py, 1, 1);
    }
    // Stift: heller Punkt an der Stelle, an der gerade gearbeitet wird
    g.fillStyle = PEN;
    if (q < STEP.outline && ne > 0) g.fillRect(m.edge[(ne - 1) * 2]! - 1, m.edge[(ne - 1) * 2 + 1]! - 1, 2, 2);
    else if (q < STEP.coarse && nb > 0) g.fillRect(m.blocks[nb - 1]!.x + 2, m.blocks[nb - 1]!.y + 2, 2, 2);
    else if (q >= STEP.coarse) {
      // Arbeitszeile: dezent, nur so breit wie die Figur
      g.globalAlpha = 0.55;
      g.fillStyle = LINE;
      g.fillRect(m.left, m.top + (q < STEP.mid ? mid : fine), m.right - m.left, 1);
      g.globalAlpha = 1;
    }
  }
  g.restore();
  return true;
}
