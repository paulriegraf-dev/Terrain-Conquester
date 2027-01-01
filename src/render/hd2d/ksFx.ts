import * as THREE from 'three';
import type { Entity } from '../../sim/entity';
import type { SimEvent } from '../../sim/events';
import type { UnitId } from '../../data/units';
import type { PlayerId } from '../../sim/types';
import type { World } from '../../sim/world';
import { awayCanvas, awayTint } from './anim';
import type { Away } from './anim';
import type { PfxUse } from './pfx';

/**
 * Zustände und Ereignisse der Schlusssteine in der HD-2D-Grafik (01.01.2027). Je Fraktion eine Datei (ksFxTc, ksFxMyr, ksFxTf)
 * mit `looks` (Dauerzustand an einem Verband: Flamme, Wurzeln, Eis …) und eigenen Effekten über `event`/`update`.
 * Nur Darstellung: liest die Simulation, ändert sie nie. Auf der Kartenansicht (Symbole) ist alles aus.
 */

/** Wo und wie groß ein Verband gerade gezeichnet wird (mit Bild-Versatz im Nah-Gefecht). */
export interface SquadView {
  x: number;
  y: number;
  /** Mitte und vorderster Fußpunkt der gezeichneten Figuren: sie stehen neben und hinter dem Verbandspunkt. */
  cx: number;
  front: number;
  /** Höhe des Bodens unter dem Verband. */
  ground: number;
  /** Größe einer Figur, gezeigte Figuren, Abstand der Figuren (Kacheln), Flughöhe. */
  size: number;
  n: number;
  spread: number;
  fly: number;
  /** Blickrichtung im Bild. */
  dir: 1 | -1;
}

/** Dauerzustand an einem Verband: ein Bild je Verband, blendet ein und aus. */
export interface StateLook {
  id: string;
  active(world: World, e: Entity): boolean;
  /** Bilder der Schleife (einmal gemalt oder aus einem Sheet), nearest gefiltert. Leer, solange ein Sheet noch lädt. */
  frames(): (HTMLCanvasElement | HTMLImageElement)[];
  fps: number;
  /** Läuft einmal ab diesem Tick durch statt in der Schleife (letztes Bild bleibt stehen). */
  from?(world: World, e: Entity): number | undefined;
  /** 'ground' = flach auf dem Boden unter den Figuren, 'body' = aufrecht vor den Figuren. */
  where: 'ground' | 'body';
  /** Breite in Kacheln für diesen Verband (Höhe folgt dem Seitenverhältnis). */
  width(v: SquadView, e: Entity): number;
  /** Nur 'body': Anteil der Bildhöhe unter dem Fußpunkt (0 = steht auf dem Boden) und Höhe über dem Boden (Anteil der Figurengröße). */
  foot?: number;
  lift?: number;
  alpha?: number;
  additive?: boolean;
  /** Trägt das Bild (und seine Tönung) an diesem Verband Auswärtsfarben? Nur für gemalte Bilder. */
  away?(world: World, e: Entity): Away;
  /** Ein- und Ausblenden (s). */
  inS: number;
  outS: number;
  /** Veränderung der Figuren, mit der Stärke des Zustands gemischt: Tönung, Einsinken (Anteil der Figurengröße), plattgedrückt (0 … 1). */
  body?: { tint?: string; sink?: number; flat?: number };
}

