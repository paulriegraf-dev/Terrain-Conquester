import * as THREE from 'three';
import type { Entity } from '../../sim/entity';
import { loaded, surging } from '../../sim/systems/trTechnoclan';
import { TRICK, hasTrick, stillSeconds } from '../../sim/systems/tricks';
import type { PlayerId, Vec2 } from '../../sim/types';
import type { World } from '../../sim/world';
import { PROTOCOL_COLOR } from '../palette';
import { pixelFrames, pixelTexture } from './ksFx';
import type { KsEffects, KsStage, SquadView } from './ksFx';
import { awayCanvas } from './anim';
import { PixelCloud, beam, drop, fade, glowOf, ground, low, setMap, stretchBeam } from './ksFxTc';
import { spriteFor } from './sprites';

/**
 * Kniff-Effekte des Technoclans. Je Verband höchstens ein ruhiges Zeichen, alles andere ist ein kurzes Ereignis.
 * Farben: Cyan = Technik des Clans, Rot = Zielmarkierung, Violett = Plasma, Orange = Hitze, Grün = Heilung.
 */
const PX = 1 / 32;
const CYAN = '#4fe8ff';
const ICE = '#d6fbff';
const MINT = '#7dffcf';
const EARTH = ['#8a7a66', '#b0a088', '#5a5048', '#d0bc98'];
const PLASMA = ['#ffffff', '#e6b8ff', '#b46bff', '#7d3be0'];
const HEAT = ['#c8321e', '#ff7a2a', '#ffd06a'];
/** Rohrmündungen des Kolosses in Ruhe und beim Laufen (die Angriffsbilder heben die Rohre an). */
const COLOSSUS_REST: [number, number][] = [[0.88, 1.45], [0.25, 1.3]];
/** Zeichen über dem Kopf, knapp über dem Lebensbalken (Anteil der Figurengröße). */
const HEAD = 1.06;

/** Etwas, das nur kurz lebt: `step` bekommt den Anteil 0 … 1 seiner Zeit. */
interface Timed {
  obj: THREE.Mesh | THREE.Sprite;
  start: number;
  life: number;
  step(k: number): void;
}

