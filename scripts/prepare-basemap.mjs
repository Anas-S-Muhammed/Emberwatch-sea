// Keep real Natural Earth geometry, remove unused attributes for the browser.
// Regenerate after replacing data/countries.geojson with a trusted revision.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const countries = JSON.parse(readFileSync(root + 'data/countries.geojson', 'utf8'));
const lean = {type: 'FeatureCollection', features: countries.features.map(f => ({
  type: 'Feature', properties: {name: f.properties.ADMIN}, geometry: f.geometry,
}))};
mkdirSync(root + 'frontend/public/geography', {recursive: true});
writeFileSync(root + 'frontend/public/geography/countries.geojson', JSON.stringify(lean));
console.log(`Prepared ${lean.features.length} Natural Earth country features.`);
