import * as THREE from 'three';
import burnSheet from '../../../assets/hd2d/pfx/burn.webp';
import { hasKeystone } from '../../sim/systems/keystone';
import { shielded } from '../../sim/systems/ksTechnoclan';
import type { RebuildSite } from '../../sim/systems/ksTechnoclan';
import type { PlayerId, Vec2 } from '../../sim/types';
import type { World } from '../../sim/world';
import { awayCanvas } from './anim';
import { pixelFrames, pixelTexture } from './ksFx';
import type { KsEffects, KsStage } from './ksFx';
import { PFX } from './pfx';

/**
 * Schlussstein-Effekte des Technoclans: Schienenschuss (Strahl), Schmelzbrand (Flamme), Orbitalschlag (Warnkreis, Säule),
 * Ferngeschütz (hoher Bogen, Rauchspur), Energieschild (Kuppel, Abpraller), Walze (Staub, Plattgedrückte), Wiederaufbau
 * (Hologramm und Nanostrahl). Farben: Cyan = Technik des Clans (im Spiegel-Duell rechts Rosa), Orange = Brand.
 */

/** Kacheln je Effekt-Pixel. */
const PX = 1 / 32;
const CYAN = '#4fe8ff';
const ICE = '#d6fbff';
/** Dieselben Töne in Auswärtsfarben (s. anim.ts AWAY_HUE). */
const AWAY_CYAN = '#ff4f8c';
const AWAY_ICE = '#ffd6e6';
/** Lichttöne einer Seite. */
export const glowOf = (away: boolean): { cyan: string; ice: string } => (away ? { cyan: AWAY_CYAN, ice: AWAY_ICE } : { cyan: CYAN, ice: ICE });
const EARTH = ['#8a7a66', '#b0a088', '#5a5048', '#d0bc98'];
const SHIELD_R = 0.62;

/** Etwas, das nur kurz lebt: `step` bekommt den Anteil 0 … 1 seiner Zeit. */
interface Timed {
  obj: THREE.Object3D;
  start: number;
  life: number;
  step(k: number): void;
}

interface Shield {
  mesh: THREE.Mesh;
  /** Ein-/Ausblenden 0 … 1, Aufblitzen bis, nächster Abpraller ab (Ticks). */
  k: number;
  flash: number;
  next: number;
}

interface Site {
  group: THREE.Group;
  mark: THREE.Mesh;
  beam: THREE.Mesh;
  bar: THREE.Sprite;
  figures: { holo: THREE.Sprite; solid: THREE.Sprite; lo: number; hi: number; cell: number; size: number; at: THREE.Vector3 }[];
}