export function technoclanTricks(stage: KsStage): KsEffects {
  const root = new THREE.Group();
  stage.scene.add(root);
  const pixels = new PixelCloud(root);
  const tex = textures(false);
  const awayTex = textures(true);
  /** Bilder und Lichttöne des Spielers; `tex` direkt für alles ohne Seitenfarbe (Glut, Staub, Plasma, Heilung). */
  const side = (world: World, owner: PlayerId) => {
    const away = stage.away(world, owner);
    return { away, tex: away ? awayTex : tex, ...glowOf(away) };
  };
  let timed: Timed[] = [];
  let later: { at: number; run(): void }[] = [];
  /** Dauerhafte Bilder (Mündungsglut, Ladung, Sender): Schlüssel → Bild, zuletzt gebraucht. */
  const kept = new Map<string, { obj: THREE.Sprite; seen: number; next: number; since: number }>();
  /** Verbände mit einem einmaligen Bild ab Tick: geheilt, Heiler beim Aussenden, gestampft. */
  const healed = new Map<number, number>();
  const sent = new Map<number, number>();
  const stomped = new Map<number, number>();
  /** Kolosse, deren nächste Geschosse die doppelte Salve sind (Tick). */
  const charged = new Map<number, number>();
  let frame = 0;
  let shown = true;

  const secs = (s: number): number => s * stage.tps();
  const at = (world: World, p: Vec2, h: number): THREE.Vector3 => new THREE.Vector3(p.x, stage.height(world, p.x, p.y) + h, p.y);
  const flat = (o: THREE.Mesh, world: World, p: Vec2): void => void o.position.set(p.x, low(stage.height(world, p.x, p.y)), p.y);
  const play = (obj: Timed['obj'], start: number, life: number, step: Timed['step']): void => {
    obj.visible = false;
    root.add(obj);
    timed.push({ obj, start, life, step });
  };
  const sprite = (map: THREE.Texture, additive = false): THREE.Sprite => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
    s.renderOrder = 8;
    return s;
  };
  const size = (s: THREE.Sprite, k = 1): void => {
    const img = s.material.map!.image as HTMLCanvasElement;
    s.scale.set(img.width * PX * k, img.height * PX * k, 1);
  };
  const keep = (key: string, now: number, make: () => THREE.Sprite): { obj: THREE.Sprite; seen: number; next: number; since: number } => {
    let k = kept.get(key);
    if (!k) {
      kept.set(key, (k = { obj: make(), seen: 0, next: 0, since: now }));
      root.add(k.obj);
    }
    k.seen = frame;
    return k;
  };
  const spray = (p: THREE.Vector3, n: number, speed: number, colors: readonly string[], life: number, now: number, g = -4): void => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + 0.6 * Math.random());
      pixels.add(p, new THREE.Vector3(Math.cos(a) * v, v * (0.5 + Math.random()), Math.sin(a) * v * 0.7), g, colors[i % colors.length]!, now, secs(life * (0.6 + 0.4 * Math.random())));
    }
  };
  /** Ring, der sich am Boden bis `radius` ausbreitet. */
  const ring = (map: THREE.Texture, world: World, p: Vec2, radius: number, start: number, life: number, from = 0.1): void => {
    const m = ground(map);
    flat(m, world, p);
    play(m, start, life, (k) => {
      const r = radius * (from + (1 - from) * (1 - (1 - k) * (1 - k)));
      m.scale.set(r * 2, r * 2, 1);
      fade(m, 1 - k * k);
    });
  };
  const muzzles = (e: Entity, v: SquadView): THREE.Vector3[] => {
    const spr = spriteFor(e.defId, !!e.elite);
    return (e.defId === 'colossus' && spr?.cell === 80 ? COLOSSUS_REST : spr?.attack.muzzles ?? []).map((m) => new THREE.Vector3(v.x + m[0] * v.dir * spr!.scale, v.ground + v.fly + m[1] * spr!.scale, v.y + 0.05));
  };
  /** Mitte der Figuren eines Verbands, sonst der Ort aus dem Ereignis. */
  const chest = (world: World, id: number | undefined, p: Vec2): THREE.Vector3 => {
    const v = id !== undefined ? stage.squad(id) : undefined;
    return v ? new THREE.Vector3(v.cx, v.ground + v.fly + v.size * 0.4, v.front + 0.06) : at(world, p, 0.5);
  };

  // ---------------------------------------------------------------- Dauerzeichen

  /** Warmlaufen: Die Mündung glüht von Dunkelrot bis Gelb, heiß steigen Funken auf. */
  const heat = (world: World, e: Entity, v: SquadView, now: number): void => {
    const hot = e.trk?.heatTarget === e.weapon?.targetId && e.trk?.heatSince !== undefined ? Math.min(1, ((now - e.trk.heatSince) / world.tps) * (TRICK.warmup.perSecond / TRICK.warmup.max)) : 0;
    const p = muzzles(e, v)[0];
    if (hot < 0.15 || !p) return;
    const k = keep(`heat${e.id}`, now, () => sprite(tex.heat(0), true));
    const step = hot < 0.5 ? 0 : hot < 0.9 ? 1 : 2;
    setMap(k.obj, tex.heat(step));
    k.obj.position.copy(p);
    size(k.obj, 0.5 + 0.35 * hot + 0.05 * Math.sin(now * 0.9));
    fade(k.obj, 0.5 + 0.5 * hot);
    if (step < 2 || now < k.next) return;
    k.next = now + secs(0.22);
    pixels.add(p, new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.7 + Math.random() * 0.4, 0), 0.4, HEAT[1 + Math.floor(Math.random() * 2)]!, now, secs(0.6));
  };

  /** Volle Ladung: Mit einem Ziel vor Augen sammelt sich Licht in den Rohren. */
  const charge = (world: World, e: Entity, v: SquadView, now: number): void => {
    if (!e.weapon?.targetId || !loaded(world, e)) return;
    const spots = muzzles(e, v);
    const own = side(world, e.owner);
    for (const i of [0, 1]) {
      const p = spots[i];
      if (!p) continue;
      const k = keep(`load${e.id}-${i}`, now, () => sprite(own.tex.orb(0), true));
      const grow = Math.min(1, (now - k.since) / secs(0.5));
      setMap(k.obj, own.tex.orb(Math.floor(now / secs(0.08)) % 3));
      k.obj.position.copy(p);
      size(k.obj, 0.2 + 0.35 * grow);
      if (now < k.next) continue;
      k.next = now + secs(0.12);
      const a = Math.random() * Math.PI * 2;
      const off = new THREE.Vector3(Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0);
      pixels.add(p.clone().add(off), off.multiplyScalar(-3.2), 0, Math.random() < 0.5 ? own.ice : own.cyan, now, secs(0.3));
    }
  };

  /** Nachsetzen: Staub hinter den Figuren, solange der Schub läuft und er fährt. */
  const rush = (e: Entity, v: SquadView, now: number): void => {
    const dx = e.pos.x - e.prev.x;
    const dy = e.pos.y - e.prev.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.01) return;
    const k = keep(`rush${e.id}`, now, () => sprite(tex.trailDust(0)));
    setMap(k.obj, tex.trailDust(Math.floor(now / secs(0.07)) % 8));
    const left = dx < 0;
    const w = 1.5;
    fade(k.obj, 0.85);
    k.obj.center.set(left ? 0.1 : 0.9, 0.1);
    k.obj.scale.set(left ? -w : w, w * 0.5, 1);
    k.obj.position.set(v.cx - (dx / d) * v.size * 0.1, v.ground, v.front - (dy / d) * 0.3 + 0.03);
    if (now < k.next) return;
    k.next = now + secs(0.25);
    spray(new THREE.Vector3(v.cx - (dx / d) * v.size * 0.3, v.ground + 0.05, v.front), 3, 1, EARTH, 0.45, now);
  };

  /** Letztes Signal: Sender am Boden, seine Lampe blinkt, alle 2,5 s läuft ein Kreis bis an den Rand der Sicht. */
  const beacons = (world: World, now: number): void => {
    for (const f of world.flares) {
      if (f.kind !== 'signal' || !stage.visible(world, f.pos.x, f.pos.y)) continue;
      const k = keep(`signal${f.owner}-${f.pos.x}-${f.pos.y}`, now, () => sprite(tex.beacon(0)));
      const t = (now - k.since) / world.tps;
      k.obj.center.set(0.5, 0.08);
      k.obj.renderOrder = 4;
      k.obj.position.copy(at(world, f.pos, 0)).add(new THREE.Vector3(0, 0, 0.05));
      setMap(k.obj, tex.beacon(t % 0.9 < 0.3 ? 1 : 0));
      size(k.obj);
      fade(k.obj, Math.min(1, t * 5, (f.until - now) / world.tps));
      if (now < k.next) continue;
      k.next = now + secs(2.5);
      ring(side(world, f.owner).tex.sonar(), world, f.pos, f.radius, now, secs(1.6), 0.05);
    }
  };

  // ---------------------------------------------------------------- Ereignisse

  /** Fangschuss: greller Strahl vom Schützen, am Ziel ein Blitzkreuz. */
  const kill = (world: World, owner: PlayerId, from: Vec2, p: Vec2, now: number): void => {
    const own = side(world, owner);
    const a = at(world, from, 0.5);
    const b = at(world, p, 0.5);
    const m = beam(own.tex.lance(), true);
    play(m, now, secs(0.3), (k) => {
      stretchBeam(stage.camera, m, a, b, (k < 0.35 ? 7 : 7 * (1 - k)) * PX);
      fade(m, 1 - k * k);
    });
    const star = sprite(own.tex.star(), true);
    star.position.copy(b).add(new THREE.Vector3(0, 0.1, 0.35));
    play(star, now, secs(0.4), (k) => {
      size(star, k < 0.25 ? 0.8 + k * 2.4 : 1.4 * (1 - 0.5 * k));
      fade(star, 1 - k * k);
    });
    spray(b, 12, 2.4, [own.ice, '#ffffff', own.cyan], 0.5, now);
    stage.sound('hit-zap', world, p.x, p.y, true);
  };

  /** Abpraller: Ein Plasmaball springt im Bogen weiter und zieht Funken nach. */
  const arc = (a: THREE.Vector3, b: THREE.Vector3, now: number): void => {
    const s = sprite(tex.plasma(0));
    let done = 0;
    play(s, now, secs(0.3), (k) => {
      const on = (f: number): THREE.Vector3 => a.clone().lerp(b, f).add(new THREE.Vector3(0, 4 * 0.7 * f * (1 - f), 0.1));
      s.position.copy(on(k));
      setMap(s, tex.plasma(Math.floor(k * 8) % 2));
      size(s, 0.85);
      for (; done <= k; done += 0.05) {
        const j = new THREE.Vector3((Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.1, 0);
        for (let i = 0; i < 2; i++) pixels.add(on(done).add(j), new THREE.Vector3(0, -0.15, 0), 0, PLASMA[1 + ((Math.round(done * 20) + i) % 3)]!, now + k * secs(0.3), secs(0.3));
      }
    });
    later.push({ at: now + secs(0.3), run: () => spray(b, 9, 1.7, PLASMA, 0.4, now + secs(0.3)) });
  };

  /** Zweiter Schlag: Der Einschlag glimmt weiter, flackert schneller und schlägt dann klein noch einmal ein. */
  const echo = (world: World, p: Vec2, until: number, now: number): void => {
    const m = ground(tex.ember());
    flat(m, world, p);
    const wait = Math.max(1, until - now);
    let next = now;
    play(m, now, wait, (k) => {
      const r = 0.55 + 0.35 * k;
      m.scale.set(r * 2, r * 2, 1);
      fade(m, Math.min(1, k * 6) * (0.65 + 0.35 * Math.sin(k * k * 34)));
      const t = now + k * wait;
      if (t < next) return;
      next = t + secs(0.16);
      pixels.add(at(world, { x: p.x + (Math.random() - 0.5) * 0.7, y: p.y + (Math.random() - 0.5) * 0.5 }, 0.05), new THREE.Vector3(0, 0.7, 0), 0.3, HEAT[1 + Math.floor(Math.random() * 2)]!, t, secs(0.5));
    });
    later.push({ at: until, run: () => {
      stage.pfx({ name: 'boom', lift: 0, scale: 0.5 }, world, p.x, p.y + 0.1, until);
      ring(tex.ring(HEAT[1]!), world, p, TRICK.secondStrike.radius, until, secs(0.35), 0.3);
      spray(at(world, p, 0.1), 16, 2.8, [HEAT[2]!, HEAT[1]!, ...EARTH], 0.6, until);
      stage.sound('hit-boom', world, p.x, p.y);
    } });
  };

  /** Leuchtmunition: Eine Kugel sinkt pendelnd herab, unter ihr liegt ein Lichtkreis. */
  const light = (world: World, p: Vec2, now: number): void => {
    const life = secs(TRICK.flare.seconds);
    const ball = sprite(tex.flare(0), true);
    const pool = ground(tex.pool());
    (pool.material as THREE.MeshBasicMaterial).blending = THREE.AdditiveBlending;
    flat(pool, world, p);
    pool.scale.set(TRICK.flare.radius * 2, TRICK.flare.radius * 2, 1);
    let next = now;
    play(ball, now, life, (k) => {
      const t = now + k * life;
      if (!(ball.visible = stage.visible(world, p.x, p.y))) return;
      const q = at(world, p, 3.4 - 2.6 * k).add(new THREE.Vector3(Math.sin(k * 9) * 0.22, 0, 0.1));
      ball.position.copy(q);
      setMap(ball, tex.flare(Math.floor(t / secs(0.09)) % 3));
      size(ball, k < 0.04 ? 1.8 : 1);
      fade(ball, Math.min(1, (1 - k) * 6));
      if (t < next) return;
      next = t + secs(0.12);
      pixels.add(q.clone().add(new THREE.Vector3(0, 0.3, 0)), new THREE.Vector3(0.1, 0.35, 0), 0, ['#e8e4da', '#b8b4b0'][Math.floor(Math.random() * 2)]!, t, secs(0.9));
    });
    play(pool, now, life, (k) => {
      pool.visible = ball.visible;
      fade(pool, Math.min(1, k * 8, (1 - k) * 5) * (0.15 + 0.02 * Math.sin(k * 90)));
    });
  };

  /** Stampfer: Staubring bis an den Rand der Wirkung, Brocken fliegen hoch. */
  const stomp = (world: World, id: number, p: Vec2, now: number): void => {
    stomped.set(id, now);
    const v = stage.squad(id);
    const c = v ? { x: v.cx, y: v.y } : p;
    ring(tex.quake(), world, c, TRICK.stomp.radius + 0.2, now, secs(0.55), 0.25);
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      const r = 0.6 + Math.random() * 0.6;
      pixels.add(at(world, { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r * 0.8 }, 0.05), new THREE.Vector3(Math.cos(a) * 1.6, 2 + Math.random() * 1.6, Math.sin(a) * 1.1), -8, EARTH[i % 4]!, now, secs(0.6));
    }
    stage.sound('hit-thud', world, p.x, p.y, true);
  };

  const calm = (world: World, e: Entity): boolean => e.defId === 'sniper' && hasTrick(world, e.owner, 'calmHand') && stillSeconds(world, e) >= TRICK.calmHand.still && calmSince(world, e) <= world.tick;
  /** Die Reichweite steigt im Sekundentakt (refreshTech). */
  const calmSince = (world: World, e: Entity): number => Math.ceil((e.trk!.still + TRICK.calmHand.still * world.tps) / world.tps) * world.tps;
  const visitor = (world: World, e: Entity): boolean => stage.away(world, e.owner);
  const marked = (world: World, e: Entity): boolean => !!e.mark && world.tick < e.mark.until;
  const recent = (map: Map<number, number>, e: Entity, world: World, s: number): boolean => {
    const t = map.get(e.id);
    return t !== undefined && world.tick >= t && world.tick - t < s * world.tps;
  };

  return {
    looks: [
      // Zielfunk (und Elite mit Zielmarkierung): Fadenkreuz dreht sich um das Ziel, über ihm wippt ein Pfeil
      { id: 'tc-mark', active: marked, frames: paintMark, fps: 10, where: 'ground', width: (v) => v.size * 1.5 + v.spread, inS: 0.2, outS: 0.3 },
      { id: 'tc-mark-head', active: marked, frames: paintArrow, fps: 10, where: 'body', width: () => 0.66, lift: HEAD, inS: 0.15, outS: 0.2 },
      // Ruhige Hand: Winkel rasten um den Schützen ein und bleiben, über ihm steht ein Visier; ein Lichtpunkt sinkt hinein
      { id: 'tc-calm', active: calm, away: visitor, frames: paintBrackets, fps: 14, from: calmSince, where: 'ground', width: (v) => v.size * 1.5 + v.spread, inS: 0.1, outS: 0.25 },
      { id: 'tc-calm-head', active: calm, away: visitor, frames: paintScope, fps: 14, from: calmSince, where: 'body', width: () => 0.66, lift: HEAD, inS: 0.1, outS: 0.2 },
      { id: 'tc-calm-light', active: (w, e) => calm(w, e) && w.tick - calmSince(w, e) < 0.8 * w.tps, away: visitor, frames: paintSettle, fps: 15, from: (w, e) => (e.trk ? calmSince(w, e) : 0), where: 'body', width: (v) => v.size * 0.7, additive: true, inS: 0.02, outS: 0.1 },
      { id: 'tc-haze', active: (w, e) => e.haze !== undefined && w.tick < e.haze, frames: paintHaze, fps: 9, where: 'body', width: (v) => Math.max(1.9, v.size * 1.35) + v.spread, foot: 0.1, alpha: 0.95, inS: 0.3, outS: 0.6, body: { tint: '#b3adbd' } },
      { id: 'tc-healed', active: (w, e) => recent(healed, e, w, 0.8), frames: paintHealed, fps: 14, from: (_, e) => healed.get(e.id), where: 'body', width: (v) => v.size * 0.8 + v.spread * 0.5, foot: -0.1, inS: 0.02, outS: 0.1, body: { tint: '#c9ffe9' } },
      { id: 'tc-stomp', active: (w, e) => recent(stomped, e, w, 0.15), frames: () => [], fps: 1, where: 'body', width: () => 1, inS: 0.04, outS: 0.3, body: { flat: 0.35 } },
    ],

    shot(world, ev, shot) {
      const t = charged.get(ev.shooter!);
      if (t === undefined || ev.tick !== t) return;
      shot.obj.scale.multiplyScalar(2.2);
      const a = shot.from.clone();
      const b = shot.to.clone();
      const own = side(world, ev.owner);
      const m = beam(own.tex.trail(), true);
      play(m, shot.spawn, shot.land - shot.spawn + 3, (k) => {
        stretchBeam(stage.camera, m, a, a.clone().lerp(b, Math.min(1, k * 1.5)), 12 * PX);
        fade(m, k < 0.6 ? 0.9 : (1 - k) * 2.2);
      });
      later.push({ at: shot.land, run: () => {
        stage.pfx({ name: 'pboom_cyan', lift: 0, scale: 0.95, away: own.away }, world, ev.to.x, ev.to.y + 0.1, shot.land);
        ring(tex.ring(own.cyan), world, ev.to, 1.1, shot.land, secs(0.35), 0.2);
        spray(b, 22, 3.2, ['#ffffff', own.ice, own.cyan], 0.6, shot.land);
        stage.sound('hit-pboom', world, ev.to.x, ev.to.y, true);
      } });
    },

    event(ev, world, now) {
      if (!shown || ev.type !== 'tcTrick') return;
      if (ev.what === 'charged') charged.set(ev.entity!, ev.tick);
      // Die Leuchtkugel prüft selbst: Ihr Licht deckt die Stelle erst einen Moment nach dem Einschlag auf
      if (ev.what === 'flare') return light(world, ev.pos, now);
      if (!stage.visible(world, ev.pos.x, ev.pos.y)) return;
      if (ev.what === 'kill') {
        // Nur wer wirklich gefallen ist (ein Schild kann den Fangschuss abfangen), je Verband einmal
        if (world.get(ev.entity!)?.alive || world.events.some((o) => o.type === 'tcTrick' && o.what === 'kill' && o.entity === ev.entity && o.seq < ev.seq)) return;
        kill(world, ev.owner, ev.to!, ev.pos, now);
      } else if (ev.what === 'arc') {
        if (stage.visible(world, ev.to!.x, ev.to!.y)) arc(chest(world, ev.ids![0], ev.pos), chest(world, ev.ids![1], ev.to!), now);
      } else if (ev.what === 'echo') echo(world, ev.pos, ev.until!, now);
      else if (ev.what === 'stomp') stomp(world, ev.entity!, ev.pos, now);
      else if (ev.what === 'wave') {
        sent.set(ev.entity!, now);
        const life = secs(0.8);
        ring(tex.wave(), world, ev.pos, TRICK.healWave.radius, now, life);
        for (const id of ev.ids!) {
          const o = world.get(id);
          // wenn der Ring ankommt
          if (o) healed.set(id, now + life * (1 - Math.sqrt(1 - Math.min(1, Math.hypot(o.pos.x - ev.pos.x, o.pos.y - ev.pos.y) / TRICK.healWave.radius))));
        }
        stage.sound('tc-heal', world, ev.pos.x, ev.pos.y);
      }
    },

    update(world, now, show) {
      frame++;
      shown = show;
      root.visible = show;
      const due = later.filter((l) => now >= l.at);
      later = later.filter((l) => now < l.at);
      if (show) for (const l of due) l.run();
      timed = timed.filter((t) => {
        if (now < t.start) return true;
        const k = (now - t.start) / t.life;
        if (k >= 1) {
          drop(t.obj);
          return false;
        }
        t.obj.visible = true;
        t.step(k);
        return true;
      });
      if (show) {
        for (const e of world.entities) {
          if (!e.alive || (e.defId !== 'gunner' && e.defId !== 'colossus')) continue;
          const v = stage.squad(e.id);
          if (!v) continue;
          if (e.defId === 'colossus') charge(world, e, v, now);
          else {
            if (hasTrick(world, e.owner, 'warmup')) heat(world, e, v, now);
            if (surging(world, e)) rush(e, v, now);
          }
        }
        beacons(world, now);
      }
      for (const [key, k] of kept) if (k.seen !== frame) {
        drop(k.obj);
        kept.delete(key);
      }
      for (const map of [healed, sent, stomped, charged]) for (const [id, t] of map) if (now - t > secs(3)) map.delete(id);
      pixels.update(now, stage.tps(), stage.camera);
    },

    /** Der Heiler hebt beim Aussenden sein Gerät (Angriffsbild). */
    pose: (e, now) => (sent.has(e.id) ? (now - sent.get(e.id)!) / stage.tps() : null),

    clear() {
      for (const t of timed) drop(t.obj);
      for (const k of kept.values()) drop(k.obj);
      timed = [];
      later = [];
      for (const map of [kept, healed, sent, stomped, charged]) map.clear();
      pixels.clear();
    },
  };
}

