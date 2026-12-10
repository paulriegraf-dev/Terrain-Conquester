import type { LobbySettings } from '../net/protocol';
import type { RoomRole, RoomStatus } from '../net/room';

/**
 * Stand der Mehrspieler-Lobby: Raum, Verbindung und Einstellungen. Gezeichnet wird er in der Fraktionswahl
 * (faction.ts, Modus mp): Raumzeile oben, Mitspieler statt KI, Karte, Seite und Spielbeschleuniger beim Host.
 */
export interface LobbyView {
  role: RoomRole | null;
  status: RoomStatus | 'idle';
  detail: string;
  code: string;
  link: string;
  local: boolean;
  settings: LobbySettings;
  ping: number;
  /** Code im Eingabefeld (Beitreten). */
  joinCode: string;
  copied: boolean;
}

export function defaultLobbySettings(): LobbySettings {
  return { mapId: 'random', overtime: 'off', hostSide: 0, hostFaction: 'technoclan', hostReady: false, guestFaction: null };
}