export function technoclanEffects(stage: KsStage): KsEffects {
  const root = new THREE.Group();
  stage.scene.add(root);
  const timed: Timed[] = [];
  const later: { at: number; run(): void }[] = [];
  const shields = new Map<number, Shield>();
  const sites = new Map<RebuildSite, Site>();
  /** Rollende Kolosse: Bugwelle, Stärke, nächste Staubwolke, nächste Brocken (Ticks). */
  const rollers = new Map<number, { wave: THREE.Mesh; k: number; dust: number; chunks: number }>();
  const trails: { from: THREE.Vector3; to: THREE.Vector3; spawn: number; land: number; arc: number; next: number }[] = [];
  /** Mündungen der letzten Schienenschüsse: Der Strahl beginnt am Gewehr, nicht am Verbandspunkt. */
  let muzzles: { from: Vec2; at: THREE.Vector3; until: number }[] = [];
  const pixels = new PixelCloud(root);
  let shown = true;
  let last = 0;

  const tex = lazyTextures(false);
  const awayTex = lazyTextures(true);
  /** Bilder und Lichttöne des Spielers; `tex` direkt nur für Erde, Funken und Rauch. */
  const side = (world: World, owner: PlayerId) => {
    const away = stage.away(world, owner);
    return { away, tex: away ? awayTex : tex, ...glowOf(away) };
  };
  const secs = (s: number): number => s * stage.tps();
  const at = (world: World, p: Vec2, h: number): THREE.Vector3 => new THREE.Vector3(p.x, stage.height(world, p.x, p.y) + h, p.y);
  /** Bodennahe Wolken reichen unter ihren Fußpunkt: anheben und vorziehen, damit der Boden sie nicht abschneidet. */
  const cloud = (name: 'dust' | 'smite_cyan', scale: number, world: World, x: number, y: number, now: number, away = false): void => {
    const h = ((PFX[name].fh - PFX[name].py) / 32) * scale;
    stage.pfx({ name, lift: 0, scale, away }, world, x, y + h * 1.2, now, h);
  };
  const play = (obj: THREE.Object3D, start: number, life: number, step: Timed['step']): void => {
    obj.visible = false;
    root.add(obj);
    timed.push({ obj, start, life, step });
  };

  const stretch = (m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, width: number, scroll = 0): void => stretchBeam(stage.camera, m, a, b, width, scroll);

  const spray = (p: THREE.Vector3, n: number, speed: number, colors: readonly string[], life: number, now: number, up = 1): void => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + 0.6 * Math.random());
      pixels.add(p, new THREE.Vector3(Math.cos(a) * v, up * v * (0.5 + Math.random()), Math.sin(a) * v * 0.7), -4 * up, colors[i % colors.length]!, now, secs(life * (0.6 + 0.4 * Math.random())));
    }
  };

  // ---------------------------------------------------------------- Energieschild

  const updateShields = (world: World, now: number, dt: number): void => {
    const live = new Set<number>();
    for (const e of world.entities) {
      if (!e.alive || e.defId !== 'gunner' || !hasKeystone(world, e.owner, 'gunner')) continue;
      const v = stage.squad(e.id);
      if (!v) continue;
      live.add(e.id);
      let s = shields.get(e.id);
      if (!s) {
        const own = side(world, e.owner);
        const mesh = new THREE.Mesh(DOME, domeMaterial(own.tex.hex(), own.away));
        mesh.renderOrder = 3;
        root.add(mesh);
        shields.set(e.id, (s = { mesh, k: 0, flash: 0, next: 0 }));
      }
      s.k = Math.min(1, s.k + dt / 0.4);
      const f = e.facing ?? { x: v.dir, y: 0 };
      const r = shieldRadius(v.size, v.spread);
      const lit = now < s.flash ? (s.flash - now) / secs(0.2) : 0;
      s.mesh.position.set(v.cx, low(v.ground), v.y);
      s.mesh.rotation.y = Math.atan2(f.x, f.y);
      s.mesh.scale.set(r, v.size * 0.95 * (0.4 + 0.6 * s.k), r).multiplyScalar(1 + 0.05 * lit);
      const u = (s.mesh.material as THREE.ShaderMaterial).uniforms;
      u.power!.value = s.k * (0.85 + 0.15 * Math.sin((now / secs(2)) * Math.PI * 2 + e.id));
      u.lit!.value = lit;
    }
    for (const [id, s] of shields) {
      if (live.has(id)) continue;
      drop(s.mesh);
      shields.delete(id);
    }
  };

  const bounce = (world: World, owner: PlayerId, id: number, from: Vec2, now: number): void => {
    const s = shields.get(id);
    const v = stage.squad(id);
    if (!s || !v || now < s.next) return;
    s.flash = now + secs(0.2);
    s.next = now + secs(0.3);
    const a = Math.atan2(from.y - v.y, from.x - v.cx);
    const r = shieldRadius(v.size, v.spread);
    const p = new THREE.Vector3(v.cx + Math.cos(a) * r, v.ground + v.size * 0.45, v.y + Math.sin(a) * r);
    // schräg zurück, abwechselnd nach hinten und vorn, immer etwas nach oben
    const b = a + (Math.floor(now) % 2 === 0 ? 1 : -1) * 0.9;
    const fly = new THREE.Vector3(Math.cos(b), 0.8, Math.sin(b)).multiplyScalar(2.8);
    const m = beam(tex.ricochet(), true);
    play(m, now, secs(0.3), (k) => {
      const head = p.clone().addScaledVector(fly, k);
      stretch(m, p.clone().addScaledVector(fly, Math.max(0, k - 0.45)), head, 4 * PX);
      fade(m, 1 - k * k);
    });
    spray(p, 7, 1.6, ['#ffffff', '#ffe9a0', side(world, owner).cyan], 0.35, now);
    stage.sound('hit-clank', world, v.x, v.y);
  };

  // ---------------------------------------------------------------- Wiederaufbau

  const makeSite = (world: World, s: RebuildSite): Site | null => {
    const figs = stage.figures(world, s.owner, s.unit, !!s.elite);
    if (!figs) return null;
    const own = side(world, s.owner);
    const group = new THREE.Group();
    const mark = ground(own.tex.pad());
    const bm = beam(own.tex.nano(), true);
    const bar = new THREE.Sprite(new THREE.SpriteMaterial({ map: own.tex.bar(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    bar.renderOrder = 5;
    const figures = figs.map((f) => {
      const img = f.tex.image as HTMLCanvasElement;
      const { lo, hi } = bodyRows(img);
      const sprite = (map: THREE.Texture, order: number): THREE.Sprite => {
        const o = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
        o.renderOrder = order;
        group.add(o);
        return o;
      };
      const part = f.tex.clone();
      part.needsUpdate = true;
      const holo = pixelTexture(own.away ? awayCanvas(hologram(img)) : hologram(img));
      // Blickrichtung steckt in der Textur (gespiegelt über repeat/offset)
      holo.repeat.copy(part.repeat);
      holo.offset.copy(part.offset);
      return { holo: sprite(holo, 3), solid: sprite(part, 4), lo, hi, cell: img.height, size: f.size, at: new THREE.Vector3(f.dx, f.fly, f.dy) };
    });
    group.add(mark, bm, bar);
    root.add(group);
    return { group, mark, beam: bm, bar, figures };
  };

  const dropSite = (s: Site): void => {
    root.remove(s.group);
    s.group.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
      if (!m) return;
      if (s.figures.some((f) => f.holo === (o as THREE.Object3D) || f.solid === (o as THREE.Object3D))) m.map?.dispose();
      m.dispose();
    });
    s.beam.geometry.dispose();
  };

  const updateSites = (world: World, now: number): void => {
    const total = world.rules.keystone.tc.rebuildSeconds * world.tps;
    for (const s of world.rebuilds) {
      let v = sites.get(s);
      if (!v) {
        const made = makeSite(world, s);
        if (!made) continue;
        sites.set(s, (v = made));
      }
      v.group.visible = stage.visible(world, s.pos.x, s.pos.y);
      const building = s.start >= 0;
      const k = building ? Math.min(1, (now - s.start) / total) : 0;
      const base = at(world, s.pos, 0);
      const size = v.figures[0]!.size;
      v.mark.position.set(base.x, low(base.y), base.z + 0.02);
      v.mark.rotation.z = now / secs(building ? 1.2 : 3);
      const r = size * (building ? 0.62 + 0.05 * Math.sin(now / secs(0.16)) : 0.5);
      v.mark.scale.set(r * 2, r * 2, 1);
      fade(v.mark, building ? 0.9 : 0.6);
      const flicker = Math.floor(now / secs(0.07)) % 5 === 0 ? 0.7 : 1;
      let edge = base.y;
      for (const f of v.figures) {
        const p = base.clone().add(f.at);
        f.holo.position.copy(p);
        f.holo.center.set(0.5, 0.1);
        f.holo.scale.set(f.size, f.size, 1);
        f.holo.material.opacity = (building ? 0.75 : 0.35) * flicker;
        // Fertiger Teil: die unteren Bildzeilen der echten Figur
        const rows = Math.round(f.lo + (f.hi - f.lo) * k);
        const part = Math.max(1, rows) / f.cell;
        f.solid.visible = building;
        f.solid.position.copy(p);
        f.solid.position.z += 0.01;
        f.solid.material.map!.repeat.y = part;
        f.solid.center.set(0.5, 0.1 / part);
        f.solid.scale.set(f.size, f.size * part, 1);
        edge = p.y + (part - 0.1) * f.size;
      }
      v.bar.visible = building;
      v.bar.position.set(base.x + v.figures[0]!.at.x * 0.5, edge, base.z + 0.05);
      v.bar.scale.set(size * 0.85 + Math.abs(v.figures[v.figures.length - 1]!.at.x), 5 * PX, 1);
      const medic = stage.squad(s.healer);
      v.beam.visible = building && !!medic;
      if (!building || !medic) continue;
      const hand = new THREE.Vector3(medic.x, medic.ground + medic.size * 0.45, medic.y + 0.05);
      const aim = new THREE.Vector3(base.x, edge, base.z + 0.05);
      stretch(v.beam, hand, aim, 9 * PX, now / secs(0.35));
      fade(v.beam, 0.85);
      // Nano-Schwarm: Pixel strömen an der Baukante zusammen
      if (v.group.visible && Math.random() < 0.5) {
        const a = Math.random() * Math.PI * 2;
        const own = side(world, s.owner);
        const off = new THREE.Vector3(Math.cos(a) * size * 0.6, (Math.random() - 0.3) * 0.5, Math.sin(a) * 0.2);
        pixels.add(aim.clone().add(off), off.multiplyScalar(-2), 0, Math.random() < 0.5 ? own.ice : own.cyan, now, secs(0.45));
      }
    }
    for (const [s, v] of sites) {
      if (world.rebuilds.includes(s)) continue;
      dropSite(v);
      sites.delete(s);
    }
  };

  // ---------------------------------------------------------------- Walze

  const updateRollers = (world: World, now: number, dt: number): void => {
    for (const e of world.entities) {
      if (!e.alive || e.mover?.rolling === undefined) continue;
      const v = stage.squad(e.id);
      let r = rollers.get(e.id);
      if (!v || (!r && world.tick - e.mover.rolling > 2)) continue;
      if (!r) {
        rollers.set(e.id, (r = { wave: ground(tex.wave(0)), k: 0, dust: 0, chunks: 0 }));
        root.add(r.wave);
      }
      const on = world.tick - e.mover.rolling <= 2;
      r.k = Math.max(0, Math.min(1, r.k + (on ? dt / 0.25 : -dt / 0.4)));
      // Erde staut sich vor den Füßen: Halbmond in Fahrtrichtung, daraus fliegen Brocken
      const h = e.mover.heading;
      const reach = v.size * 0.5;
      setMap(r.wave, tex.wave(Math.floor(now / secs(0.09)) % 4));
      r.wave.position.set(v.cx + h.x * 0.12, low(v.ground), v.y + h.y * 0.12);
      r.wave.rotation.z = Math.atan2(-h.y, h.x);
      r.wave.scale.set(reach * 2.3, reach * 2.3, 1);
      fade(r.wave, r.k);
      if (!on) continue;
      if (now >= r.chunks) {
        r.chunks = now + secs(0.06);
        const a = Math.atan2(h.y, h.x) + (Math.random() - 0.5) * 2;
        const p = new THREE.Vector3(v.cx + Math.cos(a) * reach, v.ground + 0.05, v.y + Math.sin(a) * reach);
        pixels.add(p, new THREE.Vector3(Math.cos(a) * 0.9, 1.2 + Math.random(), Math.sin(a) * 0.6), -5, EARTH[Math.floor(Math.random() * EARTH.length)]!, now, secs(0.5));
      }
      if (now < r.dust) continue;
      r.dust = now + secs(0.5);
      cloud('dust', 0.4, world, v.cx - h.x * v.size * 0.2, v.front + 0.1, now);
    }
    for (const [id, r] of rollers) {
      if (stage.squad(id) && r.k > 0) continue;
      drop(r.wave);
      rollers.delete(id);
    }
  };

  const nearRoller = (world: World, p: Vec2): boolean => world.entities.some((e) => e.mover?.rolling !== undefined && world.tick - e.mover.rolling <= 2 && Math.hypot(e.pos.x - p.x, e.pos.y - p.y) < 3.5);

  return {
    looks: [
      {
        id: 'burn', active: (_w, e) => !!e.burn, frames: sheetFrames(burnSheet, 34, 36, 12, 6), fps: 15, where: 'body',
        width: (v) => v.size * 0.72 + v.spread * 0.5, foot: 0.1, inS: 0.15, outS: 0.4, body: { tint: '#ffb48a' },
      },
      {
        id: 'rolled', active: (w, e) => e.rolledAt !== undefined && w.tick - e.rolledAt < 0.5 * w.tps, frames: () => [], fps: 1, where: 'body',
        width: () => 1, inS: 0.06, outS: 0.35, body: { flat: 1 },
      },
    ],

    shot(world, ev, shot) {
      const shooter = world.get(ev.shooter!);
      if (ev.unit === 'sniper' && hasKeystone(world, ev.owner, 'sniper')) {
        // Statt des Geschosses wächst der Strahl aus dem Lauf
        ((shot.obj as THREE.Sprite).material as THREE.SpriteMaterial).opacity = 0;
        muzzles.push({ from: ev.from, at: shot.from, until: shot.land + 5 });
        const m = beam(side(world, ev.owner).tex.rail(1), true);
        play(m, shot.spawn, shot.land - shot.spawn, (k) => stretch(m, shot.from, shot.from.clone().lerp(shot.to, Math.max(0.05, k)), 6 * PX));
      }
      if (ev.unit === 'battery' && hasKeystone(world, ev.owner, 'battery')) {
        shot.arc *= 1.8;
        trails.push({ from: shot.from, to: shot.to, spawn: shot.spawn, land: shot.land, arc: shot.arc, next: shot.spawn });
      }
      // Am Schild endet der Schuss auf der Kuppel, nicht am Körper
      const t = world.get(ev.target ?? 0);
      const v = t && stage.squad(t.id);
      if (t && v && shooter?.weapon && shielded(world, t, ev.from, shooter.weapon.def)) {
        const d = new THREE.Vector3(shot.from.x - shot.to.x, 0, shot.from.z - shot.to.z).normalize();
        shot.to.addScaledVector(d, shieldRadius(v.size, v.spread));
      }
    },

    event(ev, world, now) {
      if (!shown) return;
      if (ev.type === 'rail') {
        const own = side(world, ev.owner);
        const from = muzzles.find((m) => m.from.x === ev.from.x && m.from.y === ev.from.y)?.at ?? at(world, ev.from, 0.5);
        const to = at(world, ev.to, 0.45);
        const m = beam(own.tex.rail(0), true);
        play(m, now, secs(0.3), (k) => {
          setMap(m, own.tex.rail(k < 0.3 ? 0 : k < 0.65 ? 1 : 2));
          stretch(m, from, to, (k < 0.3 ? 9 : 6) * PX);
          fade(m, k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35);
        });
        for (const h of ev.hits) {
          if (!stage.visible(world, h.x, h.y)) continue;
          stage.pfx({ name: 'spark_cyan', lift: 20, scale: 0.6, away: own.away }, world, h.x, h.y + 0.05, now, 0.5, ev.to.x < ev.from.x);
          spray(at(world, h, 0.5), 5, 1.4, [own.ice, own.cyan], 0.35, now);
        }
      } else if (ev.type === 'orbit' && stage.visible(world, ev.pos.x, ev.pos.y)) {
        const own = side(world, ev.owner);
        const base = at(world, ev.pos, 0);
        base.y = low(base.y);
        const wait = Math.max(1, ev.land - now);
        const zone = ground(own.tex.zone());
        const ring = ground(own.tex.ring());
        const line = beam(own.tex.rail(2), true);
        const sky = base.clone().add(new THREE.Vector3(0, 11, 0));
        for (const g of [zone, ring]) g.position.copy(base);
        play(zone, now, wait, (k) => {
          zone.scale.set(ev.radius * 2, ev.radius * 2, 1);
          fade(zone, Math.min(1, k * 5) * (Math.floor(k * 10) % 2 === 0 ? 0.95 : 0.7));
        });
        play(ring, now, wait, (k) => {
          const r = ev.radius * (1 - 0.88 * k * k);
          ring.scale.set(r * 2, r * 2, 1);
        });
        play(line, now, wait, (k) => {
          stretch(line, sky, base, (4 + 5 * k) * PX, -now);
          fade(line, 0.35 + 0.65 * k);
        });
        later.push({ at: ev.land, run: () => {
          const col = beam(own.tex.column(), true);
          (col.material as THREE.MeshBasicMaterial).blending = THREE.AdditiveBlending;
          play(col, ev.land, secs(0.35), (k) => {
            stretch(col, sky, base, 1.5 * (1 - k * k));
            fade(col, 1 - k * k);
          });
          // Druckwelle bis an den Rand der Fläche, darunter glüht der Boden nach
          const wave = ground(own.tex.ring());
          const glow = ground(own.tex.glow());
          for (const g of [wave, glow]) g.position.copy(base);
          play(wave, ev.land, secs(0.4), (k) => {
            const r = ev.radius * (0.25 + 0.75 * Math.sqrt(k));
            wave.scale.set(r * 2, r * 2, 1);
            fade(wave, 1 - k * k);
          });
          play(glow, ev.land, secs(1.2), (k) => {
            glow.scale.set(ev.radius * 2, ev.radius * 2, 1);
            fade(glow, 1 - k);
          });
          cloud('smite_cyan', ev.radius / 2.65, world, ev.pos.x, ev.pos.y, ev.land, own.away);
          stage.pfx({ name: 'pboom_cyan', lift: 0, scale: 1.1, away: own.away }, world, ev.pos.x, ev.pos.y + 0.05, ev.land);
          spray(at(world, ev.pos, 0.1), 40, 4, [own.ice, own.cyan, '#8a7a66', '#ffffff'], 0.7, ev.land);
          stage.sound('hit-pboom', world, ev.pos.x, ev.pos.y, true);
          stage.sound('hit-boom', world, ev.pos.x, ev.pos.y, true);
        } });
      } else if (ev.type === 'deflect') bounce(world, ev.owner, ev.entity, ev.from, now);
      else if (ev.type === 'rolled' && stage.visible(world, ev.pos.x, ev.pos.y)) {
        // vor dem Koloss, sonst verdeckt er es
        cloud('dust', 0.9, world, ev.pos.x, ev.pos.y + 0.4, now);
        spray(at(world, { x: ev.pos.x, y: ev.pos.y + 0.5 }, 0.1), 18, 2.6, EARTH, 0.6, now);
        stage.sound('hit-thud', world, ev.pos.x, ev.pos.y, true);
      } else if (ev.type === 'death' && ev.kind === 'wall' && nearRoller(world, ev.pos)) {
        for (let i = 0; i < 3; i++) later.push({ at: now + secs(0.27 * i), run: () => {
          const y = ev.pos.y + [0, -0.7, 0.7][i]!;
          cloud('dust', 1.2, world, ev.pos.x, y + 0.2, now + secs(0.27 * i));
          spray(at(world, { x: ev.pos.x, y }, 0.3), 14, 2.6, EARTH, 0.7, now + secs(0.27 * i));
          stage.sound('hit-thud', world, ev.pos.x, y, true);
        } });
      } else if (ev.type === 'rebuild' && ev.what !== 'start' && stage.visible(world, ev.pos.x, ev.pos.y)) {
        const own = side(world, ev.owner);
        if (ev.what === 'done') {
          stage.pfx({ name: 'heal_cyan', lift: 0, scale: 0.7, away: own.away }, world, ev.pos.x, ev.pos.y + 0.06, now);
          stage.sound('hit-zap', world, ev.pos.x, ev.pos.y, true);
        }
        spray(at(world, ev.pos, 0.5), 16, ev.what === 'done' ? 1.8 : 0.7, [own.ice, own.cyan], 0.6, now);
      }
    },

    update(world, now, show) {
      const dt = Math.max(0, now - last) / stage.tps();
      last = now;
      shown = show;
      root.visible = show;
      for (let i = later.length - 1; i >= 0; i--) if (now >= later[i]!.at) {
        const l = later.splice(i, 1)[0]!;
        if (show) l.run();
      }
      for (let i = timed.length - 1; i >= 0; i--) {
        const t = timed[i]!;
        if (now < t.start) continue;
        const k = (now - t.start) / t.life;
        if (k >= 1) {
          drop(t.obj as THREE.Mesh);
          timed.splice(i, 1);
          continue;
        }
        t.obj.visible = true;
        t.step(k);
      }
      for (let i = trails.length - 1; i >= 0; i--) {
        const t = trails[i]!;
        while (show && t.next <= Math.min(now, t.land)) {
          const f = (t.next - t.spawn) / (t.land - t.spawn);
          const p = t.from.clone().lerp(t.to, f);
          p.y += 4 * t.arc * f * (1 - f);
          for (let j = 0; j < 3; j++) {
            const o = p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.14, (Math.random() - 0.5) * 0.14, 0));
            pixels.add(o, new THREE.Vector3(-0.15, 0.25, 0), 0, ['#eef4f6', '#b4c0c8', '#7e8a94'][j]!, t.next, secs(0.5));
          }
          t.next += 0.35;
        }
        if (now >= t.land) trails.splice(i, 1);
      }
      muzzles = muzzles.filter((m) => now < m.until);
      updateShields(world, now, dt);
      updateSites(world, now);
      updateRollers(world, now, dt);
      pixels.update(now, stage.tps(), stage.camera);
    },

    clear() {
      for (const t of timed.splice(0)) drop(t.obj as THREE.Mesh);
      for (const s of shields.values()) drop(s.mesh);
      for (const s of sites.values()) dropSite(s);
      for (const r of rollers.values()) drop(r.wave);
      for (const list of [later, trails]) list.length = 0;
      for (const m of [shields, sites, rollers]) m.clear();
      muzzles = [];
      pixels.clear();
      last = 0;
    },
  };
}

