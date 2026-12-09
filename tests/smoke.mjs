// Cumulative smoke test. Zero dependencies except Playwright, which is resolved
// from the global install (it is deliberately not in package.json).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); }
catch {
  const root = execSync('npm root -g').toString().trim();
  ({ chromium } = createRequire(path.join(root, 'x.js'))('playwright'));
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon' };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!(f === ROOT || f.startsWith(ROOT + path.sep)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + detail}`); };

const CDN = /^https?:\/\/cdn\.jsdelivr\.net\//;
const PROFILES = [
  { label: 'desktop 1440x900', opts: { viewport: { width: 1440, height: 900 } } },
  { label: 'mobile 390x664', opts: { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true } },
  { label: 'reduced motion', opts: { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' } },
];

const browser = await chromium.launch();

// ---- static checks (no browser) ----
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
check('T1 index.html < 140 KB', Buffer.byteLength(html) < 140 * 1024, String(Buffer.byteLength(html)));
check('T1 no data:image string > 2 KB', !/data:image[^"'\s)]{2048,}/.test(html));
check('T1 no "var IMG" and no data-img attribute', !/var IMG/.test(html) && !/data-img/.test(html));
const stub = fs.readFileSync(path.join(ROOT, 'bekhoj_landing_concept.html'), 'utf8');
check('T1 concept file is a < 1 KB redirect stub',
  Buffer.byteLength(stub) < 1024 && /name="robots" content="noindex"/.test(stub) && /rel="canonical" href=".\/"/.test(stub)
  && /http-equiv="refresh" content="0;url=.\/"/.test(stub) && /<a href=".\/">/.test(stub));
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
check('T1 package.json private with test script', pkg.private === true && pkg.scripts.test === 'node tests/smoke.mjs');
check('T1 .gitignore has node_modules/', /^node_modules\/$/m.test(fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8')));
check('T1 saree, logo and partner image files exist',
  ['pink', 'blue', 'yellow', 'purple', 'magenta', 'mustard'].every(k => fs.existsSync(path.join(ROOT, `assets/img/saree-${k}.jpg`)))
  && ['assets/img/logo.svg', 'assets/odop-logo.png', 'assets/shoppre-logo.png'].every(f => fs.existsSync(path.join(ROOT, f))));

// ---- T2: precompiled Tailwind ----
const pkgDev = pkg.devDependencies || {};
check('T2 no @tailwindcss/browser script and no text/tailwindcss style', !/@tailwindcss\/browser/.test(html) && !/type="text\/tailwindcss"/.test(html));
check('T2 head links assets/css/styles.css', /<link rel="stylesheet" href="assets\/css\/styles\.css">/.test(html));
check('T2 tailwindcss and @tailwindcss/cli pinned exactly 4.3.5, lockfile committed',
  pkgDev.tailwindcss === '4.3.5' && pkgDev['@tailwindcss/cli'] === '4.3.5' && fs.existsSync(path.join(ROOT, 'package-lock.json')));
check('T2 build:css script defined', /tailwindcss .*src\/styles\.css .*assets\/css\/styles\.css .*--minify/.test(pkg.scripts['build:css'] || ''));
const cssSize = fs.statSync(path.join(ROOT, 'assets/css/styles.css')).size;
check('T2 assets/css/styles.css < 60 KB', cssSize < 60 * 1024, String(cssSize));
check('T2 loom CSS stays inline', /<style>[\s\S]*\.loom[\s\S]*<\/style>/.test(html));
check('T2 no undefined arrow-nudge / hang-col classes', !/arrow-nudge|hang-col/.test(html));
// Layout baseline recorded from the pre-change page (d2f8c2c, Tailwind browser build), 1440x900, reduced motion.
const LAYOUT_BASELINE = { '#sarees': 1196, '#weaves': 2771, '#story': 4492, '#help': 5322, '#faq': 6272, '#cta': 7318, footer: 7874 };
const LAYOUT_TOLERANCE = 0.02;

// ---- per-profile browser checks ----
for (const prof of PROFILES) {
  const ctx = await browser.newContext(prof.opts);
  // Until T3 removes the CDN, the page references cdn.jsdelivr.net (Motion, Lenis).
  // That host is blocked in the sandbox, so we abort those requests and ignore the console
  // errors they cause (ERR_FAILED / blocked-by-client on that URL). Errors from our own code still fail.
  await ctx.route(CDN, r => r.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => {
    if (m.type() !== 'error') return;
    const src = m.location()?.url || '';
    if (CDN.test(src)) return; // console error whose source is a blocked CDN request
    errors.push('console: ' + m.text() + ' ' + src);
  });
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForTimeout(500);
  const imgs = await page.$$eval('img', els => els.map(i => ({ src: i.getAttribute('src'), w: i.getAttribute('width'), h: i.getAttribute('height'),
    alt: i.getAttribute('alt'), loading: i.getAttribute('loading'), dec: i.getAttribute('decoding'), fp: i.getAttribute('fetchpriority'),
    hero: !!i.closest('.hero-photo'), above: !!i.closest('header, main > section:first-of-type') })));
  check(`T1 [${prof.label}] every img has src, width, height, alt`, imgs.length > 0 && imgs.every(i => i.src && i.w && i.h && i.alt !== null), JSON.stringify(imgs.filter(i => !(i.src && i.w && i.h && i.alt !== null))));
  const hero = imgs.filter(i => i.hero);
  check(`T1 [${prof.label}] hero img: fetchpriority=high, no loading attr, preload matches`,
    hero.length === 1 && hero[0].fp === 'high' && hero[0].loading === null
    && await page.$$eval('link[rel=preload][as=image]', ls => ls.map(l => l.getAttribute('href'))).then(h => h.includes(hero[0].src)));
  const lazyOk = i => i.loading === 'lazy' && i.dec === 'async';
  const notLazy = imgs.filter(i => !i.hero && !i.above && !lazyOk(i)).map(i => i.src);
  const aboveEager = imgs.filter(i => !i.hero && i.above && i.loading === 'lazy').map(i => i.src);
  check(`T1 [${prof.label}] images outside header/hero section are lazy + async; those inside are not lazy`,
    notLazy.length === 0 && aboveEager.length === 0, `not lazy: ${notLazy.join()} | lazy above fold: ${aboveEager.join()}`);
  // scroll through the whole page so every lazy image loads, then verify they decoded
  const total = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < total + 600; y += 600) { await page.evaluate(v => window.scrollTo(0, v), y); await page.waitForTimeout(80); }
  await page.waitForTimeout(500);
  const broken = await page.$$eval('img', els => els.filter(i => i.getClientRects().length > 0 && !(i.complete && i.naturalWidth > 0)).map(i => i.getAttribute('src')));
  // (images in display:none containers, e.g. the CTA photo on mobile, are never fetched by lazy loading, so they are excluded)
  check(`T1 [${prof.label}] every img complete with naturalWidth > 0 after scrolling`, broken.length === 0, broken.join());
  check(`T1 [${prof.label}] no console or page errors from our code`, errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// ---- T2: styles work with the CDN blocked; layout matches the pre-change baseline ----
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await ctx.route(CDN, r => r.abort());
  const page = await ctx.newPage();
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForTimeout(800);
  const m = await page.evaluate(sels => ({
    font: getComputedStyle(document.body).fontFamily, bg: getComputedStyle(document.body).backgroundColor,
    maxw: getComputedStyle(document.querySelector('.max-w-6xl')).maxWidth, h1: getComputedStyle(document.querySelector('h1')).fontFamily,
    tops: Object.fromEntries(sels.map(s => [s, Math.round(document.querySelector(s).getBoundingClientRect().top + scrollY)])),
  }), Object.keys(LAYOUT_BASELINE));
  check('T2 [jsDelivr blocked] body font-family starts "DM Sans"', m.font.startsWith('"DM Sans"'), m.font);
  check('T2 [jsDelivr blocked] body background rgb(250, 247, 241)', m.bg === 'rgb(250, 247, 241)', m.bg);
  check('T2 [jsDelivr blocked] first .max-w-6xl max-width is 1152px', m.maxw === '1152px', m.maxw);
  check('T2 [jsDelivr blocked] hero H1 font-family starts Fraunces', m.h1.startsWith('Fraunces'), m.h1);
  const off = Object.entries(LAYOUT_BASELINE).filter(([k, v]) => Math.abs(m.tops[k] - v) / v > LAYOUT_TOLERANCE).map(([k, v]) => `${k}: ${m.tops[k]} vs ${v}`);
  check(`T2 layout offsetTop within ${LAYOUT_TOLERANCE * 100}% of pre-change baseline`, off.length === 0, off.join('; ') + ' ' + JSON.stringify(m.tops));
  await ctx.close();
}

// ---- JS disabled: every image loads ----
{
  const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
  await ctx.route(CDN, r => r.abort());
  const page = await ctx.newPage();
  await page.goto(BASE + '/', { waitUntil: 'load' });
  // lazy images only load near the viewport; with JS off we cannot scroll, so use a very tall viewport
  await page.setViewportSize({ width: 1440, height: 30000 });
  await page.waitForTimeout(1500);
  const bad = await page.$$eval('img', els => els.filter(i => !(i.complete && i.naturalWidth > 0)).map(i => i.getAttribute('src')));
  check('T1 [JS disabled] every img has naturalWidth > 0', bad.length === 0, bad.join());
  await ctx.close();
}

// ---- concept redirect ----
{
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(BASE + '/bekhoj_landing_concept.html');
  await page.waitForURL(u => new URL(u).pathname === '/', { timeout: 5000 }).catch(() => {});
  check('T1 concept file redirects to /', new URL(page.url()).pathname === '/', page.url());
  await ctx.close();
}

await browser.close();
server.close();
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
