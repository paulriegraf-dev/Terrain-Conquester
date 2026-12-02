import type { UnitId } from '../data/units';
import { UNIT_SHEETS } from '../render/hd2d/assets';
import { UNIT_SPRITES } from '../render/hd2d/sprites';
import p_battery from '../../assets/ui/portraits/battery.png';
import p_bomber from '../../assets/ui/portraits/bomber.png';
import p_catapult from '../../assets/ui/portraits/catapult.png';
import p_colossus from '../../assets/ui/portraits/colossus.png';
import p_commander from '../../assets/ui/portraits/commander.png';
import p_drone from '../../assets/ui/portraits/drone.png';
import p_gunner from '../../assets/ui/portraits/gunner.png';
import p_hound from '../../assets/ui/portraits/hound.png';
import p_hoverscout from '../../assets/ui/portraits/hoverscout.png';
import p_landformer from '../../assets/ui/portraits/landformer.png';
import p_mudling from '../../assets/ui/portraits/mudling.png';
import p_myrcannon from '../../assets/ui/portraits/myrcannon.png';
import p_nanomedic from '../../assets/ui/portraits/nanomedic.png';
import p_plasma from '../../assets/ui/portraits/plasma.png';
import p_sniper from '../../assets/ui/portraits/sniper.png';
import p_specialForest from '../../assets/ui/portraits/specialForest.png';
import p_specialMeadow from '../../assets/ui/portraits/specialMeadow.png';
import p_specialMud from '../../assets/ui/portraits/specialMud.png';
import p_specialRubble from '../../assets/ui/portraits/specialRubble.png';
import p_specialSnow from '../../assets/ui/portraits/specialSnow.png';
import p_sphere from '../../assets/ui/portraits/sphere.png';
import p_swarmmind from '../../assets/ui/portraits/swarmmind.png';
import p_taunter from '../../assets/ui/portraits/taunter.png';
import p_terraformer from '../../assets/ui/portraits/terraformer.png';
import p_wardForest from '../../assets/ui/portraits/wardForest.png';
import p_wardMeadow from '../../assets/ui/portraits/wardMeadow.png';
import p_wardMud from '../../assets/ui/portraits/wardMud.png';
import p_wardRubble from '../../assets/ui/portraits/wardRubble.png';
import p_wardSnow from '../../assets/ui/portraits/wardSnow.png';

/**
 * Porträt einer Einheit (16.11.): erstes Bild ihres HD-2D-Sprites als CSS-Hintergrund, pixelig skaliert. Gemeinsam für
 * Fabrik-Karte und Übersicht, damit überall dieselben Figuren stehen. Ohne Sprite: leerer Platzhalter in gleicher Größe.
 */
/** Pixelmaße der Sprite-Blätter (Breite, Höhe) – die Blätter haben mehr Spalten als Bilder je Bewegung. */
const SHEET_SIZE: Readonly<Record<string, [number, number]>> = {
  'units/battery.webp': [1360, 240],
  'units/bomber.webp': [816, 144],
  'units/breaker.webp': [1088, 192],
  'units/catapult.webp': [1088, 192],
  'units/colossus.webp': [1040, 240],
  'units/commander.webp': [1088, 192],
  'units/drone.webp': [432, 144],
  'units/elite_battery.png': [720, 240],
  'units/elite_colossus.png': [720, 240],
  'units/elite_gunner.png': [432, 144],
  'units/elite_hoverscout.png': [432, 144],
  'units/elite_nanomedic.png': [432, 144],
  'units/elite_plasma.png': [816, 144],
  'units/elite_sniper.png': [432, 144],
  'units/gunner.webp': [816, 144],
  'units/hound.webp': [816, 144],
  'units/hoverscout.webp': [816, 144],
  'units/landformer.webp': [1360, 240],
  'units/mudling.webp': [1360, 240],
  'units/myrcannon.webp': [1088, 192],
  'units/nanomedic.webp': [816, 144],
  'units/old_battery.png': [432, 144],
  'units/old_colossus.png': [432, 144],
  'units/old_commander.png': [432, 144],
  'units/old_gunner.png': [432, 144],
  'units/old_hoverscout.png': [432, 144],
  'units/old_nanomedic.png': [432, 144],
  'units/old_plasma.png': [432, 144],
  'units/old_sniper.png': [432, 144],
  'units/plasma.webp': [816, 144],
  'units/sniper.webp': [816, 144],
  'units/specialForest.webp': [1360, 240],
  'units/specialMeadow.webp': [1360, 240],
  'units/specialMud.webp': [1360, 240],
  'units/specialRubble.webp': [1360, 240],
  'units/specialSnow.webp': [1360, 240],
  'units/sphere.webp': [1088, 192],
  'units/swarmmind.webp': [1088, 192],
  'units/taunter.webp': [1088, 192],
  'units/terraformer.webp': [1360, 320],
  'units/wardForest.webp': [1360, 240],
  'units/wardMeadow.webp': [1360, 240],
  'units/wardMud.webp': [1360, 240],
  'units/wardRubble.webp': [1360, 240],
  'units/wardSnow.webp': [1360, 240],
};