// ------------------------------------------------------------------ Hilfen

const PLANE = new THREE.PlaneGeometry(1, 1);

/** Höhe für flache Bodenbilder: über allen begehbaren Böden, sonst verschwänden sie unter der Nachbarkachel (Schnee neben Matsch). */
export const low = (ground: number): number => Math.max(ground, 0.04) + 0.03;

/** Flacher Ring bzw. Punkt auf dem Boden. */
export function ground(map: THREE.Texture, opacity = 1): THREE.Mesh {
  const m = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity }));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 2;
  return m;
}

/** Strahl, siehe `stretchBeam`. `through` = auch hinter Figuren und Bäumen zu sehen. */
export function beam(map: THREE.Texture, through: boolean): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, depthTest: !through, side: THREE.DoubleSide }));
  m.renderOrder = 8;
  return m;
}

/** Strahl auf die Strecke a–b legen, Breitseite zur Kamera. */
export function stretchBeam(camera: THREE.Camera, m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, width: number, scroll = 0): void {
  const dir = b.clone().sub(a);
  const len = Math.max(1e-3, dir.length());
  dir.divideScalar(len);
  const mid = a.clone().lerp(b, 0.5);
  const side = camera.position.clone().sub(mid).cross(dir).normalize();
  m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(dir, side, dir.clone().cross(side)));
  m.position.copy(mid);
  m.scale.set(len, width, 1);
  const img = mapOf(m).image as HTMLCanvasElement;
  const uv = m.geometry.attributes.uv as THREE.BufferAttribute;
  const u = len / (img.width * PX);
  for (let i = 0; i < 4; i++) uv.setX(i, (i % 2 === 0 ? 0 : u) - scroll);
  uv.needsUpdate = true;
}
/** Vordere Hälfte einer Kuppel, offen zur Blickrichtung +z, oben flach abgeschnitten. */
const DOME = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI, Math.PI * 0.08, Math.PI * 0.42);

