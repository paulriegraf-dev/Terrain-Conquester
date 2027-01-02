import { AI_LEVEL_CHOICES } from '../ai/simpleAi';
import type { AiLevel } from '../ai/simpleAi';
import { FACTIONS, FACTION_IDS } from '../data/factions';
import type { FactionId } from '../data/factions';
import { PLAYABLE_MAPS as MAPS } from '../data/maps';
import { OVERTIME_VARIANTS, OVERTIME_VARIANT_IDS } from '../data/rules';
import type { OvertimeVariant } from '../data/rules';
import { STATIONS, pairLabel, stationPool } from '../data/stations';
import type { StationMode } from '../data/stations';
import type { UnitId } from '../data/units';
import { BUILDINGS_SHEET, KULISSE, UNIT_SHEETS } from '../render/hd2d/assets';
import { BUILDING_INDEX } from '../render/hd2d/renderer3d';
import { UNIT_SPRITES } from '../render/hd2d/sprites';
import type { PlayerId } from '../sim/types';
import emblemMyr from '../../assets/ui/emblem_myriaden_32.png';
import emblemTc from '../../assets/ui/emblem_technoclan_32.png';
import emblemTf from '../../assets/ui/emblem_terraformer_32.png';
import { escapeHtml } from './format';
import type { LobbyView } from './lobby';

/**
 * Fraktionswahl (Menü-Umbau Phase C): zweiter Zustand der Titel-Bühne (`data-screen="faction"`), zwischen Titel
 * und Partie. Drei Plakate als schräge Schotten (je ein Canvas mit Himmel, Bergen, Gebäuden, Einheiten, Partikeln),
 * unten links die Fraktion als freier Text, unten rechts die Einstellungen als Textzeilen.
 *
 * Betriebsarten: `ki` (Einzelspieler) und `mp` (Mehrspieler). Im Mehrspieler zeigt eine Raumzeile oben den Code und
 * den Verbindungsstand; statt der KI steht der Mitspieler, Karte, Seite und Spielbeschleuniger stellt der Host.
 * Die Klasse hält nur Anzeige und Auswahl; Starten, Netz und Wechsel der Bildschirme macht game.ts über `hooks`.
 */

export interface FactionStart {
  mapId: string;
  level: AiLevel;
  /** [deine Fraktion, Fraktion der KI] */
  factions: [FactionId, FactionId];
  side: PlayerId;
  stations: StationMode;
}

export interface FactionHooks {
  /** Mehrspieler: eigene Fraktion gewählt. */
  mpFaction(f: FactionId): void;
  /** Mehrspieler (nur Host): Karte, Seite oder Spielbeschleuniger geändert. */
  mpSetting(key: 'map' | 'side' | 'overtime', value: string): void;
}

const COLOR: Record<FactionId, string> = { technoclan: '#5fd0ff', myriaden: '#ff9a3c', terraformer: '#9bd65a' };
const EMBLEM: Record<FactionId, string> = { technoclan: emblemTc, myriaden: emblemMyr, terraformer: emblemTf };
/** Untertitel und drei Stichpunkte je Fraktion (Wortlaut vom Nutzer festgelegt, siehe docs/ui-mockups). */
const STORY: Record<FactionId, { tag: string; pts: [string, string, string] }> = {
  technoclan: { tag: 'Elite durch Protokolle', pts: ['In jeder Spielphase stabil', 'Einheiten steigen über Protokolle zur Elite auf', 'Schwere Feuerkraft: Railgun-Batterie und Koloss'] },
  myriaden: { tag: 'Masse mit Lebensuhr', pts: ['Die meisten Einheiten auf dem Feld', 'Lebensuhr: Truppen zerfallen mit der Zeit', 'Brut und Gelege verändern die eigenen Fabriken'] },
  terraformer: { tag: 'Naturgewalt', pts: ['Fünf Geländearten, fünf Fabriken', 'Früh verwundbar, spät übermächtig', 'Terraformer formen Boden und rufen Wesen'] },
};
/** Stufen der KI aus AI_LEVEL_CHOICES („Normal“ ist intern `easy`, das alte Normal ist nicht wählbar). Die Erklärzeile folgt den Stufenwerten der KI. */
const LEVEL_INFO: Partial<Record<AiLevel, string>> = {
  easy: 'Entscheidet gemächlich und greift öfter zur zweitbesten Wahl.',
  paulslike: 'Entscheidet schnell und nimmt immer die beste Wahl.',
};
const LEVELS = AI_LEVEL_CHOICES.map((c) => ({ ...c, info: LEVEL_INFO[c.level] ?? '' }));

// ------------------------------------------------------------------ Plakat-Szenen

/** Ding auf dem Plakat. x: Entwurfspixel ab Plakatmitte, y: Tiefe unter dem Horizont (größer = weiter vorn). */
interface Prop { b?: string; unit?: UnitId; x: number; y: number; big?: boolean; left?: boolean; air?: boolean; ph?: number }

