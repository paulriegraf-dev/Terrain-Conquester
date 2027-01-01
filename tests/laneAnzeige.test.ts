import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TERRAIN_INDEX } from '../src/data/terrain';
import type { TerrainId } from '../src/data/terrain';
import { World } from '../src/sim/world';
import { commandsFor } from '../src/ui/commands';
import { laneBonusViews } from '../src/ui/laneBonus';
import { createView } from '../src/ui/view';
import { openMap, smallBases } from './fixtures';

const newWorld = (): World => new World({ map: openMap, seed: 1, rules: smallBases, factions: ['terraformer', 'technoclan'] });

/** n eigene Kacheln dieses Bodens in der oberen Lane. */
function lay(world: World, ground: TerrainId, n: number): number[] {
  const out: number[] = [];
  for (let y = 0; y < world.grid.height / 3; y++) for (let x = 2; x < world.grid.width - 2 && out.length < n; x++) {
    const i = world.grid.index(x, y);
    world.grid.setTerrain(i, TERRAIN_INDEX[ground]);
    world.formed[i] = 1;
    out.push(i);
  }
  return out;
}

describe('Anzeige des Lane-Bonus', () => {
  it('leer → wächst → wirkt → Nachlauf', () => {
    const world = newWorld();
    const min = world.rules.synergy.laneMin;
    const top = () => laneBonusViews(world, 0)[0]!;
    assert.deepEqual([top().state, top().ground, top().text], ['empty', null, `0/${min}`]);

    const cells = lay(world, 'snow', min - 2);
    assert.deepEqual([top().state, top().ground, top().text], ['grow', 'snow', `${min - 2}/${min}`]);

    lay(world, 'snow', min);
    for (let k = 0; k < 6 * world.tps; k++) world.step();
    assert.deepEqual([top().state, top().text, top().share], ['on', '✓', 1]);
    assert.match(top().tip, /^Oben: Schnee\n/);

    for (const i of cells) world.formed[i] = 0;
    for (let k = 0; k < 11 * world.tps; k++) world.step();
    assert.equal(top().state, 'fade');
    assert.equal(top().ground, 'snow', 'im Nachlauf bleibt der wirkende Boden stehen');
    assert.match(top().text, /^\d+ s$/);
    assert.ok(top().share > 0 && top().share < 1);
  });

  it('Menü „Boden“: je Lane stehen „liegt“ und „ruft“ nebeneinander, die Vorgabe ändert nur „ruft“', () => {
    const world = newWorld();
    const min = world.rules.synergy.laneMin;
    lay(world, 'snow', min - 2);
    world.players[0].laneGround.top = 'meadow';
    const view = { ...createView('play'), menu: 'ground' as const };
    const buttons = commandsFor({ world, view, canAct: true, sellArmed: 0 }).buttons;
    const label = (id: string): string | undefined => buttons.find((b) => b.id === id)?.label;
    assert.equal(label('lg-top-lies'), `liegt: Schnee ${min - 2}/${min}`);
    assert.equal(label('lg-top-calls'), 'ruft: Steppenjäger');
    assert.equal(label('lg-mid-lies'), 'liegt: noch nichts');
    assert.equal(label('lg-mid-calls'), 'ruft: je nach Boden');
    assert.equal(buttons.find((b) => b.id === 'lg-top-meadow')?.pressed, true);
  });
});
