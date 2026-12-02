import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fitStage } from '../src/ui/stage';

describe('Titel-Bühne: ganzzahlige Skalierung', () => {
  it('rastet bei dpr 1 auf ganze Faktoren ein, die Bühne wächst bis an die Fensterränder', () => {
    assert.deepEqual(fitStage(1280, 720, 1), { scale: 1, width: 1280, height: 720 });
    assert.deepEqual(fitStage(1920, 1080, 1), { scale: 2, width: 960, height: 540 });
    assert.deepEqual(fitStage(1920, 950, 1), { scale: 1, width: 1920, height: 950 });
    assert.deepEqual(fitStage(2560, 1440, 1), { scale: 2, width: 1280, height: 720 });
    assert.deepEqual(fitStage(2880, 1620, 1), { scale: 3, width: 960, height: 540 });
  });

  it('bei dpr 2 in Schritten von 0,5 CSS-Pixel', () => {
    assert.deepEqual(fitStage(1440, 900, 2), { scale: 1.5, width: 960, height: 600 });
    assert.deepEqual(fitStage(1280, 720, 2), { scale: 1, width: 1280, height: 720 });
  });

  it('ein Logikpixel ist bei gebrochener Systemskalierung eine ganze Zahl Gerätepixel, wenn es passt', () => {
    // 1920×1080 bei 150 % = 1280×720 CSS-Pixel: zwei Gerätepixel je Logikpixel, bildfüllend
    assert.ok(Math.abs(fitStage(1280, 720, 1.5).scale * 1.5 - 2) < 1e-9);
    // 175 %: 1097×617 CSS-Pixel (gerundet) – trotzdem zwei Gerätepixel
    assert.ok(Math.abs(fitStage(1097, 617, 1.75).scale * 1.75 - 2) < 1e-9);
    assert.deepEqual([fitStage(1097, 617, 1.75).width, fitStage(1097, 617, 1.75).height], [960, 540]);
    // 125 %, Fenster nur wenig größer als die Bühne: kein ganzzahliger Schritt ab 1, also unverkleinert
    assert.deepEqual(fitStage(1100, 620, 1.25), { scale: 1, width: 1100, height: 620 });
  });

  it('kleine Fenster: Bühne nimmt die Fenstergröße an, nichts wird verkleinert', () => {
    assert.deepEqual(fitStage(390, 844, 3), { scale: 1, width: 390, height: 844 });
    assert.deepEqual(fitStage(844, 390, 3), { scale: 1, width: 844, height: 390 });
  });
});
