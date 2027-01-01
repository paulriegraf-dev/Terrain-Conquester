/**
 * Baut das Spiel zu EINER HTML-Datei (alles eingebettet, läuft offline per Doppelklick):
 *   dist/index.html     – vollständige Seite zum lokalen Öffnen
 *   dist/vorposten.html – dieselbe Seite ohne <html>/<head>-Rahmen (zum Veröffentlichen als Artifact)
 */
import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { simSourceHash } from './simSource.mjs';

// Daten des Bauplan-Menüs aus den Spieldaten neu schreiben (Karten, Einheiten, Kniffe, Schlusssteine).
await import('./menue-daten.mjs');

const MIME = { '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };

/** CSS in einem Stück: lokale `@import "./x.css";` einsetzen und `url(../assets/…)` als Daten-URL einbetten. */
async function bundleCss(file) {
  let css = await readFile(file, 'utf8');
  for (const m of [...css.matchAll(/@import\s+["']\.\/([^"']+)["'];/g)]) {
    const part = await bundleCss(join(dirname(file), m[1]));
    css = css.replace(m[0], () => part);
  }
  for (const m of new Set([...css.matchAll(/url\(["']?(\.\.\/assets\/[^"')]+)["']?\)/g)].map((x) => x[1]))) {
    const data = await readFile(join(dirname(file), m));
    const uri = `data:${MIME[extname(m)]};base64,${data.toString('base64')}`;
    css = css.replaceAll(new RegExp(`url\\(["']?${m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']?\\)`, 'g'), () => `url(${uri})`);
  }
  return css;
}

const result = await build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: true,
  write: false,
  legalComments: 'none',
  loader: { '.mp3': 'dataurl', '.png': 'dataurl', '.webp': 'dataurl', '.woff2': 'dataurl', '.html': 'text' },
  define: { __SIM_SOURCE__: JSON.stringify(simSourceHash()) },
});
const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = (await bundleCss('src/styles.css')) + '\n' + (await bundleCss('src/pult.css'));
const template = await readFile('index.html', 'utf8');

const styleTag = `<style>\n${css}</style>`;
const scriptTag = `<script type="module">\n${js}</script>`;
const full = template
  .replace('<link rel="stylesheet" href="src/styles.css">', () => styleTag)
  .replace('<link rel="stylesheet" href="src/pult.css">\n', '')
  .replace('<script type="module" src="build/app.js"></script>', () => scriptTag);
if (full.includes('src/styles.css') || full.includes('src/pult.css') || full.includes('build/app.js')) {
  throw new Error('index.html: Platzhalter für CSS/JS nicht gefunden');
}

// Variante ohne Dokument-Rahmen: Kopf-Inhalte (ohne charset/viewport) + Body-Inhalt.
const head = full.match(/<head>([\s\S]*?)<\/head>/)[1]
  .replace(/<meta charset="utf-8">\s*/, '')
  .replace(/<meta name="viewport"[^>]*>\s*/, '');
const body = full.match(/<body>([\s\S]*?)<\/body>/)[1];
const fragment = `${head.trim()}\n${body.trim()}\n`;

await mkdir('dist', { recursive: true });
await writeFile('dist/index.html', full);
await writeFile('dist/vorposten.html', fragment);
const kb = (s) => `${(Buffer.byteLength(s) / 1024).toFixed(0)} KB`;
console.log(`dist/index.html (${kb(full)}) und dist/vorposten.html (${kb(fragment)}) gebaut.`);
