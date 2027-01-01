/** Bündelt scripts/menueDaten.ts (Bild-Importe der Spieldaten leer) und führt es aus: schreibt die Daten des Bauplan-Menüs. */
import { build } from 'esbuild';
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

await mkdir('build', { recursive: true });
await build({
  entryPoints: ['scripts/menueDaten.ts'], bundle: true, platform: 'node', format: 'esm', outfile: 'build/menueDaten.mjs', logLevel: 'error',
  loader: { '.png': 'empty', '.webp': 'empty', '.mp3': 'empty', '.woff2': 'empty', '.html': 'empty' },
  define: { __SIM_SOURCE__: '"menue"' },
});
await import(pathToFileURL(resolve('build/menueDaten.mjs')).href + `?t=${Date.now()}`);
