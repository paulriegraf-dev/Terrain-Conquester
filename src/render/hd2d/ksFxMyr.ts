import * as THREE from 'three';
import capsuleSrc from '../../../assets/hd2d/pfx/myr_capsule.webp';
import mineSrc from '../../../assets/hd2d/pfx/myr_mine.webp';
import type { PlayerId, Vec2 } from '../../sim/types';
import type { World } from '../../sim/world';
import { hasKeystone } from '../../sim/systems/keystone';
import { laneRage } from '../../sim/systems/ksMyriaden';
import { AWAY_GREEN, awayCanvas } from './anim';
import type { Away } from './anim';
import { pixelTexture } from './ksFx';
import type { KsEffects, KsStage } from './ksFx';
import { BURST_N, BURST_W, DUST, EARTH, FIRE, MAG, RED, burstFrames, clamp, coreFrames, dotFrames, eyeFrames, gatherFrames, mineFrame, sparkFrames, targetFrames, waveFrames } from './ksPaintMyr';

/**
 * Schlussstein-Effekte der Myriaden (Regeln: ksMyriaden.ts, breaker.ts). Farben: Magenta = Myriaden-Technik
 * (im Spiegel-Duell rechts Grün), Rot = Todeswut, Erde und Staub auf beiden Seiten gleich.
 * Zustände eines Verbands (Mine, Anlauf, Verschmelzen) laufen über `looks`; alles andere legt `update` in jedem Bild neu aus.
 */
// ------------------------------------------------------------------ Auslegen

interface Look {
  alpha?: number;
  add?: boolean;
  /** Lage des Punkts im aufrechten Bild (0,5 = Mitte; auch außerhalb): von links, von unten; Drehung. */
  side?: number;
  foot?: number;
  rot?: number;
}

/** Vorrat an Bildern: `begin`, beliebig oft `up`/`flat`, `end` blendet den Rest aus. */
export class Stamps {
  private readonly ups: THREE.Sprite[] = [];
  private readonly flats: THREE.Mesh[] = [];
  private readonly plane = new THREE.PlaneGeometry(1, 1);
  private nu = 0;
  private nf = 0;

  constructor(private readonly scene: THREE.Scene) {}

  begin(): void {
    this.nu = this.nf = 0;
  }

  /** Aufrecht an (x, y), `h` über Null, `w` Kacheln breit. */
  up(t: THREE.Texture | undefined, x: number, h: number, y: number, w: number, o: Look = {}): void {
    if (!t) return;
    let s = this.ups[this.nu++];
    if (!s) {
      s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
      s.renderOrder = 4;
      this.ups.push(s);
      this.scene.add(s);
    }
    s.center.set(o.side ?? 0.5, o.foot ?? 0.5);
    s.material.rotation = o.rot ?? 0;
    this.place(s, s.material, t, x, h, y, w, o);
  }

