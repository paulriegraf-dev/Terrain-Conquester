import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { describe, it } from 'node:test';
import { FACTION_IDS } from '../src/data/factions';
import { KEYSTONE_OF, keystoneId } from '../src/data/keystones';
import { UNITS } from '../src/data/units';

// Die Übersicht zieht über die Porträts Sprite-Bilder nach, die nur der Bundler kennt (wie scripts/stammdaten.ts).
registerHooks({
  load: (url, context, next) => (/\.(webp|png|jpe?g|gif)$/i.test(url) ? { format: 'module', source: 'export default "";', shortCircuit: true } : next(url, context)),
});
const { COUNTER_FAST_SECONDS, COUNTER_HARD_SECONDS, COUNTER_TEXT, counterLevel, factionEntries } = await import('../src/ui/codex');
const { BAR_SEGMENTS, COUNTER_MAX_FAST, COUNTER_MAX_HARD, unitGroups, unitOrder, unitSheet } = await import('../src/ui/codexUnitData');

/** Einheiten-Ansicht der Übersicht (02.12.): Alles kommt aus den Spieldaten – jede Einheit erscheint, kein Feld bleibt leer. */
describe('Übersicht: Einheiten-Ansicht', () => {
  it('zeigt jede Einheit einer Fraktion genau einmal, Fabriken zuerst', () => {
    for (const f of FACTION_IDS) {
      const listed = unitOrder(f);
      const all = factionEntries(f).map((e) => e.unit);
      assert.deepEqual([...listed].sort(), [...all].sort(), `${f}: Liste und Einheiten weichen ab`);
      assert.equal(new Set(listed).size, listed.length, `${f}: Einheit doppelt`);
      for (const g of unitGroups(f)) assert.ok(g.name.length > 0 && g.units.length > 0, `${f}: leere Gruppe`);
    }
  });

  it('füllt für jede Einheit alle Felder', () => {
    for (const f of FACTION_IDS) {
      for (const unit of unitOrder(f)) {
        const s = unitSheet(f, unit);
        assert.ok(s.name && s.source && s.role, `${unit}: Kopf leer`);
        assert.ok(s.tags.length >= 3 && s.tags.every((t) => t.text), `${unit}: Tags`);
        assert.equal(s.bars.length, 5, `${unit}: fünf Balken`);
        for (const b of s.bars) assert.ok(b.text && b.filled >= 0 && b.filled <= BAR_SEGMENTS, `${unit}: Balken ${b.label}`);
        assert.ok(s.gear.title, `${unit}: Fabrik-Feld ohne Titel`);
        assert.ok(s.gateHint.includes('10:00'), `${unit}: Zeit-Tor`);
        if (KEYSTONE_OF[unit]) {
          assert.ok(s.keystone?.rule && s.keystone.rein && s.keystone.icon, `${unit}: Schlussstein`);
          // Im Feld steht der Kurztext; ohne ihn stünde dort die volle Regel und könnte überlaufen.
          assert.ok(s.keystone.short, `${unit}: Schlussstein ohne Kurztext (KEYSTONE_SHORT)`);
        }
      }
    }
  });

  it('teilt Konter nach den benannten Schwellen in hart und schnell', () => {
    assert.equal(COUNTER_HARD_SECONDS, 8);
    assert.equal(COUNTER_FAST_SECONDS, 16);
    assert.ok(COUNTER_TEXT[3].includes(`${COUNTER_HARD_SECONDS} s`) && COUNTER_TEXT[2].includes(`${COUNTER_FAST_SECONDS} s`));
    for (const f of FACTION_IDS) {
      for (const unit of unitOrder(f)) {
        const s = unitSheet(f, unit);
        assert.ok(s.beats.hard.length <= COUNTER_MAX_HARD && s.beats.fast.length <= COUNTER_MAX_FAST);
        for (const p of s.beats.hard) assert.equal(counterLevel(UNITS[unit], UNITS[p.unit]), 3, `${unit} → ${p.unit}`);
        for (const p of s.beats.fast) assert.equal(counterLevel(UNITS[unit], UNITS[p.unit]), 2, `${unit} → ${p.unit}`);
        for (const p of s.fears.hard) assert.equal(counterLevel(UNITS[p.unit], UNITS[unit]), 3, `${p.unit} → ${unit}`);
        for (const p of [...s.beats.hard, ...s.beats.fast, ...s.fears.hard, ...s.fears.fast]) assert.notEqual(p.faction, f, `${unit}: eigener Verband als Konter`);
      }
    }
  });

  it('kennt gekaufte Schlusssteine der laufenden Partie (auch für Gerufene der Linie)', () => {
    const line = KEYSTONE_OF.specialMeadow!.line;
    const bought = { [keystoneId(line)]: 2 };
    assert.equal(unitSheet('terraformer', 'specialMeadow', bought).keystone?.boughtAt, 2);
    assert.equal(unitSheet('terraformer', line, bought).keystone?.boughtAt, 2);
    assert.equal(unitSheet('terraformer', 'wardForest', bought).keystone?.boughtAt, undefined);
  });
});
