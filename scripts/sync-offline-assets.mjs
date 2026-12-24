import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const nm = path.join(root, 'node_modules');
const pub = path.join(root, 'public');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function copyFileIfExists(src, dest) {
  if (!fs.existsSync(src)) return false;
  ensureDir(path.dirname(dest));
  fs.copyFileSync(src, dest);
  return true;
}

function copyDirIfExists(src, dest) {
  if (!fs.existsSync(src)) return false;
  ensureDir(dest);
  fs.cpSync(src, dest, { recursive: true, force: true });
  return true;
}

// SQLite WASM for offline browser/jeep-sqlite execution
copyFileIfExists(
  path.join(nm, 'sql.js', 'dist', 'sql-wasm.wasm'),
  path.join(pub, 'assets', 'sql-wasm.wasm')
);

// pdf.js legacy worker + cmaps + standard fonts bundled locally for offline PDF parsing
const pdfLegacyWorkerMin = path.join(nm, 'pdfjs-dist', 'legacy', 'build', 'pdf.worker.min.mjs');
const pdfLegacyWorker = path.join(nm, 'pdfjs-dist', 'legacy', 'build', 'pdf.worker.mjs');
if (!copyFileIfExists(pdfLegacyWorkerMin, path.join(pub, 'pdfjs', 'pdf.worker.min.mjs'))) {
  copyFileIfExists(pdfLegacyWorker, path.join(pub, 'pdfjs', 'pdf.worker.min.mjs'));
}
copyDirIfExists(path.join(nm, 'pdfjs-dist', 'cmaps'), path.join(pub, 'pdfjs', 'cmaps'));
copyDirIfExists(
  path.join(nm, 'pdfjs-dist', 'standard_fonts'),
  path.join(pub, 'pdfjs', 'standard_fonts')
);
