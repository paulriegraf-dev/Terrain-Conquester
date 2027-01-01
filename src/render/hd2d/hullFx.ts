import { hullOf } from '../../sim/systems/hull';
import type { HullKind } from '../../sim/systems/hull';
import type { Entity } from '../../sim/entity';
import type { World } from '../../sim/world';
import { AWAY_GREEN, AWAY_VIOLET } from './anim';
import type { Away } from './anim';
import { pixelFrames } from './ksFx';
import type { KsEffects, KsStage, StateLook } from './ksFx';

/**
 * Schutzhülle der Kniffe: Kuppel aus blauen Energiewaben (Notschild) oder Platten (Bollwerk), rissige Schale aus
 * getrocknetem Schlamm (Schlammkruste). Beim Aufspannen hebt sie sich, beim Zerspringen fliegen ihre Stücke davon.
 */
const W = 64;
const H = 52;
const SKIN: Record<HullKind, { rim: string; lit: string; fill: string; line: string; fillA: number }> = {
  rescue: { rim: '#eafcff', lit: '#9fe8ff', fill: '#3aa7e0', line: '#8fe0ff', fillA: 0.22 },
  bulwark: { rim: '#fff0c8', lit: '#ffc46b', fill: '#a8672a', line: '#ffb04a', fillA: 0.34 },
  crust: { rim: '#e3c08c', lit: '#c09460', fill: '#96693e', line: '#3d2714', fillA: 0.62 },
};

const inside = (x: number, y: number): number => Math.hypot((x - 31.5) / 31, (y - 51) / 50);

/** Ist (x, y) eine Kante des Musters (Waben, Platten)? */
function seam(kind: HullKind, x: number, y: number): boolean {
  if (kind === 'bulwark') {
    const row = Math.floor(y / 11);
    return y % 11 === 0 || (x + row * 9) % 18 === 0;
  }
  if (kind === 'rescue') {
    const row = Math.floor(y / 7);
    const u = (x + (row % 2) * 6) % 12;
    const v = y % 7;
    return v === 0 ? u >= 3 && u <= 9 : (v < 4 ? Math.abs(u - (3 - v)) < 0.6 || Math.abs(u - (9 + v)) < 0.6 : Math.abs(u - (v - 4)) < 0.6 || Math.abs(u - (16 - v)) < 0.6);
  }
  return false;
}

/** Schlammkruste: niedrige Schale aus getrocknetem Schlamm mit tiefen Rissen, in der Mitte dünn, damit man die Figuren noch sieht. */
const CLODS = [[9, 34], [21, 39], [33, 37], [45, 39], [56, 34], [6, 22], [17, 26], [30, 24], [43, 26], [57, 22], [13, 13], [25, 12], [38, 13], [50, 12], [32, 3]] as const;
const crustFrames = (): HTMLCanvasElement[] => pixelFrames(W, 44, 1, (px) => {
  const c = SKIN.crust;
  for (let y = 0; y < 44; y++) for (let x = 0; x < W; x++) {
    const u = (x - 31.5) / 31;
    const d = (y > 30 ? Math.hypot(u, (y - 30) / 13) : Math.hypot(u, (y - 30) / 29)) + 0.02 * Math.sin(x * 0.9 + 1) + 0.02 * Math.sin(y * 1.1); // krumpelige Kante
    if (d > 1) continue;
    const near = CLODS.map(([a, b]) => Math.hypot(x - a, y - b)).sort((m, n) => m - n);
    const gap = near[1]! - near[0]!;
    const lit = CLODS.some(([a, b]) => Math.hypot(x - a, y - b) === near[0] && y < b - 1);
    const thick = 0.22 + Math.max(0, d - 0.5) * 1.5;
    px(x, y, d > 0.95 || gap < 1.6 ? c.line : d > 0.88 || (gap < 3 && lit) ? c.rim : lit ? c.lit : c.fill, d > 0.88 ? 1 : gap < 1.6 ? Math.min(1, thick + 0.4) : Math.min(1, thick));
  }
});

