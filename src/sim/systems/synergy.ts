import { SWAP } from '../../data/abilities';
import { TERRAIN_INDEX } from '../../data/terrain';
import type { TerrainId } from '../../data/terrain';
import type { Entity } from '../entity';
import type { PlayerId, Route } from '../types';
import { PLAYERS, ROUTES } from '../types';
import type { World } from '../world';
import { currentModelWounds } from './combat';

/**
 * Terra-Former: Lane-Bonus (01.01.2027, Ausbau-Umbau Teil A; vorher Lane-Synergien). Liegen in einer Lane (oberes, mittleres,
 * unteres Kartendrittel) mindestens rules.synergy.laneMin eigene Kacheln eines Bodens, hilft er dort allen eigenen Einheiten –
 * bei mehreren der führende (leadOf). Der Bonus gilt auf der ganzen Länge der Lane, nach der Zeile, in der die Einheit steht,
 * mit Nachlauf (rules.laneHysteresis). Keine Kombinationen über Lanes.
 *
 * | Boden | Wirkung in der Lane | Regel |
 * |---|---|---|
 * | Schnee | Gegner langsamer | snowSpeed (zusammen mit anderen Bremsen nie unter 40 %) |
 * | Matsch | Gegner machen weniger Schaden | mudDamage |
 * | Wiese | eigene Einheiten schneller | meadowSpeed (außerhalb des Tempo-Deckels) |
 * | Wald | eigene Einheiten schwerer zu treffen | forestEvasion |
 * | Geröll | eigene Einheiten mehr Durchschlag | rubbleAp |
 *
 * Dazu noch bis zum Umbau der Schlusssteine: In einer Wald-Lane springt der Hainhüter (terraform.ts, rootsJump).
 */
export interface SynergyState {
  /** Boden, dessen Bonus in der Lane wirkt (oben, Mitte, unten; auch im Nachlauf) – null = keiner. */
  lanes: readonly [TerrainId | null, TerrainId | null, TerrainId | null];
  /** Führender eigener Boden je Lane, auch unter der Schwelle – ihn legen Terraformer und Streifen (null = nichts Eigenes). */
  lead: readonly [TerrainId | null, TerrainId | null, TerrainId | null];
}

export const NO_SYNERGY: SynergyState = { lanes: [null, null, null], lead: [null, null, null] };

/** Nachlauf (26.10.): Tick je Lane, seit dem die Bedingung fehlt (−1 = besteht oder nichts zu halten). */
export interface SynergyHold {
  lanes: [number, number, number];
}

export const newHold = (): SynergyHold => ({ lanes: [-1, -1, -1] });

export const SYNERGY_GROUNDS: readonly TerrainId[] = ['forest', 'snow', 'mud', 'rubble', 'meadow'];

/** Wirkung des Lane-Bonus je Boden in einem Satz (HUD, Übersicht). */
export const SYNERGY_TEXT: Readonly<Record<string, string>> = {
  forest: 'Deine Truppen sind in dieser Lane schwerer zu treffen.',
  snow: 'Gegner kommen in dieser Lane nur langsam voran.',
  mud: 'Gegner richten in dieser Lane weniger Schaden an.',
  rubble: 'Deine Truppen durchschlagen in dieser Lane Panzerung besser.',
  meadow: 'Deine Truppen sind in dieser Lane schneller.',
};

/** Lane einer Zeile (Kartendrittel). */
export function laneOfRow(world: World, y: number): Route {
  const h = world.grid.height;
  return y < h / 3 ? 'top' : y < (2 * h) / 3 ? 'mid' : 'bottom';
}

/** Lane-Synergien neu bestimmen (alle rules.synergy.every Sekunden, nur für Terra-Former). Setzen sofort, Fallen mit Nachlauf. */
export function updateSynergy(world: World): void {
  if (world.tick % Math.round(world.rules.synergy.every * world.tps) !== 0) return;
  for (const p of PLAYERS) {
    if (world.players[p].faction.id !== 'terraformer') {
      world.synergy[p] = NO_SYNERGY;
      continue;
    }
    world.synergy[p] = withHysteresis(world, p, computeSynergy(world, p));
  }
}

/**
 * Nachlauf (26.10., rules.laneHysteresis): Der Bonus einer Lane bleibt noch so lange bestehen, nachdem seine Bedingung
 * weggefallen ist. Kehrt die Bedingung zurück, läuft nichts ab. Ein anderer Boden über der Schwelle gilt sofort.
 */