const drones = (): Prop[] => Array.from({ length: 7 }, (_, i) => ({ unit: 'drone' as UnitId, x: -132 + i * 44, y: -(118 + ((i * 37) % 44)), air: true, ph: i * 0.9, left: i % 2 === 1 }));
const SCENES: Record<FactionId, { sky: [string, string, string, string]; ground: [string, string]; props: Prop[] }> = {
  technoclan: {
    sky: ['#0b1130', '#1b2b55', '#2f5f86', '#1a2430'], ground: ['#1d2633', '#0b0f15'],
    props: [
      { b: 'technoclan:workshop', x: -150, y: 0 }, { b: 'technoclan:barracks', x: 150, y: 0 }, { b: 'hq:technoclan', x: 0, y: 34, big: true },
      { unit: 'battery', x: -118, y: 84 }, { unit: 'colossus', x: 118, y: 80, left: true },
      { unit: 'gunner', x: -34, y: 112 }, { unit: 'sniper', x: 44, y: 124, left: true },
    ],
  },
  myriaden: {
    sky: ['#1a0b18', '#4a1a2c', '#a4512a', '#2a1810'], ground: ['#3a2416', '#120b07'],
    props: [
      { b: 'myriaden:workshop', x: -150, y: 0 }, { b: 'myriaden:barracks', x: 150, y: 0 }, { b: 'hq:myriaden', x: 0, y: 34, big: true },
      { unit: 'catapult', x: -118, y: 84 }, { unit: 'myrcannon', x: 118, y: 84, left: true },
      { unit: 'sphere', x: -34, y: 114 }, { unit: 'hound', x: 52, y: 124, left: true },
      ...drones(),
    ],
  },
  terraformer: {
    sky: ['#0b1a16', '#1e3b2a', '#6d8a3c', '#1f2412'], ground: ['#2f3d1c', '#0e1409'],
    props: [
      ...(['meadowhall', 'grove', 'mudpit', 'frosthall', 'quarry'] as const).map((id, i) => ({ b: `terraformer:${id}`, x: -200 + i * 100, y: Math.abs(i - 2) * 16 - 12 })),
      { b: 'hq:terraformer', x: 0, y: 58, big: true },
      { unit: 'wardMeadow' as UnitId, x: -150, y: 88 }, { unit: 'specialForest' as UnitId, x: 150, y: 88, left: true },
      { unit: 'specialMeadow' as UnitId, x: -62, y: 118 }, { unit: 'landformer' as UnitId, x: 70, y: 124, left: true },
    ],
  },
};

const images = new Map<string, HTMLImageElement>();
function image(src: string): HTMLImageElement {
  let im = images.get(src);
  if (!im) {
    im = new Image();
    im.src = src;
    images.set(src, im);
  }
  return im;
}
const ready = (im: HTMLImageElement): boolean => im.complete && im.naturalWidth > 0;

interface Bounds { x0: number; w: number; foot: number }
const boundsCache = new Map<string, Bounds>();
/** Sichtbare Pixel einer Zelle (einmal ausgemessen): linke Kante, Breite und unterste Reihe – dort stehen die Füße. */
function cellBounds(key: string, im: HTMLImageElement, sx: number, sy: number, cell: number): Bounds {
  const hit = boundsCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = cell;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(im, sx, sy, cell, cell, 0, 0, cell, cell);
  const d = g.getImageData(0, 0, cell, cell).data;
  let x0 = cell;
  let x1 = -1;
  let foot = -1;
  for (let y = 0; y < cell; y++) {
    for (let x = 0; x < cell; x++) {
      if (d[(y * cell + x) * 4 + 3]! <= 40) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      foot = y;
    }
  }
  const b = x1 < 0 ? { x0: 0, w: cell, foot: cell } : { x0, w: x1 - x0 + 1, foot: foot + 1 };
  boundsCache.set(key, b);
  return b;
}

interface Particle { x: number; y: number; v: number; s: number }

/** Ein Plakat: zeichnet seine Szene in Logikpixeln auf ein Canvas, das mit dem Plakat mitwächst. */
class Poster {
  readonly el: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private readonly parts: Particle[];
  /** Maus über dem Plakat oder Fraktion gewählt: Figuren greifen an, Drohnen und Partikel werden schneller. */
  hot = false;

  constructor(doc: Document, readonly faction: FactionId) {
    this.el = doc.createElement('div');
    this.el.className = 'fs-poster';
    this.el.dataset.f = faction;
    this.el.tabIndex = -1;
    this.el.setAttribute('role', 'radio');
    this.el.setAttribute('aria-checked', 'false');
    this.el.setAttribute('aria-label', `${FACTIONS[faction].name} wählen`);
    this.el.style.setProperty('--fc', COLOR[faction]);
    this.canvas = doc.createElement('canvas');
    this.el.append(this.canvas, Object.assign(doc.createElement('i'), { className: 'fs-glow' }));
    this.g = this.canvas.getContext('2d')!;
    this.parts = Array.from({ length: faction === 'myriaden' ? 44 : 30 }, () => ({ x: Math.random(), y: Math.random(), v: 0.2 + Math.random() * 0.6, s: Math.random() < 0.2 ? 2 : 1 }));
  }

  /** `t` in ms, `nx` Mausposition −0,5…0,5 über der Bühne (Parallaxe), `u` Figurenmaßstab (für alle Plakate gleich). */
  draw(t: number, nx: number, u: number, narrow: boolean): void {
    const W = this.canvas.clientWidth;
    const H = this.canvas.clientHeight;
    if (W < 2 || H < 2) return;
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W;
      this.canvas.height = H;
    }
    const g = this.g;
    g.imageSmoothingEnabled = false;
    const scene = SCENES[this.faction];
    const d = u / 2;
    const px = (v: number): number => Math.round(v * d);
    // Horizont: Die Szene steht mittig über dem Textbereich (unten gut 230 px); bei Maßstab 1 so tief, dass das HQ ganz ins Bild passt.
    // Hochkant (Text und Einstellungen untereinander, gut die untere Hälfte): Szene ins obere Drittel.
    const hy = narrow ? Math.round(H * 0.3) : Math.max(Math.round((H - 230) * 0.5 + 30 * u), u === 1 ? 137 : 0);
    const cx = Math.round(W / 2);
    const farX = Math.round(-nx * 10 * d);
    const nearX = Math.round(nx * 8 * d);

