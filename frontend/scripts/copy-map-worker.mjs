// MapLibre runs its tile work in a separate module worker. The bundler does not emit it,
// so copy the library's own files to public/ where the browser can load them.
import {copyFileSync, mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const source = new URL('../node_modules/maplibre-gl/dist/', import.meta.url);
const target = new URL('../public/maplibre/', import.meta.url);
mkdirSync(fileURLToPath(target), {recursive: true});
for (const name of ['maplibre-gl-worker.mjs', 'maplibre-gl-shared.mjs']) {
  copyFileSync(fileURLToPath(new URL(name, source)), fileURLToPath(new URL(name, target)));
}