// ------------------------------------------------------------------ Bilder

/** Fadenkreuz: Ring mit vier Lücken, in denen Keile nach innen zeigen; dreht sich in 12 Bildern um 90°. */
const paintMark = (): HTMLCanvasElement[] => pixelFrames(64, 64, 12, (px, i) => {
  const red = PROTOCOL_COLOR.mark;
  const turn = (i / 12) * (Math.PI / 2);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const dx = x - 31.5;
    const dy = y - 31.5;
    const d = Math.hypot(dx, dy);
    const a = (((Math.atan2(dy, dx) - turn) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
    const gap = Math.min(a, Math.PI / 2 - a) * d; // Abstand zur Lückenmitte in Pixeln
    if (gap > 6.5 && d >= 24.5 && d < 31.5) px(x, y, d < 26 || d >= 30 ? '#5c0f1c' : d < 27.2 ? '#ffb3bd' : red);
    else if (gap < (d - 15) * 0.5 && d > 15 && d < 31.5) px(x, y, gap > (d - 15) * 0.5 - 1.5 ? '#5c0f1c' : d < 23 ? '#ffe1e5' : red);
  }
});

/** Pfeil über dem markierten Ziel, wippt zwei Pixel auf und ab. */
const paintArrow = (): HTMLCanvasElement[] => pixelFrames(25, 21, 10, (px, i) => {
  const red = PROTOCOL_COLOR.mark;
  const up = Math.round(1.5 - 1.5 * Math.cos((i / 10) * Math.PI * 2));
  const inside = (x: number, y: number): boolean => Math.abs(x - 12) <= 10 - y * 0.72 && y >= 0 && y < 15 && !(y < 5 && Math.abs(x - 12) <= 5 - y);
  for (let y = -2; y < 17; y++) for (let x = 0; x < 25; x++) {
    if (inside(x, y)) px(x, y + 5 - up, inside(x, y - 2) ? red : '#ffd3d9');
    else if ([[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0]].some(([u, v]) => inside(x + u!, y + v!))) px(x, y + 5 - up, '#3d0912');
  }
});

/** Vier kräftige Winkel, die zusammenrücken und einrasten. */
const paintBrackets = (): HTMLCanvasElement[] => pixelFrames(64, 64, 8, (px, i) => {
  const off = Math.round(6 * (1 - Math.min(1, i / 5)) ** 2);
  const lit = i === 5 || i === 6;
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) for (let k = 0; k < 15; k++) for (let t = 0; t < 5; t++) {
    const c = t === 0 || t === 4 || k === 14 ? '#0d3b4a' : lit || t === 1 ? '#ffffff' : CYAN;
    const u = 25 - t + off;
    if (k < t) continue;
    px(31.5 + sx * u, 31.5 + sy * (25 + off - k), c);
    px(31.5 + sx * (25 + off - k), 31.5 + sy * u, c);
  }
});