    const sky = g.createLinearGradient(0, 0, 0, hy + px(40));
    scene.sky.forEach((c, i) => sky.addColorStop([0, 0.45, 0.82, 1][i]!, c));
    g.fillStyle = sky;
    g.fillRect(0, 0, W, hy + px(40));

    const berge = image(KULISSE.berge);
    if (ready(berge)) {
      const edge = 22; // leerer Rand links und rechts im Bild
      const sw = berge.naturalWidth - 2 * edge;
      const bw = sw * u;
      const bh = berge.naturalHeight * u;
      g.globalAlpha = 0.55;
      // Die Bergkette ist nicht nahtlos: Jede zweite Kachel gespiegelt, dann treffen immer gleiche Kanten aufeinander.
      const x0 = Math.round(cx + farX - bw / 2);
      for (let n = Math.floor(-x0 / bw); x0 + n * bw < W; n++) {
        const x = x0 + n * bw;
        g.save();
        if (n & 1) {
          g.translate(2 * x + bw, 0);
          g.scale(-1, 1);
        }
        g.drawImage(berge, edge, 0, sw, berge.naturalHeight, x, hy + px(16) - bh, bw, bh);
        g.restore();
      }
      g.globalAlpha = 1;
    }
    const ground = g.createLinearGradient(0, hy, 0, H);
    ground.addColorStop(0, scene.ground[0]);
    ground.addColorStop(0.7, scene.ground[1]);
    ground.addColorStop(1, scene.ground[1]);
    g.fillStyle = ground;
    g.fillRect(0, hy + px(8), W, H - hy);
    // Horizontlinie in der Fraktionsfarbe, hart gesetzt
    g.fillStyle = COLOR[this.faction];
    g.globalAlpha = 0.22;
    g.fillRect(0, hy + px(8), W, Math.max(1, u >> 1));
    g.globalAlpha = 1;

    this.particles(t, W, H, u);

    const sheet = image(BUILDINGS_SHEET);
    const step = this.hot ? 80 : 110;
    for (const p of [...scene.props].sort((a, b) => a.y - b.y)) {
      const x = cx + nearX + px(p.x);
      const y = hy + px(p.y);
      if (p.b) {
        if (!ready(sheet)) continue;
        const idx = BUILDING_INDEX[p.b] ?? 0;
        const k = p.big ? Math.floor(1.5 * u) : u;
        const b = cellBounds(`b${idx}`, sheet, idx * 96, 0, 96);
        this.shadow(x, y, Math.round(b.w * k * 0.92), Math.max(2, 3 * k));
        g.drawImage(sheet, idx * 96, 0, 96, 96, Math.round(x - (b.x0 + b.w / 2) * k), y - b.foot * k, 96 * k, 96 * k);
        continue;
      }
      const spr = UNIT_SPRITES[p.unit!];
      const im = spr && image(UNIT_SHEETS[spr.sheet] ?? '');
      if (!spr || !im || !ready(im)) continue;
      const k = p.air ? Math.max(1, u - 1) : u;
      const b = cellBounds(`u${p.unit}`, im, 0, 0, spr.cell);
      // Reihe 0 Stand, Reihe 2 Angriff: Technoclan und Terra-Former greifen an, solange das Plakat „heiß“ ist.
      const attack = this.hot && !p.air && this.faction !== 'myriaden';
      const count = attack ? spr.frames.attack : spr.frames.idle;
      const frame = Math.floor(t / step + (p.x + 300) * 0.37) % count;
      let ox = 0;
      let oy = 0;
      if (p.air) {
        const r = this.hot ? 16 : 8;
        const speed = this.hot ? 2.2 : 1;
        ox = px(Math.round(Math.cos((t / 600) * speed + p.ph!) * r));
        oy = px(Math.round((Math.sin((t / 430) * speed + p.ph! * 1.7) * r) / 2));
      } else this.shadow(x, y, Math.round(b.w * k * 0.9), Math.max(2, 2 * k));
      // Blätter zeigen nach rechts (mit `flip` nach links); `left` dreht die Figur zur Plakatmitte.
      const mirror = !!p.left !== !!spr.flip;
      const center = mirror ? spr.cell - (b.x0 + b.w / 2) : b.x0 + b.w / 2;
      const dx = Math.round(x + ox - center * k);
      const dy = y + oy - b.foot * k;
      if (mirror) {
        g.save();
        g.translate(dx + spr.cell * k, dy);
        g.scale(-1, 1);
        g.drawImage(im, frame * spr.cell, (attack ? 2 : 0) * spr.cell, spr.cell, spr.cell, 0, 0, spr.cell * k, spr.cell * k);
        g.restore();
      } else g.drawImage(im, frame * spr.cell, (attack ? 2 : 0) * spr.cell, spr.cell, spr.cell, dx, dy, spr.cell * k, spr.cell * k);
    }
    this.edge(W, H, Math.max(1, u >> 1));
  }

  /**
   * Linke Schnittkante des Schotts (von oben 64 px eingerückt bis unten 0, wie der clip-path): ein Schattenband und
   * eine helle Linie in der Fraktionsfarbe – so liegt jedes Plakat sichtbar auf dem linken Nachbarn.
   */
  private edge(W: number, H: number, line: number): void {
    const g = this.g;
    const slant = W < 240 ? 28 : 64; // schmale Plakate (Handy hochkant) haben den kleineren Schnitt, siehe faction.css
    for (let y = 0; y < H; y++) {
      const x = Math.round(slant * (1 - y / H));
      g.fillStyle = 'rgba(0, 0, 0, 0.5)';
      g.fillRect(x, y, 3 * line, 1);
      g.fillStyle = 'rgba(0, 0, 0, 0.22)';
      g.fillRect(x + 3 * line, y, 7 * line, 1);
      g.fillStyle = COLOR[this.faction];
      g.globalAlpha = 0.55;
      g.fillRect(x, y, line, 1);
      g.globalAlpha = 1;
    }
  }

  /** Bodenschatten als Pixel-Ellipse (zeilenweise, ohne weiche Kante). */
  private shadow(x: number, y: number, w: number, h: number): void {
    const g = this.g;
    g.fillStyle = 'rgba(0, 0, 0, 0.42)';
    for (let r = -h; r <= h; r++) {
      const half = Math.round((w / 2) * Math.sqrt(1 - (r * r) / ((h + 0.5) * (h + 0.5))));
      g.fillRect(x - half, y + r - 1, half * 2, 1);
    }
  }

  /** Technoclan: Funken steigen auf. Myriaden: Glut treibt nach oben. Terra-Former: Blütenstaub sinkt. */
  private particles(t: number, W: number, H: number, u: number): void {
    const g = this.g;
    const f = this.faction;
    const fast = this.hot ? 2.2 : 1;
    g.fillStyle = f === 'technoclan' ? 'rgba(140, 220, 255, 0.7)' : f === 'myriaden' ? 'rgba(255, 170, 80, 0.75)' : 'rgba(190, 230, 120, 0.75)';
    for (const p of this.parts) {
      const dy = (p.v * fast) / H;
      if (f === 'technoclan') p.y -= dy * 1.4;
      else if (f === 'myriaden') {
        p.y -= dy;
        p.x += (Math.sin(t / 700 + p.y * 14) * 0.3) / W;
      } else {
        p.y += dy * 0.8;
        p.x += (Math.sin(t / 900 + p.y * 18) * 0.5) / W;
      }
      if (p.y < 0) p.y += 1;
      if (p.y > 1) p.y -= 1;
      if (p.x < 0) p.x += 1;
      if (p.x > 1) p.x -= 1;
      const s = p.s * Math.max(1, u >> 1);
      g.fillRect(Math.round(p.x * W), Math.round(p.y * H), s, f === 'technoclan' ? s * 2 : s);
    }
  }
}

