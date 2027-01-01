import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as THREE from 'three';
import type { FactionId } from '../src/data/factions';
import type { TerrainId } from '../src/data/terrain';
import { LaneWeather, WAVE_SECONDS, WEATHER, WEATHER_PARTS } from '../src/render/hd2d/weather';
import { hashWorld } from '../src/sim/hash';
import { World } from '../src/sim/world';
import { openMap, smallBases } from './fixtures';

type Lanes = [TerrainId | null, TerrainId | null, TerrainId | null];
const NONE: Lanes = [null, null, null];

/** Wetter ohne Zeichenfläche: Welt mit gesetztem Lane-Bonus, ein Bild je Aufruf von `at` (Sekunde der Partie). */
function setup(factions: [FactionId, FactionId] = ['terraformer', 'technoclan']) {
  const make = (): World => new World({ map: openMap, seed: 1, rules: smallBases, factions });
  const camera = new THREE.PerspectiveCamera(42, 1.6, 0.1, 600);
  camera.position.set(10, 20, 15);
  const weather = new LaneWeather(new THREE.Scene(), camera, { width: 1600, height: 900 });
  const ctx = {
    world: make(),
    weather,
    make,
    set(p: 0 | 1, lanes: Lanes): void {
      ctx.world.synergy[p] = { ...ctx.world.synergy[p], lanes };
    },
    at(sec: number, level: keyof typeof WEATHER_PARTS = 'near'): void {
      ctx.world.tick = Math.round(sec * ctx.world.tps);
      weather.update(ctx.world, ctx.world.tick, level, { cx: 10, cz: 4.5 }, 0, 20);
    },
    /** Werte einer Lane: Boden jetzt/davor, Stärke, Weg der Welle, Bereich. */
    lane(p: 0 | 1, k: number) {
      const s = weather.slots.find((q) => q.p === p && q.k === k)!;
      const u = s.mesh.material.uniforms;
      const look = u.look!.value as THREE.Vector4;
      return { on: s.mesh.visible, now: look.x, before: look.y, power: look.z, wave: u.wave!.value as THREE.Vector3, rect: u.rect!.value as THREE.Vector4, parts: s.mesh.geometry.instanceCount - 1 };
    },
  };
  return ctx;
}

describe('Wetter über der Lane', () => {
  it('zeigt den wirkenden Boden über die ganze Lane, in der Kartenansicht nichts', () => {
    const c = setup();
    c.set(0, ['snow', null, 'rubble']);
    c.at(10);
    assert.deepEqual([0, 1, 2].map((k) => c.lane(0, k).on), [true, false, true]);
    assert.equal(c.lane(0, 0).now, WEATHER.snow);
    assert.deepEqual(c.lane(0, 2).rect.toArray(), [0, 6, 20, 3]);
    assert.ok([0, 1, 2].every((k) => !c.lane(1, k).on), 'Technoclan hat kein Wetter');
    assert.equal(c.lane(0, 0).parts, 160);
    c.at(10.1, 'lanes');
    assert.equal(c.lane(0, 0).parts, 240);
    c.at(10.2, 'map');
    assert.equal(c.lane(0, 0).on, false);
  });

  it('Beginn und Wechsel: Welle vom HQ nach vorn, davor bleibt das alte Wetter', () => {
    const c = setup();
    c.at(9);
    c.set(0, ['snow', null, null]);
    c.at(10);
    assert.ok(c.lane(0, 0).on && c.lane(0, 0).wave.z < 1, 'Welle beginnt am HQ');
    c.at(10 + WAVE_SECONDS / 2);
    const half = c.lane(0, 0).wave.z;
    assert.ok(half > 8 && half < 15, `halber Weg: ${half}`);
    c.at(10 + WAVE_SECONDS);
    assert.ok(c.lane(0, 0).wave.z > 1000, 'durch');
    c.set(0, ['mud', null, null]);
    c.at(15);
    assert.deepEqual([c.lane(0, 0).now, c.lane(0, 0).before], [WEATHER.mud, WEATHER.snow]);
  });

  it('Nachlauf: weniger Teilchen, am Ende aus', () => {
    const c = setup();
    c.set(0, ['forest', null, null]);
    c.at(10);
    assert.equal(c.lane(0, 0).power, 1);
    c.world.synergyHold[0].lanes[0] = 10 * c.world.tps;
    for (let s = 11; s < 39; s += 0.5) c.at(s);
    const last = c.lane(0, 0).power;
    assert.ok(last > 0 && last < 0.15, `kurz vor Schluss: ${last}`);
    c.set(0, NONE);
    c.world.synergyHold[0].lanes[0] = -1;
    for (let s = 40; s < 42; s += 0.2) c.at(s);
    assert.equal(c.lane(0, 0).on, false);
  });

  it('Terra-Former gegen Terra-Former: jede Seite nur in ihrer Hälfte, Wellen laufen aufeinander zu', () => {
    const c = setup(['terraformer', 'terraformer']);
    c.set(0, ['snow', null, null]);
    c.set(1, ['mud', null, null]);
    c.at(10);
    assert.deepEqual(c.lane(0, 0).rect.toArray(), [0, 0, 10, 3]);
    assert.deepEqual(c.lane(1, 0).rect.toArray(), [10, 0, 10, 3]);
    assert.deepEqual([c.lane(0, 0).wave.x, c.lane(0, 0).wave.y], [0, 1]);
    assert.deepEqual([c.lane(1, 0).wave.x, c.lane(1, 0).wave.y], [20, -1]);
  });

  it('neue Welt mit demselben Bonus: Wetter sofort voll da, ohne Welle', () => {
    const c = setup();
    c.set(0, ['meadow', null, null]);
    c.at(10);
    c.world = c.make();
    c.set(0, ['meadow', null, null]);
    c.at(3);
    assert.ok(c.lane(0, 0).on && c.lane(0, 0).power === 1 && c.lane(0, 0).wave.z > 1000);
  });

  it('reine Darstellung: Spielzustand und Zufall bleiben unverändert, in der Pause steht die Zeit', () => {
    const c = setup();
    c.set(0, ['snow', 'mud', 'forest']);
    c.at(10);
    const hash = hashWorld(c.world);
    const t = c.weather.slots[0]!.mesh.material.uniforms.t!;
    for (let i = 0; i < 5; i++) c.at(10);
    assert.equal(t.value, 10);
    assert.equal(hashWorld(c.world), hash);
  });
});
