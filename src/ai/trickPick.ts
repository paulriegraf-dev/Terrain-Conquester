import type { TrickId } from '../data/factions';
import type { UnitId } from '../data/units';
import { UNITS } from '../data/units';
import { ROUTES } from '../sim/types';
import type { PlayerId } from '../sim/types';
import type { World } from '../sim/world';
import type { SeenArmor } from './ksPick';

/** Kniff-Wahl der KI: eine Frage je Einheit (docs/ausbau/vorschlag-c-kniffe.md, Abschnitt 8). */
export function pickTrick(world: World, p: PlayerId, unit: UnitId, seen: SeenArmor): TrickId | null {
  const foe = world.players[p === 0 ? 1 : 0].faction.id;
  const all = seen.infantry + seen.light + seen.heavy;
  const heavy = all > 0 && seen.heavy / all >= 0.4;
  const alive = (...ids: UnitId[]): number => world.entities.filter((e) => e.alive && e.owner === p && ids.includes(e.defId as UnitId)).length;
  const spotted = (...ids: UnitId[]): boolean => world.entities.some((e) => e.alive && e.owner !== p && ids.includes(e.defId as UnitId) && world.isVisibleTo(p, e));
  const stances = Object.values(world.players[p].stance);
  switch (unit) {
    case 'sniper': return heavy ? 'killShot' : 'calmHand';
    case 'plasma': return heavy ? 'smoke' : 'arc';
    case 'nanomedic': return world.entities.filter((e) => e.alive && e.owner === p && e.kind === 'unit' && e.armor === 'heavy').length >= 2 ? 'rescueShield' : 'healWave';
    case 'hoverscout': return alive('battery') > 0 ? 'lastSignal' : 'spotter';
    case 'battery': return alive('hoverscout') === 0 ? 'flare' : 'secondStrike';
    case 'gunner': return heavy ? 'warmup' : 'followUp';
    case 'colossus': return foe === 'myriaden' ? 'stomp' : 'fullCharge';
    case 'drone': return alive('hound') > 0 || foe === 'technoclan' ? 'overclock' : stances.includes('push') ? 'scavenge' : 'rest';
    case 'hound': return alive('myrcannon', 'catapult') > 0 ? 'scent' : 'wideCircle';
    case 'bomber': return heavy ? 'volley' : 'dash';
    case 'myrcannon': return heavy ? 'acid' : 'closeGuard';
    case 'catapult': return foe === 'technoclan' ? 'bulwark' : 'longThrow';
    case 'sphere': return spotted('battery') ? 'rollShield' : 'spareParts';
    case 'wardMeadow': return alive('wardMeadow') >= 3 ? 'pack' : 'throwBlade';
    case 'wardForest': return spotted('sniper', 'battery', 'myrcannon', 'catapult', 'specialMud') ? 'resinBark' : 'ambush';
    case 'wardMud': return heavy ? 'mudCrust' : 'bigClump';
    case 'wardSnow': return ROUTES.some((r) => world.entities.filter((e) => e.alive && e.owner === p && e.kind === 'unit' && e.mover?.route === r && !UNITS[e.defId as UnitId].former).length >= 6) ? 'wideScreen' : 'iceShards';
    case 'wardRubble': return stances.includes('push') ? 'rockShelter' : 'graniteCore';
    default: return null;
  }
}