// ------------------------------------------------------------------ Bildschirm

type Enemy = FactionId | 'random';

export class FactionScreen {
  readonly root: HTMLElement;
  private readonly posters: Record<FactionId, Poster>;
  private readonly el: Record<'head' | 'room' | 'eyebrow' | 'name' | 'tag' | 'pts' | 'story' | 'setup', HTMLElement>;
  private open_ = false;
  private mode: 'ki' | 'mp' = 'ki';
  private lobby: LobbyView | null = null;
  /** Gewählte Fraktion (null = noch keine) und die gerade beschriebene (Maus oder Fokus). */
  private sel: FactionId | null = null;
  private shown: FactionId | null | undefined;
  private hover: FactionId | null = null;
  private map = 0; // 0 = Zufall, sonst MAPS[map - 1]
  private enemy: Enemy = 'random';
  private level: AiLevel = AI_LEVEL_CHOICES[0]!.level;
  private side: PlayerId = 0;
  private stations: StationMode = 'random';
  private more = false;
  private raf = 0;
  private closedAt = 0;
  private nx = 0;
  private readonly reduce: boolean;

  constructor(private readonly doc: Document, stage: HTMLElement, private readonly hooks: FactionHooks) {
    this.reduce = !!doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const root = (this.root = doc.createElement('div'));
    root.className = 'fs';
    root.id = 'faction-screen';
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = `
      <div class="fs-posters" role="radiogroup" aria-label="Fraktion"></div>
      <div class="fs-dock" aria-hidden="true"></div>
      <div class="fs-head"><h2 data-el="head">Wähle deine Fraktion</h2></div>
      <div class="fs-top">
        <button type="button" class="fs-link" data-action="tutorial" data-fs-ki title="Eine geführte Runde: Gelände, Fabriken, Lanes, Haltungen und Stationen – ein Handgriff nach dem anderen">Tutorial</button>
        <button type="button" class="fs-link" data-action="sandbox" data-fs-ki title="Alle Einheiten direkt auf die Karte setzen und ansehen – ohne Partie, ohne Wartezeit, ohne Bauzonen und Bauplatz-Limit">Test-Box</button>
        <button type="button" class="fs-link fs-back" data-action="faction-back">‹ Hauptmenü</button>
      </div>
      <div class="fs-room" data-el="room" hidden></div>
      <div class="fs-bottom">
        <div class="fs-story" data-el="story">
          <div class="fs-eyebrow" data-el="eyebrow"></div>
          <div class="fs-name" data-el="name"></div>
          <div class="fs-tag" data-el="tag"></div>
          <ul class="fs-pts" data-el="pts"></ul>
        </div>
        <div class="fs-setup" data-el="setup"></div>
      </div>`;
    const q = (k: string): HTMLElement => root.querySelector<HTMLElement>(`[data-el="${k}"]`)!;
    this.el = { head: q('head'), room: q('room'), eyebrow: q('eyebrow'), name: q('name'), tag: q('tag'), pts: q('pts'), story: q('story'), setup: q('setup') };
    const row = root.querySelector<HTMLElement>('.fs-posters')!;
    this.posters = {} as Record<FactionId, Poster>;
    for (const f of FACTION_IDS) {
      const p = (this.posters[f] = new Poster(doc, f));
      row.append(p.el);
      p.el.addEventListener('mouseenter', () => this.describe((this.hover = f)));
      p.el.addEventListener('mouseleave', () => {
        this.hover = null;
        this.describe(this.sel);
      });
      p.el.addEventListener('focus', () => this.describe(f));
      p.el.addEventListener('click', () => this.choose(f));
    }
    stage.append(root);
    // Blätter vorab laden und dekodieren, damit der erste Übergang nicht stockt.
    for (const scene of Object.values(SCENES)) for (const p of scene.props) if (p.unit) void image(UNIT_SHEETS[UNIT_SPRITES[p.unit]?.sheet ?? ''] ?? '').decode?.().catch(() => undefined);
    for (const src of [BUILDINGS_SHEET, KULISSE.berge]) void image(src).decode?.().catch(() => undefined);
    root.addEventListener('click', (ev) => this.onClick(ev));
    stage.addEventListener('mousemove', (ev) => {
      const r = stage.getBoundingClientRect();
      this.nx = r.width ? (ev.clientX - r.left) / r.width - 0.5 : 0;
    });
    this.renderSetup();
    this.describe(null);
  }

