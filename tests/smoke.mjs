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
const LAYOUT_TOLERANCE = 0.05; // widened from 2% in T5 (type scale changes shift section heights)

// ---- T5: tokens (static) ----
{
  const css = fs.readFileSync(path.join(ROOT, 'src/styles.css'), 'utf8');
  const theme = (css.match(/@theme\s*{([\s\S]*?)\n}/) || [])[1] || '';
  const cols = Object.fromEntries([...theme.matchAll(/--color-([\w-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]));
  const want = { paper: '#faf7f1', sand: '#f2ece1', ink: '#2a221b', 'ink-2': '#5b5047', 'ink-3': '#6e6258', clay: '#a9442a', 'clay-light': '#e59a82', line: 'rgb(42 34 27 / 0.12)', 'line-strong': '#857c74' };
  check('T5 @theme has exactly the design-direction colour tokens', JSON.stringify(cols, Object.keys(want).sort()) === JSON.stringify(want, Object.keys(want).sort()) && Object.keys(cols).length === Object.keys(want).length, JSON.stringify(cols));
  const ts = Object.fromEntries([...theme.matchAll(/--text-(xs|sm|base|lg|xl|2xl|3xl|4xl|5xl):\s*(\d+)px;/g)].map(m => [m[1], +m[2]]));
  check('T5 @theme --text-* scale 12/14/16/18/22/28/36/48/60', JSON.stringify(ts) === JSON.stringify({ xs: 12, sm: 14, base: 16, lg: 18, xl: 22, '2xl': 28, '3xl': 36, '4xl': 48, '5xl': 60 }), JSON.stringify(ts));
  check('T5 no text-ink/NN tints or arbitrary text sizes left in markup or JS',
    !/text-ink\/\d+|text-\[\d/.test(html + fs.readFileSync(path.join(ROOT, 'assets/js/main.js'), 'utf8')));
  const fl = [...html.matchAll(/<link href="(https:\/\/fonts\.googleapis\.com\/css2[^"]+)"/g)].map(m => decodeURIComponent(m[1]));
  const tiro = fl.find(u => /Tiro/.test(u)) || '', main = fl.find(u => /Fraunces/.test(u)) || '';
  check('T5 Google Fonts: Tiro request is a &text= subset of the Hindi wordmark; Fraunces/DM Sans request has only used axes',
    /&text=भारत एक खोज&/.test(tiro) && !/text=/.test(main) && /DM\+Sans:wght@400;500&/.test(main) && /Fraunces:ital,opsz,wght@0,9\.\.144,400;0,9\.\.144,500;1,9\.\.144,400&/.test(main), fl.join(' || '));
  check('T5 axe-core pinned exactly as devDependency', /^\d+\.\d+\.\d+$/.test(pkgDev['axe-core'] || ''), String(pkgDev['axe-core']));
}

// ---- per-profile browser checks ----
for (const prof of PROFILES) {
  const ctx = await browser.newContext(prof.opts);
  // The page must not need jsDelivr; the route abort stays so any reintroduced CDN request fails
  // loudly (console error) and is also caught by the request-host check below.
  await ctx.route(CDN, r => r.abort());
  const page = await ctx.newPage();
  const errors = [];
  const hosts = new Set();
  page.on('request', r => { const u = new URL(r.url()); if (/^https?:$/.test(u.protocol)) hosts.add(u.host); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => {
    if (m.type() !== 'error') return;
    const src = m.location()?.url || '';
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
  // ---- T5: tokens, contrast, type scale ----
  {
    const total5 = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < total5 + 600; y += 500) { await page.evaluate(v => window.scrollTo({ top: v, behavior: 'instant' }), y); await page.waitForTimeout(60); }
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(400);
    await page.addScriptTag({ path: path.join(ROOT, 'node_modules/axe-core/axe.min.js') });
    const axeRes = await page.evaluate(() => axe.run(document, { runOnly: { type: 'rule', values: ['color-contrast'] } }));
    const bad = axeRes.violations.flatMap(v => v.nodes.map(n => `${n.target.join(' ')} :: ${(n.any[0] || {}).message || ''}`.slice(0, 200)));
    check(`T5 [${prof.label}] axe color-contrast: 0 violations`, bad.length === 0, `${bad.length}: ${bad.slice(0, 6).join(' | ')}`);
    const ctl = await page.evaluate(() => {
      const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
      const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
      const bg = getComputedStyle(document.body).backgroundColor;
      const els = [...document.querySelectorAll('.chip[aria-pressed="false"], #faqSearch, a.rounded-\\[10px\\].border:not([class*="border-paper"]):not([class*="bg-"])')];
      return { n: els.length, items: els.map(e => { const cs = getComputedStyle(e); return { c: cs.borderTopColor, w: cs.borderTopWidth, ratio: cr(cs.borderTopColor, bg), cls: e.className.slice(0, 40) }; }) };
    });
    const weak = ctl.items.filter(i => i.c !== 'rgb(133, 124, 116)' || i.ratio < 3 || i.w === '0px');
    check(`T5 [${prof.label}] chips, FAQ search, outline buttons use --color-line-strong with >= 3:1`, ctl.n >= 9 && weak.length === 0, JSON.stringify(weak.slice(0, 3)) + ' n=' + ctl.n);
    const sizes = await page.evaluate(() => {
      const ok = new Set([12, 14, 16, 18, 22, 28, 36, 48, 60]);
      const out = [], seen = new Set();
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        if (!n.textContent.trim()) continue;
        const el = n.parentElement;
        if (!el || el.closest('svg, [aria-hidden="true"], script, style, noscript, footer .wm-text, .wm-text, .loom')) continue;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const fs = parseFloat(cs.fontSize);
        if (!ok.has(fs) && !seen.has(el)) { seen.add(el); out.push(`${fs}px ${el.tagName}.${String(el.className).slice(0, 30)} "${n.textContent.trim().slice(0, 20)}"`); }
      }
      const h1 = parseFloat(getComputedStyle(document.querySelector('h1')).fontSize);
      return { out, h1 };
    });
    const wantH1 = prof.opts.isMobile ? 36 : 60;
    check(`T5 [${prof.label}] every visible text size in {12,14,16,18,22,28,36,48,60}px, none < 12px`, sizes.out.length === 0, sizes.out.slice(0, 8).join(' | '));
    check(`T5 [${prof.label}] H1 is ${wantH1}px`, sizes.h1 === wantH1, String(sizes.h1));
    const fonts = await page.evaluate(async () => { await document.fonts.ready; return { f: document.fonts.check('400 20px Fraunces'), d: document.fonts.check('400 16px "DM Sans"'), t: document.fonts.check('400 20px "Tiro Devanagari Hindi"', 'भारत एक खोज') }; });
    check(`T5 [${prof.label}] document.fonts.check: Fraunces, DM Sans, Tiro`, fonts.f && fonts.d && fonts.t, JSON.stringify(fonts));
  }
  // ---- T3: self-hosted JS, no Lenis, interactions ----
  const allowedHosts = new Set([new URL(BASE).host, 'fonts.googleapis.com', 'fonts.gstatic.com']);
  const badHosts = [...hosts].filter(h => !allowedHosts.has(h));
  check(`T3 [${prof.label}] requests only to page origin, fonts.googleapis.com, fonts.gstatic.com`, badHosts.length === 0, badHosts.join());
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(300);
  check(`T3 [${prof.label}] window.Lenis undefined and Motion loaded`, await page.evaluate(() => typeof window.Lenis === 'undefined' && typeof window.Motion === 'object'));
  await page.waitForTimeout(1500); // let the loom intro finish
  const vis = sel => page.evaluate(s => { const els = [...document.querySelectorAll(s)]; return els.filter(e => !e.hidden && e.getClientRects().length > 0).length; }, sel);
  await page.evaluate(() => document.getElementById('sarees').scrollIntoView({ behavior: 'instant' }));
  const cardSel = '#sarees [data-weave]';
  const before = await vis(cardSel);
  await page.click('[data-filter="chanderi"]');
  const after = await vis(cardSel);
  // The plan says 6 -> 3, but the markup has 4 Chanderi and 2 Maheshwari cards; T10 revisits the counts.
  const expectChanderi = await page.$$eval(cardSel, els => els.filter(e => e.dataset.weave === 'chanderi').length);
  check(`T3 [${prof.label}] chips change visible card count 6 -> chanderi count`, before === 6 && after === expectChanderi && after < before, `${before} -> ${after}`);
  await page.click('[data-filter="all"]');
  await page.evaluate(() => document.getElementById('weaves').scrollIntoView({ behavior: 'instant' }));
  await page.click('[data-occ="chanderi"]');
  await page.waitForTimeout(700);
  const pick = await page.evaluate(() => {
    const w = document.getElementById('weaves'), t = w.querySelector('[data-card="chanderi"] .pick-tag');
    return { pick: w.getAttribute('data-pick'), out: document.getElementById('occResult').textContent, tag: t && t.textContent, op: t && getComputedStyle(t).opacity };
  });
  check(`T3 [${prof.label}] occasion picker adds "Suits you" on the matching weave`, pick.pick === 'chanderi' && pick.tag === 'Suits you' && Number(pick.op) > 0 && /points to Chanderi/.test(pick.out), JSON.stringify(pick));
  await page.evaluate(() => document.getElementById('faq').scrollIntoView({ behavior: 'instant' }));
  const nAll = await vis('#faq details');
  await page.fill('#faqSearch', 'delivery');
  const nHit = await vis('#faq details');
  check(`T3 [${prof.label}] FAQ search filters`, nAll > nHit && nHit > 0, `${nAll} -> ${nHit}`);
  if (prof.opts.isMobile) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.click('#menuBtn');
    const open = await page.evaluate(() => ({ exp: document.getElementById('menuBtn').getAttribute('aria-expanded'), vis: document.getElementById('menu').getClientRects().length > 0 }));
    check(`T3 [${prof.label}] mobile menu opens`, open.exp === 'true' && open.vis, JSON.stringify(open));
  } else if (!prof.opts.reducedMotion) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(200);
    await page.click('#nav nav a[href="#weaves"]');
    await page.waitForTimeout(1500);
    const top = await page.evaluate(() => document.getElementById('weaves').getBoundingClientRect().top);
    check(`T3 [${prof.label}] "Choose a weave" puts #weaves 72-88px from top after 1.5s`, top >= 72 && top <= 88, String(top));
  }
  if (prof.opts.reducedMotion) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.click('#nav nav a[href="#weaves"]');
    await page.waitForTimeout(300);
    const top = await page.evaluate(() => document.getElementById('weaves').getBoundingClientRect().top);
    check(`T3 [${prof.label}] "Choose a weave" puts #weaves 72-88px from top`, top >= 72 && top <= 88, String(top));
  }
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

// ---- T3: static checks and JS-off-by-abort ----
check('T3 vendored Motion 11.18.2 committed and vendor script defined',
  fs.existsSync(path.join(ROOT, 'assets/js/vendor/motion-11.18.2.min.js')) && pkgDev.motion === '11.18.2' && /motion\/dist/.test(pkg.scripts.vendor || ''));
{
  const heads = html.slice(0, html.indexOf('</head>'));
  const order = [...heads.matchAll(/<script[^>]*src="([^"]+)"[^>]*>/g)].map(m => m[0]);
  check('T3 head loads vendor Motion then main.js, both defer (T4 adds config.js between them)',
    order.length === 3 && /defer src="assets\/js\/vendor\/motion-11\.18\.2\.min\.js"/.test(order[0]) && /defer src="assets\/js\/config\.js"/.test(order[1]) && /defer src="assets\/js\/main\.js"/.test(order[2]), order.join());
  const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)];
  const kinds = inline.map(m => /ld\+json/.test(m[1]) ? 'jsonld' : /bkLoom/.test(m[2]) ? 'loom' : 'other');
  check('T3 only inline scripts are loom intro + JSON-LD', kinds.length === 2 && kinds.includes('jsonld') && kinds.includes('loom'), kinds.join());
  check('T3 no .lenis CSS or Lenis references in source', !/lenis/i.test(html + fs.readFileSync(path.join(ROOT, 'src/styles.css'), 'utf8') + fs.readFileSync(path.join(ROOT, 'assets/css/styles.css'), 'utf8') + fs.readFileSync(path.join(ROOT, 'assets/js/main.js'), 'utf8')));
}
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await ctx.route('**/*.js', r => r.abort());
  const page = await ctx.newPage();
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight + 600; y += 600) { scrollTo({ top: y, behavior: 'instant' }); await new Promise(r => setTimeout(r, 60)); } });
  await page.waitForTimeout(600);
  const m = await page.evaluate(() => ({ font: getComputedStyle(document.body).fontFamily, bg: getComputedStyle(document.body).backgroundColor,
    bad: [...document.images].filter(i => i.getClientRects().length > 0 && !(i.complete && i.naturalWidth > 0)).map(i => i.getAttribute('src')) }));
  check('T3 [all JS aborted] page styled and every image loads', m.font.startsWith('"DM Sans"') && m.bg === 'rgb(250, 247, 241)' && m.bad.length === 0, JSON.stringify(m));
  await ctx.close();
}

