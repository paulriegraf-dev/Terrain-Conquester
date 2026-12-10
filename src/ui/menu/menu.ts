import type { AiLevel } from '../../ai/simpleAi';
import type { FactionId } from '../../data/factions';
import type { StationMode } from '../../data/stations';
import type { PlayerId } from '../../sim/types';
import { createMenu } from './menuView';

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
  /** Mehrspieler-Lobby öffnen. */
  multi(): void;
  /** Übersicht (F1) öffnen, optional mit dieser Fraktion. */
  codex(faction: FactionId | null): void;
  music(): void;
  volume(v: number): void;
  track(): void;
  exportMatches(): void;
  tutorial(): void;
  sandbox(): void;
  interact(): void;
}

export interface MenuApi {
  showTitle(page?: 'main' | 'settings'): void;
  openSelect(preset?: Partial<MenuStart> & { enemy?: FactionId | 'random' }): void;
  hide(): void;
  sync(state: Partial<{ enabled: boolean; volume: number; track: string; saved: number }>): void;
  key(key: string, onButton: boolean): boolean;
  state(): { screen: 'title' | 'sel'; page: string; step: string; busy: boolean };
}

export function mountMenu(root: HTMLElement, hooks: MenuHooks): MenuApi {
  return createMenu(root, hooks) as MenuApi;
}