  get isOpen(): boolean {
    return this.open_;
  }

  /** Öffnen. `preset` belegt die Auswahl vor (z. B. „andere Einstellungen“ aus dem Pausemenü). */
  open(mode: 'ki' | 'mp', preset?: Partial<FactionStart> & { enemy?: Enemy }): void {
    this.mode = mode;
    if (preset) {
      if (preset.factions) {
        this.sel = preset.factions[0];
        this.enemy = preset.enemy ?? preset.factions[1];
      }
      if (preset.mapId !== undefined) this.map = Math.max(0, MAPS.findIndex((m) => m.id === preset.mapId) + 1);
      if (preset.level) this.level = preset.level === 'paulslike' ? 'paulslike' : 'easy';
      if (preset.side !== undefined) this.side = preset.side;
      if (preset.stations) this.stations = preset.stations;
    }
    if (mode === 'mp' && !preset?.factions) this.sel = null;
    this.open_ = true;
    this.root.setAttribute('aria-hidden', 'false');
    for (const p of Object.values(this.posters)) p.el.tabIndex = 0;
    this.syncPosters();
    this.renderSetup();
    this.shown = undefined;
    this.describe(this.sel);
    if (!this.raf) this.raf = requestAnimationFrame(this.frame);
  }

  close(): void {
    this.open_ = false;
    this.closedAt = performance.now();
    this.root.setAttribute('aria-hidden', 'true');
    for (const p of Object.values(this.posters)) p.el.tabIndex = -1;
  }

  /** Fokus auf das gewählte bzw. erste Plakat (nach dem Öffnen). */
  focus(): void {
    this.posters[this.sel ?? FACTION_IDS[0]!].el.focus({ preventScroll: true });
  }

  /** Mehrspieler: Stand des Raums. Zeichnet Raumzeile und Einstellungen neu. */
  setLobby(v: LobbyView): void {
    this.lobby = v;
    if (this.mode !== 'mp') return;
    const mine = v.role === 'host' ? v.settings.hostFaction : v.settings.guestFaction;
    // Vor der eigenen Wahl bleibt das Plakat offen, auch wenn das Protokoll schon einen Vorgabewert trägt.
    if (this.sel && mine && mine !== this.sel) this.sel = mine;
    this.syncPosters();
    this.renderSetup();
  }

  /** Startwerte für eine Partie gegen die KI (Zufall wird hier ausgewürfelt). */
  options(): FactionStart | null {
    if (!this.sel) return null;
    const enemy = this.enemy === 'random' ? FACTION_IDS[Math.floor(Math.random() * FACTION_IDS.length)]! : this.enemy;
    return { mapId: this.map === 0 ? 'random' : MAPS[this.map - 1]!.id, level: this.level, factions: [this.sel, enemy], side: this.side, stations: this.stations };
  }

  get canStart(): boolean {
    if (!this.sel) return false;
    if (this.mode === 'ki') return true;
    const v = this.lobby;
    return !!v && v.role === 'host' && v.status === 'connected' && !!v.settings.guestFaction;
  }

  // ---------------------------------------------------------------- Tastatur

  /** Tasten der Fraktionswahl; true = verbraucht. Enter und Leertaste auf Knöpfen löst der Browser selbst aus. */
  key(key: string, target: HTMLElement | null): boolean {
    const poster = target?.closest<HTMLElement>('.fs-poster');
    const rowEl = target?.closest<HTMLElement>('[data-row]');
    if (key === 'arrowleft' || key === 'arrowright') {
      const dir = key === 'arrowright' ? 1 : -1;
      if (rowEl?.dataset.row === 'cycle') {
        rowEl.querySelector<HTMLElement>(`[data-fs-step="${dir}"]`)?.click();
        this.root.querySelector<HTMLElement>(`[data-key="${rowEl.dataset.key}"] [data-fs-step="${dir}"]`)?.focus();
        return true;
      }
      if (rowEl?.dataset.row === 'radio') {
        const chips = [...rowEl.querySelectorAll<HTMLElement>('.fs-chip:not(:disabled)')];
        const next = chips[(chips.indexOf(target!) + dir + chips.length) % chips.length];
        const sel = `[data-key="${rowEl.dataset.key}"] [data-v="${next?.dataset.v}"]`;
        next?.click();
        this.root.querySelector<HTMLElement>(sel)?.focus();
        return true;
      }
      const i = poster ? FACTION_IDS.indexOf(poster.dataset.f as FactionId) : dir > 0 ? -1 : 0;
      this.posters[FACTION_IDS[(i + dir + FACTION_IDS.length) % FACTION_IDS.length]!].el.focus();
      return true;
    }
    if (key === 'arrowdown' || key === 'arrowup') {
      const stops = this.stops();
      const at = (el: HTMLElement | null | undefined): number => (el ? stops.indexOf(el) : -1);
      const cur = at(target) >= 0 ? at(target) : at(rowEl) >= 0 ? at(rowEl) : at(poster);
      const next = stops[cur < 0 ? 0 : (cur + (key === 'arrowdown' ? 1 : -1) + stops.length) % stops.length];
      this.focusStop(next);
      return true;
    }
    if (key === 'enter' || key === ' ') {
      if (poster) {
        this.choose(poster.dataset.f as FactionId);
        return true;
      }
      if (target?.closest('button, input')) return false;
      // Kein Fokus: Enter startet erst, wenn eine Fraktion gewählt ist.
      if (this.canStart) this.root.querySelector<HTMLElement>('.fs-go')?.click();
      return true;
    }
    return false;
  }

