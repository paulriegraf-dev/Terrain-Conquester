import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { LocalRoom, STALE_MS, isStale } from '../src/net/roomBase';
import type { RoomStatus } from '../src/net/roomBase';
import type { NetMsg } from '../src/net/protocol';

/**
 * Raum (22.11.): Eine halbtote Verbindung (seit STALE_MS nichts mehr) darf ein neu anklopfender
 * Mitspieler ersetzen – sonst hieße es „Raum voll“, bis das späte `close` kommt.
 *
 * Die Uhr der Räume steht, bis der Test sie vorstellt, und gewartet wird auf das Ereignis statt auf feste Zeiten: Auf einem
 * ausgelasteten Rechner reichten 50 ms nicht, und die offenen Kanäle hielten den gescheiterten Test danach ewig am Leben.
 */
(globalThis as unknown as { window: unknown }).window ??= globalThis;
const realNow = performance.now.bind(performance);
let clock = 1000;
Object.defineProperty(performance, 'now', { value: () => clock, configurable: true });
after(() => Object.defineProperty(performance, 'now', { value: realNow, configurable: true }));

/** Wartet, bis `ok` gilt – höchstens 20 s, dann schlägt der Test mit `what` fehl. */
async function until(what: string, ok: () => boolean): Promise<void> {
  const end = Date.now() + 20_000;
  while (!ok()) {
    if (Date.now() > end) assert.fail(`nicht eingetreten: ${what}`);
    await new Promise((r) => setTimeout(r, 10));
  }
}

function room(role: 'host' | 'guest', code: string) {
  const log: { status: RoomStatus[]; msgs: NetMsg[] } = { status: [], msgs: [] };
  const r = new LocalRoom(role, code, { status: (s) => log.status.push(s), message: (m) => log.msgs.push(m) });
  return { r, log };
}

describe('Raum: halbtote Verbindung', () => {
  it('isStale erst nach STALE_MS', () => {
    assert.equal(isStale(1000, 1000 + STALE_MS), false);
    assert.equal(isStale(1000, 1001 + STALE_MS), true);
  });

  it('ein zweiter Gast wird abgewiesen, solange der erste lebt – und ersetzt ihn, wenn nichts mehr kommt', async () => {
    const code = `T${Math.floor(Math.random() * 1e6)}`;
    // Horcht mit: Wie oft hat ein Gast geklopft?
    const ear = new BroadcastChannel(`terrain-conquester-${code}`);
    let knocks = 0;
    ear.onmessage = (ev: MessageEvent) => { if ((ev.data as { kind: string }).kind === 'knock') knocks++; };
    const rooms = [room('host', code), room('guest', code)];
    try {
      const [host, a] = rooms as [(typeof rooms)[0], (typeof rooms)[0]];
      await until('A verbunden', () => host.r.status === 'connected' && a.r.status === 'connected');
      knocks = 0;
      const b = room('guest', code);
      rooms.push(b);
      await until('B klopft zum zweiten Mal', () => knocks >= 2); // das erste Klopfen ist damit beantwortet – oder eben nicht
      assert.equal(b.r.status, 'connecting', 'Raum voll');
      // A verstummt (Leitung still tot, kein „bye“): Zeit vorspulen.
      clock += STALE_MS + 1000;
      await until('B ersetzt A', () => b.r.status === 'connected');
      host.r.send({ k: 'bye' });
      await until('Nachricht kommt an', () => b.log.msgs.length > 0);
      assert.equal(b.log.msgs.length, 1, 'Nachrichten gehen an B');
      assert.equal(a.log.msgs.length, 0);
    } finally {
      for (const x of rooms) x.r.close();
      ear.close();
    }
  });
});