/** Energiekuppel: zum Rand hin hell, in der Mitte durchsichtig, darauf die Waben; `lit` = Aufblitzen beim Abpraller. */
function domeMaterial(map: THREE.Texture, away: boolean): THREE.ShaderMaterial {
  const [rim, lit] = away ? ['1.0, 0.08, 0.24', '1.0, 0.6, 0.79'] : ['0.08, 0.72, 1.0', '0.6, 1.0, 1.0'];
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, power: { value: 0 }, lit: { value: 0 } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying float vRim;
      void main() {
        vUv = uv;
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        vRim = 1.0 - abs(dot(normalize(normalMatrix * normal), normalize(p.xyz)));
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `uniform sampler2D map; uniform float power; uniform float lit; varying vec2 vUv; varying float vRim;
      void main() {
        vec4 t = texture2D(map, vUv);
        float rim = floor(vRim * vRim * 5.0 + 0.5) / 5.0;
        float a = min(1.0, t.a * (0.4 + 0.6 * rim) + 0.5 * rim + lit * (0.25 + 0.5 * t.a)) * power;
        gl_FragColor = vec4(mix(mix(t.rgb, vec3(${rim}), 0.6 * rim), vec3(${lit}), 0.75 * lit), a);
        #include <colorspace_fragment>
      }`,
  });
}