  /** Haltepunkte für ↑/↓: die Plakatreihe, dann jede Einstellungszeile, dann der Startknopf. */
  private stops(): HTMLElement[] {
    const rows = [...this.root.querySelectorAll<HTMLElement>('.fs-room:not([hidden]) [data-row], .fs-setup [data-row], .fs-setup .fs-more, .fs-setup .fs-go:not(:disabled)')]
      .filter((e) => e.getClientRects().length > 0 && (e.matches('button') || !!e.querySelector('button:not(:disabled), input')));
    return [this.posters[this.sel ?? FACTION_IDS[0]!].el, ...rows];
  }

  private focusStop(stop: HTMLElement | undefined): void {
    if (!stop) return;
    if (stop.matches('button, .fs-poster')) return stop.focus();
    // Der Reihe nach: gewählter Chip, Pfeil „weiter“, Eingabefeld, erster Knopf.
    for (const sel of ['.fs-chip[aria-pressed="true"]:not(:disabled)', '[data-fs-step="1"]', 'input', 'button:not(:disabled)']) {
      const inner = stop.querySelector<HTMLElement>(sel);
      if (inner) return inner.focus();
    }
  }

  // ---------------------------------------------------------------- Auswahl

  private choose(f: FactionId): void {
    if (!this.open_) return;
    this.sel = f;
    this.shown = undefined;
    this.syncPosters();
    this.describe(f);
    if (this.mode === 'mp') this.hooks.mpFaction(f);
    this.renderSetup();
  }

  private syncPosters(): void {
    for (const f of FACTION_IDS) {
      const el = this.posters[f].el;
      el.classList.toggle('sel', this.sel === f);
      el.classList.toggle('dim', this.sel !== null && this.sel !== f);
      el.setAttribute('aria-checked', String(this.sel === f));
    }
  }

  /** Text unten links: Name Buchstabe für Buchstabe, Untertitel, drei Stichpunkte – bei jedem Wechsel neu eingespielt. */
  private describe(f: FactionId | null): void {
    if (f === this.shown) return;
    this.shown = f;
    const letters = (s: string): string => [...s].map((c, i) => `<span style="--i:${i}">${c === ' ' ? '&nbsp;' : escapeHtml(c)}</span>`).join('');
    this.el.story.style.setProperty('--fcur', f ? COLOR[f] : '#e3a84a');
    if (!f) {
      this.el.eyebrow.textContent = 'Drei Fraktionen';
      this.el.name.innerHTML = letters('Wer führt?');
      this.el.tag.textContent = 'Fahre über ein Plakat. Ein Klick wählt die Fraktion.';
      this.el.pts.innerHTML = '';
    } else {
      this.el.eyebrow.textContent = f === this.sel ? 'Deine Fraktion' : 'Fraktion';
      this.el.name.innerHTML = `<img class="fs-emblem" src="${EMBLEM[f]}" alt="" width="32" height="32">${letters(FACTIONS[f].name)}`;
      this.el.tag.textContent = STORY[f].tag;
      this.el.pts.innerHTML = STORY[f].pts.map((p, i) => `<li style="--i:${i}">${escapeHtml(p)}</li>`).join('');
    }
    this.el.story.classList.remove('run');
    void this.el.story.offsetWidth; // Animation neu anstoßen
    this.el.story.classList.add('run');
  }

  private stationChoices(): { v: StationMode; label: string; info: string }[] {
    const pool = this.map === 0 ? [] : stationPool(MAPS[this.map - 1]!.id);
    const both = 'Oben und unten je eine – wer sie hält, stärkt seine Lane.';
    const pairInfo = (i: number): string => (pool[i] ? `Oben ${STATIONS[pool[i]!.top].name}, unten ${STATIONS[pool[i]!.bottom].name}.` : both);
    return [
      { v: 'random', label: 'Zufall aus dem Pool der Karte', info: both },
      { v: 'main', label: pool[0] ? `Hauptpaarung: ${pairLabel(pool[0])}` : 'Hauptpaarung', info: pairInfo(0) },
      ...pool.slice(1).map((p, i) => ({ v: `pair${i + 1}` as StationMode, label: pairLabel(p), info: pairInfo(i + 1) })),
      { v: 'off', label: 'Aus (keine Stationen)', info: 'Ohne Stationen.' },
    ];
  }

