import type { CodexState } from '../codex';
import { lexikonData } from './lexikonData';
import { createLexikon } from './lexikonView';

/**
 * Übersicht (F1), Fassung 10.12. – Einstieg für game.ts (ersetzt die DOM-Übersicht vom 02.12.). Die Ansicht entsteht beim
 * ersten Öffnen in #codex und bleibt; Zeichenschleife und Fenster-Listener laufen nur, solange sie offen ist.
 */
interface LexikonView {
  show(state: CodexState, sheets?: ReturnType<typeof lexikonData>['sheets']): void;
  hide(): void;
  key(key: string): boolean;
  state(): { unit: string | null; sub: string; faction: string; ready: boolean };
}

let view: LexikonView | null = null;
let onClose: (() => void) | null = null;

/** Übersicht zeigen bzw. auf den Zustand bringen. `close`: Schließen-Knopf in der Übersicht. */
export function showCodex(doc: Document, state: CodexState, close: () => void): void {
  onClose = close;
  const bought = state.bought ?? {};
  if (!view) {
    const root = doc.getElementById('codex')!;
    view = createLexikon(root, { close: () => onClose?.() }, lexikonData(bought)) as LexikonView;
    view.show(state);
  } else view.show(state, lexikonData(bought).sheets);
}

/** Übersicht schließt: Zeichenschleife und Fenster-Listener enden. */
export function hideCodex(): void {
  view?.hide();
}

/** Tasten der Übersicht (kleingeschrieben wie in game.ts): true = verbraucht. */
export function codexKey(key: string): boolean {
  return view?.key(key) ?? false;
}

/** Für Tests im Browser: was die Übersicht gerade zeigt. */
export function codexViewState(): ReturnType<LexikonView['state']> | null {
  return view?.state() ?? null;
}