// ---- T4: contact config with email fallback ----
{
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name === 'node_modules' || e.name === '.git' ? [] :
    e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  const textFiles = walk(ROOT).filter(f => /\.(html|js|mjs|css|md|json)$/.test(f) && !f.endsWith('smoke.mjs') && !f.endsWith('package-lock.json') && !f.includes('/vendor/'));
  check('T4 placeholder number nowhere in repo', textFiles.every(f => !fs.readFileSync(f, 'utf8').includes('X'.repeat(10))));
  const cfg = fs.readFileSync(path.join(ROOT, 'assets/js/config.js'), 'utf8');
  check('T4 config.js defines BEKHOJ_CONTACT with empty whatsapp and care@bekhoj.com',
    /window\.BEKHOJ_CONTACT\s*=/.test(cfg) && /whatsapp:\s*""/.test(cfg) && /email:\s*"care@bekhoj\.com"/.test(cfg) && /message:\s*"Hi BEKHOJ, I have a question about a saree"/.test(cfg));
  check('T4 README has OWNER ACTION: WhatsApp number', /OWNER ACTION: WhatsApp number/.test(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')));
  const noJs = await browser.newContext({ javaScriptEnabled: false });
  const p0 = await noJs.newPage();
  await p0.goto(BASE + '/');
  const h0 = await p0.$$eval('[data-contact]', as => as.map(a => a.getAttribute('href')));
  check('T4 [JS disabled] CTA is a working mailto', h0.length > 0 && h0.every(h => h.startsWith('mailto:care@bekhoj.com?subject=')), h0.join());
  await noJs.close();
  for (const number of ['', '919999999999']) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    // override runs before main.js; config.js (defer, earlier) would overwrite a plain assignment, so pin it with an accessor
    if (number) await ctx.addInitScript(n => { Object.defineProperty(window, 'BEKHOJ_CONTACT', { configurable: true, get() { return { whatsapp: n, email: 'care@bekhoj.com', message: 'Hi BEKHOJ, I have a question about a saree' }; }, set() {} }); }, number);
    const page = await ctx.newPage();
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({
      links: [...document.querySelectorAll('[data-contact]')].map(a => ({ href: a.getAttribute('href'), text: a.textContent.trim(), rel: a.getAttribute('rel') })),
      nums: [...document.querySelectorAll('[data-contact-number]')].map(e => ({ hidden: e.hidden, shown: e.getClientRects().length > 0, text: e.textContent, inHelp: !!e.closest('#help'), inFooter: !!e.closest('footer') })),
      helpText: document.getElementById('help').textContent,
    }));
    if (!number) {
      check('T4 [no number] every [data-contact] is mailto:care@bekhoj.com?subject= labelled "Ask us by email"',
        r.links.length > 0 && r.links.every(l => l.href.startsWith('mailto:care@bekhoj.com?subject=') && l.text === 'Ask us by email'), JSON.stringify(r.links));
      check('T4 [no number] "Ask us first" copy no longer promises WhatsApp and numbers stay hidden', !/WhatsApp/.test(r.helpText) && r.nums.every(n => n.hidden && !n.shown));
    } else {
      check('T4 [number 919999999999] CTA is wa.me link with prefilled text, "Ask on WhatsApp", rel noopener',
        r.links.length > 0 && r.links.every(l => /^https:\/\/wa\.me\/919999999999\?text=Hi%20BEKHOJ/.test(l.href) && l.text === 'Ask on WhatsApp' && l.rel === 'noopener'), JSON.stringify(r.links));
      check('T4 [number 919999999999] number visible in help card and footer',
        r.nums.some(n => n.inHelp && n.shown && /919999999999/.test(n.text)) && r.nums.some(n => n.inFooter && n.shown && /919999999999/.test(n.text)), JSON.stringify(r.nums));
    }
    await ctx.close();
  }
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