/** Visier über dem Kopf: öffnet sich beim Einrasten und steht dann still. */
const paintScope = (): HTMLCanvasElement[] => pixelFrames(27, 27, 8, (px, i) => {
  const r = 11 + Math.round(2 * (1 - Math.min(1, i / 5)));
  const lit = i === 5 || i === 6;
  for (let y = 0; y < 27; y++) for (let x = 0; x < 27; x++) {
    const dx = Math.abs(x - 13);
    const dy = Math.abs(y - 13);
    const d = Math.hypot(dx, dy);
    const ring = Math.abs(d - r + 1.5);
    const bar = Math.min(dx, dy) < 1 && Math.max(dx, dy) > 3 && d < r + 1;
    if (ring < 1.1 || bar || d < 1.2) px(x, y, lit || d < 1.2 ? '#ffffff' : CYAN);
    else if (ring < 2.3 || (Math.min(dx, dy) < 2 && Math.max(dx, dy) > 2 && d < r + 1) || d < 2.4) px(x, y, '#08303d');
    else if (d < r - 1) px(x, y, '#0d4a5c', 0.45);
  }
});

/** Ein Lichtpunkt sinkt von oben ins Visier und blitzt als Stern auf. */
const paintSettle = (): HTMLCanvasElement[] => pixelFrames(32, 48, 12, (px, i) => {
  const y = Math.round(4 + 22 * Math.min(1, i / 6) ** 0.7);
  if (i < 7) {
    for (let k = 0; k < 9; k++) px(16, y - k, k < 3 ? '#ffffff' : CYAN, 1 - k / 9);
    for (const d of [-1, 1]) for (let k = 0; k < 3; k++) px(16 + d, y - k, ICE, 0.8);
  } else {
    const r = [5, 9, 11, 8, 4][i - 7]!;
    for (let k = -r; k <= r; k++) {
      const a = 1 - Math.abs(k) / (r + 1);
      px(16 + k, y, Math.abs(k) < 3 ? '#ffffff' : CYAN, a);
      px(16, y + k, Math.abs(k) < 3 ? '#ffffff' : CYAN, a);
      if (Math.abs(k) < r / 2) for (const s of [1, -1]) px(16 + k, y + s * k, ICE, a);
    }
  }
});