  /** Flach auf dem Boden. */
  flat(t: THREE.Texture | undefined, x: number, h: number, y: number, w: number, o: Look = {}): void {
    if (!t) return;
    let m = this.flats[this.nf++];
    if (!m) {
      m = new THREE.Mesh(this.plane, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 1;
      this.flats.push(m);
      this.scene.add(m);
    }
    this.place(m, m.material as THREE.MeshBasicMaterial, t, x, h + 0.1, y, w, o);
  }

  private place(obj: THREE.Object3D, mat: THREE.SpriteMaterial | THREE.MeshBasicMaterial, t: THREE.Texture, x: number, h: number, y: number, w: number, o: Look): void {
    const img = t.image as { width: number; height: number };
    mat.map = t;
    mat.opacity = o.alpha ?? 1;
    mat.blending = o.add ? THREE.AdditiveBlending : THREE.NormalBlending;
    obj.position.set(x, h, y);
    obj.scale.set(w, (w * img.height) / img.width, 1);
    obj.visible = true;
  }

  end(): void {
    for (let i = this.nu; i < this.ups.length; i++) this.ups[i]!.visible = false;
    for (let i = this.nf; i < this.flats.length; i++) this.flats[i]!.visible = false;
  }
}

/** Erst beim ersten Gebrauch malen. */
export const lazy = (make: () => HTMLCanvasElement[]): (() => THREE.Texture[]) => {
  let t: THREE.Texture[] = [];
  return () => (t.length ? t : (t = make().map(pixelTexture)));
};

/** Bilder in beiden Trikots: `t(away)`; `dye` = Auswärtsfarbe (true für Bilder von Figuren). */
export const twin = (make: () => HTMLCanvasElement[], dye: Away = AWAY_GREEN): ((away: boolean) => THREE.Texture[]) => {
  const home = lazy(make);
  const guest = lazy(() => make().map((c) => awayCanvas(c, dye)));
  return (away) => (away ? guest() : home());
};

/** Auge je Einheit (Anteil der Figurengröße: in Blickrichtung, über dem Fußpunkt) – dort glüht die Todeswut. */
const EYES: Readonly<Record<string, readonly [number, number]>> = {
  drone: [0.12, 0.37], bomber: [0.05, 0.58], hound: [0.24, 0.6], myrcannon: [0.36, 0.59], catapult: [0.08, 0.69],
  sphere: [0.2, 0.37], swarmmind: [0.11, 0.36], taunter: [0.02, 0.64], breaker: [0, 0.56],
};
/** Leuchtet die Linse gerade? Ruhend alle 2 s kurz (wie die Bilder von myrMine: Bild 0 von 12 bei 6 je s), gezündet im schnellen Takt. */
const mineGlow = (id: number, s: number, fuse: boolean): boolean =>
  fuse ? Math.floor(s * 16) % 2 === 0 : Math.floor(s * 6 + ((id * 0.618) % 1) * 12) % 12 === 0;
/** Kapsel der Luftpost: Breite (Kacheln), so lange klappt sie auf (s). */
const CAPSULE = 1.7;
const OPEN = 0.5;
/** So oft heult ein Hund, solange er die Lane antreibt (s). */
const HOWL_EVERY = 6;

/** Schlussstein-Effekte der Myriaden. */
export function myriadenEffects(stage: KsStage): KsEffects {
  const stamps = new Stamps(stage.scene);
  const image = (src: string): HTMLImageElement => Object.assign(new Image(), { src });
  const mineImg = image(mineSrc);
  const capsuleImg = image(capsuleSrc);
  const loaded = (img: HTMLImageElement): boolean => img.complete && img.naturalWidth > 0;
  const target = twin(targetFrames);
  const plain = (make: () => HTMLCanvasElement[]): ((away: boolean) => THREE.Texture[]) => lazy(make);
  const wave = { mag: twin(waveFrames(MAG)), dust: plain(waveFrames(DUST)), red: plain(waveFrames(RED, 9)) };
  const burst = {
    fire: twin(() => burstFrames(64, FIRE, { n: 34, rise: 0.35 })),
    pop: twin(() => burstFrames(42, FIRE, { n: 24, rise: 0.25, shards: ['#9c603c', '#e2b45c', '#784830'] })),
    earth: plain(() => burstFrames(56, EARTH, { n: 30, rise: 0.12, shards: ['#8a6541', '#c79a5b'] })),
    dig: plain(() => burstFrames(26, EARTH.slice(2), { n: 16, rise: 0.05, shards: ['#8a6541', '#6b4d33'], calm: true })),
  };
  const gather = twin(gatherFrames);
  const core = twin(coreFrames);
  const eye = lazy(eyeFrames);
  const dot = twin(dotFrames);
  const capsule = twin(() => (loaded(capsuleImg) ? Array.from({ length: 8 }, (_, i) => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    c.getContext('2d')!.drawImage(capsuleImg, -64 * i, 0);
    return c;
  }) : []), true);

