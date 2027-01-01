import type { StationKind } from '../data/stations';
import type { ProtocolId, UnitId } from '../data/units';
import type { PartId } from '../data/market';
import type { HqPathId } from '../data/hq';
import type { EntityKind } from './entity';
import type { PlayerId, Route, Vec2 } from './types';

/**
 * Ereignisse für Darstellung, HUD und später Sound.
 * Wichtig: Die Simulation schreibt sie nur und liest sie nie. So kann die
 * Darstellung beliebig ausgetauscht werden, ohne das Spiel zu verändern.
 */
export type SimEventData =
  /**
   * Schuss bzw. Geschoss. Waffen-Salven (05.11., Feuergruppen) kommen mit den Zusatzfeldern: je Feuergruppe ein
   * Ereignis = ein sichtbares Geschoss, das zum Tick `spawn` startet und zum Tick `land` einschlägt. `budget` = erwartete Wunden dieses Geschosses,
   * `wounds` = ganze Wunden, die es mitbringt; `salvoShots` = Schüsse der ganzen Salve (Modelle × Schüsse, Vergleichswert).
   */
  | {
      type: 'shot';
      owner: PlayerId;
      from: Vec2;
      to: Vec2;
      heavy: boolean;
      shooter?: number;
      target?: number;
      unit?: string;
      group?: number;
      groups?: number;
      budget?: number;
      wounds?: number;
      spawn?: number;
      land?: number;
      salvoShots?: number;
    }
  | { type: 'death'; owner: PlayerId; kind: EntityKind; name: string; pos: Vec2; entity?: number; unit?: string }
  /** Unterstützer heilt (05.11., für die Darstellung): höchstens einmal je Sekunde, zum am stärksten angeschlagenen Verband. */
  | { type: 'heal'; owner: PlayerId; healer: number; unit: string; target: number; from: Vec2; to: Vec2; radius: number }
  /** Myr-Kanone oder Katapult hat eine Drohne als Munition verbraucht. */
  | { type: 'ammo'; owner: PlayerId; from: Vec2; to: Vec2 }
  /** Schwarmgeist hat einen gefallenen Gegner in eine Drohne verwandelt. */
  | { type: 'recycled'; owner: PlayerId; pos: Vec2 }
  /** Held erscheint (gekauft oder zurückgekehrt) bzw. fällt. */
  | { type: 'hero'; owner: PlayerId; name: string; what: 'arrived' | 'returned' | 'fell' | 'gather' | 'strike'; count?: number }
  | { type: 'built'; owner: PlayerId; name: string; zone: Route; outpost: boolean }
  | { type: 'sold'; owner: PlayerId; name: string }
  | { type: 'wall'; owner: PlayerId; cells: number[] }
  | { type: 'wallEnd'; owner: PlayerId; cells: number[] }
  | { type: 'phase'; name: string; hint: string }
  | { type: 'rejected'; owner: PlayerId; reason: string }
  | { type: 'order'; owner: PlayerId; part: PartId }
  /** Eilauftrag: Eine Fabrik hat ihren nächsten Verband sofort geliefert. */
  | { type: 'rush'; owner: PlayerId; name: string; unit: string; cost: number }
  | { type: 'flank'; owner: PlayerId; name: string; pos: Vec2 }
  | { type: 'factory'; owner: PlayerId; entityId: number; kind: 'retool' | 'level' | 'research' | 'convert' | 'merge'; name: string }
  | { type: 'bounty'; owner: PlayerId; amount: number; name: string }
  | { type: 'stance'; owner: PlayerId; route: Route; stance: 'defend' | 'hold' | 'secure' | 'push' }
  | { type: 'swap'; owner: PlayerId; index: number; terrain: string }
  /** Notfallverlegung: Ein Bauabschnitt zieht in den Rückraum, Gegner dort sind betäubt. */
  | { type: 'emergency'; owner: PlayerId; moved: number; stunned: number; pos: Vec2 }
  /** Strategischer Ort: eingenommen, neutralisiert (owner = bisheriger Besitzer) oder befestigt. */
  | { type: 'site'; kind: StationKind; owner: PlayerId | null; what: 'captured' | 'neutral' | 'fortified'; pos: Vec2 }
  /** Terra-Former: Ein Terraformer hat eine Spezialeinheit gerufen. */
  | { type: 'summon'; owner: PlayerId; name: string; pos: Vec2 }
  /** Myriaden: Gelege geschlüpft, Wurf gestartet, Wurf gelandet. */
  | { type: 'hatch'; owner: PlayerId; count: number; pos: Vec2 }
  | { type: 'rooted'; owner: PlayerId; pos: Vec2 }
  | { type: 'verbund'; owner: PlayerId; route: Route; key: string }
  | { type: 'elite'; owner: PlayerId; unit: UnitId; pos: Vec2 }
  | { type: 'burrowBreak'; owner: PlayerId; pos: Vec2; count: number }
  | { type: 'mudHit'; owner: PlayerId; pos: Vec2 }
  | { type: 'launch'; owner: PlayerId; unit: UnitId; from: Vec2; to: Vec2; land: number }
  | { type: 'land'; owner: PlayerId; unit: UnitId; pos: Vec2 }
  /** Terra-Former: Schlammmonster schlüpfen aus einem Matschfeld. */
  | { type: 'mudlings'; owner: PlayerId; count: number; pos: Vec2 }
  /** Terra-Former: Frostwelle eines Lawinenrufers. */
  | { type: 'frost'; owner: PlayerId; pos: Vec2; radius: number }
  /** Terra-Former: Der Landformer verschmilzt Gelände oder kopiert eine Einheit. */
  | { type: 'landform'; owner: PlayerId; what: 'merge' | 'copy'; pos: Vec2 }
  /** Technoclan: Ein Verband tritt einem Netz bei (Linie zum nächsten Mitglied). */
  | { type: 'link'; owner: PlayerId; from: Vec2; to: Vec2 }
  /** Schienenschuss: Strahl bis zum Ende der Linie, `hits` = Orte der Getroffenen. */
  | { type: 'rail'; owner: PlayerId; from: Vec2; to: Vec2; hits: Vec2[] }
  /** Orbitalschlag angekündigt (Warnkreis bis `land`, dann Einschlag). */
  | { type: 'orbit'; owner: PlayerId; pos: Vec2; radius: number; land: number }
  /** Energieschild: Schuss aus `from` prallt an diesem Verband ab. */
  | { type: 'deflect'; owner: PlayerId; entity: number; pos: Vec2; from: Vec2 }
  /** Schutzhülle (Kniffe): spannt sich auf bzw. zerspringt. */
  | { type: 'hull'; owner: PlayerId; entity: number; kind: 'rescue' | 'bulwark' | 'crust'; pos: Vec2; broke: boolean }
  /** Kniffe der Terra-Former: Klinge fliegt weiter, Salve aus dem Hinterhalt, großer Klumpen geworfen, Gebremster zersplittert. */
  | { type: 'terraTrick'; owner: PlayerId; what: 'blade' | 'ambush' | 'clump' | 'shards'; entity: number; pos: Vec2; to: Vec2 }
  /**
   * Kniffe des Technoclans (systems/trTechnoclan.ts): Fangschuss (`to` = Schütze), Abpraller (`ids` = Ziel und Übersprungener),
   * Heilwelle (`ids` = Geheilte), Stampfer, Volle Ladung, Zweiter Schlag und Lichter (bis `until`).
   */
  | { type: 'tcTrick'; what: 'kill' | 'arc' | 'wave' | 'stomp' | 'charged' | 'echo' | 'flare' | 'signal'; owner: PlayerId; pos: Vec2; entity?: number; to?: Vec2; ids?: number[]; until?: number }
  /** Walze: Verband überrollt. */
  | { type: 'rolled'; owner: PlayerId; entity: number; pos: Vec2 }
  /** Wiederaufbau: beginnt / fertig / abgebrochen. */
  | { type: 'rebuild'; owner: PlayerId; what: 'start' | 'done' | 'lost'; unit: UnitId; healer: number; pos: Vec2; until: number }
  /** Sprengetopp mit Schlussstein: volle Explosion, Eingraben, Ausgraben, Mine zündet. */
  | { type: 'mine'; owner: PlayerId; what: 'blast' | 'dig' | 'rise' | 'fuse'; entity: number; pos: Vec2; radius: number }
  /** Todeswut setzt auf einer Lane ein. */
  | { type: 'rage'; owner: PlayerId; route: Route; hound: number; pos: Vec2 }
  /** Luftpost: Drohnen-Paket fliegt (Landepunkt blinkt bis `land`). */
  | { type: 'parcel'; owner: PlayerId; from: Vec2; to: Vec2; land: number }
  /** Ausschlachten, Ersatzteile (Kniffe): Teile fliegen vom Gefallenen bzw. Verbauten zu diesem Verband. */
  | { type: 'parts'; owner: PlayerId; what: 'scavenge' | 'spare'; entity: number; from: Vec2; to: Vec2 }
  /** Battlesphäre teilt sich. */
  | { type: 'split'; owner: PlayerId; pos: Vec2; halves: [number, number] }
  /** Technoclan: Ein Mitglied erbt ein Protokoll eines gefallenen Mitglieds (ascend = steigt dadurch auf). */
  | { type: 'protocol'; owner: PlayerId; protocol: ProtocolId; from: Vec2; to: Vec2; ascend: boolean }
  /** HQ-Zweig ausgebaut. */
  | { type: 'hq'; owner: PlayerId; path: HqPathId; tier: number; name: string }
  /** Forschung abgeschlossen (zentral, seit 24.10.). */
  | { type: 'research'; owner: PlayerId; upgrade: string; name: string }
  | { type: 'gate'; owner: PlayerId; early: boolean }
  /** Schlussstein gewählt (28.10. abends). */
  | { type: 'keystone'; owner: PlayerId; upgrade: string }
  /** Mitte seit `held` s gehalten (Soldat). */
  | { type: 'center'; owner: PlayerId; held: number }
  /** Myr-Brechstange: Fusion beginnt / bricht ab / Brechstange entsteht / springt / landet / fällt. */
  | { type: 'breaker'; owner: PlayerId; what: 'fuse' | 'abort' | 'formed' | 'leap' | 'land' | 'burst'; pos: Vec2; models: number }
  /** Erdwall gefallen (zerstört). */
  | { type: 'wallBroken'; owner: PlayerId; cells: number[] }
  /** Ein Spähbericht ist angekommen. */
  | { type: 'scout'; owner: PlayerId }
  | { type: 'gameOver'; winner: PlayerId | null; reason: 'hq' };

export type SimEvent = SimEventData & {
  /** Fortlaufende Nummer – das HUD merkt sich, bis wohin es gelesen hat. */
  seq: number;
  tick: number;
};