export function portraitStyle(unit: UnitId, size: number): string {
  const spr = UNIT_SPRITES[unit];
  if (!spr) return '';
  const dims = SHEET_SIZE[spr.sheet];
  const cols = dims ? dims[0] / spr.cell : Math.max(spr.frames.idle, spr.frames.walk, spr.frames.attack);
  const rows = dims ? dims[1] / spr.cell : 3;
  const k = size / spr.cell;
  // Verkleinert (k < 1) glatt skalieren – Nearest Neighbor wirft dabei einzelne Pixel weg und die Figur wirkt unsauber
  // (Nutzer 16.11. zum Technogunner). Vergrößert bleibt es pixelig.
  const render = k < 1 ? 'image-rendering:auto;' : '';
  return `${render}background-image:url(${UNIT_SHEETS[spr.sheet] ?? ''});background-size:${cols * spr.cell * k}px ${rows * spr.cell * k}px;background-position:0 0`;
}

export function portrait(unit: UnitId, size: number, cls = 'cx-port'): string {
  return `<span class="${cls}" style="width:${size}px;height:${size}px;${portraitStyle(unit, size)}"></span>`;
}

// ------------------------------------------------------------------ Porträt-Kacheln der Übersicht (02.12.)

/**
 * Gemalte Porträts (64×64) je Einheit. EINZIGE Stelle zum Einhängen: Datei unter `assets/ui/portraits/<unitId>.png`
 * ablegen, hier importieren und eintragen – alle Kacheln (Liste, Konter) nehmen sie dann statt des Sprite-Brustbilds.
 *
 *   import p_sniper from '../../assets/ui/portraits/sniper.png';
 *   export const PORTRAIT_FILES = { sniper: p_sniper };
 *
 * (Der Build bettet Bilder nur über Importe ein; ein Ordner lässt sich zur Laufzeit nicht durchsuchen.)
 */
export const PORTRAIT_FILES: Readonly<Partial<Record<UnitId, string>>> = {
  battery: p_battery,
  bomber: p_bomber,
  catapult: p_catapult,
  colossus: p_colossus,
  commander: p_commander,
  drone: p_drone,
  gunner: p_gunner,
  hound: p_hound,
  hoverscout: p_hoverscout,
  landformer: p_landformer,
  mudling: p_mudling,
  myrcannon: p_myrcannon,
  nanomedic: p_nanomedic,
  plasma: p_plasma,
  sniper: p_sniper,
  specialForest: p_specialForest,
  specialMeadow: p_specialMeadow,
  specialMud: p_specialMud,
  specialRubble: p_specialRubble,
  specialSnow: p_specialSnow,
  sphere: p_sphere,
  swarmmind: p_swarmmind,
  taunter: p_taunter,
  terraformer: p_terraformer,
  wardForest: p_wardForest,
  wardMeadow: p_wardMeadow,
  wardMud: p_wardMud,
  wardRubble: p_wardRubble,
  wardSnow: p_wardSnow,
};

const images = new Map<string, HTMLImageElement>();
/** Bild zu einer Daten-URL, einmal geladen und geteilt. */
function image(src: string): HTMLImageElement {
  let im = images.get(src);
  if (!im) {
    im = new Image();
    im.src = src;
    images.set(src, im);
  }
  return im;
}
/** Sprite-Blatt einer Einheit als Bild (für Canvas-Zeichnungen); `undefined` ohne Sprite. */
export function sheetImage(unit: UnitId): HTMLImageElement | undefined {
  const src = UNIT_SHEETS[UNIT_SPRITES[unit]?.sheet ?? ''];
  return src ? image(src) : undefined;
}
/** Ruft `fn`, sobald das Bild da ist (sofort, wenn schon geladen). */
export function whenLoaded(im: HTMLImageElement, fn: () => void): void {
  if (im.complete && im.naturalWidth > 0) fn();
  else im.addEventListener('load', fn, { once: true });
}

