// Vérifie que la page est complète avant le déploiement : HTML, fichiers locaux, syntaxe JavaScript.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const errors = [];
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

if (!/^<!DOCTYPE html>/i.test(html.trim())) errors.push('index.html doit commencer par <!DOCTYPE html>');
if (!/<title>[^<]+<\/title>/.test(html)) errors.push('index.html n\'a pas de <title>');

// every local src/href must point to a file in the repository
for (const m of html.matchAll(/\b(?:src|href)="([^"]+)"/g)) {
  const ref = m[1];
  if (/^(https?:|mailto:|tel:|#|data:)/.test(ref)) continue;
  if (!fs.existsSync(path.join(root, ref.split(/[?#]/)[0]))) errors.push(`Fichier introuvable : ${ref}`);
}

// import map must be valid JSON
for (const m of html.matchAll(/<script type="importmap">([\s\S]*?)<\/script>/g)) {
  try { JSON.parse(m[1]); } catch (e) { errors.push('Import map invalide : ' + e.message); }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'check-'));
const checkJs = (code, name, module) => {
  const f = path.join(tmp, name + (module ? '.mjs' : '.cjs'));
  fs.writeFileSync(f, code);
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); }
  catch (e) { errors.push(`Erreur de syntaxe dans ${name} :\n${e.stderr}`); }
};

// inline classic scripts
let n = 0;
for (const m of html.matchAll(/<script(?![^>]*\b(?:src|type="(?:importmap|module|application\/json)"))[^>]*>([\s\S]*?)<\/script>/g)) {
  if (m[1].trim()) checkJs(m[1], `script-inline-${++n}`, false);
}

// local JS files and the assets they load
for (const f of fs.readdirSync(root).filter(f => f.endsWith('.js'))) {
  const code = fs.readFileSync(path.join(root, f), 'utf8');
  checkJs(code, f, /^\s*import\s/m.test(code));
  for (const a of code.matchAll(/['"`](assets\/[\w.\-/]+)['"`]/g)) {
    if (!fs.existsSync(path.join(root, a[1]))) errors.push(`${f} charge ${a[1]}, introuvable`);
  }
}

if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('Vérification réussie : HTML, fichiers locaux et JavaScript sont valides.');
