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
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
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

// ---- per-profile browser checks ----
for (const prof of PROFILES) {
  const ctx = await browser.newContext(prof.opts);
  // Until T2/T3 remove the CDN, the page references cdn.jsdelivr.net (Tailwind, Motion, Lenis).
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
    hero: !!i.closest('.hero-photo') })));
  check(`T1 [${prof.label}] every img has src, width, height, alt`, imgs.length > 0 && imgs.every(i => i.src && i.w && i.h && i.alt !== null), JSON.stringify(imgs.filter(i => !(i.src && i.w && i.h && i.alt !== null))));
  const hero = imgs.filter(i => i.hero);
  check(`T1 [${prof.label}] hero img: fetchpriority=high, no loading attr, preload matches`,
    hero.length === 1 && hero[0].fp === 'high' && hero[0].loading === null
    && await page.$$eval('link[rel=preload][as=image]', ls => ls.map(l => l.getAttribute('href'))).then(h => h.includes(hero[0].src)));
  const below = imgs.filter(i => !i.hero && i.fp !== 'high' && i.loading === 'lazy');
  const eager = imgs.filter(i => !i.hero && i.loading !== 'lazy').map(i => i.src);
  check(`T1 [${prof.label}] below-hero images lazy + async (only header logo and hero badge eager)`,
    below.every(i => i.dec === 'async') && eager.sort().join() === ['assets/img/logo.svg', 'assets/odop-logo.png'].join(), eager.join());
  check(`T1 [${prof.label}] no console or page errors from our code`, errors.length === 0, errors.join(' | '));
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