export interface SpriteBounds { x0: number; y0: number; w: number; h: number }
const bounds = new Map<UnitId, SpriteBounds>();
/** Sichtbare Pixel des ersten Stand-Bilds (einmal ausgemessen). Erst aufrufen, wenn das Blatt geladen ist. */
export function spriteBounds(unit: UnitId): SpriteBounds | undefined {
  const hit = bounds.get(unit);
  if (hit) return hit;
  const spr = UNIT_SPRITES[unit];
  const im = sheetImage(unit);
  if (!spr || !im || !im.complete || im.naturalWidth === 0) return undefined;
  const c = document.createElement('canvas');
  c.width = c.height = spr.cell;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(im, 0, 0, spr.cell, spr.cell, 0, 0, spr.cell, spr.cell);
  const d = g.getImageData(0, 0, spr.cell, spr.cell).data;
  let x0 = spr.cell, y0 = spr.cell, x1 = -1, y1 = -1;
  for (let y = 0; y < spr.cell; y++) {
    for (let x = 0; x < spr.cell; x++) {
      if (d[(y * spr.cell + x) * 4 + 3]! <= 40) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  const b = x1 < 0 ? { x0: 0, y0: 0, w: spr.cell, h: spr.cell } : { x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  bounds.set(unit, b);
  return b;
}

/**
 * Sprite-Brustbild: Stand-Bild 0, auf die sichtbaren Pixel beschnitten und nur ganzzahlig vergrößert. Kleine Figuren
 * passen ganz in die Kachel (mindestens 2×), große zeigen Kopf und Brust (Kopf oben).
 */
function drawSprite(g: CanvasRenderingContext2D, unit: UnitId, box: number): void {
  const spr = UNIT_SPRITES[unit]!;
  const im = sheetImage(unit)!;
  const b = spriteBounds(unit)!;
  const whole = Math.floor((box - 4) / Math.max(b.w, b.h));
  const k = Math.max(1, whole >= 2 ? whole : Math.round((box * 1.25) / Math.max(b.w, b.h * 0.8)));
  const view = box / k; // Ausschnitt in Sprite-Pixeln
  const top = b.h * k > box ? b.y0 - Math.max(1, Math.round(b.h * 0.04)) : b.y0 + b.h / 2 - view / 2;
  const dx = Math.round(box / 2 - (b.x0 + b.w / 2) * k);
  const dy = Math.round(-top * k);
  g.save();
  if (spr.flip) {
    g.translate(box, 0);
    g.scale(-1, 1);
  }
  g.drawImage(im, 0, 0, spr.cell, spr.cell, dx, dy, spr.cell * k, spr.cell * k);
  g.restore();
}

/** Gemaltes Porträt (64×64): ab 44 px Kachel 1:1 (oben-mittig beschnitten), darunter halbiert – nie krumm vergrößert. */
function drawFile(g: CanvasRenderingContext2D, im: HTMLImageElement, box: number): void {
  const k = box >= 44 ? 1 : 0.5;
  g.imageSmoothingEnabled = k < 1;
  const w = im.naturalWidth * k;
  g.drawImage(im, Math.round((box - w) / 2), k < 1 ? Math.round((box - im.naturalHeight * k) / 2) : 0, w, im.naturalHeight * k);
}

/**
 * Porträt-Kachel einer Einheit als Canvas (`box` × `box` Logikpixel) – die EINE Funktion für alle Porträts der
 * Einheiten-Ansicht. Nimmt das gemalte Porträt aus PORTRAIT_FILES, sonst das Sprite-Brustbild. Braucht ein DOM.
 */
export function portraitCanvas(unit: UnitId, box: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = box;
  c.className = 'cxu-port';
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  const file = PORTRAIT_FILES[unit];
  if (file) {
    const im = image(file);
    whenLoaded(im, () => drawFile(g, im, box));
  } else {
    const im = sheetImage(unit);
    if (im) whenLoaded(im, () => drawSprite(g, unit, box));
  }
  return c;
}