  /** Zu Beginn einer Partie mit Myriaden malen, ein Satz je Bild – sonst ruckelt die erste Explosion. */
  const warm = [burst.fire, burst.pop, burst.earth, burst.dig, wave.mag, wave.dust, wave.red, gather, core, target, () => eye(), dot];
  const warmAway = [burst.fire, burst.pop, wave.mag, gather, core, target, dot, capsule];
  const away = (world: World, owner: PlayerId): boolean => stage.away(world, owner);

  /** Zeitlich begrenzte Effekte: `paint` bekommt Sekunden seit Beginn und Anteil der Dauer. */
  let acts: { start: number; life: number; paint(s: number, k: number): void }[] = [];
  /** Hund → Tick seines letzten Heulens. */
  const howls = new Map<number, number>();
  const act = (start: number, seconds: number, paint: (s: number, k: number) => void): void => void acts.push({ start, life: seconds * stage.tps(), paint });
  /** Stoßwelle bis Umkreis `r`. */
  const shock = (world: World, owner: PlayerId, start: number, p: Vec2, r: number, kind: keyof typeof wave, seconds = 0.45): void =>
    act(start, seconds, (_s, k) => stamps.flat(wave[kind](away(world, owner))[Math.min(11, Math.floor(k * 12))], p.x, stage.height(world, p.x, p.y), p.y, r * 2));
  /** Explosion im Umkreis `r`, `h` Kacheln über dem Boden; `behind` = hinter den Figuren an diesem Punkt. */
  const explode = (world: World, owner: PlayerId, start: number, p: Vec2, r: number, kind: keyof typeof burst, h = 0, behind = false): void =>
    act(start, BURST_N / 15, (s) => stamps.up(burst[kind](away(world, owner))[Math.min(BURST_N - 1, Math.floor(s * 15))], p.x, stage.height(world, p.x, p.y) + h, p.y + (behind ? -0.3 : 0.55 * r), r * BURST_W, { foot: 0 }));
  /** Landepunkt: Ring im Umkreis `r`, zieht sich bis zum Einschlag auf seine Größe zusammen und blinkt am Ende. */
  const mark = (world: World, owner: PlayerId, start: number, p: Vec2, r: number, land: number): void =>
    act(start, (land - start) / stage.tps(), (s, k) => {
      const t = target(away(world, owner));
      const blink = k > 0.65 && Math.floor(s * 12) % 2 === 0;
      stamps.flat(t[Math.floor(s * 14) % t.length], p.x, stage.height(world, p.x, p.y), p.y, r * 2 * (1 + 0.5 * (1 - k) ** 3), { alpha: blink ? 0.45 : 1 });
    });
  /** Punkt der Flugbahn (wie drawFlights; die Kapsel fliegt `high`-mal so hoch). */
  const arc = (a: Vec2, b: Vec2, k: number, high = 1): [number, number, number] =>
    [a.x + (b.x - a.x) * k, 0.4 + 4 * (1 + Math.hypot(b.x - a.x, b.y - a.y) * 0.08) * k * (1 - k) * high, a.y + (b.y - a.y) * k];
  const trail = (guest: boolean, a: Vec2, b: Vec2, k: number, lift: number, size: number, high = 1): void => {
    for (let i = 1; i <= 7; i++) {
      const q = k - i * 0.032;
      if (q <= 0) break;
      const [x, h, y] = arc(a, b, q, high);
      stamps.up(dot(guest)[0], x, h + lift, y, size * (1 - i * 0.11), { alpha: 0.9 - i * 0.1 });
    }
  };