const frames = (kind: HullKind): HTMLCanvasElement[] => kind === 'crust' ? crustFrames() : pixelFrames(W, H, 8, (px, i) => {
  const c = SKIN[kind];
  const sweep = (i / 8) * 96 - 16; // ein Lichtstreif läuft über die Hülle
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = inside(x, y);
    if (d > 1) continue;
    const shine = Math.abs(x + y * 0.5 - sweep - 10) < 4;
    if (d > 0.945) px(x, y, c.rim, 0.95);
    else if (d > 0.89) px(x, y, c.lit, 0.75);
    else if (seam(kind, x, y)) px(x, y, c.line, shine ? 0.95 : 0.5);
    else px(x, y, shine ? c.rim : c.fill, shine ? 0.45 : c.fillA);
  }
});

/** Scherben: die Hülle zerfällt in Stücke, die nach außen fallen. */
const shards = (kind: HullKind): HTMLCanvasElement[] => pixelFrames(96, 72, 7, (px, i) => {
  const c = SKIN[kind];
  const t = (i + 0.5) / 7;
  for (let k = 0; k < 22; k++) {
    const a = Math.PI * (0.04 + 0.92 * (k / 21));
    const r = 0.95 - (k % 3) * 0.22;
    const x = 48 - Math.cos(a) * (31 * r + t * 20);
    const y = 70 - Math.sin(a) * (50 * r + t * 6) + t * t * 26;
    const s = Math.max(1, (4 - (k % 3)) * (1 - t * 0.6));
    for (let v = 0; v < s; v++) for (let u = 0; u < s - v * 0.5; u++) if (y + v < 71) px(x + u, y + v, v === 0 ? c.rim : u === 0 ? c.lit : c.fill, 1 - t * t * 0.9);
  }
});

/** Auswärtsfarbe je Hülle: Rettungsschild = Technoclan, Panzerplatten = Myriaden, Schlammkruste = Terra-Former. */
const AWAY: Record<HullKind, Away> = { rescue: true, bulwark: AWAY_GREEN, crust: AWAY_VIOLET };

export function hullEffects(stage: KsStage): KsEffects {
  const away = (kind: HullKind) => (world: World, e: Entity): Away => stage.away(world, e.owner) && AWAY[kind];
  const look = (kind: HullKind): StateLook => ({
    id: `hull-${kind}`,
    away: away(kind),
    active: (world, e) => hullOf(world, e)?.kind === kind,
    frames: () => frames(kind),
    fps: kind === 'crust' ? 1 : 8,
    where: 'body',
    width: (v) => (v.size * 1.15 + v.spread) * (kind === 'crust' ? 0.9 : 1),
    foot: kind === 'crust' ? 0.14 : 0.04,
    inS: 0.25,
    outS: 0.12,
    ...(kind === 'crust' ? { body: { tint: '#e2c9a4' } } : {}),
  });
  const kinds: HullKind[] = ['rescue', 'bulwark', 'crust'];
  // Das Zerspringen hängt noch kurz am Verband (auch wenn die Hülle schon weg ist).
  const broke = new Map<number, { kind: HullKind; at: number }>();
  const burst = (kind: HullKind): StateLook => ({
    id: `hull-${kind}-break`,
    away: away(kind),
    active: (world, e) => {
      const b = broke.get(e.id);
      return b?.kind === kind && world.tick - b.at < 0.45 * world.tps;
    },
    frames: () => shards(kind),
    fps: 7 / 0.45,
    from: (_, e) => broke.get(e.id)?.at,
    where: 'body',
    width: (v) => (v.size * 1.15 + v.spread) * (kind === 'crust' ? 1 : 1.5),
    foot: 0.04,
    inS: 0.01,
    outS: 0.05,
  });
  return {
    looks: [...kinds.map(look), ...kinds.map(burst)],
    event(ev, world) {
      if (ev.type !== 'hull' || !stage.visible(world, ev.pos.x, ev.pos.y)) return;
      if (ev.broke) broke.set(ev.entity, { kind: ev.kind, at: world.tick });
      stage.sound(ev.kind === 'rescue' ? 'hit-zap' : 'hit-thud', world, ev.pos.x, ev.pos.y, ev.broke);
    },
    update(world) {
      for (const [id, b] of broke) if (world.tick - b.at > world.tps) broke.delete(id);
    },
    clear: () => broke.clear(),
  };
}