/** Was die Effekte vom Renderer brauchen. */
export interface KsStage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  tps(): number;
  squad(id: number): SquadView | undefined;
  height(world: World, x: number, y: number): number;
  /** Trägt dieser Spieler Auswärtsfarben (Spiegel-Duell, rechte Seite)? */
  away(world: World, owner: PlayerId): boolean;
  /** Standbilder eines Verbands, der (noch) nicht auf dem Feld steht: Bild, Größe, Flughöhe, Versatz je Figur. Null, solange das Bild lädt. */
  figures(world: World, owner: PlayerId, unit: UnitId, elite: boolean): { tex: THREE.Texture; size: number; fly: number; dx: number; dy: number }[] | null;
  /** PixelFX-Effekt am Boden von (x, y), `h` Kacheln darüber. */
  pfx(use: PfxUse, world: World, x: number, y: number, now: number, h?: number, flip?: boolean): void;
  /** Klang wie ein Einschlag ('hit-…', siehe sfx.ts) an diesem Ort. */
  sound(kind: string, world: World, x: number, y: number, heavy?: boolean): void;
  /** Ist der Punkt für den Betrachter gerade zu sehen (Nebel)? */
  visible(world: World, x: number, y: number): boolean;
  /** Verband im Bild um (dx, dy) versetzen; er gleitet in etwa 0,5 s an seinen Platz. */
  glide(id: number, dx: number, dy: number): void;
}

/** Ein Geschoss, bevor es gezeichnet wird; die Effekte dürfen Ziel und Bogen ändern. */
export interface KsShot {
  obj: THREE.Object3D;
  from: THREE.Vector3;
  to: THREE.Vector3;
  spawn: number;
  land: number;
  arc: number;
}

export interface KsEffects {
  looks: StateLook[];
  event?(ev: SimEvent, world: World, now: number): void;
  shot?(world: World, ev: Extract<SimEvent, { type: 'shot' }>, shot: KsShot): void;
  /** Jedes Bild; `shown` = false in der Kartenansicht. */
  update?(world: World, now: number, shown: boolean): void;
  clear?(): void;
  /** Angriffsbild einer Einheit ohne Waffe: Sekunden seit Beginn, null = keins. */
  pose?(e: Entity, now: number): number | null;
}

interface Shown {
  obj: THREE.Mesh | THREE.Sprite;
  k: number;
  seen: number;
  phase: number;
}

const WHITE = new THREE.Color('#ffffff');

/** Verwaltet die Zustandsbilder aller Verbände. */
export class StateLayer {
  private readonly shown = new Map<string, Shown>();
  private readonly textures = new Map<string, THREE.Texture[]>();
  private readonly tints = new Map<string, THREE.Color>();
  private readonly plane = new THREE.PlaneGeometry(1, 1);
  private frame = 0;
  private last = 0;
  private dt = 0;

  constructor(private readonly scene: THREE.Scene, private readonly looks: readonly StateLook[]) {}

  /** Vor dem Zeichnen der Verbände: Bildzähler und vergangene Zeit (s Spielzeit). */
  begin(now: number, tps: number): void {
    this.frame++;
    this.dt = Math.min(0.25, Math.max(0, (now - this.last) / tps));
    this.last = now;
  }

  /** Zustände eines Verbands zeichnen; gibt Tönung, Einsinken und Plattdrücken für seine Figuren zurück. */
  place(world: World, e: Entity, v: SquadView, now: number): { tint: THREE.Color; sink: number; flat: number } {
    let sink = 0;
    let flat = 0;
    let tint = WHITE;
    for (const look of this.looks) {
      const key = `${e.id}:${look.id}`;
      let s = this.shown.get(key);
      const on = look.active(world, e);
      if (!s && !on) continue;
      const away = look.away?.(world, e) ?? false;
      const tex = this.texturesOf(look, away);
      if (!s) {
        s = { obj: this.make(look), k: 0, seen: 0, phase: (e.id * 0.618) % 1 };
        this.shown.set(key, s);
      }
      s.seen = this.frame;
      s.k = Math.max(0, Math.min(1, s.k + (on ? this.dt / look.inS : -this.dt / look.outS)));
      if (s.k <= 0 && !on) {
        this.drop(key, s);
        continue;
      }
      if (look.body?.sink) sink = Math.max(sink, look.body.sink * s.k);
      if (look.body?.flat) flat = Math.max(flat, look.body.flat * s.k);
      if (look.body?.tint) tint = this.mix(tint, look.body.tint, s.k, away);
      if (tex.length === 0) {
        s.obj.visible = false;
        continue;
      }
      const from = look.from?.(world, e);
      const t = from !== undefined ? tex[Math.max(0, Math.min(tex.length - 1, Math.floor(((now - from) / world.tps) * look.fps)))]! : tex[Math.floor((now / world.tps) * look.fps + s.phase * tex.length) % tex.length]!;
      const mat = s.obj.material as THREE.SpriteMaterial | THREE.MeshBasicMaterial;
      if (mat.map !== t) {
        mat.map = t;
        mat.needsUpdate = true;
      }
      mat.opacity = s.k * (look.alpha ?? 1);
      const img = t.image as { width: number; height: number };
      const w = look.width(v, e);
      const h = (w * img.height) / Math.max(1, img.width);
      if (look.where === 'ground') {
        s.obj.position.set(v.cx, v.ground + 0.03, v.y + v.spread * 0.1);
        s.obj.scale.set(w, h, 1);
      } else {
        s.obj.position.set(v.cx, v.ground + v.fly + (look.lift ?? 0) * v.size, v.front + 0.04);
        s.obj.scale.set(w, h * (0.35 + 0.65 * s.k), 1);
      }
      s.obj.visible = true;
    }
    return { tint, sink, flat };
  }