function withHysteresis(world: World, p: PlayerId, raw: SynergyState): SynergyState {
  const prev = world.synergy[p];
  const hold = world.synergyHold[p];
  const limit = Math.round(world.rules.laneHysteresis * world.tps);
  const keep = (since: number): boolean => since >= 0 && world.tick - since < limit;
  const lanes = raw.lanes.map((now, k) => {
    if (now !== null || prev.lanes[k] === null) {
      hold.lanes[k] = -1;
      return now;
    }
    if (hold.lanes[k] < 0) hold.lanes[k] = world.tick;
    if (keep(hold.lanes[k])) return prev.lanes[k];
    hold.lanes[k] = -1;
    return null;
  }) as [TerrainId | null, TerrainId | null, TerrainId | null];
  return { lanes, lead: raw.lead };
}

/** Eigene Kacheln je Lane und Boden (Index wie SYNERGY_GROUNDS) – gekauft, vorbereitet, geformt: jede zählt gleich. */
export function laneCounts(world: World, p: PlayerId): number[][] {
  const g = world.grid;
  const out = ROUTES.map(() => SYNERGY_GROUNDS.map(() => 0));
  const idx = new Map(SYNERGY_GROUNDS.map((id, k) => [TERRAIN_INDEX[id], k]));
  for (let i = 0; i < world.formed.length; i++) {
    // 28.10.: Ödland aus einem eigenen Ruf zählt weiter als der Boden, der es vorher war (bis es abläuft) – sonst
    // kostet jeder Ruf der Lane vier Kacheln und die Synergie bricht in umkämpften Lanes dauernd weg.
    if (g.terrain[i] === TERRAIN_INDEX.waste && world.wasteOwner[i] === p + 1) {
      const kw = idx.get(world.wasteGround[i]! - 1);
      if (kw !== undefined) out[ROUTES.indexOf(laneOfRow(world, Math.floor(i / g.width)))]![kw]!++;
      continue;
    }
    if (world.formed[i] !== p + 1) continue;
    const k = idx.get(g.terrain[i]!);
    if (k === undefined) continue;
    const lane = ROUTES.indexOf(laneOfRow(world, Math.floor(i / g.width)));
    out[lane]![k]!++;
  }
  return out;
}

/**
 * Führender Boden einer Lane (Index in SYNERGY_GROUNDS, −1 = nichts Eigenes). Der amtierende Boden (`holder`, sein Bonus
 * wirkt gerade) bleibt vorn, bis ein anderer `leadMargin` Kacheln mehr hat – sonst flackerte der Bonus bei Gleichstand.
 * Liegt er selbst unter der Schwelle, übernimmt jeder andere Boden über der Schwelle sofort.
 */
function leadOf(world: World, counts: readonly number[], holder: TerrainId | null): number {
  const { laneMin, leadMargin } = world.rules.synergy;
  let best = -1;
  counts.forEach((n, k) => {
    if (n > (best < 0 ? 0 : counts[best]!)) best = k;
  });
  const h = holder ? SYNERGY_GROUNDS.indexOf(holder) : -1;
  if (h < 0 || best < 0 || counts[h] === 0) return best;
  if (counts[h]! < laneMin && counts[best]! >= laneMin) return best;
  return counts[best]! - counts[h]! < leadMargin ? h : best;
}

/** Stand des Lane-Bonus einer Lane – gemeinsame Grundlage für Anzeige und Wetter (01.01., Ausbau-Umbau Teil A). */
export interface LaneStatus {
  /** Boden, dessen Bonus gerade wirkt (auch im Nachlauf) – null = keiner. */
  active: TerrainId | null;
  /** Führender eigener Boden, auch unter der Schwelle – null = kein eigener Boden. */
  lead: TerrainId | null;
  /** Eigene Kacheln des führenden Bodens. */
  count: number;
  /** Kacheln, ab denen der Bonus gilt. */
  min: number;
  /** Restzeit des Nachlaufs in Sekunden – null = kein Nachlauf. */
  fade: number | null;
}

/** Lane-Bonus von Spieler p je Lane (Reihenfolge ROUTES). Nur lesen – ändert keinen Spielzustand. */
export function laneStatus(world: World, p: PlayerId): LaneStatus[] {
  const counts = laneCounts(world, p);
  const min = world.rules.synergy.laneMin;
  return ROUTES.map((_, k) => {
    const g = leadOf(world, counts[k]!, world.synergy[p].lanes[k]!);
    const lead = g < 0 ? null : SYNERGY_GROUNDS[g]!;
    const count = g < 0 ? 0 : counts[k]![g]!;
    const since = world.synergyHold[p].lanes[k]!;
    const fade = since < 0 ? null : Math.max(0, world.rules.laneHysteresis - (world.tick - since) / world.tps);
    return { active: world.synergy[p].lanes[k]!, lead, count, min, fade };
  });
}

export interface SynergyHint {
  /** Ziel-Boden. */
  ground: TerrainId;
  /** Fehlende Kacheln je Lane (nur Lanes mit Bedarf). */
  need: { lane: Route; missing: number }[];
  missing: number;
  /** Käufe: aufgerundet fehlende Kacheln / Kacheln je Kauf. */
  buys: number;
}