/** Rauch aus runden Ballen, die zu einer Schwade verschmelzen; Licht von oben links. */
function smoke(px: Parameters<Parameters<typeof pixelFrames>[3]>[0], w: number, h: number, balls: { x: number; y: number; r: number; a: number }[], shades: readonly string[]): void {
  const density = (x: number, y: number): number => balls.reduce((s, b) => s + b.a * Math.max(0, 1 - ((x - b.x) ** 2 + ((y - b.y) * 1.15) ** 2) / (b.r * b.r || 1)), 0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = density(x, y) + ((x + y) % 2 === 0 ? 0.05 : -0.05);
    if (d < 0.22) continue;
    const light = d - density(x - 2, y - 3);
    px(x, y, shades[light > 0.3 ? 0 : light > 0.02 ? 1 : light > -0.3 ? 2 : 3]!, d < 0.4 ? 0.45 : d < 0.7 ? 0.7 : 0.84);
  }
}

/** Qualm: Ballen ziehen versetzt nach oben; die Schleife hat keinen Sprung. */
const paintHaze = (): HTMLCanvasElement[] => pixelFrames(60, 60, 16, (px, i) => smoke(px, 60, 60, Array.from({ length: 13 }, (_, n) => {
  const k = (i / 16 + n * 0.382) % 1;
  return { x: 30 + Math.sin(n * 4.1) * 20 * (1 - k * 0.35) + Math.sin(k * 5 + n) * 3, y: 52 - k * 38, r: (6 + 7 * Math.sqrt(k)) * Math.min(1, k * 6), a: Math.min(1, (1 - k) * 2.2) };
}), ['#d6d0de', '#aba4b4', '#857e8d', '#625b6c']));