const shieldRadius = (size: number, spread: number): number => size * SHIELD_R + spread * 0.5;
const matOf = (o: THREE.Mesh | THREE.Sprite): THREE.MeshBasicMaterial => o.material as THREE.MeshBasicMaterial;
const mapOf = (o: THREE.Mesh): THREE.Texture => matOf(o).map!;
export const fade = (o: THREE.Mesh | THREE.Sprite, k: number): void => void (matOf(o).opacity = k);

export function setMap(o: THREE.Mesh | THREE.Sprite, t: THREE.Texture): void {
  matOf(o).map = t;
}

export function drop(o: THREE.Mesh | THREE.Sprite): void {
  o.removeFromParent();
  matOf(o).dispose();
  if (o instanceof THREE.Mesh && o.geometry !== PLANE && o.geometry !== DOME) o.geometry.dispose();
}

/** Einzelbilder aus einem Sheet; leer, solange es lädt. */
function sheetFrames(src: string, w: number, h: number, n: number, cols: number): () => HTMLCanvasElement[] {
  let img: HTMLImageElement | null = null;
  return () => {
    if (!img) (img = new Image()).src = src;
    if (!img.complete || img.naturalWidth === 0) return [];
    return Array.from({ length: n }, (_, i) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      c.getContext('2d')!.drawImage(img!, (i % cols) * w, Math.floor(i / cols) * h, w, h, 0, 0, w, h);
      return c;
    });
  };
}

