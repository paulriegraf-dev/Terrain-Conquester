import * as THREE from 'three';
import { isStunned } from '../../sim/systems/emergency';
import { pixelFrames, pixelTexture } from './ksFx';
import type { KsEffects, KsStage } from './ksFx';

/**
 * Notfallverlegung (02.01.2027): Druckwelle über dem aufgegebenen Bauabschnitt, betäubte Gegner mit kreisenden Funken.
 * Das Abheben und Landen der Fabriken selbst zeichnet der Renderer (relocate in renderer3d.ts). Nur Darstellung.
 */
const LIFE = 1.1; // s
const REACH = 7; // Kacheln

/** Flacher Ring aus Pixeln, außen hell, innen auslaufend. */
const ring = (): HTMLCanvasElement => pixelFrames(96, 96, 1, (px) => {
  for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) {
    const d = Math.hypot(x - 47.5, y - 47.5) / 47.5;
    if (d > 1 || d < 0.72) continue;
    if (d < 0.86 && (x + y) % 2) continue; // gerastert statt weich
    px(x, y, d > 0.94 ? '#f4fbff' : '#a9d8ee', d > 0.94 ? 0.9 : ((d - 0.72) / 0.28) * 0.6);
  }
})[0]!;

/** Drei Funken, die über den Köpfen kreisen. */
const daze = (): HTMLCanvasElement[] => pixelFrames(32, 14, 12, (px, i) => {
  for (let k = 0; k < 3; k++) {
    const a = ((i / 12 + k / 3) * Math.PI * 2);
    const x = Math.round(15.5 + Math.cos(a) * 12);
    const y = Math.round(6.5 + Math.sin(a) * 4);
    const near = Math.sin(a) > -0.2;
    px(x, y, '#fff6c8', near ? 1 : 0.5);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) px(x + dx, y + dy, '#ffd23f', near ? 0.95 : 0.4);
  }
});

export function emergencyEffects(stage: KsStage): KsEffects {
  const waves: { mesh: THREE.Mesh; start: number }[] = [];
  let tex: THREE.Texture | null = null;
  let stars: HTMLCanvasElement[] | null = null;
  const drop = (w: { mesh: THREE.Mesh }): void => {
    stage.scene.remove(w.mesh);
    (w.mesh.material as THREE.Material).dispose();
    w.mesh.geometry.dispose();
  };
  return {
    looks: [{
      id: 'stunned', active: (world, e) => isStunned(world, e), frames: () => (stars ??= daze()), fps: 12, where: 'body',
      width: (v) => Math.max(0.7, v.size * 0.6), foot: 0, lift: 0.72, inS: 0.15, outS: 0.3, body: { tint: '#b9c6dd' },
    }],
    event(ev, world, now) {
      if (ev.type !== 'emergency' || !stage.visible(world, ev.pos.x, ev.pos.y)) return;
      tex ??= pixelTexture(ring());
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(ev.pos.x, 0.06, ev.pos.y);
      mesh.renderOrder = 3;
      stage.scene.add(mesh);
      waves.push({ mesh, start: now });
    },
    update(_world, now, shown) {
      for (let i = waves.length - 1; i >= 0; i--) {
        const w = waves[i]!;
        const k = (now - w.start) / (LIFE * stage.tps());
        if (k >= 1 || k < 0) {
          drop(w);
          waves.splice(i, 1);
          continue;
        }
        w.mesh.visible = shown;
        const s = 1 + (1 - (1 - k) * (1 - k)) * REACH * 2;
        w.mesh.scale.set(s, s, 1);
        (w.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.85;
      }
    },
    clear() {
      for (const w of waves.splice(0)) drop(w);
    },
  };
}