/** Geheilt: drei Kreuze steigen auf. */
const paintHealed = (): HTMLCanvasElement[] => pixelFrames(40, 48, 11, (px, i) => {
  for (const [n, x, size] of [[0, 9, 2], [1, 21, 3], [2, 32, 2]] as const) {
    const t = (i - n * 1.5) / 8;
    if (t < 0 || t > 1) continue;
    const y = 38 - t * 30;
    for (let k = -size - 1; k <= size + 1; k++) for (let w = -1; w <= 1; w++) {
      const rim = Math.abs(k) > size || w !== 0;
      const a = 1 - t * t;
      if (!(Math.abs(k) > size && w !== 0)) {
        px(x + k, y + w, rim ? '#1f9c74' : '#ffffff', a);
        px(x + w, y + k, rim ? '#1f9c74' : '#ffffff', a);
      }
    }
    for (let k = -size; k <= size; k++) {
      px(x + k, y, Math.abs(k) < 2 ? '#ffffff' : MINT, 1 - t * t);
      px(x, y + k, Math.abs(k) < 2 ? '#ffffff' : MINT, 1 - t * t);
    }
  }
});

/** Gemalte Texturen, jede erst beim ersten Gebrauch. */
function textures(away: boolean) {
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
  /** Runde Fläche: Farbe je Abstand (0 … 1) und Winkel (0 … 1); `q` = ein Pixel. */
  const disc = (id: string, n: number, frames: number, color: (d: number, a: number, q: number, i: number) => [string, number] | null): THREE.Texture[] => make(id, n, n, frames, (px, i) => {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = x - (n - 1) / 2;
      const dy = y - (n - 1) / 2;
      const c = color(Math.hypot(dx, dy) / (n / 2), (Math.atan2(dy, dx) / Math.PI + 1) / 2, 2 / n, i);
      if (c) px(x, y, c[0], c[1]);
    }
  });
  return {
    ring: (c: string) => disc(`ring${c}`, 128, 1, (d, _a, q) => (d > 1 || d < 1 - 5 * q ? null : [d > 1 - 2 * q ? '#ffffff' : c, d < 1 - 4 * q ? 0.4 : 1]))[0]!,
    /** Letztes Signal: schmaler Kreis mit blassem Nachlauf. */
    sonar: () => disc('sonar', 192, 1, (d, _a, q) => (d > 1 || d < 0.8 ? null : d > 1 - 2 * q ? [ICE, 0.8] : d > 1 - 3.5 * q ? [CYAN, 0.6] : [CYAN, (d - 0.8) * 0.8]))[0]!,
    /** Heilwelle: heller Saum, dahinter ein Schleier. */
    wave: () => disc('wave', 192, 1, (d, _a, q) => {
      if (d > 1) return null;
      if (d > 1 - 2 * q) return ['#eafff6', 1];
      if (d > 1 - 5 * q) return [MINT, 0.95];
      if (d > 0.9) return ['#2fd39c', 0.45];
      return d > 0.62 ? ['#2fd39c', ((d - 0.62) / 0.28) * 0.25] : null;
    })[0]!,
    /** Staubring des Stampfers: ausgefranst, in Erdfarben. */
    quake: () => disc('quake', 120, 1, (d, a) => {
      const e = d + 0.05 * Math.sin(a * 75) + 0.03 * Math.sin(a * 190);
      if (e > 0.98 || e < 0.6) return null;
      return e > 0.92 ? ['#efe0bd', 1] : e > 0.84 ? ['#c9ad82', 1] : e > 0.74 ? ['#96795a', 0.85] : ['#5f4a36', 0.5];
    })[0]!,
    /** Glut am Einschlag: helle Risse in dunkler Asche. */
    ember: () => disc('ember', 48, 1, (d, a) => {
      const e = d + 0.09 * Math.sin(a * 44) + 0.05 * Math.sin(a * 101);
      if (e > 0.95) return null;
      const crack = Math.abs(Math.sin(a * 22 + d * 5)) < 0.28 + 0.3 * (1 - d);
      return e < 0.26 ? ['#fff1b8', 1] : e < 0.44 ? [HEAT[2]!, 1] : crack ? [e < 0.7 ? HEAT[1]! : HEAT[0]!, 1] : ['#2c1a16', 0.75];
    })[0]!,
    /** Lichtkreis der Leuchtkugel. */
    pool: () => disc('pool', 96, 1, (d) => (d > 1 ? null : ['#ffe9b0', d < 0.35 ? 1 : d < 0.6 ? 0.75 : d < 0.82 ? 0.5 : 0.28]))[0]!,
    flare: (i: number) => disc('flare', 26, 3, (d, a, _q, f) => {
      if (d < 0.3) return ['#ffffff', 1];
      if (d < 0.44) return ['#fff3c4', 1];
      const ray = Math.abs(Math.sin((a * 4 + f * 0.12) * Math.PI)) < 0.16;
      return ray && d < 1 ? ['#ffe08a', 1 - d * 0.7] : d < 0.75 ? ['#ffb84a', 0.3] : null;
    })[i]!,
    /** Ladung im Rohr. */
    orb: (i: number) => disc('orb', 18, 3, (d, a, _q, f) => {
      const e = d + 0.12 * Math.sin(a * Math.PI * 6 + f * 2);
      return e > 1 ? null : e < 0.35 ? ['#ffffff', 1] : e < 0.6 ? [ICE, 0.95] : [CYAN, 0.55];
    })[i]!,
    plasma: (i: number) => disc('plasma', 14, 2, (d, a, _q, f) => {
      const e = d + 0.14 * Math.sin(a * Math.PI * 6 + f * 3);
      return e > 1 ? null : [PLASMA[e < 0.3 ? 0 : e < 0.52 ? 1 : e < 0.76 ? 2 : 3]!, 1];
    })[i]!,
    /** Mündungsglut: 0 = dunkelrot, 1 = orange, 2 = gelb. */
    heat: (i: number) => disc('heat', 16, 3, (d, _a, _q, f) => (d > 1 ? null : d < 0.35 ? [f === 2 ? '#fff6d0' : f === 1 ? HEAT[2]! : HEAT[1]!, 1] : d < 0.65 ? [HEAT[Math.min(2, f)]!, 0.75] : [HEAT[Math.max(0, f - 1)]!, 0.35]))[i]!,
    /** Blitzkreuz des Fangschusses. */
    star: () => make('star', 49, 49, 1, (px) => {
      for (let y = 0; y < 49; y++) for (let x = 0; x < 49; x++) {
        const dx = Math.abs(x - 24);
        const dy = Math.abs(y - 24);
        const r = Math.hypot(dx, dy);
        const core = Math.min((dx + 0.6) * (dy + 0.6), 1.8 * (Math.abs(dx - dy) + 0.6) * (r + 1) * 0.35) + r * 0.25;
        if (r < 24 && core < 9) px(x, y, core < 5 ? '#ffffff' : core < 7 ? ICE : CYAN, core < 7 ? 1 : 0.6);
      }
    })[0]!,
    /** Strahl des Fangschusses und Spur der doppelten Salve. */
    lance: () => make('lance', 16, 11, 1, (px) => {
      for (let x = 0; x < 16; x++) for (let y = 0; y < 11; y++) {
        const d = Math.abs(y - 5);
        px(x, y, d < 2 ? '#ffffff' : d < 4 ? ICE : CYAN, d < 4 ? 1 : 0.4);
      }
    }, true)[0]!,
    trail: () => make('trail', 24, 11, 1, (px) => {
      for (let x = 0; x < 24; x++) for (let y = 0; y < 11; y++) {
        const d = Math.abs(y - 5);
        if (d < 2 || (d < 5 && (x * 7 + y * 5) % 11 < 5)) px(x, y, d < 1 ? '#ffffff' : d < 3 ? ICE : CYAN, d < 2 ? 0.95 : 0.55);
      }
    }, true)[0]!,
    /** Nachsetzen: Staubfahne, die nach hinten (links) größer und dünner wird. */
    trailDust: (i: number) => make('trailDust', 48, 24, 8, (px, f) => smoke(px, 48, 24, Array.from({ length: 8 }, (_, n) => {
      const k = (f / 8 + n * 0.382) % 1;
      return { x: 44 - k * 36, y: 19 - k * 8 - Math.sin(n * 4.1) * 3, r: 3 + 6 * Math.sqrt(k), a: Math.min(1, (1 - k) * 1.6) };
    }), ['#e6d8b8', '#c4b08a', '#96825f', '#6e5c44']))[i]!,
    /** Sender des gefallenen Scouts: schiefer Mast im Blech, 1 = Lampe an. */
    beacon: (i: number) => make('beacon', 26, 34, 2, (px, f) => {
      const box = (x0: number, y0: number, w: number, h: number, c: string): void => {
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x0 + x, y0 + y, c);
      };
      box(4, 27, 18, 5, '#1b2530');
      box(5, 26, 16, 5, '#4a5d6d');
      box(5, 26, 16, 1, '#9db4c4');
      box(8, 23, 10, 3, '#33424f');
      box(8, 23, 10, 1, '#7f97a8');
      box(7, 28, 3, 2, CYAN);
      for (let y = 8; y < 23; y++) {
        px(12 + Math.round((22 - y) / 9), y, '#c3d3dd');
        px(13 + Math.round((22 - y) / 9), y, '#5a6c7a');
      }
      for (let k = -3; k <= 3; k++) px(14 + k, 12, k < 0 ? '#c3d3dd' : '#5a6c7a');
      const on = f === 1;
      box(12, 4, 5, 4, '#1b2530');
      box(13, 5, 3, 2, on ? '#ffffff' : '#a8323e');
      if (on) for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) {
        const d = Math.hypot(x, y);
        if (d <= 6 && d > 2) px(14 + x, 6 + y, d < 4 ? '#ff6b78' : '#ff5a6e', d < 4 ? 0.8 : 0.35);
      }
    })[i]!,
  };
}