/**
 * Zielhinweis (26.10.): der Lane-Bonus, der mit den wenigsten zusätzlichen Kacheln erreichbar ist (nur Lanes ohne Bonus).
 */
export function synergyHint(world: World, p: PlayerId, counts = laneCounts(world, p)): SynergyHint | null {
  const min = world.rules.synergy.laneMin;
  const per = SWAP.brush * SWAP.brush;
  const s = world.synergy[p];
  let best: SynergyHint | null = null;
  for (let lane = 0; lane < 3; lane++) {
    if (s.lanes[lane]) continue;
    for (const id of SYNERGY_GROUNDS) {
      const missing = Math.max(0, min - counts[lane]![SYNERGY_GROUNDS.indexOf(id)]!);
      if (missing <= 0) continue;
      if (!best || missing < best.missing) best = { ground: id, need: [{ lane: ROUTES[lane]!, missing }], missing, buys: Math.ceil(missing / per) };
    }
  }
  return best;
}

/** Führender Boden je Lane und der Bonus, der sich daraus ergibt (ohne Nachlauf). */
export function computeSynergy(world: World, p: PlayerId): SynergyState {
  const counts = laneCounts(world, p);
  const lead = counts.map((c, lane) => leadOf(world, c, world.synergy[p].lanes[lane]!));
  const id = (k: number): TerrainId | null => (k < 0 ? null : SYNERGY_GROUNDS[k]!);
  return {
    lanes: lead.map((k, lane) => (k >= 0 && counts[lane]![k]! >= world.rules.synergy.laneMin ? id(k) : null)) as [TerrainId | null, TerrainId | null, TerrainId | null],
    lead: lead.map(id) as [TerrainId | null, TerrainId | null, TerrainId | null],
  };
}

/** Lane-Index (0 oben, 1 Mitte, 2 unten) einer Zeile. */
export function laneIndexAt(world: World, y: number): number {
  return ROUTES.indexOf(laneOfRow(world, Math.floor(y)));
}

/** Hat Spieler p in der Lane bei Zeile y den Bonus dieses Bodens? */
export function laneSynergy(world: World, p: PlayerId, y: number, ground: TerrainId): boolean {
  return world.synergy[p].lanes[laneIndexAt(world, y)] === ground;
}

function other(p: PlayerId): PlayerId {
  return p === 0 ? 1 : 0;
}

/** Schnee: Tempo-Faktor eines Gegners in der Lane (eine Bremse wie jede andere, siehe groundSpeedFactor). */
export function synergySpeedFactor(world: World, e: Entity): number {
  return laneSynergy(world, other(e.owner), e.pos.y, 'snow') ? world.rules.synergy.snowSpeed : 1;
}

/** Wiese: Tempo-Faktor eigener Einheiten – wirkt in der Bewegung außerhalb von sites.speedCap. */
export function synergyMarch(world: World, e: Entity): number {
  return laneSynergy(world, e.owner, e.pos.y, 'meadow') ? world.rules.synergy.meadowSpeed : 1;
}

/** Matsch: Schadensfaktor gegnerischer Einheiten (Gebäude und HQ schießen wie immer). */
export function synergyDamageFactor(world: World, e: Entity): number {
  return e.kind === 'unit' && laneSynergy(world, other(e.owner), e.pos.y, 'mud') ? world.rules.synergy.mudDamage : 1;
}

/** Geröll: zusätzlicher Durchschlag eigener Einheiten. */
export function synergyApBonus(world: World, e: Entity): number {
  return e.kind === 'unit' && laneSynergy(world, e.owner, e.pos.y, 'rubble') ? world.rules.synergy.rubbleAp : 0;
}

/** Wald: eigene Einheiten sind um so viele Augen schwerer zu treffen (halbe Stufen gehen: gerechnet wird mit Erwartungswerten). */
export function synergyEvasion(world: World, t: Entity): number {
  return t.kind === 'unit' && laneSynergy(world, t.owner, t.pos.y, 'forest') ? world.rules.synergy.forestEvasion : 0;
}

/** Schaden über Zeit im Sekundentakt (Entity.dot, Granitkern). */
export function synergyTick(world: World): void {
  if (world.tick % world.tps !== 0) return;
  for (const e of world.entities) {
    if (e.alive && e.kind === 'unit' && e.dot && world.tick < e.dot.until) hurt(world, e, e.dot.dps, e.dot.owner);
  }
}

/** Schaden ohne Schütze (Schaden über Zeit): am angeschlagenen Modell, Überschuss verfällt. */
function hurt(world: World, e: Entity, amount: number, by: PlayerId): void {
  e.hp -= Math.min(amount, currentModelWounds(e));
  if (e.hp <= 1e-6) {
    e.hp = 0;
    world.destroy(e, by);
  }
}