  /** Nach dem Zeichnen: Bilder von Verbänden entfernen, die nicht mehr gezeichnet werden. */
  end(): void {
    for (const [key, s] of this.shown) if (s.seen !== this.frame) this.drop(key, s);
  }

  clear(): void {
    for (const [key, s] of this.shown) this.drop(key, s);
  }

  private make(look: StateLook): THREE.Mesh | THREE.Sprite {
    const opts = { transparent: true, depthWrite: false, blending: look.additive ? THREE.AdditiveBlending : THREE.NormalBlending };
    let obj: THREE.Mesh | THREE.Sprite;
    if (look.where === 'ground') {
      obj = new THREE.Mesh(this.plane, new THREE.MeshBasicMaterial(opts));
      obj.rotation.x = -Math.PI / 2;
      obj.renderOrder = 1;
    } else {
      obj = new THREE.Sprite(new THREE.SpriteMaterial(opts));
      (obj as THREE.Sprite).center.set(0.5, look.foot ?? 0);
      obj.renderOrder = 4;
    }
    this.scene.add(obj);
    return obj;
  }

  private drop(key: string, s: Shown): void {
    this.scene.remove(s.obj);
    (s.obj.material as THREE.Material).dispose();
    this.shown.delete(key);
  }

  private texturesOf(look: StateLook, away: Away): THREE.Texture[] {
    const key = away === false ? look.id : `${look.id}:${away}`;
    const hit = this.textures.get(key);
    if (hit) return hit;
    const list = look.frames().map((c) => pixelTexture(away === false ? c : awayCanvas(c as HTMLCanvasElement, away)));
    if (list.length > 0) this.textures.set(key, list);
    return list;
  }

  private mix(from: THREE.Color, to: string, k: number, away: Away): THREE.Color {
    const key = `${to}:${away}`;
    let c = this.tints.get(key);
    if (!c) this.tints.set(key, (c = away === false ? new THREE.Color(to) : awayTint(to, away)));
    return from.clone().lerp(c, k);
  }
}

/** Textur aus einem Pixelbild (scharfe Kanten, sRGB). */
export function pixelTexture(c: HTMLCanvasElement | HTMLImageElement): THREE.Texture {
  const t = new THREE.CanvasTexture(c as HTMLCanvasElement);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Leinwand mit `paint(px, i)` je Bild – px setzt ein Pixel (Farbe, Deckkraft). */
export function pixelFrames(w: number, h: number, n: number, paint: (px: (x: number, y: number, color: string, alpha?: number) => void, i: number) => void): HTMLCanvasElement[] {
  return Array.from({ length: n }, (_, i) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d')!;
    paint((x, y, color, alpha = 1) => {
      g.globalAlpha = alpha;
      g.fillStyle = color;
      g.fillRect(Math.round(x), Math.round(y), 1, 1);
    }, i);
    return c;
  });
}