  /** Einstellungen rechts unten und (im Mehrspieler) die Raumzeile oben neu aufbauen; der Fokus bleibt auf seinem Platz. */
  private renderSetup(): void {
    const active = this.doc.activeElement as HTMLElement | null;
    const keep = active && this.root.contains(active) && !active.matches('.fs-poster')
      ? { key: active.closest<HTMLElement>('[data-key]')?.dataset.key, v: active.dataset.v, step: active.dataset.fsStep, cls: active.classList.contains('fs-go') ? 'fs-go' : active.classList.contains('fs-more') ? 'fs-more' : '', mp: active.dataset.mp }
      : null;
    const mp = this.mode === 'mp';
    const v = this.lobby;
    const host = !mp || v?.role === 'host';
    const connected = mp && v?.status === 'connected';
    const chip = (val: string, label: string, on: boolean, cls = '', off = false): string => `<button type="button" class="fs-chip ${cls}" data-v="${val}" aria-pressed="${on}"${off ? ' disabled' : ''}>${escapeHtml(label)}</button>`;
    const cycle = (key: string, label: string, value: string, info: string, editable = true): string => `
      <div class="fs-line" data-row="cycle" data-key="${key}"><span class="fs-lbl">${label}</span>
        <div class="fs-cycle">${editable ? `<button type="button" class="fs-arrow" data-fs-step="-1" aria-label="${label}: zurück"></button>` : ''}<span class="fs-val" aria-live="polite">${escapeHtml(value)}</span>${editable ? `<button type="button" class="fs-arrow r" data-fs-step="1" aria-label="${label}: weiter"></button>` : ''}</div></div>
      ${info ? `<p class="fs-info" title="${escapeHtml(info)}">${escapeHtml(info)}</p>` : ''}`;
    const radio = (key: string, label: string, chips: string): string => `<div class="fs-line" data-row="radio" data-key="${key}" role="group" aria-label="${label}"><span class="fs-lbl">${label}</span><div class="fs-chips">${chips}</div></div>`;

    const mapId = mp ? (v?.settings.mapId ?? 'random') : this.map === 0 ? 'random' : MAPS[this.map - 1]!.id;
    const mapDef = MAPS.find((m) => m.id === mapId);
    const side: PlayerId = mp ? (v ? (v.role === 'host' ? v.settings.hostSide : ((1 - v.settings.hostSide) as PlayerId)) : 0) : this.side;
    let html = '';
    if (!mp || connected) {
      html += cycle('map', 'Karte', mapDef ? mapDef.name : 'Zufällige Karte', mapDef ? mapDef.description : 'Jede Runde eine andere Karte.', host);
      if (mp) {
        const theirs = v!.role === 'host' ? v!.settings.guestFaction : v!.settings.hostFaction;
        html += `<div class="fs-line"><span class="fs-lbl">Mitspieler</span><span class="fs-val fs-peer" style="--fc:${theirs ? COLOR[theirs] : '#a79d8a'}">${theirs ? `<img src="${EMBLEM[theirs]}" alt="" width="16" height="16">${escapeHtml(FACTIONS[theirs].name)}` : 'wählt noch …'}</span></div>`;
        const ot = v!.settings.overtime;
        html += cycle('overtime', 'Beschleuniger', OVERTIME_VARIANTS[ot].name, OVERTIME_VARIANTS[ot].description, host);
      } else {
        html += radio('enemy', 'Gegner', chip('random', 'Zufall', this.enemy === 'random') + FACTION_IDS.map((f) => chip(f, FACTIONS[f].name, this.enemy === f)).join(''));
        html += radio('level', 'Schwierigkeit', LEVELS.map((l) => chip(l.level, l.name, this.level === l.level, l.level === 'paulslike' ? 'hard' : '')).join(''));
        html += `<p class="fs-info">${escapeHtml(LEVELS.find((l) => l.level === this.level)!.info)}</p>`;
      }
      const more = mp ? '' : `<button type="button" class="fs-more" aria-expanded="${this.more}">${this.more ? 'Weniger Einstellungen' : 'Mehr Einstellungen'}</button>`;
      html += `<div class="fs-line fs-small" data-row="radio" data-key="side" role="group" aria-label="Seite"><span class="fs-lbl">Seite</span><div class="fs-chips">${chip('0', 'Links', side === 0, '', !host)}${chip('1', 'Rechts', side === 1, '', !host)}</div>${more}</div>`;
      if (!mp) {
        if (this.more) {
          const choices = this.stationChoices();
          const cur = choices.find((c) => c.v === this.stations) ?? choices[0]!;
          this.stations = cur.v;
          html += cycle('stations', 'Stationen', cur.label, cur.info);
        }
      }
    }
    if (mp && !host && connected) html += `<p class="fs-wait"><i class="fs-dot" data-s="ok"></i>${this.sel ? 'Warte, bis der Host startet …' : 'Wähle deine Fraktion.'}</p>`;
    else if (!mp || connected) {
      const hint = !this.sel ? 'Wähle zuerst eine Fraktion' : mp && !v!.settings.guestFaction ? 'Dein Mitspieler wählt noch' : '';
      html += `<div class="fs-start">${hint ? `<span class="fs-hint">${hint}</span>` : ''}<button type="button" class="fs-go" data-action="faction-start"${this.canStart ? '' : ' disabled'}>Partie starten</button></div>`;
    }
    this.el.setup.innerHTML = html;
    this.el.head.textContent = mp ? 'Mehrspieler · 1 gegen 1' : 'Wähle deine Fraktion';
    for (const b of this.root.querySelectorAll<HTMLElement>('[data-fs-ki]')) b.hidden = mp;
    this.root.querySelector<HTMLElement>('.fs-back')!.textContent = mp && v?.role ? '‹ Raum verlassen' : '‹ Hauptmenü';
    this.root.dataset.mode = this.mode;
    this.renderRoom();
    if (keep) {
      const scope = keep.key ? `[data-key="${keep.key}"] ` : '';
      const sel = keep.cls ? `.${keep.cls}` : keep.step ? `${scope}[data-fs-step="${keep.step}"]` : keep.v !== undefined ? `${scope}[data-v="${keep.v}"]` : keep.mp ? `[data-mp="${keep.mp}"]` : '';
      const el = sel ? this.root.querySelector<HTMLElement>(sel) : null;
      if (el && !el.matches(':disabled')) el.focus();
      else if (keep.cls === 'fs-go' || sel) this.focusStop(this.stops()[0]);
    }
  }

