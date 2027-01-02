/**
 * Bauplan-Menü (01.01.): Titelbild, Hauptmenü auf Zeichenblättern, Fraktionswahl mit Gefechtsplan und die Blätter der
 * Übersicht. Die Oberfläche ist der im Projekt abgestimmte Entwurf (vorlage.html) und läuft in einem eigenen Rahmen
 * (iframe), damit sein Stil und seine Tasten das Spiel nicht berühren. Diese Datei setzt ihn ein, gibt ihm die Daten
 * (daten.json aus scripts/menueDaten.ts, Schriften, Pixelschrift) und reicht weiter, was das Spiel tun soll.
 */
import type { FactionId } from '../../../data/factions';
import brakk from '../../../../assets/ui/fonts/brakk_pixel.json';
import chakra600 from '../../../../assets/fonts/chakra-petch-latin-600-normal.woff2';
import chakra700 from '../../../../assets/fonts/chakra-petch-latin-700-normal.woff2';
import plex400 from '../../../../assets/fonts/ibm-plex-mono-latin-400-normal.woff2';
import plex500 from '../../../../assets/fonts/ibm-plex-mono-latin-500-normal.woff2';
import daten from './daten.json';
import vorlage from './vorlage.html';
import type { MenuHooks, MenuStart } from '../menu';
import type { LobbyView } from '../../lobby';

export interface BauplanState { screen: 'title' | 'menu' | 'pick' | 'lex'; tab: number; step: number; busy: boolean }

interface Api {
  title(): void;
  menu(tab?: number): void;
  select(preset?: Partial<MenuStart> & { enemy?: FactionId | 'random' }): void;
  sync(state: Record<string, unknown>): void;
  lobby(view: LobbyView | null, open: boolean): void;
  lex(tab?: string): void;
  lexEnd(): void;
  state(): BauplanState;
}

export interface Bauplan {
  readonly frame: HTMLIFrameElement;
  title(): void;
  menu(tab?: number): void;
  select(preset?: Partial<MenuStart> & { enemy?: FactionId | 'random' }): void;
  sync(state: Record<string, unknown>): void;
  /** Mehrspieler-Raum zeigen bzw. seinen Stand nachführen; null = Raum ist zu. */
  lobby(view: LobbyView | null, open?: boolean): void;
  /** Übersicht aus der Partie heraus zeigen; „zurück“ meldet hooks.lexClose. */
  lex(tab?: string): void;
  lexEnd(): void;
  state(): BauplanState | null;
  focus(): void;
  blur(): void;
}

const FONTS = [['Chakra Petch', 600, chakra600], ['Chakra Petch', 700, chakra700], ['IBM Plex Mono', 400, plex400], ['IBM Plex Mono', 500, plex500]] as const;

export function createBauplan(root: HTMLElement, hooks: MenuHooks): Bauplan {
  const doc = root.ownerDocument;
  const frame = doc.createElement('iframe');
  frame.className = 'bp-frame';
  frame.title = 'Hauptmenü';
  frame.setAttribute('allow', 'fullscreen');
  const fonts = FONTS.map(([name, weight, url]) => `@font-face{font-family:"${name}";font-style:normal;font-weight:${weight};font-display:swap;src:url(${url}) format("woff2")}`).join('\n');
  frame.srcdoc = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><style>html,body{margin:0}img{max-width:100%}[hidden]{display:none!important}#blattTools{display:none!important}body[data-screen="lex"] #fullBtn,body[data-screen="pick"] #fullBtn{display:none}</style>${vorlage.replace('__FONTS__', () => fonts)}</html>`;
  let api: Api | null = null;
  /** Was vor dem Laden verlangt wurde, holt `ready` nach. */
  const queue: ((a: Api) => void)[] = [];
  const run = (fn: (a: Api) => void): void => {
    if (api) fn(api);
    else queue.push(fn);
  };
  frame.addEventListener('load', () => {
    const win = frame.contentWindow as (Window & { bootBauplan?: (tc: unknown) => void }) | null;
    if (!win?.bootBauplan) return;
    const tc: { data: unknown; hooks: unknown; api?: Api } = {
      data: { version: hooks.version?.() ?? '', game: daten.game, spr: daten.spr, lex: daten.lex, idle: daten.idle, port: daten.port, brakk: { g: (brakk as { s: { g: unknown } }).s.g } },
      hooks: {
        single: (s: MenuStart) => hooks.single(s),
        mpHost: () => hooks.mpHost(),
        mpJoin: (code: string) => hooks.mpJoin(code),
        mpLocal: (on: boolean) => hooks.mpLocal(on),
        mpPick: (f: FactionId | null) => hooks.mpPick(f),
        mpSetting: (key: 'map' | 'side' | 'overtime', value: string) => hooks.mpSetting(key, value),
        mpStart: () => hooks.mpStart(),
        mpCopy: () => hooks.mpCopy(),
        mpLeave: () => hooks.mpLeave(),
        music: () => hooks.music(),
        volume: (v: number) => hooks.volume(v),
        track: () => hooks.track(),
        exportMatches: () => hooks.exportMatches(),
        tutorial: () => hooks.tutorial(),
        sandbox: () => hooks.sandbox(),
        lexClose: () => hooks.lexClose?.(),
        confirm: () => hooks.confirm?.(),
        interact: () => hooks.interact(),
        click: () => {
          hooks.interact();
          hooks.click?.();
        },
        fullscreen: (): boolean => {
          const el = doc.documentElement;
          const p = doc.fullscreenElement ? doc.exitFullscreen?.() : el.requestFullscreen?.();
          p?.catch?.(() => undefined);
          return !!p;
        },
      },
    };
    win.bootBauplan(tc);
    api = tc.api ?? null;
    if (api) for (const fn of queue.splice(0)) fn(api);
    if (!frame.hidden) win.focus();
    doc.addEventListener('fullscreenchange', () => (tc as { fullState?: (on: boolean) => void }).fullState?.(!!doc.fullscreenElement));
  });
  root.append(frame);
  return {
    frame,
    title: () => run((a) => a.title()),
    menu: (tab) => run((a) => a.menu(tab)),
    select: (preset) => run((a) => a.select(preset)),
    sync: (state) => run((a) => a.sync(state)),
    lobby: (view, open = false) => run((a) => a.lobby(view ? JSON.parse(JSON.stringify(view)) : null, open)),
    lex: (tab) => run((a) => a.lex(tab)),
    lexEnd: () => run((a) => a.lexEnd()),
    state: () => api?.state() ?? null,
    focus: () => frame.contentWindow?.focus(),
    blur: () => {
      // Tasten gehören wieder dem Spiel: den Fokus aus dem Rahmen holen.
      if (doc.activeElement === frame) frame.blur();
      doc.defaultView?.focus();
    },
  };
}