  return {
    looks: [
      {
        // Verschmelzende Drohnen glühen (Kreis und Kern zeichnet update).
        id: 'myrFuse', active: (_w, e) => e.fuse !== undefined, away: (w, e) => away(w, e.owner) && AWAY_GREEN, frames: () => [], fps: 1, where: 'body', width: (v) => v.size,
        inS: 0.6, outS: 0.1, body: { tint: '#ff8cf4' },
      },
      {
        // Todeswut: nur ein Hauch Rot, die Figuren behalten ihre Farben (das glühende Auge zeichnet update).
        id: 'myrRage', active: (w, e) => e.kind === 'unit' && !e.mine && laneRage(w, e), frames: () => [], fps: 1, where: 'body', width: (v) => v.size,
        inS: 0.3, outS: 0.6, body: { tint: '#ffdcd2' },
      },
      {
        // Sprengetopp rennt los: Lunte über dem Kopf.
        id: 'myrSprint', active: (_w, e) => e.ks?.sprint !== undefined && !e.mine, frames: sparkFrames, fps: 14, where: 'body', width: (v) => v.size * 0.5,
        foot: -1.3, inS: 0.05, outS: 0.05, body: { tint: '#ffb0a0' },
      },
      // Eingraben: Figur sinkt ein, Mine kommt hoch; Ausgraben rückwärts.
      {
        id: 'myrSink', active: (_w, e) => !!e.mine && e.mine.state !== 'rise', frames: () => [], fps: 1, where: 'body', width: (v) => v.size,
        inS: 0.6, outS: 0.6, body: { sink: 1.05 },
      },
      {
        id: 'myrMine', active: (_w, e) => !!e.mine && e.mine.state !== 'rise', away: (w, e) => away(w, e.owner), fps: 6, where: 'body', width: (v) => v.size * 1.1, foot: 0.03, inS: 0.6, outS: 0.6,
        frames: () => (loaded(mineImg) ? [2, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1].map((g) => mineFrame(mineImg, g)) : []),
      },
      {
        id: 'myrMineFuse', active: (_w, e) => e.mine?.state === 'fuse', away: (w, e) => away(w, e.owner), fps: 16, where: 'body', width: (v) => v.size * 1.1, foot: 0.03, inS: 0.01, outS: 0.05,
        frames: () => (loaded(mineImg) ? [2, 0].map((g) => mineFrame(mineImg, g)) : []),
      },
    ],

    pose: (e, now) => {
      const from = howls.get(e.id);
      return from === undefined ? null : (now - from) / stage.tps();
    },

    event(ev, world, now) {
      const t = ev.tick;
      if (ev.type === 'breaker') {
        if (!stage.visible(world, ev.pos.x, ev.pos.y)) return;
        if (ev.what === 'formed') {
          explode(world, ev.owner, t, ev.pos, 1.4, 'pop', 0.3);
          shock(world, ev.owner, t, ev.pos, 2.2, 'mag');
          stage.sound('myr-smash', world, ev.pos.x, ev.pos.y, true);
        } else if (ev.what === 'leap') {
          explode(world, ev.owner, t, ev.pos, 1.1, 'dig');
          shock(world, ev.owner, t, ev.pos, 1.4, 'dust');
        } else if (ev.what === 'land') {
          explode(world, ev.owner, t, ev.pos, world.rules.breaker.leapRadius * 1.2, 'earth');
          shock(world, ev.owner, t, ev.pos, world.rules.breaker.leapRadius * 1.7, 'dust', 0.6);
          stage.sound('myr-smash', world, ev.pos.x, ev.pos.y, true);
          stage.sound('hit-boom', world, ev.pos.x, ev.pos.y, true);
        } else if (ev.what === 'burst') {
          explode(world, ev.owner, t, ev.pos, 1, 'pop', 0.3);
        }
      } else if (ev.type === 'launch') {
        if (ev.unit === 'breaker') mark(world, ev.owner, t, ev.to, world.rules.breaker.leapRadius, ev.land);
        else if (ev.unit === 'taunter' && hasKeystone(world, ev.owner, 'catapult')) stage.pfx({ name: 'spark_mag', lift: 0, scale: 0.6, away: away(world, ev.owner) && AWAY_GREEN }, world, ev.from.x, ev.from.y, now, 1);
      } else if (ev.type === 'land') {
        if (ev.unit === 'taunter' && hasKeystone(world, ev.owner, 'catapult')) shock(world, ev.owner, t, ev.pos, 1.1, 'mag');
        if (ev.unit === 'drone' && hasKeystone(world, ev.owner, 'myrcannon')) {
          explode(world, ev.owner, t, ev.pos, 1.1, 'dig', 0, true);
          shock(world, ev.owner, t, ev.pos, 1.5, 'dust');
          stage.sound('hit-boom', world, ev.pos.x, ev.pos.y, true);
          stage.sound('myr-swarm', world, ev.pos.x, ev.pos.y);
          // Die Drohnen schwärmen aus der Kapsel.
          for (const e of world.entities) if (e.bornTick === t && e.owner === ev.owner && e.defId === 'drone' && e.thrownBy !== undefined) stage.glide(e.id, ev.pos.x - e.pos.x, ev.pos.y - e.pos.y);
        }
      } else if (ev.type === 'mine') {
        if (ev.what === 'fuse') {
          act(t, world.rules.keystone.myr.mineFuse, (s) => stamps.flat(target(away(world, ev.owner))[0], ev.pos.x, stage.height(world, ev.pos.x, ev.pos.y), ev.pos.y, ev.radius * 2, { alpha: Math.floor(s * 16) % 2 ? 0.35 : 1 }));
          stage.sound('myr-buzz', world, ev.pos.x, ev.pos.y, true);
        } else if (ev.what === 'blast') {
          explode(world, ev.owner, t, ev.pos, ev.radius, 'fire');
          shock(world, ev.owner, t, ev.pos, ev.radius * 1.15, 'mag', 0.5);
          stage.sound('hit-boom', world, ev.pos.x, ev.pos.y, true);
          stage.sound('hit-pboom', world, ev.pos.x, ev.pos.y, true);
        } else {
          explode(world, ev.owner, t, ev.pos, 0.7, 'dig');
          stage.sound('myr-clank', world, ev.pos.x, ev.pos.y);
        }
      } else if (ev.type === 'rage') {
        howls.set(ev.hound, t);
        if (!stage.visible(world, ev.pos.x, ev.pos.y)) return;
        for (let i = 0; i < 3; i++) shock(world, ev.owner, t + 8 + i * 5, ev.pos, 3.5, 'red', 0.9);
        stage.sound('myr-gong', world, ev.pos.x, ev.pos.y, true);
      } else if (ev.type === 'split') {
        const [a, b] = ev.halves.map((id) => world.get(id));
        // Beide Hälften gleiten aus der Mitte auseinander.
        for (const o of [a, b]) if (o && a && b) stage.glide(o.id, (a.pos.x + b.pos.x) / 2 - o.pos.x, (a.pos.y + b.pos.y) / 2 - o.pos.y);
        if (!stage.visible(world, ev.pos.x, ev.pos.y)) return;
        explode(world, ev.owner, t, ev.pos, 0.95, 'pop', 0.3, true);
        shock(world, ev.owner, t, ev.pos, 1.6, 'mag');
        stage.sound('hit-pboom', world, ev.pos.x, ev.pos.y, true);
      } else if (ev.type === 'parcel') {
        const { from, to, land } = ev;
        const guest = away(world, ev.owner);
        const tps = stage.tps();
        const ground = stage.height(world, to.x, to.y);
        explode(world, ev.owner, t, from, 0.6, 'pop', 1);
        stage.sound('myr-cannon', world, from.x, from.y, true);
        mark(world, ev.owner, t, to, 1.3, land);
        act(t, (land - t) / tps, (_s, k) => {
          const [x, h, y] = arc(from, to, k, 1.3);
          trail(guest, from, to, k, 0.6, 0.42, 1.3);
          stamps.up(capsule(guest)[0], x, h + 0.6, y, CAPSULE, { rot: (to.x > from.x ? -1 : 1) * 2.4 * (1 - k) ** 1.5 });
        });
        act(land, 3.2, (s) => {
          // Steckt im Boden, klappt auf, der Kern platzt, die leere Schale versinkt.
          const i = Math.min(7, Math.floor((s / OPEN) * 7));
          stamps.up(capsule(guest)[i], to.x, ground - Math.max(0, s - 2.4) * 0.9, to.y, CAPSULE * (s < 0.1 ? 1.15 : 1), { foot: 0.1, alpha: clamp((3.2 - s) * 2) });
        });
        explode(world, ev.owner, land + OPEN * tps, to, 0.8, 'pop', 0.4, true);
        shock(world, ev.owner, land + OPEN * tps, to, 1.5, 'mag');
      }
    },

    update(world, now, shown) {
      const tps = stage.tps();
      if (warm.length > 0 && world.players.some((p) => p.faction.id === 'myriaden')) warm.pop()!(false);
      if (warmAway.length > 0 && world.players.every((p) => p.faction.id === 'myriaden')) warmAway.pop()!(true);
      stamps.begin();
      acts = acts.filter((a) => now < a.start + a.life);
      for (const id of howls.keys()) if (!world.get(id)?.alive) howls.delete(id);
      if (shown) {
        for (const a of acts) if (now >= a.start) a.paint((now - a.start) / tps, clamp((now - a.start) / a.life));
        for (const f of world.fusions) {
          // Mitte der gezeichneten Verbände (gleitet, im Nebel keiner).
          const vs = f.squads.map((id) => stage.squad(id)).filter((v) => !!v);
          if (vs.length === 0) continue;
          const x = vs.reduce((n, v) => n + v.x, 0) / vs.length;
          const y = vs.reduce((n, v) => n + v.y, 0) / vs.length;
          const i = Math.floor(clamp((now - f.start) / (f.end - f.start)) * 23);
          const guest = away(world, f.owner);
          stamps.flat(gather(guest)[i], x, stage.height(world, x, y), y, 4);
          stamps.up(core(guest)[i], x, stage.height(world, x, y) + 0.9, y + 0.5, 2.4);
        }
        for (const f of world.flights) {
          if (f.unit !== 'taunter' || now < f.start || !hasKeystone(world, f.owner, 'catapult')) continue;
          trail(away(world, f.owner), f.from, f.to, clamp((now - f.start) / (f.land - f.start)), 0.35, 0.36);
        }
        for (const e of world.entities) {
          // Lichtpunkt der Mine im Takt ihrer Linse – auch von Weitem zu sehen.
          if (e.mine && mineGlow(e.id, now / tps, e.mine.state === 'fuse')) {
            const v = stage.squad(e.id);
            const w = 0.6;
            if (v) stamps.up(dot(away(world, e.owner))[0], v.cx, v.ground, v.front + 0.06, w, { add: true, alpha: 0.85, side: 0.5 + (0.15 * v.size) / w, foot: 0.5 - (0.46 * v.size) / w });
          }
          const spot = EYES[e.defId];
          if (!spot || !e.alive || e.mine || !laneRage(world, e)) continue;
          const v = stage.squad(e.id);
          if (!v) continue;
          const t = eye();
          // Am Fußpunkt der ersten Figur verankert und im Bild verschoben: Figuren stehen zur Kamera, nicht senkrecht zum Boden.
          const w = Math.max(0.42, v.size * 0.45);
          stamps.up(t[Math.floor(now * 0.6 + e.id * 3) % t.length], v.x, v.ground + v.fly, v.y + 0.05, w, { add: true, side: 0.5 - (spot[0] * v.dir * v.size) / w, foot: 0.5 - (spot[1] * v.size * 21) / (w * 11) });
          if (e.defId !== 'hound') continue;
          const last = howls.get(e.id) ?? now - (e.id % HOWL_EVERY) * tps;
          if (now - last >= HOWL_EVERY * tps) {
            howls.set(e.id, now);
            shock(world, e.owner, now + 8, e.pos, 1.8, 'red', 0.8);
          } else if (!howls.has(e.id)) howls.set(e.id, last);
        }
      }
      stamps.end();
    },

    clear() {
      acts = [];
      howls.clear();
      stamps.begin();
      stamps.end();
    },
  };
}