  /** Raumzeile (Mehrspieler): ohne Raum „erstellen oder beitreten“, sonst Code, Link kopieren und Verbindungsstand. */
  private renderRoom(): void {
    const room = this.el.room;
    const v = this.lobby;
    room.hidden = this.mode !== 'mp' || !v;
    if (room.hidden) return;
    // Solange jemand im Code-Feld tippt, die Zeile nicht neu aufbauen.
    if (!v!.role && room.querySelector('[data-mp="code"]') && room.dataset.state === 'idle') {
      const err = room.querySelector<HTMLElement>('.fs-err');
      if (err) err.textContent = v!.detail;
      return;
    }
    room.dataset.state = v!.role ? v!.status : 'idle';
    if (!v!.role) {
      room.innerHTML = `
        <div class="fs-roomrow" data-row="room">
          <button type="button" class="fs-rbtn" data-action="mp-host">Raum erstellen</button>
          <span class="fs-or">oder</span>
          <label class="fs-code">Raum-Code <input data-mp="code" maxlength="8" autocomplete="off" spellcheck="false" placeholder="K7QX2" value="${escapeHtml(v!.joinCode)}"></label>
          <button type="button" class="fs-rbtn" data-action="mp-join">Beitreten</button>
        </div>
        <label class="fs-check"><input type="checkbox" data-mp="local"${v!.local ? ' checked' : ''}> Test: zwei Tabs in diesem Browser (ohne Internet)</label>
        <p class="fs-err">${escapeHtml(v!.detail)}</p>`;
      return;
    }
    const bad = v!.status === 'error' || v!.status === 'closed';
    const state = bad ? escapeHtml(v!.detail || 'Verbindung beendet.')
      : v!.status === 'connected' ? `Verbunden<span id="mp-ping">${v!.ping ? ` · Ping ${Math.round(v!.ping)} ms` : ''}</span>`
        : v!.status === 'connecting' ? 'Verbinde …' : v!.role === 'host' ? 'Warte auf deinen Mitspieler …' : 'Suche den Raum …';
    room.innerHTML = `
      <div class="fs-roomrow" data-row="room">
        <span class="fs-rlbl">Raum</span><span class="fs-rcode" aria-label="Raum-Code">${escapeHtml(v!.code)}</span>
        ${v!.role === 'host' && !bad ? `<button type="button" class="fs-rbtn" data-action="mp-copy">${v!.copied ? 'Link kopiert ✓' : 'Link kopieren'}</button>` : ''}
        <span class="fs-state${bad ? ' bad' : ''}"><i class="fs-dot" data-s="${bad ? 'bad' : v!.status === 'connected' ? 'ok' : 'wait'}"></i>${state}</span>
      </div>
      ${v!.role === 'host' && !bad && v!.status !== 'connected' ? `<p class="fs-rlink">${escapeHtml(v!.link)}</p>` : ''}`;
  }

  private onClick(ev: MouseEvent): void {
    const t = ev.target as HTMLElement;
    const rowEl = t.closest<HTMLElement>('[data-key]');
    const key = rowEl?.dataset.key;
    const step = t.closest<HTMLElement>('[data-fs-step]')?.dataset.fsStep;
    const chip = t.closest<HTMLElement>('.fs-chip');
    const mp = this.mode === 'mp';
    if (t.closest('.fs-more')) this.more = !this.more;
    else if (key === 'map' && step) {
      const n = MAPS.length + 1;
      if (mp) {
        const cur = Math.max(0, MAPS.findIndex((m) => m.id === this.lobby?.settings.mapId) + 1);
        const next = (cur + Number(step) + n) % n;
        this.hooks.mpSetting('map', next === 0 ? 'random' : MAPS[next - 1]!.id);
        return;
      }
      this.map = (this.map + Number(step) + n) % n;
    } else if (key === 'stations' && step) {
      const c = this.stationChoices();
      this.stations = c[(Math.max(0, c.findIndex((x) => x.v === this.stations)) + Number(step) + c.length) % c.length]!.v;
    } else if (key === 'overtime' && step) {
      const ids = OVERTIME_VARIANT_IDS;
      const cur = ids.indexOf((this.lobby?.settings.overtime ?? 'off') as OvertimeVariant);
      this.hooks.mpSetting('overtime', ids[(cur + Number(step) + ids.length) % ids.length]!);
      return;
    } else if (key === 'enemy' && chip) this.enemy = chip.dataset.v as Enemy;
    else if (key === 'level' && chip) this.level = chip.dataset.v as AiLevel;
    else if (key === 'side' && chip) {
      if (mp) {
        this.hooks.mpSetting('side', chip.dataset.v!);
        return;
      }
      this.side = chip.dataset.v === '1' ? 1 : 0;
    } else return;
    this.renderSetup();
  }

  private readonly frame = (t: number): void => {
    this.raf = 0;
    // Nach dem Schließen laufen die Plakate noch, bis sie weggeschoben sind (der Übergang dauert gut eine Sekunde).
    if (!this.open_ && performance.now() - this.closedAt > 1300) return;
    // Figurenmaßstab: ganze Zahl, 2 bei 960×540 (wie im Entwurf), aus der Bühnengröße – nicht aus der Plakatbreite,
    // sonst spränge er, während ein Plakat breiter wird. Schmale Hochkant-Fenster: 2, das gewählte Plakat trägt die Szene.
    const sw = this.root.clientWidth;
    const u = sw < 620 ? 2 : Math.max(1, Math.floor(2 * Math.min(this.root.clientHeight / 540, sw / 960)));
    for (const f of FACTION_IDS) {
      const p = this.posters[f];
      p.hot = !this.reduce && this.open_ && (this.hover === f || this.sel === f);
      // Ohne Bewegung (prefers-reduced-motion): stehendes Bild, keine Parallaxe.
      p.draw(this.reduce ? 0 : t, this.reduce ? 0 : this.nx, u, sw < 620);
    }
    this.raf = requestAnimationFrame(this.frame);
  };
}
