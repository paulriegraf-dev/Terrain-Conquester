/**
 * Daten der Fraktionswahl (Menü, 10.12.): die Karten aus dem Spiel als Zeichenraster für die Tuschezeichnung auf dem
 * Konsolen-Banner (Gelände, Basen, Bauplätze, Korridore) und die Stationspaare je Karte. Zur Laufzeit aus den Spieldaten.
 */
import { PLAYABLE_MAPS as MAPS } from '../../data/maps';
import { STATIONS, pairLabel, stationPool } from '../../data/stations';
import { TERRAIN_LIST } from '../../data/terrain';
import { parseMap } from '../../sim/map';

export interface MenuMap {
  id: string;
  name: string;
  description: string;
  wp: { top: number; mid: number; bottom: number } | null;
  w: number;
  h: number;
  rows: string[];
  hq: { x: number; y: number; w: number; h: number }[];
  pads: { x: number; y: number }[];
  pool: { label: string; top: string; bottom: string }[];
}

export interface MenuData {
  maps: MenuMap[];
  terrain: { char: string; id: string; name: string; color: string }[];
}

let cache: MenuData | null = null;

export function menuData(): MenuData {
  if (cache) return cache;
  const maps = MAPS.map((m): MenuMap => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const p: any = parseMap(m);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const R: number = (m as any).reserve ?? 0;
    const W: number = p.width;
    const H: number = p.height;
    const rows: string[] = [];
    for (let y = 0; y < H; y++) {
      let s = '';
      for (let x = R; x < W - R; x++) s += TERRAIN_LIST[p.terrain[y * W + x]]!.char;
      rows.push(s);
    }
    return {
      id: m.id,
      name: m.name,
      description: m.description,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      wp: (m as any).waypointsY ?? null,
      w: W - 2 * R,
      h: H,
      rows,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      hq: p.hq.map((r: any) => ({ x: r.x - R, y: r.y, w: r.w, h: r.h })),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      pads: (p.pads ?? []).map((d: any) => ({ x: d.rect ? d.rect.x - R : d.x - R, y: d.rect ? d.rect.y : d.y })),
      pool: stationPool(m.id).map((q) => ({ label: pairLabel(q), top: STATIONS[q.top].name, bottom: STATIONS[q.bottom].name })),
    };
  });
  cache = { maps, terrain: TERRAIN_LIST.map((t) => ({ char: t.char, id: t.id, name: t.name, color: t.color })) };
  return cache;
}
