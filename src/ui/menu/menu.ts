import type { AiLevel } from '../../ai/simpleAi';
import type { FactionId } from '../../data/factions';
import type { StationMode } from '../../data/stations';
import type { LobbyView } from '../lobby';
import type { PlayerId } from '../../sim/types';
import { createBauplan } from './bauplan/bauplan';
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
  /** Versionszeile für das Schriftfeld der Zeichenblätter. */
  version?(): string;
}

export interface MenuApi {
  showTitle(page?: 'main' | 'settings' | 'mp' | 'join'): void;
  openSelect(preset?: Partial<MenuStart> & { enemy?: FactionId | 'random' }): void;
  openLobby(lobby: LobbyView, mine?: FactionId | null): void;
  setLobby(lobby: LobbyView): void;
  hide(): void;
  sync(state: Partial<{ enabled: boolean; volume: number; track: string; saved: number; local: boolean }>): void;
  key(key: string, onButton: boolean): boolean;
  state(): { screen: 'title' | 'sel'; page: string; step: string; mode: 'ki' | 'mp'; busy: boolean };
}

/** Reiter im Bauplan-Menü. */
const TAB = { main: 0, mp: 1, settings: 3 } as const;

/**
 * Das Menü des Spiels: vorn das Bauplan-Menü (Titelbild, Hauptmenü, Fraktionswahl gegen die KI, Übersicht), dahinter die
 * bisherige Pixel-Leinwand – sie zeichnet weiter den Mehrspieler-Raum (Lobby), bis auch der auf dem Zeichenblatt steht.
 * Nach außen bleibt es die eine Schnittstelle `MenuApi`.
 */
export function mountMenu(root: HTMLElement, hooks: MenuHooks): MenuApi {
  const doc = root.ownerDocument;
  const oldRoot = doc.createElement('div');
  oldRoot.className = 'menu-alt';
  root.append(oldRoot);
  const old = createMenu(oldRoot, hooks) as MenuApi;
  const bp = createBauplan(root, hooks);
  let front: 'bp' | 'old' = 'bp';
  let watch = 0;
  const show = (which: 'bp' | 'old'): void => {
    front = which;
    bp.frame.hidden = which !== 'bp';
    oldRoot.hidden = which !== 'old';
    root.classList.toggle('bp-on', which === 'bp');
    if (which === 'bp') bp.focus();
    cancelAnimationFrame(watch);
    // Mehrspieler-Seiten der Leinwand: wer dort zurück ins Hauptmenü geht, landet wieder auf dem Zeichenblatt.
    const tick = (): void => {
      if (front !== 'old') return;
      const st = old.state();
      if (!oldRoot.hidden && st.screen === 'title' && st.page === 'main' && !st.busy) {
        show('bp');
        bp.menu(TAB.mp);
        return;
      }
      watch = requestAnimationFrame(tick);
    };
    if (which === 'old') watch = requestAnimationFrame(tick);
  };
  show('bp');
  return {
    showTitle(page = 'main') {
      if (page === 'mp' || page === 'join') {
        old.showTitle(page);
        show('old');
        return;
      }
      old.showTitle('main');
      show('bp');
      if (page === 'settings') bp.menu(TAB.settings);
      else if (bp.state()?.screen !== 'menu') bp.title();
    },
    openSelect(preset) {
      show('bp');
      bp.select(preset);
    },
    openLobby(lobby, mine) {
      old.openLobby(lobby, mine);
      show('old');
    },
    setLobby(lobby) {
      old.setLobby(lobby);
    },
    hide() {
      old.hide();
      cancelAnimationFrame(watch);
      bp.blur();
    },
    sync(state) {
      old.sync(state);
      bp.sync(state);
    },
    key(key, onButton) {
      return front === 'old' ? old.key(key, onButton) : false;
    },
    state() {
      if (front === 'old') return old.state();
      const st = bp.state();
      return { screen: st?.screen === 'pick' ? 'sel' : 'title', page: st?.screen === 'lex' ? 'lex' : 'main', step: String(st?.step ?? 0), mode: 'ki', busy: !!st?.busy };
    },
  };
}
