import type { AiLevel } from '../../ai/simpleAi';
import type { FactionId } from '../../data/factions';
import type { StationMode } from '../../data/stations';
import type { LobbyView } from '../lobby';
import type { PlayerId } from '../../sim/types';
import { createBauplan } from './bauplan/bauplan';

/**
 * Hauptmenü als Pixel-Leinwand (10.12.) – typisierte Schnittstelle für game.ts. Die Leinwand (menuView.ts) zeichnet
 * Titelbild, Einstellungen und die Fraktionswahl gegen die KI; alles, was das Spiel tun muss, läuft über `MenuHooks`.
 */
export interface MenuStart {
  mapId: string;
  level: AiLevel;
  /** [deine Fraktion, Fraktion der KI] */
  factions: [FactionId, FactionId];
  side: PlayerId;
  stations: StationMode;
}

export interface MenuHooks {
  /** Partie gegen die KI starten. */
  single(start: MenuStart): void;
  /** Mehrspieler: Raum erstellen (Host) bzw. mit Code beitreten; danach zeigt das Spiel die Lobby (`openLobby`). */
  mpHost(): void;
  mpJoin(code: string): void;
  /** Test: zwei Tabs im selben Browser statt Internet. */
  mpLocal(on: boolean): void;
  /** Eigene Fraktion fest (null = wieder lösen). */
  mpPick(faction: FactionId | null): void;
  /** Nur der Host: Karte, Seite, Beschleuniger. */
  mpSetting(key: 'map' | 'side' | 'overtime', value: string): void;
  mpStart(): void;
  mpCopy(): void;
  /** Raum verlassen (die Leinwand kehrt selbst zur Mehrspieler-Seite zurück). */
  mpLeave(): void;
  /** Übersicht (F1) öffnen, optional mit dieser Fraktion. */
  codex(faction: FactionId | null): void;
  music(): void;
  volume(v: number): void;
  track(): void;
  exportMatches(): void;
  tutorial(): void;
  sandbox(): void;
  interact(): void;
  /** Klick-Ton für Knöpfe im Menü (das Bauplan-Menü liegt in einem eigenen Rahmen, dort hört das Spiel keine Klicks). */
  click?(): void;
  /** Bestätigungs-Ton beim Gang in die Eroberung (nur dort). */
  confirm?(): void;
  /** Versionszeile für das Schriftfeld der Zeichenblätter. */
  version?(): string;
  /** Die aus der Partie geöffnete Übersicht wurde geschlossen. */
  lexClose?(): void;
}

export interface MenuApi {
  showTitle(page?: 'main' | 'settings' | 'mp' | 'join'): void;
  openSelect(preset?: Partial<MenuStart> & { enemy?: FactionId | 'random' }): void;
  openLobby(lobby: LobbyView, mine?: FactionId | null): void;
  setLobby(lobby: LobbyView): void;
  hide(): void;
  /** Übersicht (Zeichenblätter) über der laufenden Partie zeigen bzw. wieder schließen. */
  openLex(): void;
  closeLex(): void;
  sync(state: Partial<{ enabled: boolean; volume: number; track: string; saved: number; local: boolean }>): void;
  key(key: string, onButton: boolean): boolean;
  state(): { screen: 'title' | 'sel'; page: string; step: string; mode: 'ki' | 'mp'; busy: boolean };
}

/** Reiter im Bauplan-Menü. */
const TAB = { main: 0, mp: 1, settings: 3 } as const;

/**
 * Das Menü des Spiels: das Bauplan-Menü (Titelbild, Hauptmenü, Fraktionswahl gegen die KI, Mehrspieler-Raum, Übersicht).
 * Nach außen bleibt es die eine Schnittstelle `MenuApi`. Die frühere Pixel-Leinwand (menuView.ts) wird nicht mehr gezeigt.
 */
export function mountMenu(root: HTMLElement, hooks: MenuHooks): MenuApi {
  const bp = createBauplan(root, hooks);
  root.classList.add('bp-on');
  return {
    showTitle(page = 'main') {
      bp.focus();
      if (page === 'settings') bp.menu(TAB.settings);
      else if (page === 'mp' || page === 'join') bp.menu(TAB.mp);
      else if (bp.state()?.screen !== 'menu') bp.title();
    },
    openSelect(preset) {
      bp.focus();
      bp.select(preset);
    },
    openLobby(lobby) {
      bp.focus();
      bp.lobby(lobby, true);
    },
    setLobby(lobby) {
      bp.lobby(lobby, false);
    },
    hide() {
      bp.blur();
    },
    openLex() {
      bp.focus();
      bp.lex();
    },
    closeLex() {
      bp.lexEnd();
      bp.blur();
    },
    sync(state) {
      bp.sync(state);
    },
    key() {
      return false;
    },
    state() {
      const st = bp.state();
      return { screen: st?.screen === 'pick' ? 'sel' : 'title', page: st?.screen === 'lex' ? 'lex' : 'main', step: String(st?.step ?? 0), mode: 'ki', busy: !!st?.busy };
    },
  };
}
