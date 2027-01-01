import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'www');

const WEB_FILES = [
  'index.html',
  'styles.css',
  'i18n.js',
  'icons.js',
  'storage.js',
  'app.js',
  'manifest.json',
  'sw.js',
  'icon.svg'
];

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

for (const file of WEB_FILES) {
  const src = path.join(rootDir, file);
  const dest = path.join(outDir, file);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required web asset: ${file}`);
  }
  fs.copyFileSync(src, dest);
}

console.log(`Prepared ${WEB_FILES.length} web assets in ${outDir}`);