/** Unterste und oberste Bildzeile mit Figur, von unten gezählt. */
function bodyRows(img: HTMLCanvasElement): { lo: number; hi: number } {
  const d = img.getContext('2d')!.getImageData(0, 0, img.width, img.height).data;
  let lo = img.height;
  let hi = 0;
  for (let i = 3; i < d.length; i += 4) {
    if (d[i]! < 100) continue;
    const y = img.height - 1 - Math.floor((i >> 2) / img.width);
    lo = Math.min(lo, y);
    hi = Math.max(hi, y + 1);
  }
  return { lo, hi };
}

/** Figur als cyanfarbenes Hologramm: Helligkeit bleibt, jede dritte Zeile dunkler, Umriss hell. */
function hologram(img: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const w = (c.width = img.width);
  const h = (c.height = img.height);
  const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0);
  const data = g.getImageData(0, 0, w, h);
  const d = data.data;
  const solid = Array.from({ length: w * h }, (_, i) => d[i * 4 + 3]! >= 100);
  for (let i = 0; i < w * h; i++) {
    if (!solid[i]) {
      d[i * 4 + 3] = 0;
      continue;
    }
    const x = i % w;
    const rim = x === 0 || x === w - 1 || !solid[i - 1] || !solid[i + 1] || !solid[i - w] || !solid[i + w];
    const l = (d[i * 4]! * 0.3 + d[i * 4 + 1]! * 0.6 + d[i * 4 + 2]! * 0.1) / 255;
    d[i * 4] = rim ? 190 : 20 + 110 * l;
    d[i * 4 + 1] = rim ? 250 : 120 + 135 * l;
    d[i * 4 + 2] = rim ? 255 : 170 + 85 * l;
    d[i * 4 + 3] = rim ? 235 : Math.floor(i / w) % 3 === 0 ? 70 : 150;
  }
  g.putImageData(data, 0, 0);
  return c;
}

