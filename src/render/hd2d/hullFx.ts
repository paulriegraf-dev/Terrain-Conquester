import { hullOf } from '../../sim/systems/hull';
import type { HullKind } from '../../sim/systems/hull';
import { pixelFrames } from './ksFx';
import type { KsEffects, KsStage, StateLook } from './ksFx';

/**
 * Schutzhülle der Kniffe: Kuppel aus blauen Energiewaben (Notschild) oder Platten (Bollwerk), Schollen aus getrocknetem Schlamm
 * (Schlammkruste). Beim Aufspannen hebt sie sich, beim Zerspringen fliegen ihre Stücke davon.
 */
const W = 64;
const H = 52;
const SKIN: Record<HullKind, { rim: string; lit: string; fill: string; line: string; fillA: number }> = {
  rescue: { rim: '#eafcff', lit: '#9fe8ff', fill: '#3aa7e0', line: '#8fe0ff', fillA: 0.22 },
  bulwark: { rim: '#fff0c8', lit: '#ffc46b', fill: '#a8672a', line: '#ffb04a', fillA: 0.34 },
  crust: { rim: '#d9b487', lit: '#b98d5c', fill: '#7a5531', line: '#3d2714', fillA: 0.62 },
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

/** Schlammkruste: getrocknete Schollen stehen rund um die Figuren, in der Mitte niedriger, damit man sie noch sieht. */
const crustFrames = (): HTMLCanvasElement[] => pixelFrames(W, 30, 1, (px) => {
  const c = SKIN.crust;
  const slabs = [[1, 11, 20, -2], [9, 12, 26, -1], [19, 11, 17, 0], [28, 10, 12, 0], [36, 11, 16, 0], [45, 12, 25, 1], [54, 10, 19, 2]];
  for (const [x0, w, h, lean] of slabs as [number, number, number, number][]) for (let y = 0; y < h; y++) {
    const narrow = Math.floor((y / h) ** 2 * w * 0.35);
    const shift = Math.round((lean * y) / 7);
    for (let u = narrow; u < w - narrow; u++) {
      const edge = u === narrow || u === w - narrow - 1;
      const crack = (u * 3 + y * 2 + x0) % 13 === 0 || (y % 9 === 4 && u > w / 2);
      px(x0 + u + shift, 29 - y, y >= h - 2 ? c.rim : edge ? c.line : crack ? c.line : (u + y) % 5 === 0 ? c.lit : u < w / 2 ? '#9a7148' : c.fill);
    }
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

export function hullEffects(stage: KsStage): KsEffects {
  const look = (kind: HullKind): StateLook => ({
    id: `hull-${kind}`,
    active: (world, e) => hullOf(world, e)?.kind === kind,
    frames: () => frames(kind),
    fps: kind === 'crust' ? 1 : 8,
    where: 'body',
    width: (v) => (v.size * 1.15 + v.spread) * (kind === 'crust' ? 0.72 : 1),
    foot: kind === 'crust' ? 0.12 : 0.04,
    inS: 0.25,
    outS: 0.12,
    ...(kind === 'crust' ? { body: { tint: '#e2c9a4' } } : {}),
  });
  const kinds: HullKind[] = ['rescue', 'bulwark', 'crust'];
  // Das Zerspringen hängt noch kurz am Verband (auch wenn die Hülle schon weg ist).
  const broke = new Map<number, { kind: HullKind; at: number }>();
  const burst = (kind: HullKind): StateLook => ({
    id: `hull-${kind}-break`,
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
