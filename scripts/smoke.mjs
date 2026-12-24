// Ouvre la page dans Chrome sans écran et échoue si elle affiche une erreur ou ne démarre pas.
import puppeteer from 'puppeteer-core';

const url = process.argv[2] || 'http://localhost:8080/';
const ready = process.env.READY || 'body';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
const problems = [];
page.on('pageerror', e => problems.push('Erreur JavaScript : ' + e.message));
// resource failures are reported with their address by the two handlers below
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|GPU stall|GL Driver/.test(m.text())) problems.push('Console : ' + m.text()); });
page.on('requestfailed', r => { if (!/favicon|fonts\.g/.test(r.url())) problems.push('Requête échouée : ' + r.url()); });
page.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) problems.push(`HTTP ${r.status()} : ${r.url()}`); });

await page.goto(url, { waitUntil: 'load', timeout: 60000 });
try { await page.waitForSelector(ready, { timeout: 45000 }); }
catch { problems.push(`La page n'a pas démarré : « ${ready} » absent après 45 s`); }
await new Promise(r => setTimeout(r, 4000));
await browser.close();

if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log('Test de chargement réussi : la scène 3D démarre sans erreur.');