/** Gemalte Texturen, jede erst beim ersten Gebrauch; `away` = in Auswärtsfarben. */
function lazyTextures(away: boolean) {
  const cache = new Map<string, THREE.Texture[]>();
  const make = (id: string, w: number, h: number, n: number, paint: Parameters<typeof pixelFrames>[3], repeat = false): THREE.Texture[] => {
    let t = cache.get(id);
    if (!t) {
      t = pixelFrames(w, h, n, paint).map((c) => pixelTexture(away ? awayCanvas(c) : c));
      if (repeat) for (const x of t) x.wrapS = THREE.RepeatWrapping;
      cache.set(id, t);
    }
    return t;
  };
  /** Ring aus Punkten: `inside(d, a)` = Farbe für Abstand (0 … 1) und Winkel. */
  const disc = (id: string, n: number, color: (d: number, a: number, px: number) => [string, number] | null): THREE.Texture => make(id, n, n, 1, (px) => {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = x - (n - 1) / 2;
      const dy = y - (n - 1) / 2;
      const c = color(Math.hypot(dx, dy) / (n / 2), (Math.atan2(dy, dx) / Math.PI + 1) / 2, 2 / n);
      if (c) px(x, y, c[0], c[1]);
    }
  })[0]!;
  return {
    /** Schienenstrahl: 0 = grell, 1 = schmal, 2 = zerfallende Striche. */
    rail: (i: number) => make('rail', 32, 9, 3, (px, f) => {
      for (let x = 0; x < 32; x++) for (let y = 0; y < 9; y++) {
        const d = Math.abs(y - 4);
        if (f === 0) px(x, y, d < 2 ? '#ffffff' : d < 3 ? ICE : CYAN, d < 4 ? 1 : 0.35);
        else if (f === 1) { if (d < 3) px(x, y, d === 0 ? '#ffffff' : d === 1 ? ICE : CYAN, d < 2 ? 1 : 0.75); }
        else if (d < 2 && (x * 5 + y * 3) % 16 < 9) px(x, y, d === 0 ? ICE : CYAN, 0.9);
      }
    }, true)[i]!,
    ricochet: () => make('ricochet', 24, 5, 1, (px) => {
      for (let x = 0; x < 24; x++) for (let y = 0; y < 5; y++) {
        const d = Math.abs(y - 2);
        if (d <= x / 9) px(x, y, d === 0 ? '#ffffff' : '#ffd95a', Math.min(1, 0.3 + x / 20));
      }
    })[0]!,
    column: () => make('column', 8, 24, 1, (px) => {
      for (let x = 0; x < 8; x++) for (let y = 0; y < 24; y++) {
        const d = Math.abs(y - 11.5);
        px(x, y, d < 4 ? '#ffffff' : d < 7 ? ICE : CYAN, d < 4 ? 1 : d < 7 ? 0.8 : d < 10 ? 0.4 : 0.18);
      }
    }, true)[0]!,
    /** Nanostrahl: zwei gegenläufige Wellen aus Pixeln. */
    nano: () => make('nano', 32, 9, 1, (px) => {
      for (let x = 0; x < 32; x++) {
        const s = Math.sin((x / 32) * Math.PI * 4) * 3;
        px(x, 4 + s, x % 4 < 3 ? CYAN : ICE);
        px(x, 4 - s, x % 4 < 2 ? '#7dffcf' : CYAN, 0.9);
        if (x % 3 !== 0) px(x, 4, ICE, 0.55);
      }
    }, true)[0]!,
    bar: () => make('bar', 24, 5, 1, (px) => {
      for (let x = 0; x < 24; x++) for (let y = 0; y < 5; y++) {
        const d = Math.abs(y - 2);
        const e = Math.min(x, 23 - x);
        if (d === 0 || e > 2 + d * 2) px(x, y, d === 0 ? '#ffffff' : CYAN, d === 0 ? 1 : d === 1 ? 0.7 : 0.3);
      }
    })[0]!,
    /** Gefahrenfläche des Orbitalschlags (Radius 2 = 64 Pixel). */
    zone: () => disc('zone', 128, (d, a, px) => {
      if (d > 1) return null;
      if (d > 1 - 3 * px) return [ICE, 1];
      if (d > 1 - 7 * px && Math.floor(a * 24) % 2 === 0) return [CYAN, 0.95];
      if (Math.abs(((a * 4) % 1) - 0.5) < 0.012 / Math.max(0.15, d) && d > 0.55) return [ICE, 0.9];
      return [CYAN, 0.16];
    }),
    ring: () => disc('ring', 128, (d, _a, px) => (d > 1 || d < 1 - 6 * px ? null : [d > 1 - 3 * px ? '#ffffff' : CYAN, 1])),
    /** Bugwelle der Walze: Halbmond aus Erdbrocken, offen nach hinten (Fahrtrichtung = +x). */
    wave: (i: number) => make('wave', 56, 56, 4, (px, f) => {
      for (let y = 0; y < 56; y++) for (let x = 0; x < 56; x++) {
        const d = Math.hypot(x - 27.5, y - 27.5) / 28;
        const a = Math.abs(Math.atan2(y - 27.5, x - 27.5));
        if (a > 1.35) continue;
        const thick = 0.24 * (1 - a / 1.5);
        const rough = 0.07 * Math.sin(a * 23 + f * 1.6 + (y > 27 ? 2 : 0)) + 0.05 * Math.sin(a * 51 - f * 2.1);
        const t = (0.92 + rough - d) / thick;
        if (t < 0 || t > 1) continue;
        px(x, y, t < 0.18 ? '#e6d4ae' : t < 0.42 ? '#b89a72' : (x * 3 + y * 5 + f * 2) % 7 === 0 ? '#c8ac80' : t < 0.75 ? '#8a6c4c' : '#5a4430', t > 0.85 ? 0.6 : 1);
      }
    })[i]!,
    /** Nachglühen: in Stufen nach außen dunkler, ausgefranst. */
    glow: () => disc('glow', 96, (d, a) => {
      const e = d + 0.08 * Math.sin(a * 40) + 0.05 * Math.sin(a * 97);
      return e > 0.95 ? null : e < 0.3 ? ['#ffffff', 0.9] : e < 0.55 ? [ICE, 0.6] : e < 0.78 ? [CYAN, 0.45] : ['#1f7fb0', 0.3];
    }),
    /** Bauplatz: gestrichelter Kreis. */
    pad: () => disc('pad', 48, (d, a, px) => {
      if (d > 1 || d < 1 - 5 * px) return d < 1 ? [CYAN, 0.12] : null;
      return Math.floor(a * 12) % 2 === 0 ? [d > 1 - 3 * px ? ICE : CYAN, 1] : null;
    }),
    /** Waben der Schildkuppel (Umfang × Höhe). */
    hex: () => make('hex', 84, 44, 1, (px) => {
      for (let y = 0; y < 44; y++) for (let x = 0; x < 84; x++) {
        // Abstand zu den zwei nächsten Wabenmitten: gleich weit = Kante
        let a = 99;
        let b = 99;
        for (let r = Math.floor(y / 9) - 1; r <= Math.floor(y / 9) + 2; r++) for (let c = Math.floor(x / 10) - 2; c <= Math.floor(x / 10) + 2; c++) {
          const d = Math.hypot(x - c * 10 - (r & 1) * 5, y - r * 9);
          if (d < a) { b = a; a = d; } else if (d < b) b = d;
        }
        const low = y > 41;
        const line = b - a < 1.3;
        px(x, y, low ? '#d6fbff' : line ? '#7ff0ff' : '#2aa8d8', low ? 1 : line ? 0.75 : 0.16);
      }
    })[0]!,
  };
}

/** Viele kleine Pixel in einem Zeichenaufruf: Rauch, Funken, Staub, Nano-Schwarm. */
export class PixelCloud {
  private static readonly MAX = 900;
  private readonly pos = new Float32Array(PixelCloud.MAX * 3);
  private readonly col = new Float32Array(PixelCloud.MAX * 4);
  private readonly geo = new THREE.BufferGeometry();
  private readonly mat = new THREE.PointsMaterial({ size: 1, vertexColors: true, transparent: true, depthWrite: false });
  private readonly colors = new Map<string, THREE.Color>();
  private list: { p: THREE.Vector3; v: THREE.Vector3; g: number; c: THREE.Color; born: number; life: number }[] = [];

  constructor(parent: THREE.Object3D) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
    this.geo.setDrawRange(0, 0);
    const pts = new THREE.Points(this.geo, this.mat);
    pts.frustumCulled = false;
    pts.renderOrder = 9;
    parent.add(pts);
  }

  /** `v` in Kacheln je Sekunde, `g` = Beschleunigung nach oben, `life` in Ticks. */
  add(p: THREE.Vector3, v: THREE.Vector3, g: number, color: string, born: number, life: number): void {
    if (this.list.length >= PixelCloud.MAX) return;
    let c = this.colors.get(color);
    if (!c) this.colors.set(color, (c = new THREE.Color(color)));
    this.list.push({ p: p.clone(), v, g, c, born, life });
  }

  update(now: number, tps: number, camera: THREE.PerspectiveCamera): void {
    this.list = this.list.filter((d) => now < d.born + d.life);
    this.list.forEach((d, i) => {
      const t = Math.max(0, now - d.born) / tps;
      const k = (now - d.born) / d.life;
      this.pos.set([d.p.x + d.v.x * t, Math.max(0.02, d.p.y + d.v.y * t + 0.5 * d.g * t * t), d.p.z + d.v.z * t], i * 3);
      this.col.set([d.c.r, d.c.g, d.c.b, k < 0.5 ? 1 : k < 0.75 ? 0.7 : 0.4], i * 4);
    });
    this.geo.setDrawRange(0, this.list.length);
    this.geo.attributes.position!.needsUpdate = true;
    this.geo.attributes.color!.needsUpdate = true;
    // Punktgröße in Kacheln (three rechnet die Brennweite nicht ein)
    this.mat.size = 2.4 * PX * camera.projectionMatrix.elements[5]!;
  }

  clear(): void {
    this.list = [];
  }
}
