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
  '.jpg': 'image/jpeg', '.avif': 'image/avif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon' };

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
  ['pink', 'blue', 'yellow', 'purple', 'magenta', 'mustard'].every(k => fs.existsSync(path.join(ROOT, `assets/img/src/saree-${k}.jpg`)) && fs.existsSync(path.join(ROOT, `assets/img/saree-${k}-480.avif`)))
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
// Re-based in T9: the hero is ~130px shorter at 1440 on purpose (3-line H1, narrower photo column), so every later section moved up by about that much.
// Re-based in T10 (measured): T9 review spacing moved #sarees up 30px (1066 -> 1036); T10 cards moved #weaves and below down 14px.
// Re-based in T11 (measured at 1440x900, reduced motion, jsDelivr aborted, bk:woven set): the partner logo row under the proof strip adds 113px above
// #sarees and everything below it; the "Ask us first" card gains an email link (+26px, #faq); the collaborations section is gone (-397px, #cta); the footer tagline drops from 48px to 28px.
// Re-based in T12 (measured at 1440x900, reduced motion, jsDelivr aborted, bk:woven set): the hero photo is a 4:5 crop (taller than the old square)
// but the paper tag now overlaps the photo corner instead of stretching the figure, and the proof item copy changed; net effect about -10px everywhere below the hero.
const LAYOUT_BASELINE = { '#sarees': 1139, '#weaves': 2733, '#story': 4476, '#help': 5306, '#faq': 6275, '#cta': 6924, footer: 7481 };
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
    hero: !!i.closest('.hero-photo'), above: !!i.closest('header, #hero') })));
  check(`T1 [${prof.label}] every img has src, width, height, alt`, imgs.length > 0 && imgs.every(i => i.src && i.w && i.h && i.alt !== null), JSON.stringify(imgs.filter(i => !(i.src && i.w && i.h && i.alt !== null))));
  const hero = imgs.filter(i => i.hero);
  check(`T1 [${prof.label}] hero img: fetchpriority=high, no loading attr, preload matches`,
    hero.length === 1 && hero[0].fp === 'high' && hero[0].loading === null
    && await page.$$eval('link[rel=preload][as=image]', ls => ls.map(l => ({ href: l.getAttribute('href'), set: l.getAttribute('imagesrcset'), sizes: l.getAttribute('imagesizes') }))).then(p => p.length === 1 && p[0].href === hero[0].src && /\.avif \d+w/.test(p[0].set || '') && !!p[0].sizes));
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
  // Images in display:none containers are never fetched by lazy loading, so they are skipped above. The skip list is
  // explicit per profile: nothing is hidden on desktop; on mobile only the closing-CTA photo is (removed from the layout below md).
  const skipped = await page.$$eval('img', els => els.filter(i => i.getClientRects().length === 0).map(i => i.getAttribute('src')));
  const expectSkipped = prof.opts.isMobile ? ['assets/img/saree-mustard-640.jpg'] : [];
  check(`T9 [${prof.label}] only the expected images are skipped as display:none`, JSON.stringify(skipped) === JSON.stringify(expectSkipped), JSON.stringify(skipped));
  check(`T1 [${prof.label}] every img complete with naturalWidth > 0 after scrolling`, broken.length === 0, broken.join());
  // ---- T5: tokens, contrast, type scale ----
  {
    const total5 = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < total5 + 600; y += 500) { await page.evaluate(v => window.scrollTo({ top: v, behavior: 'instant' }), y); await page.waitForTimeout(60); }
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(400);
    await page.addScriptTag({ path: path.join(ROOT, 'node_modules/axe-core/axe.min.js') });
    await page.addStyleTag({ content: '*,*::before,*::after{background-image:none!important}' });
    const axeRes = await page.evaluate(() => axe.run(document, { runOnly: { type: 'rule', values: ['color-contrast'] } }));
    const bad = axeRes.violations.flatMap(v => v.nodes.map(n => `${n.target.join(' ')} :: ${(n.any[0] || {}).message || ''}`.slice(0, 200)));
    check(`T5 [${prof.label}] axe color-contrast: 0 violations`, bad.length === 0, `${bad.length}: ${bad.slice(0, 6).join(' | ')}`);
    // T12: the whole page, every axe rule (WCAG 2.x A/AA plus best practice), not only contrast
    const axeAll = await page.evaluate(() => axe.run(document, { resultTypes: ['violations'] }));
    const allBad = axeAll.violations.flatMap(v => v.nodes.map(n => `${v.id} ${n.target.join(' ')}`.slice(0, 160)));
    check(`T12 [${prof.label}] full-page axe (all rules): 0 violations`, allBad.length === 0, `${allBad.length}: ${allBad.slice(0, 8).join(' | ')}`);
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
      const px = e => parseFloat(getComputedStyle(e).fontSize);
      const h2s = [...document.querySelectorAll('h2')].filter(e => e.getClientRects().length && !e.classList.contains('sr-only'));
      const cta = document.querySelector('#cta h2');
      const h3s = [...document.querySelectorAll('h3')].filter(e => e.getClientRects().length);
      return { out, h1, cta: px(cta), h2: h2s.filter(e => e !== cta).map(px), h3: h3s.map(px) };
    });
    const wantH1 = prof.opts.isMobile ? 36 : 60;
    check(`T5 [${prof.label}] every visible text size in {12,14,16,18,22,28,36,48,60}px, none < 12px`, sizes.out.length === 0, sizes.out.slice(0, 8).join(' | '));
    check(`T5 [${prof.label}] H1 is ${wantH1}px`, sizes.h1 === wantH1, String(sizes.h1));
    const wantH2 = prof.opts.isMobile ? 28 : 36, wantCta = prof.opts.isMobile ? 36 : 48;
    check(`T5 [${prof.label}] section H2s are ${wantH2}px, CTA H2 is ${wantCta}px`, sizes.h2.length >= 5 && sizes.h2.every(v => v === wantH2) && sizes.cta === wantCta, JSON.stringify({ h2: sizes.h2, cta: sizes.cta }));
    check(`T5 [${prof.label}] every H3 is smaller than the H2s`, sizes.h3.length >= 3 && sizes.h3.every(v => v < wantH2), JSON.stringify(sizes.h3));
    await page.evaluate(() => document.querySelector('#weaves [data-occ]').scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.click('#weaves [data-occ]');
    await page.waitForTimeout(900);
    const axePick = await page.evaluate(() => axe.run(document.getElementById('weaves'), { runOnly: { type: 'rule', values: ['color-contrast'] } }));
    const badPick = axePick.violations.flatMap(v => v.nodes.map(n => `${n.target.join(' ')} :: ${(n.any[0] || {}).message || ''}`.slice(0, 200)));
    check(`T5 [${prof.label}] axe color-contrast after picking an occasion (dimmed weave card): 0 violations`, badPick.length === 0, `${badPick.length}: ${badPick.slice(0, 4).join(' | ')}`);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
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
    // serve the real config.js with the number substituted (no init-script override)
    if (number) await ctx.route('**/assets/js/config.js', route => route.fulfill({ contentType: 'text/javascript', body: cfg.replace('whatsapp: ""', `whatsapp: "${number}"`) }));
    const page = await ctx.newPage();
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({
      links: [...document.querySelectorAll('[data-contact]')].map(a => ({ href: a.getAttribute('href'), text: a.textContent.trim(), rel: a.getAttribute('rel') })),
      nums: [...document.querySelectorAll('[data-contact-number]')].map(e => ({ hidden: e.hidden, shown: e.getClientRects().length > 0, text: e.textContent, inHelp: !!e.closest('#help'), inFooter: !!e.closest('footer') })),
      helpText: document.getElementById('help').textContent,
      numLinks: [...document.querySelectorAll('[data-contact-number] a')].map(a => ({ href: a.getAttribute('href'), rel: a.rel, text: a.textContent, tag: a.parentElement.tagName, parentText: a.parentElement.textContent.trim() })),
      footerHoursP: [...document.querySelectorAll('footer p')].filter(p => /Monday to Saturday/.test(p.textContent)).map(p => p.querySelector('[data-contact-number]') !== null),
    }));
    if (!number) {
      check('T4 [no number] every [data-contact] is mailto:care@bekhoj.com?subject= labelled "Ask us by email"',
        r.links.length > 0 && r.links.every(l => l.href.startsWith('mailto:care@bekhoj.com?subject=') && l.text === 'Ask us by email'), JSON.stringify(r.links));
      check('T4 [no number] "Ask us first" copy no longer promises WhatsApp and numbers stay hidden', !/WhatsApp/.test(r.helpText) && r.nums.every(n => n.hidden && !n.shown));
    } else {
      check('T4 [number 919999999999] CTA is wa.me link with prefilled text, "Ask on WhatsApp", rel noopener',
        r.links.length > 0 && r.links.every(l => /^https:\/\/wa\.me\/919999999999\?text=Hi%20BEKHOJ/.test(l.href) && l.text === 'Ask on WhatsApp' && l.rel === 'noopener'), JSON.stringify(r.links));
      check('T4 [number 919999999999] number visible in help card and footer',
        r.nums.some(n => n.inHelp && n.shown && /\+91 99999 99999/.test(n.text)) && r.nums.some(n => n.inFooter && n.shown && /\+91 99999 99999/.test(n.text)), JSON.stringify(r.nums));
      check('T11 [number] each number is a wa.me link (rel noopener, grouped "WhatsApp +91 99999 99999") in its own element; footer hours <p> holds no number; help card no longer says "by email"',
        r.numLinks.length === 2 && r.numLinks.every(l => /^https:\/\/wa\.me\/919999999999\?text=Hi%20BEKHOJ/.test(l.href) && l.rel === 'noopener' && l.text === 'WhatsApp +91 99999 99999' && l.parentText === l.text)
        && r.footerHoursP.every(v => v === false) && !/by email/i.test(r.helpText) && /Write to us before you order/.test(r.helpText), JSON.stringify({ l: r.numLinks, f: r.footerHoursP }));
    }
    await ctx.close();
  }
  // config.js missing (404): no page error, the email default stays
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await ctx.route('**/assets/js/config.js', route => route.fulfill({ status: 404, body: 'nf' }));
    const page = await ctx.newPage();
    const perr = [];
    page.on('pageerror', e => perr.push(e.message));
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => [...document.querySelectorAll('[data-contact]')].map(a => a.getAttribute('href') + '|' + a.textContent.trim()));
    check('T11 [config.js 404] no page error and the mailto default is kept', perr.length === 0 && r.length > 0 && r.every(v => v.startsWith('mailto:care@bekhoj.com?subject=') && v.endsWith('|Ask us by email')), JSON.stringify({ perr, r }));
    await ctx.close();
  }
}

// ---- T6: short, once-per-session, skippable loom intro ----
{
  const mainJs = fs.readFileSync(path.join(ROOT, 'assets/js/main.js'), 'utf8');
  check('T6 main.js has a single startHero() driven by bk:loomdone; hero strips removed',
    (mainJs.match(/function startHero\b/g) || []).length === 1 && (mainJs.match(/'bk:loomdone'/g) || []).length === 1 && !/STRIPS/.test(mainJs));
  check('T6 loom stores once-per-session flag in sessionStorage inside try/catch',
    /try \{[^}]*sessionStorage\.getItem\('bk:woven'\)[^}]*sessionStorage\.setItem\('bk:woven'[^}]*\} catch/.test(html));
  // records, relative to navigation start: when .loom is attached/removed, when bk:loomdone fires, the first
  // change to a [data-count] text, and whether the overlay was ever attached
  const probe = () => {
    const T = window.__t = { attached: null, removed: null, done: null, countChange: null, seen: false, inertSeen: false };
    window.addEventListener('bk:loomdone', () => { T.done = performance.now(); });
    new MutationObserver(ms => {
      for (const m of ms) {
        m.addedNodes.forEach(n => { if (n.nodeType === 1 && n.classList.contains('loom')) { T.seen = true; T.attached = performance.now(); } });
        m.removedNodes.forEach(n => { if (n.nodeType === 1 && n.classList.contains('loom')) T.removed = performance.now(); });
        if (m.type === 'attributes' && m.attributeName === 'inert') T.inertSeen = true;
        if (T.countChange === null && m.type !== 'attributes' && document.readyState !== 'loading') {
          const el = (m.target.nodeType === 1 ? m.target : m.target.parentElement);
          if (el && el.closest && el.closest('[data-count]')) T.countChange = performance.now();
        }
      }
    }).observe(document, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['inert'] });
  };
  const until = (page, fn, ms = 5000) => page.waitForFunction(fn, null, { timeout: ms, polling: 25 }).then(() => true, () => false);

  // first visit, desktop
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.route(CDN, r => r.abort());
    await ctx.addInitScript(probe);
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    const behindInert = await until(page, () => ['main', 'header', 'footer'].every(t => document.querySelector(t) && document.querySelector(t).hasAttribute('inert')), 1500);
    const early = await page.evaluate(() => {
      const L = document.querySelector('.loom'), b = L && L.querySelector('button.loom-skip');
      return { loom: !!L, skip: !!b, skipText: b && b.textContent.trim(), overlayInert: !!(L && L.closest('[inert]')) };
    });
    check('T6 [desktop] during intro main, header and footer are inert (overlay is not)', behindInert && early.loom && !early.overlayInert, JSON.stringify(early));
    await page.keyboard.press('Tab');
    const focus = await page.evaluate(() => {
      const a = document.activeElement, r = a && a.getBoundingClientRect(), cs = a && getComputedStyle(a);
      return { cls: a && a.className, text: a && a.textContent.trim(), w: r && r.width, h: r && r.height, vis: !!a && cs.visibility !== 'hidden' && !!a.closest('.loom'), focusVisible: !!a && a.matches(':focus-visible') };
    });
    check('T6 [desktop] first Tab focuses a visible "Skip intro" button inside the overlay',
      focus.cls === 'loom-skip' && focus.text === 'Skip intro' && focus.w > 40 && focus.h > 20 && focus.vis && focus.focusVisible, JSON.stringify(focus));
    // the intro must run to completion unaided from here (Tab does not skip it)
    const gone = await until(page, () => !document.querySelector('.loom') && window.__t.removed !== null, 3000);
    const t = await page.evaluate(() => window.__t);
    const h1 = await until(page, () => parseFloat(getComputedStyle(document.querySelector('h1')).opacity) === 1, 2500);
    const h1At = await page.evaluate(() => performance.now());
    check('T6 [desktop] .loom removed from the DOM within 2.0s of navigation start', gone && t.removed < 2000, JSON.stringify(t));
    check('T6 [desktop] hero H1 opacity 1 by 2.4s', h1 && h1At < 2400 + 60 && parseFloat(await page.evaluate(() => getComputedStyle(document.querySelector('h1')).opacity)) === 1, `h1 at ${Math.round(h1At)}ms`);
    const after = await page.evaluate(() => ({ inert: document.querySelectorAll('[inert]').length, weaving: document.documentElement.classList.contains('is-weaving') }));
    check('T6 [desktop] inert and scroll lock removed after the intro', after.inert === 0 && !after.weaving, JSON.stringify(after));
    await page.waitForTimeout(1800);   // let the count-up finish
    const t2 = await page.evaluate(() => ({ w: window.__t, counts: [...document.querySelectorAll('[data-count]')].map(e => e.textContent) }));
    check('T6 [desktop] count-up first changes text after bk:loomdone', t2.w.done !== null && t2.w.countChange !== null && t2.w.countChange >= t2.w.done, JSON.stringify(t2.w));
    check('T6 [desktop] count-up ends on the real prices', JSON.stringify(t2.counts) === JSON.stringify(['₹2,500', '₹3,799']), JSON.stringify(t2.counts));
    console.log(`INFO  T6 timings (desktop): loom attached ${Math.round(t.attached)}ms, bk:loomdone ${Math.round(t.done)}ms, loom removed ${Math.round(t.removed)}ms, H1 opaque by ${Math.round(h1At)}ms`);
    // reload in the same context: never attached again
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(1200);
    check('T6 [desktop] reload in same session: overlay never attached', await page.evaluate(() => window.__t.seen === false && !document.querySelector('.loom') && !window.__t.inertSeen));
    const h1r = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('h1')).opacity));
    check('T6 [desktop] reload: hero still enters and ends visible', h1r === 1, String(h1r));
    // back/forward
    await page.goto(BASE + '/assets/js/config.js');
    await page.goBack({ waitUntil: 'load' });
    await page.waitForTimeout(1200);
    check('T6 [desktop] back/forward in same session: overlay never attached', await page.evaluate(() => window.__t.seen === false && !document.querySelector('.loom')));
    check('T6 [desktop] no page errors', errs.length === 0, errs.join());
    await ctx.close();
  }
  // does not wait for window.load: stall the hero photo for 4s
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.route(CDN, r => r.abort());
    await ctx.route('**/assets/img/saree-purple-hero-*', async r => { await new Promise(x => setTimeout(x, 4000)); r.continue().catch(() => {}); });
    await ctx.addInitScript(probe);
    const page = await ctx.newPage();
    await page.goto(BASE + '/', { waitUntil: 'commit' });
    const gone = await until(page, () => window.__t && window.__t.removed !== null, 3500);
    const st = await page.evaluate(() => ({ t: window.__t, loaded: document.readyState === 'complete' }));
    check('T6 intro does not wait for window.load (removed < 2.0s while hero photo is stalled)', gone && !st.loaded && st.t.removed < 2000, JSON.stringify(st));
    await ctx.close();
  }
  // any key, wheel, touchstart or click starts the exit within 100ms; focus Skip with Enter
  const exitProbe = () => {
    window.__x = { in: null, out: null };
    for (const ev of ['keydown', 'wheel', 'touchstart', 'click']) window.addEventListener(ev, () => { if (window.__x.out === null) window.__x.in = performance.now(); }, true);
    new MutationObserver(() => { const L = document.querySelector('.loom'); if (L && L.classList.contains('is-leaving') && window.__x.out === null) window.__x.out = performance.now(); })
      .observe(document, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true });
  };
  const inputs = {
    key: async pg => { await pg.keyboard.press('a'); },
    // Playwright's real wheel/tap take ~0.8s to return, longer than the intro itself, so dispatch these in-page
    wheel: async pg => { await pg.evaluate(() => window.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true }))); },
    click: async pg => { await pg.mouse.click(300, 300); },
    'skip button (Tab, Enter)': async pg => { await pg.keyboard.press('Tab'); await pg.keyboard.press('Enter'); },
    touchstart: null,
  };
  for (const [name, act] of Object.entries(inputs)) {
    const touch = name === 'touchstart';
    let ok = false, x = null, dt = NaN;
    for (let attempt = 0; attempt < 3 && !(ok && dt >= 0); attempt++) {   // retry if the intro ended by itself before our input landed
      const ctx = await browser.newContext(touch ? { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
      await ctx.route(CDN, r => r.abort());
      await ctx.addInitScript(exitProbe);
      const page = await ctx.newPage();
      await page.mouse.move(300, 300);
      await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
      await until(page, () => document.querySelector('.loom') && !document.querySelector('.loom').classList.contains('is-leaving'), 1500);
      if (touch) await page.evaluate(() => document.body.dispatchEvent(new Event('touchstart', { bubbles: true }))); else await act(page);
      ok = await until(page, () => window.__x.out !== null, 1500);
      x = await page.evaluate(() => window.__x);
      dt = x.out - x.in;
      await ctx.close();
    }
    check(`T6 [${touch ? 'mobile' : 'desktop'}] ${name} starts the exit within 100ms`, ok && dt >= 0 && dt < 100, `${Math.round(dt)}ms ${JSON.stringify(x)}`);
  }
  // review fixes (VIS-7): real input, polled with deadlines
  const freshIntro = async (opts, init) => {
    const ctx = await browser.newContext(opts);
    await ctx.route(CDN, r => r.abort());
    if (init) await ctx.addInitScript(init);
    const page = await ctx.newPage();
    return { ctx, page };
  };
  const introUp = page => until(page, () => { const L = document.querySelector('.loom'); return L && !L.classList.contains('is-leaving'); }, 1500);
  // a real tap on the overlay must not fall through to the link underneath
  {
    let r = null;
    for (let attempt = 0; attempt < 4 && !(r && r.during); attempt++) {   // retry if the intro ended before the tap landed
      const { ctx, page } = await freshIntro({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true }, () => {
        window.__tap = { during: false, linkClicks: 0 };
        window.addEventListener('touchstart', () => { if (document.querySelector('.loom:not(.is-leaving)')) window.__tap.during = true; }, true);
        document.addEventListener('DOMContentLoaded', () => {
          const a = document.querySelector('header a');
          a.addEventListener('click', e => { window.__tap.linkClicks++; e.preventDefault(); });
        });
      });
      await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
      await introUp(page);
      const box = await page.evaluate(() => { const b = document.querySelector('header a').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; });
      const url0 = page.url();
      await page.touchscreen.tap(box.x, box.y);
      await until(page, () => !document.querySelector('.loom'), 3000);
      await page.waitForTimeout(800);   // past the 700ms click guard
      r = await page.evaluate(() => window.__tap);
      r.sameUrl = page.url() === url0;
      await ctx.close();
    }
    check('T6 [mobile] real tap on the overlay over the header logo does not click the link (URL unchanged)', r.during && r.linkClicks === 0 && r.sameUrl, JSON.stringify(r));
  }
  // Space during the intro skips it but does not scroll the page
  {
    let r = null;
    for (let attempt = 0; attempt < 3 && !(r && r.during); attempt++) {
      const { ctx, page } = await freshIntro({ viewport: { width: 1440, height: 900 } });
      await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
      await introUp(page);
      await page.keyboard.press('Space');
      const during = !!(await page.evaluate(() => document.querySelector('.loom.is-leaving, .loom')));
      await until(page, () => !document.querySelector('.loom'), 2000);
      await page.waitForTimeout(300);
      r = { during, scrollY: await page.evaluate(() => scrollY) };
      await ctx.close();
    }
    check('T6 [desktop] Space during the intro skips it and scrollY stays 0', r.during && r.scrollY === 0, JSON.stringify(r));
  }
  // mouse click on the Skip button starts the exit; keyboard skip hands focus to <main>; SR wording
  {
    let ok = false, x = null;
    for (let attempt = 0; attempt < 3 && !ok; attempt++) {
      const { ctx, page } = await freshIntro({ viewport: { width: 1440, height: 900 } }, exitProbe);
      await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
      await introUp(page);
      const sr = await page.evaluate(() => { const L = document.querySelector('.loom'); return L && { role: L.getAttribute('role'), label: L.getAttribute('aria-label'), inHidden: L.querySelector('.loom-in').getAttribute('aria-hidden'), trustInert: document.querySelector('.trust').hasAttribute('inert') }; });
      if (sr) check('T6 overlay is not a status region, art is aria-hidden, trust bar is inert behind it',
        sr.role === null && sr.label === null && sr.inHidden === 'true' && sr.trustInert, JSON.stringify(sr));
      await page.evaluate(() => { const b = document.querySelector('.loom-skip'); b.focus(); });   // the visually-hidden button is only reachable by focus; click it where it sits
      const pt = await page.evaluate(() => { const r = document.querySelector('.loom-skip').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      await page.mouse.click(pt.x, pt.y);
      ok = await until(page, () => window.__x.out !== null, 1500);
      x = await page.evaluate(() => window.__x);
      await ctx.close();
    }
    check('T6 [desktop] mouse click on the Skip button starts the exit', ok && x.out - x.in >= 0 && x.out - x.in < 100, JSON.stringify(x));
  }
  {
    let r = null;
    for (let attempt = 0; attempt < 3 && !(r && r.during); attempt++) {
      const { ctx, page } = await freshIntro({ viewport: { width: 1440, height: 900 } });
      await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
      await introUp(page);
      await page.keyboard.press('Tab');
      const during = await page.evaluate(() => document.activeElement.className === 'loom-skip' && !!document.querySelector('.loom:not(.is-leaving)'));
      await page.keyboard.press('Enter');
      await until(page, () => !document.querySelector('.loom'), 2000);
      r = { during, tag: await page.evaluate(() => document.activeElement.tagName), scrollY: await page.evaluate(() => scrollY) };
      await ctx.close();
    }
    check('T6 [desktop] after keyboard skip focus moves to <main> and the page has not scrolled', r.during && r.tag === 'MAIN' && r.scrollY === 0, JSON.stringify(r));
  }
  {
    // Tab then Space on the Skip button: the page must not scroll and focus must land on <main>
    let r = null;
    for (let attempt = 0; attempt < 3 && !(r && r.during); attempt++) {
      const { ctx, page } = await freshIntro({ viewport: { width: 1440, height: 900 } });
      await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
      await introUp(page);
      await page.keyboard.press('Tab');
      const during = await page.evaluate(() => document.activeElement.className === 'loom-skip' && !!document.querySelector('.loom:not(.is-leaving)'));
      await page.keyboard.press('Space');
      await until(page, () => !document.querySelector('.loom'), 2000);
      await page.waitForTimeout(300);   // give a stray smooth scroll time to show itself
      r = { during, tag: await page.evaluate(() => document.activeElement.tagName), scrollY: await page.evaluate(() => scrollY) };
      await ctx.close();
    }
    check('T6 [desktop] Tab then Space on Skip leaves scrollY 0 and focus on <main>', r.during && r.tag === 'MAIN' && r.scrollY === 0, JSON.stringify(r));
  }
  {
    // a click on the header logo ~80ms into a timer-driven exit is absorbed by the overlay
    let r = null;
    for (let attempt = 0; attempt < 3 && !(r && r.timer); attempt++) {
      const { ctx, page } = await freshIntro({ viewport: { width: 1440, height: 900 } }, () => {
        window.__c = { input: false, leaving: null };
        for (const ev of ['keydown', 'wheel', 'touchstart', 'click']) window.addEventListener(ev, () => { window.__c.input = true; }, true);
        new MutationObserver(() => { const L = document.querySelector('.loom'); if (L && L.classList.contains('is-leaving') && window.__c.leaving === null) window.__c.leaving = performance.now(); })
          .observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
      });
      await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
      await until(page, () => window.__c.leaving !== null, 3000);
      await page.waitForTimeout(80);
      const pt = await page.evaluate(() => { const r = document.querySelector('header a[aria-label]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      const before = page.url();
      await page.mouse.click(pt.x, pt.y);
      await until(page, () => !document.querySelector('.loom'), 2000);
      await page.waitForTimeout(300);
      r = { timer: await page.evaluate(() => window.__c.leaving !== null), urlSame: page.url() === before, url: page.url() };
      await ctx.close();
    }
    check('T6 [desktop] click on the header logo during a timer-driven exit leaves the URL unchanged', r.timer && r.urlSame, JSON.stringify(r));
  }
  // no hero flash when no intro covered it: reload, sample H1 opacity every frame
  {
    const { ctx, page } = await freshIntro({ viewport: { width: 1440, height: 900 } }, () => {
      const S = window.__s = { min: 1, n: 0, prices: [], text: null };
      let t0 = null;
      (function tick(t) {
        if (t0 === null) t0 = t;
        const h = document.querySelector('h1');
        if (h) { S.min = Math.min(S.min, parseFloat(getComputedStyle(h).opacity)); S.n++; }
        if (document.querySelector('[data-count]') && !S.text) S.text = [...document.querySelectorAll('[data-count]')].map(e => e.textContent);
        if (t - t0 < 1500) requestAnimationFrame(tick);
      })(performance.now());
    });
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await until(page, () => !document.querySelector('.loom'), 3000);
    await page.evaluate(() => { sessionStorage.getItem('bk:woven') || sessionStorage.setItem('bk:woven', '1'); });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await until(page, () => window.__s.n > 0, 2000);
    await page.waitForTimeout(1600);   // the sampler runs for 1.5s; this is its window, not a readiness wait
    const s = await page.evaluate(() => window.__s);
    check('T6 [desktop] reload: H1 opacity never drops below 0.99 and prices show their final values at once',
      s.n > 10 && s.min >= 0.99 && JSON.stringify(s.text) === JSON.stringify(['₹2,500', '₹3,799']), JSON.stringify(s));
    await ctx.close();
  }
  // reduced motion: no overlay, hero visible at first paint, nothing inert
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await ctx.route(CDN, r => r.abort());
    await ctx.addInitScript(probe);
    const page = await ctx.newPage();
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    const first = await page.evaluate(() => ({ h1: parseFloat(getComputedStyle(document.querySelector('h1')).opacity), loom: !!document.querySelector('.loom'), inert: document.querySelectorAll('[inert]').length }));
    await page.waitForTimeout(1500);
    const later = await page.evaluate(() => ({ seen: window.__t.seen, inertSeen: window.__t.inertSeen, inert: document.querySelectorAll('[inert]').length, h1: parseFloat(getComputedStyle(document.querySelector('h1')).opacity) }));
    check('T6 [reduced motion] no overlay, hero visible at first paint, nothing inert',
      first.h1 === 1 && !first.loom && first.inert === 0 && !later.seen && !later.inertSeen && later.inert === 0 && later.h1 === 1, JSON.stringify({ first, later }));
    await ctx.close();
  }
}

// ---- T7: motion budget, native cursor, reveal never hides content, static fringe ----
{
  const js = fs.readFileSync(path.join(ROOT, 'assets/js/main.js'), 'utf8');
  const css7 = fs.readFileSync(path.join(ROOT, 'src/styles.css'), 'utf8');
  check('T7 cursor, tassel builder, wordmark sweep, heading wipe, image unroll and parallax code removed',
    !/cur-trail|cur-knot|has-cursor|data-cursor|tassel|clipPath|scale\(1\.12\)|wm-sweep|HIDE_H|HIDE_F/.test(js)
    && !/\.cur\b|\.cur-|has-cursor|cursor:\s*none|spin-slow|@keyframes (swing|sway|wm-sweep|stitch-run)|\.tassel/.test(css7));
  const infiniteRules = [...css7.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{[^{}]*infinite[^{}]*\}/g)].map(m => m[1].trim());
  const infiniteInHtml = (html.match(/<style>[\s\S]*?<\/style>/g) || []).filter(m => /infinite/.test(m)).length;
  check('T7 no animation with infinite iterations in source (marquee gone in T8)',
    infiniteRules.length === 0 && infiniteInHtml === 0, JSON.stringify({ infiniteRules, infiniteInHtml }));
  check('T7 footer fringe is one static element: no #fringe id, no tassel spans in markup or script',
    (html.match(/class="fringe"/g) || []).length === 1 && !/id="fringe"/.test(html) && !/tassel/.test(html + js));

  const until7 = (page, fn, ms = 5000, arg = null) => page.waitForFunction(fn, arg, { timeout: ms, polling: 25 }).then(() => true, () => false);
  const T7P = [
    { label: 'desktop 1440x900', opts: { viewport: { width: 1440, height: 900 } } },
    { label: 'mobile 390x664', opts: { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true } },
    { label: 'reduced motion', opts: { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' } },
  ];
  for (const prof of T7P) {
    const reduced = prof.opts.reducedMotion === 'reduce';
    const ctx = await browser.newContext(prof.opts);
    await ctx.route(CDN, r => r.abort());
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await until7(page, () => !document.querySelector('.loom'), 4000);
    // at load: only blocks well below the fold are hidden; everything near or in the viewport is visible
    const loadState = await page.evaluate(() => {
      const vh = innerHeight;
      const hidden = [...document.querySelectorAll('.rv')];
      const bad = hidden.filter(e => e.getBoundingClientRect().top <= vh + 100).length;
      const eff = e => { let o = 1; for (; e && e.nodeType === 1; e = e.parentElement) o *= parseFloat(getComputedStyle(e).opacity); return o; };
      const dim = [...document.querySelectorAll('main h2, main img, main article')].filter(e => { const r = e.getBoundingClientRect(); return r.top < vh + 100 && r.bottom > 0 && e.getClientRects().length && !e.matches('.partner img') && !e.closest('[data-hero]'); }).filter(e => eff(e) < 0.99).length;
      return { hidden: hidden.length, bad, dim };
    });
    check(`T7 [${prof.label}] reveal hides nothing at or within 100px of the viewport at load`, loadState.bad === 0 && loadState.dim === 0, JSON.stringify(loadState));
    if (reduced) check(`T7 [${prof.label}] reduced motion: nothing is hidden for reveal`, loadState.hidden === 0, JSON.stringify(loadState));
    // native cursor
    const cur = await page.evaluate(() => ({ cur: document.querySelectorAll('.cur, .cur-trail').length, cls: document.documentElement.classList.contains('has-cursor'),
      p: [...document.querySelectorAll('body p')].filter(p => p.getClientRects().length && !p.closest('summary, a, button, label')).map(p => getComputedStyle(p).cursor).filter((v, i, a) => a.indexOf(v) === i),
      none: [...document.querySelectorAll('body *')].filter(e => getComputedStyle(e).cursor === 'none').length }));
    check(`T7 [${prof.label}] no .cur/.cur-trail, no has-cursor, <p> cursor auto or text, no element with cursor:none`,
      cur.cur === 0 && !cur.cls && cur.p.every(v => v === 'auto' || v === 'text') && cur.none === 0, JSON.stringify(cur));
    // scroll top -> bottom -> top, then look at running animations
    const total = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y <= total; y += 450) { await page.evaluate(v => window.scrollTo({ top: v, behavior: 'instant' }), y); await page.waitForTimeout(40); }
    for (let y = total; y >= 0; y -= 900) { await page.evaluate(v => window.scrollTo({ top: v, behavior: 'instant' }), y); await page.waitForTimeout(40); }
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(300);
    const anims = await page.evaluate(() => document.getAnimations().map(a => ({
      inf: a.effect.getComputedTiming().iterations === Infinity, name: a.animationName || a.transitionProperty || 'waapi',
      target: a.effect.target && (a.effect.target.className || a.effect.target.tagName) + '' })));
    const infinite = anims.filter(a => a.inf);
    check(`T7 [${prof.label}] after scrolling top-bottom-top no animation has iterations === Infinity`, infinite.length === 0, JSON.stringify(infinite));
    if (reduced) {
      const n = await until7(page, () => document.getAnimations().length === 0, 2000);
      check(`T7 [${prof.label}] getAnimations().length === 0 after load and scroll`, n, JSON.stringify(anims));
    }
    // fringe: one static element, no tassels, few svgs in the footer
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await page.waitForTimeout(150);
    const fr = await page.evaluate(() => {
      const f = document.querySelectorAll('.fringe'), r = f[0].getBoundingClientRect(), cs = getComputedStyle(f[0]);
      return { n: f.length, kids: f[0].children.length, svgIn: f[0].querySelectorAll('svg').length, tassels: document.querySelectorAll('.tassel').length,
        bg: /url\(/.test(cs.backgroundImage), h: r.height, w: r.width, vw: innerWidth, repeat: cs.backgroundRepeat, hem: document.querySelectorAll('footer .hem svg').length };
    });
    check(`T7 [${prof.label}] footer fringe is one static element (CSS background), no tassels, no svg for hem/fringe`,
      fr.n === 1 && fr.kids === 0 && fr.svgIn === 0 && fr.tassels === 0 && fr.bg && fr.h === 62 && fr.w >= fr.vw - 20 && /repeat-x|repeat/.test(fr.repeat) && fr.hem === 0, JSON.stringify(fr));
    check(`T7 [${prof.label}] no page errors`, errs.length === 0, errs.join());
    await ctx.close();
  }

  // reveal: jump to each section top; after 400ms every h2, img and card in view is opaque
  for (const prof of T7P.slice(0, 2)) {
    const ctx = await browser.newContext(prof.opts);
    await ctx.route(CDN, r => r.abort());
    const page = await ctx.newPage();
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await until7(page, () => !document.querySelector('.loom'), 4000);
    const bad = [];
    for (const sel of ['#sarees', '#weaves', '#story', '#help', '#faq', '#cta', 'footer']) {
      await page.evaluate(s => { const e = document.querySelector(s); window.scrollTo({ top: e.getBoundingClientRect().top + scrollY, behavior: 'instant' }); }, sel);
      await page.waitForTimeout(400);
      const dim = await page.evaluate(() => {
        const vh = innerHeight;
        const eff = e => { let o = 1; for (; e && e.nodeType === 1; e = e.parentElement) o *= parseFloat(getComputedStyle(e).opacity); return o; };
        return [...document.querySelectorAll('h2, img, article, .weave-card')].filter(e => { const r = e.getBoundingClientRect(); return e.getClientRects().length && !e.matches('.partner img') && r.top < vh && r.bottom > 0 && !e.closest('.loom'); })
          .filter(e => eff(e) < 0.99).map(e => (e.tagName + '.' + String(e.className).slice(0, 20) + ' ' + eff(e).toFixed(2)));
      });
      if (dim.length) bad.push(sel + ': ' + dim.join(', '));
    }
    check(`T7 [${prof.label}] after instant jumps to each section, every h2, img and card in view has opacity >= 0.99 within 400ms`, bad.length === 0, bad.join(' | '));
    await ctx.close();
  }

  // reveal without scrolling: content that enters the viewport by other means must not stay hidden
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 560 } });
    await ctx.route(CDN, r => r.abort());
    const page = await ctx.newPage();
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await until7(page, () => !document.querySelector('.loom'), 4000);
    const hiddenInView = () => {
      const eff = e => { let o = 1; for (; e && e.nodeType === 1; e = e.parentElement) o *= parseFloat(getComputedStyle(e).opacity); return o; };
      const vh = innerHeight;
      return [...document.querySelectorAll('main section, main section *, footer *')].filter(e => { const r = e.getBoundingClientRect(); return e.getClientRects().length && !e.matches('.partner img') && r.top < vh && r.bottom > 0 && e.matches('.rv, h2, img, article, [data-weave], .faq-a, .weave-card'); })
        .filter(e => e.classList.contains('rv') || eff(e) < 0.99).length === 0;
    };
    // (a) chips at the top of the viewport, then filter: cards from far below slide into view without a scroll event
    await page.evaluate(() => { const c = document.querySelector('[data-filter]'); window.scrollTo({ top: c.getBoundingClientRect().top + scrollY - 20, behavior: 'instant' }); });
    await page.waitForTimeout(300);
    await page.click('[data-filter="chanderi"]');
    const okA = await until7(page, hiddenInView, 1000);
    check('T7 [desktop 1440x560] filter chip click with chips at the top of the viewport: every visible card in view is opaque within 1s', okA);
    await page.click('[data-filter="all"]');
    check('T7 [desktop 1440x560] filter back to All: cards in view are opaque within 1s', await until7(page, hiddenInView, 1000));
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 500 } });
    await ctx.route(CDN, r => r.abort());
    const page = await ctx.newPage();
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await until7(page, () => !document.querySelector('.loom'), 4000);
    // (b) a taller window with no scroll
    await page.setViewportSize({ width: 1440, height: 1400 });
    const okB = await until7(page, () => [...document.querySelectorAll('.rv')].every(e => e.getBoundingClientRect().top >= innerHeight || e.getBoundingClientRect().bottom <= 0), 1000);
    check('T7 [desktop] resizing 1440x500 -> 1440x1400 without scrolling: nothing inside the viewport keeps .rv within 1s', okB);
    await ctx.close();
  }
  {
    const ctx = await browser.newContext(T7P[0].opts);
    await ctx.route(CDN, r => r.abort());
    const page = await ctx.newPage();
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await until7(page, () => !document.querySelector('.loom'), 4000);
    // (c) open the last FAQ item, park the CTA just below the fold, then close: the CTA moves up into view without a scroll
    // (summary.click() from script: no scroll, so the CTA below has not been revealed yet)
    const sum = { click: () => page.evaluate(() => document.querySelector('details.faq:last-of-type summary').click()) };
    await sum.click();
    await page.evaluate(() => {
      const t = document.querySelector('#cta .rv'); if (!t) throw new Error('no .rv in #cta');
      window.scrollTo({ top: t.getBoundingClientRect().top + scrollY - innerHeight + 15, behavior: 'instant' });
    });
    await page.waitForTimeout(150);
    await sum.click();
    const okC = await until7(page, () => {
      const eff = e => { let o = 1; for (; e && e.nodeType === 1; e = e.parentElement) o *= parseFloat(getComputedStyle(e).opacity); return o; };
      const vh = innerHeight;
      return [...document.querySelectorAll('main section *, footer *')].filter(e => { const r = e.getBoundingClientRect(); return e.getClientRects().length && r.top < vh && r.bottom > 0 && !e.closest('.loom'); })
        .every(e => !e.classList.contains('rv') && eff(e) >= 0.99);
    }, 1000);
    check('T7 [desktop 1440x900] opening then closing a FAQ item near the bottom leaves everything in the viewport visible within 1s', okC);
    await ctx.close();
  }

  // motion on: picking an occasion visibly changes the picked and unpicked weave cards (the reveal must not pin inline styles)
  for (const prof of T7P.slice(0, 2)) {
    const ctx = await browser.newContext(prof.opts);
    await ctx.route(CDN, r => r.abort());
    const page = await ctx.newPage();
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await until7(page, () => !document.querySelector('.loom'), 4000);
    await page.evaluate(() => document.getElementById('weaves').scrollIntoView({ block: 'start', behavior: 'instant' }));
    await until7(page, () => [...document.querySelectorAll('.weave-card')].every(c => !c.classList.contains('rv') && c.getAnimations().length === 0), 3000);
    const inline = await page.evaluate(() => [...document.querySelectorAll('.weave-card')].map(c => c.getAttribute('style') || ''));
    check(`T7 [${prof.label}] weave cards carry no inline style after the reveal`, inline.every(v => v === ''), JSON.stringify(inline));
    await page.evaluate(() => document.querySelector('#weaves [data-occ]').scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.click('#weaves [data-occ]');
    const changed = await until7(page, () => {
      const w = document.getElementById('weaves'), pick = w.getAttribute('data-pick');
      if (!pick) return false;
      const a = w.querySelector(`[data-card="${pick}"]`), b = [...w.querySelectorAll('.weave-card')].find(c => c !== a);
      const ty = new DOMMatrix(getComputedStyle(a).transform).m42;
      return ty <= -5.5 && /169, 68, 42/.test(getComputedStyle(a).boxShadow) && parseFloat(getComputedStyle(b.querySelector('img')).opacity) < 0.6 && parseFloat(getComputedStyle(a.querySelector('img')).opacity) === 1;
    }, 3000);
    const st = await page.evaluate(() => { const w = document.getElementById('weaves'), p = w.getAttribute('data-pick'), a = w.querySelector(`[data-card="${p}"]`);
      const b = [...w.querySelectorAll('.weave-card')].find(c => c !== a); return { p, ty: new DOMMatrix(getComputedStyle(a).transform).m42, ring: getComputedStyle(a).boxShadow.slice(0, 40), dim: getComputedStyle(b.querySelector('img')).opacity }; });
    check(`T7 [${prof.label}] motion on: picking an occasion lifts and rings the picked weave card and dims the other`, changed, JSON.stringify(st));
    await ctx.close();
  }
}

// ---- T8: static trust bar, skip link, condensing sticky header, mobile Shop link, menu focus ----
{
  const css8 = fs.readFileSync(path.join(ROOT, 'src/styles.css'), 'utf8') + fs.readFileSync(path.join(ROOT, 'assets/css/styles.css'), 'utf8');
  const js8 = fs.readFileSync(path.join(ROOT, 'assets/js/main.js'), 'utf8');
  check('T8 marquee, notice animation and zari-dot gone from markup and CSS; no hide-on-scroll code',
    !/marquee|\bnotice\b|zari-dot|class="msg"/.test(html + css8) && !/translateY\(-100%\)/.test(js8));
  const until8 = (page, fn, ms = 3000, arg = null) => page.waitForFunction(fn, arg, { timeout: ms, polling: 25 }).then(() => true, () => false);
  const SHOP = 'https://www.bekhoj.com/collections/madhya-pradesh';
  for (const prof of PROFILES) {
    const mobile = prof.opts.isMobile, reduced = prof.opts.reducedMotion === 'reduce';
    const ctx = await browser.newContext(prof.opts);
    await ctx.route(CDN, r => r.abort());
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await until8(page, () => !document.querySelector('.loom'), 5000);
    // trust bar
    const tb = await page.evaluate(() => { const t = document.querySelectorAll('.trust'), e = t[0];
      return { n: t.length, hiddenInside: e.querySelectorAll('[aria-hidden]').length, text: e.innerText.replace(/\s+/g, ' ').trim(),
        sw: e.scrollWidth, cw: e.clientWidth, dupes: document.body.innerText.split('Tax and shipping included').length - 1 }; });
    if (mobile) check(`T8 [${prof.label}] trust bar once, no aria-hidden copies, one complete fact, scrollWidth <= clientWidth`,
      tb.n === 1 && tb.hiddenInside === 0 && tb.text === 'Tax and shipping included' && tb.sw <= tb.cw, JSON.stringify(tb));
    else check(`T8 [${prof.label}] trust bar once, no aria-hidden copies, desktop text exact`,
      tb.n === 1 && tb.hiddenInside === 0 && tb.text === 'Tax and shipping included · Ships in 2 to 3 business days · Handwoven in Madhya Pradesh' && tb.sw <= tb.cw, JSON.stringify(tb));
    // skip link
    const pre = await page.evaluate(() => { const a = document.querySelector('.skip-link'), r = a.getBoundingClientRect();
      return { first: document.body.querySelector('a, button, [tabindex]') === a, w: r.width, h: r.height, text: a.textContent.trim(), href: a.getAttribute('href') }; });
    await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
    await page.keyboard.press('Tab');
    const sk = await page.evaluate(() => { const a = document.activeElement, r = a.getBoundingClientRect(), h = document.getElementById('nav');
      return { cls: a.className, text: a.textContent.trim(), w: r.width, h: r.height, top: r.top, left: r.left, vis: getComputedStyle(a).clipPath,
        zSkip: +getComputedStyle(a).zIndex, zNav: +getComputedStyle(h).zIndex, onTop: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === a }; });
    check(`T8 [${prof.label}] skip link is first in DOM, tiny/clipped until focused, then visible above the header`,
      pre.first && pre.w <= 1 && pre.h <= 1 && pre.text === 'Skip to content' && pre.href === '#main'
      && sk.cls === 'skip-link' && sk.w > 80 && sk.h > 20 && sk.top >= 0 && sk.left >= 0 && sk.vis === 'none' && sk.zSkip > sk.zNav && sk.onTop, JSON.stringify({ pre, sk }));
    await page.keyboard.press('Enter');
    const afterSkip = await until8(page, () => document.activeElement === document.getElementById('main'), 2000);
    check(`T8 [${prof.label}] Enter on the skip link focuses <main id="main" tabindex="-1">`,
      afterSkip && await page.evaluate(() => document.getElementById('main').tagName === 'MAIN' && document.getElementById('main').getAttribute('tabindex') === '-1'));
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await until8(page, () => scrollY === 0, 4000);
    // header at top, condensed after the hero, no layout shift
    const readNav = () => page.evaluate(() => { const h = document.getElementById('nav'), l = h.querySelector('img');
      return { h: h.getBoundingClientRect().height, logo: l.getBoundingClientRect().height, tf: getComputedStyle(h).transform, top: h.getBoundingClientRect().top,
        saree: document.getElementById('sarees').getBoundingClientRect().top + scrollY, hero: document.getElementById('hero').getBoundingClientRect().top + scrollY }; });
    await until8(page, () => Math.abs(document.getElementById('nav').getBoundingClientRect().height - 64) <= 1, 2500);
    const top = await readNav();
    check(`T8 [${prof.label}] at top the header is 64px with a 40px logo`, Math.abs(top.h - 64) <= 2 && Math.abs(top.logo - 40) <= 1, JSON.stringify(top));
    await page.evaluate(() => window.scrollTo({ top: 2000, behavior: 'instant' }));
    const cond = await until8(page, () => { const h = document.getElementById('nav'); return Math.abs(h.getBoundingClientRect().height - 52) <= 1 && Math.abs(h.querySelector('img').getBoundingClientRect().height - 32) <= 1; }, 3000);
    const low = await readNav();
    check(`T8 [${prof.label}] after 2000px scroll the header is visible (transform none), pinned at top, 52px with a 32px logo`,
      cond && (low.tf === 'none' || low.tf === 'matrix(1, 0, 0, 1, 0, 0)') && Math.abs(low.top) <= 1 && Math.abs(low.h - 52) <= 2 && Math.abs(low.logo - 32) <= 1, JSON.stringify(low));
    check(`T8 [${prof.label}] condensing causes no layout shift (section positions identical top vs condensed)`,
      Math.abs(low.saree - top.saree) <= 1 && Math.abs(low.hero - top.hero) <= 1, JSON.stringify({ top, low }));
    await page.evaluate(() => window.scrollTo({ top: 2400, behavior: 'instant' })); await page.waitForTimeout(150);
    await page.evaluate(() => window.scrollTo({ top: 2300, behavior: 'instant' })); await page.waitForTimeout(250);
    check(`T8 [${prof.label}] header stays visible when scrolling up and down`, (await readNav()).top >= -1 && (await readNav()).top <= 1);
    // shop link
    const shop = await page.evaluate(() => { const a = document.querySelector('#nav > div a[href^="https://www.bekhoj.com/collections"]'), r = a.getBoundingClientRect();
      const vis = [...a.querySelectorAll('span')].filter(x => x.getClientRects().length).map(x => x.textContent).join('');
      return { href: a.href, w: r.width, h: r.height, text: a.innerText.trim(), vis, inView: r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth }; });
    check(`T8 [${prof.label}] header Shop link visible, labelled, >= 44x44, to the Madhya Pradesh collection`,
      shop.href === SHOP && shop.w >= 44 && shop.h >= 44 && shop.inView && shop.text === (mobile ? 'Shop' : 'Shop all sarees'), JSON.stringify(shop));
    // scroll-spy
    await page.evaluate(() => { const e = document.getElementById('weaves'); window.scrollTo({ top: e.getBoundingClientRect().top + scrollY, behavior: 'instant' }); });
    const spyOk = !mobile && await until8(page, () => document.querySelector('#nav nav a[href="#weaves"]').getAttribute('aria-current') === 'true', 2500);
    if (!mobile) check(`T8 [${prof.label}] scroll-spy sets aria-current="true" on the current section link`, spyOk && await page.evaluate(() => document.querySelectorAll('#nav nav [aria-current]').length === 1));
    // back to top: no "#" left in the URL
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await page.waitForTimeout(200);
    await page.locator('footer a[href="#"]').first().click();
    const atTop = await until8(page, () => scrollY === 0, 4000);
    check(`T8 [${prof.label}] footer back-to-top scrolls to 0 and leaves no # in the URL`, atTop && !/#/.test(page.url()), page.url());
    // mobile menu
    if (mobile) {
      const st = () => page.evaluate(() => ({ exp: document.getElementById('menuBtn').getAttribute('aria-expanded'), ae: document.activeElement.id || document.activeElement.className || document.activeElement.tagName,
        inNav: document.getElementById('nav').contains(document.activeElement), hidden: document.getElementById('menu').classList.contains('hidden') }));
      await page.locator('#menuBtn').tap();
      const o = await st();
      const firstFocused = await page.evaluate(() => document.activeElement === document.querySelector('#menu a'));
      check(`T8 [${prof.label}] opening the menu sets aria-expanded and focuses the first link`, o.exp === 'true' && !o.hidden && firstFocused, JSON.stringify(o));
      const seen = new Set(); let allIn = true, wrapped = false;
      for (let i = 0; i < 14; i++) { await page.keyboard.press('Tab'); const x = await st(); allIn = allIn && x.inNav; const id = await page.evaluate(() => [...document.querySelectorAll('#nav a, #nav button')].indexOf(document.activeElement)); if (seen.has(id)) wrapped = true; seen.add(id); }
      await page.keyboard.press('Shift+Tab'); const back = await st();
      check(`T8 [${prof.label}] Tab cycles inside the open menu (never leaves the header, wraps around)`, allIn && wrapped && back.inNav, JSON.stringify({ allIn, wrapped, back }));
      await page.keyboard.press('Escape');
      const c = await st();
      check(`T8 [${prof.label}] Escape closes the menu, aria-expanded false, focus back on #menuBtn`, c.exp === 'false' && c.hidden && c.ae === 'menuBtn', JSON.stringify(c));
      await page.locator('#menuBtn').tap(); await page.locator('#menuBtn').focus();
      await page.keyboard.press('Escape');
      const c2 = await st();
      check(`T8 [${prof.label}] Escape also works with focus on the menu button`, c2.exp === 'false' && c2.hidden && c2.ae === 'menuBtn', JSON.stringify(c2));
      // closed: the trap is released
      await page.locator('#menuBtn').focus();
      await page.keyboard.press('Tab');
      const rel = await st();
      check(`T8 [${prof.label}] focus trap released after closing (Tab leaves the header)`, !rel.inNav, JSON.stringify(rel));
    }
    check(`T8 [${prof.label}] no page errors`, errs.length === 0, errs.join());
    await ctx.close();
  }
}

// ---- T9: a product in the first mobile screen, consistent CTA labels, stable layout ----
{
  const until9 = (page, fn, ms = 3000) => page.waitForFunction(fn, null, { timeout: ms, polling: 25 }).then(() => true, () => false);
  for (const prof of PROFILES) {
    const mobile = !!prof.opts.isMobile;
    const ctx = await browser.newContext(prof.opts);
    await ctx.route(CDN, r => r.abort());
    await ctx.addInitScript(() => {
      window.__cls = 0;
      try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); } catch (e) {}
    });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await until9(page, () => !document.querySelector('.loom'), 5000);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(800);
    if (mobile) {
      const m = await page.evaluate(() => {
        const img = document.querySelector('#hero .hero-photo img').getBoundingClientRect();
        const btns = [...document.querySelectorAll('#hero [data-hero] a[href^="#"]')].map(a => { const r = a.getBoundingClientRect(); return { w: r.width, h: r.height, top: r.top, left: r.left }; });
        const h1 = document.querySelector('h1').getBoundingClientRect(), tag = document.querySelector('#hero figcaption');
        const tr = tag.getBoundingClientRect(), ir = document.querySelector('#hero .hero-photo').getBoundingClientRect();
        return { imgTop: img.top, visible: Math.min(img.bottom, innerHeight) - Math.max(img.top, 0), btns, vw: document.documentElement.clientWidth,
          tagBelow: tr.top >= ir.bottom - 0.5, tagPos: getComputedStyle(tag).position, h1OverTag: !(h1.bottom <= tr.top || h1.top >= tr.bottom), imgFirst: ir.top < h1.top };
      });
      check(`T9 [${prof.label}] hero photo starts above 664 and shows >= 200px in the first screen`, m.imgTop < 664 && m.visible >= 200, JSON.stringify({ top: m.imgTop, visible: m.visible }));
      const [a, b] = m.btns;
      check(`T9 [${prof.label}] both hero CTAs are full width, equal (+-1px), >= 48px tall, stacked`,
        m.btns.length === 2 && Math.abs(a.w - b.w) <= 1 && Math.abs(a.w - (m.vw - 48)) <= 1 && a.h >= 48 && b.h >= 48 && b.top >= a.top + a.h - 1 && Math.abs(a.left - b.left) <= 1, JSON.stringify(m.btns));
      check(`T9 [${prof.label}] photo comes first, the tag sits below it (static) and does not cover the H1`, m.imgFirst && m.tagBelow && m.tagPos === 'relative' && !m.h1OverTag, JSON.stringify(m));
    } else {
      const d = await page.evaluate(() => { const h = document.querySelector('h1'), lh = parseFloat(getComputedStyle(h).lineHeight);
        return { h: h.getBoundingClientRect().height, lh, ratio: h.getBoundingClientRect().height / lh, dl: document.querySelector('#hero dl').getBoundingClientRect().bottom + scrollY, vh: innerHeight }; });
      check(`T9 [${prof.label}] H1 is <= 3 lines and the price list ends above the fold`, d.ratio <= 3.3 && d.dl <= d.vh, JSON.stringify(d));
      const cta = await page.evaluate(() => { const i = document.querySelector('#cta img'), r = i.getBoundingClientRect(), c = document.querySelector('#cta .rounded-3xl').getBoundingClientRect();
        return { w: r.width, h: r.height, fills: Math.abs(r.height - c.height) <= 2 && r.right <= c.right + 1 }; });
      check(`T9 [${prof.label}] closing CTA photo column shows and fills the card height`, cta.w > 300 && cta.fills, JSON.stringify(cta));
    }
    // labels
    const L = await page.evaluate(() => {
      const vis = a => [...a.childNodes].map(function f(n) { return n.nodeType === 3 ? n.textContent : (n.nodeType === 1 && !n.matches('svg, .sr-only') ? [...n.childNodes].map(f).join('') : ''); }).join('').replace(/\s+/g, ' ').trim();
      const inNav = a => a.closest('#nav, footer');
      const hashSarees = [...document.querySelectorAll('a[href^="#sarees"]')].filter(a => !inNav(a)).map(vis);
      const navSarees = [...document.querySelectorAll('#nav a[href^="#sarees"]')].length;
      const coll = [...document.querySelectorAll('a[href*="bekhoj.com/collections/"]')].filter(a => !a.closest('#nav')).map(a => ({ href: a.getAttribute('href').split('/').pop(), t: vis(a) }));
      const ext = [...document.querySelectorAll('main a[href^="https://www.bekhoj.com"]')].filter(a => !a.closest('#sarees article, .hero-photo')).map(a => ({ t: vis(a), arrow: !!a.querySelector('svg[aria-hidden="true"]'), sr: [...a.querySelectorAll('.sr-only')].map(x => x.textContent.trim()) }));
      return { hashSarees, navSarees, coll, ext };
    });
    check(`T9 [${prof.label}] every in-page CTA to #sarees reads "See the sarees"`, L.hashSarees.length >= 1 && L.hashSarees.every(t => t === 'See the sarees'), JSON.stringify(L.hashSarees));
    const want = { 'madhya-pradesh': 'Shop all sarees', 'madhya-pradesh-texttiles-chanderi': 'Shop Chanderi', 'madhya-pradesh-texttiles-maheshwari': 'Shop Maheshwari' };
    check(`T9 [${prof.label}] every bekhoj.com/collections link reads Shop all sarees / Shop Chanderi / Shop Maheshwari (mobile header: "Shop")`,
      L.coll.length >= 6 && L.coll.every(c => want[c.href] === c.t), JSON.stringify(L.coll.filter(c => want[c.href] !== c.t)));
    check(`T9 [${prof.label}] every external bekhoj.com link in main has an aria-hidden arrow and "(on bekhoj.com)" for screen readers`,
      L.ext.length >= 4 && L.ext.every(e => e.arrow && e.sr.length === 1 && e.sr[0] === '(on bekhoj.com)'), JSON.stringify(L.ext.filter(e => !(e.arrow && e.sr.length === 1))));
    const alt = await page.$eval('#hero .hero-photo img', i => i.alt);
    check(`T9 [${prof.label}] hero alt does not say "draped" and describes the photo`, !/drape/i.test(alt) && /purple/i.test(alt) && alt.length > 30, alt);
    // layout stability
    await page.waitForTimeout(500);
    const cls = await page.evaluate(() => window.__cls);
    check(`T9 [${prof.label}] cumulative layout shift after load < 0.05`, cls < 0.05, cls.toFixed(4));
    // progress thread no longer overlaps the logo
    const pr = await page.evaluate(() => { const f = document.getElementById('tbFill').parentElement.getBoundingClientRect(), l = document.querySelector('#nav .nav-logo').getBoundingClientRect();
      return { inHeader: !!document.getElementById('tbFill').closest('#nav'), overlap: !(f.bottom <= l.top || f.top >= l.bottom) }; });
    await page.evaluate(() => window.scrollTo({ top: 2000, behavior: 'instant' }));
    await page.waitForTimeout(400);
    const pr2 = await page.evaluate(() => { const f = document.getElementById('tbFill').parentElement.getBoundingClientRect(), l = document.querySelector('#nav .nav-logo').getBoundingClientRect(), n = document.getElementById('nav').getBoundingClientRect();
      return { overlap: !(f.bottom <= l.top || f.top >= l.bottom), inside: f.bottom <= n.bottom + 0.5 && f.top >= n.top, logoBottom: l.bottom, fillTop: f.top }; });
    check(`T9 [${prof.label}] reading-progress thread sits in the header's lower edge and never overlaps the logo`, pr.inHeader && !pr.overlap && !pr2.overlap && pr2.inside, JSON.stringify({ pr, pr2 }));
    check(`T9 [${prof.label}] no page errors`, errs.length === 0, errs.join());
    await ctx.close();
  }
}

// ---- T10: flat product grid, provenance on cards, peek-tag hidden until hover or focus ----
{
  const SHOTS = process.env.T10_SHOTS || '';
  const until10 = (page, fn, ms = 4000) => page.waitForFunction(fn, null, { timeout: ms, polling: 25 }).then(() => true, () => false);
  for (const prof of PROFILES) {
    const mobile = !!prof.opts.isMobile;
    const ctx = await browser.newContext(prof.opts);
    await ctx.route(CDN, r => r.abort());
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await until10(page, () => !document.querySelector('.loom'), 5000);
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => document.getElementById('sarees').scrollIntoView({ behavior: 'instant' }));
    await page.waitForTimeout(700);
    // make sure every card has finished its reveal before measuring
    await page.evaluate(async () => { for (const a of document.querySelectorAll('#sarees article')) { a.scrollIntoView({ block: 'center', behavior: 'instant' }); await new Promise(r => setTimeout(r, 60)); } });
    await page.waitForTimeout(600);
    const G = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('#sarees article[data-weave]')];
      const lh = e => { const cs = getComputedStyle(e); return parseFloat(cs.lineHeight); };
      return {
        n: cards.length, lift: document.querySelectorAll('.lift').length,
        cards: cards.map(c => {
          const h3 = c.querySelector('h3'), a = h3 && h3.querySelector('a'), price = c.querySelector('p.num');
          const prov = [...c.querySelectorAll('p')].find(p => /district/.test(p.textContent));
          return {
            priceTop: Math.round(price.getBoundingClientRect().top * 10) / 10, priceBelowTitle: price.getBoundingClientRect().top >= h3.getBoundingClientRect().bottom - 0.5,
            lines: Math.round(h3.getBoundingClientRect().height / lh(h3)), a: !!a, aText: a && a.textContent.trim(), aHasPrice: !!a && /₹|&#8377;|\d,\d{3}/.test(a.textContent),
            aCount: c.querySelectorAll('a').length, h3Text: h3.textContent.trim(), price: price.textContent.trim(),
            prov: prov && prov.textContent.trim(), provColor: prov && getComputedStyle(prov).color, provFs: prov && parseFloat(getComputedStyle(prov).fontSize),
            weave: c.dataset.weave,
          };
        }),
      };
    });
    // group by row using card top
    const tops = await page.$$eval('#sarees article[data-weave]', els => els.map(e => Math.round(e.getBoundingClientRect().top + scrollY)));
    const byRow = {}; tops.forEach((t, i) => { (byRow[t] = byRow[t] || []).push(G.cards[i].priceTop); });
    const rowsOk = Object.values(byRow).every(r => Math.max(...r) - Math.min(...r) <= 1);
    const nRows = Object.keys(byRow).length;
    if (!mobile) check(`T10 [${prof.label}] price top aligned (±1px) within each of the ${nRows} grid rows; no .lift`, G.n === 6 && rowsOk && nRows === 2 && G.lift === 0, JSON.stringify({ byRow, lift: G.lift }));
    else check(`T10 [${prof.label}] one column, price top aligned, no .lift`, nRows === 6 && rowsOk && G.lift === 0, JSON.stringify({ byRow, lift: G.lift }));
    check(`T10 [${prof.label}] every card title is <= 2 lines and the price sits below the title`, G.cards.every(c => c.lines <= 2 && c.priceBelowTitle), JSON.stringify(G.cards.map(c => [c.lines, c.priceBelowTitle])));
    check(`T10 [${prof.label}] no .lift rule in the stylesheet`, await page.evaluate(() => ![...document.styleSheets].some(s => { try { return [...s.cssRules].some(r => /\.lift\b/.test(r.cssText)); } catch (e) { return false; } })));
    check(`T10 [${prof.label}] each card has a provenance line (weave · town, district) in ink-3 at >= 12px`,
      G.cards.every(c => c.prov && (c.weave === 'chanderi' ? /^Chanderi · Chanderi, Ashoknagar district$/ : /^Maheshwari · Maheshwar, Khargone district$/).test(c.prov) && c.provColor === 'rgb(110, 98, 88)' && c.provFs >= 12), JSON.stringify(G.cards.map(c => [c.prov, c.provColor])));
    check(`T10 [${prof.label}] card <h3> wraps the single product link; link text is the product name without price`,
      G.cards.every(c => c.a && c.aCount === 1 && c.aText.length > 8 && c.aText === c.h3Text && !c.aHasPrice), JSON.stringify(G.cards.map(c => [c.aCount, c.aText, c.aHasPrice])));
    // the stretched link makes the whole card clickable
    const hit = await page.evaluate(() => [...document.querySelectorAll('#sarees article[data-weave]')].map(c => { c.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = c.querySelector('img').getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, Math.min(r.top + r.height / 2, innerHeight - 2)); return !!e && (!!e.closest('a') ? e.closest('article') === c : null); }));
    check(`T10 [${prof.label}] photo area of a card is part of its link (stretched link)`, hit.filter(x => x === true).length >= 1 && hit.every(x => x !== false), JSON.stringify(hit));
    // chip counts
    const counts = await page.$$eval('#sarees [data-filter]', els => els.map(e => [e.dataset.filter, e.querySelector('[data-chipcount]').textContent.trim()]));
    check(`T10 [${prof.label}] chip counts All 6 / Chanderi 4 / Maheshwari 2`, JSON.stringify(counts) === JSON.stringify([['all', '6'], ['chanderi', '4'], ['maheshwari', '2']]), JSON.stringify(counts));
    // filtering still works and prices stay aligned
    await page.click('[data-filter="maheshwari"]');
    await page.waitForTimeout(300);
    const vis = await page.$$eval('#sarees article[data-weave]', els => els.filter(e => !e.hidden && e.getClientRects().length).length);
    await page.click('[data-filter="all"]');
    check(`T10 [${prof.label}] Maheshwari chip shows 2 cards`, vis === 2, String(vis));

    {
      // peek-tag: fully hidden at rest
      await page.evaluate(() => { window.scrollBy(0, 0); document.activeElement && document.activeElement.blur(); });
      await page.mouse.move(2, 2);
      await page.waitForTimeout(1000);
      const rest = await page.evaluate(() => [...document.querySelectorAll('#sarees article[data-weave]')].map(c => {
        const img = c.querySelector('img').getBoundingClientRect(), box = c.querySelector('.relative.overflow-hidden').getBoundingClientRect();
        return [...c.querySelectorAll('.peek-tag, .peek-tag *')].map(t => {
          const r = t.getBoundingClientRect(), cs = getComputedStyle(t);
          const inter = Math.max(0, Math.min(r.right, box.right) - Math.max(r.left, box.left)) * Math.max(0, Math.min(r.bottom, box.bottom) - Math.max(r.top, box.top));
          return { hidden: cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0 || inter === 0, inter };
        }).every(x => x.hidden);
      }));
      check(`T10 [${prof.label}] at rest the hover tag has no visible pixels (hidden or fully outside the photo box)`, rest.length === 6 && rest.every(Boolean), JSON.stringify(rest));
      if (!mobile) {
        const sliver = await page.evaluate(() => { const c = document.querySelector('#sarees article[data-weave]'); const t = c.querySelector('.peek-card'); const b = c.querySelector('.relative.overflow-hidden').getBoundingClientRect(); const r = t.getBoundingClientRect(); return { cardBottom: r.bottom, boxTop: b.top }; });
        check(`T10 [${prof.label}] hover tag sits entirely above the photo box when idle (bottom <= photo top)`, sliver.cardBottom <= sliver.boxTop + 0.5, JSON.stringify(sliver));
      }
    }
    if (!mobile) {
      // hover shows it
      const card = page.locator('#sarees article[data-weave]').nth(1);
      await card.scrollIntoViewIfNeeded();
      const box = await card.locator('img').boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(1100);
      const hv = await page.evaluate(() => { const c = document.querySelectorAll('#sarees article[data-weave]')[1]; const r = c.querySelector('.peek-card').getBoundingClientRect(), b = c.querySelector('.relative.overflow-hidden').getBoundingClientRect(); return { vis: getComputedStyle(c.querySelector('.peek-tag')).visibility, inside: r.top >= b.top && r.bottom > b.top + 20 }; });
      check(`T10 [${prof.label}] hover reveals the tag over the photo`, hv.vis === 'visible' && hv.inside, JSON.stringify(hv));
      if (SHOTS && prof.label.startsWith('desktop')) { await page.screenshot({ path: SHOTS + '/sarees-hover-1440.png', clip: { x: 0, y: Math.max(0, box.y - 120), width: 1440, height: 720 } }); }
      await page.mouse.move(2, 2);
      await page.waitForTimeout(1000);
      // keyboard focus shows it too, with a visible ring on the card
      await page.evaluate(() => document.querySelectorAll('#sarees article a')[2].focus({ focusVisible: true }));
      await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
      await page.waitForTimeout(1100);
      const fk = await page.evaluate(() => { const c = document.querySelectorAll('#sarees article[data-weave]')[2]; const a = c.querySelector('a'); const r = c.querySelector('.peek-card').getBoundingClientRect(), b = c.querySelector('.relative.overflow-hidden').getBoundingClientRect(); const o = getComputedStyle(a, '::after');
        return { focused: document.activeElement === a, vis: getComputedStyle(c.querySelector('.peek-tag')).visibility, inside: r.bottom > b.top + 20, ring: o.outlineStyle + ' ' + o.outlineWidth, w: c.getBoundingClientRect().width, aw: parseFloat(o.width) }; });
      check(`T10 [${prof.label}] keyboard focus reveals the tag and draws the focus ring around the whole card`, fk.focused && fk.vis === 'visible' && fk.inside && /solid 2px/.test(fk.ring) && Math.abs(fk.aw - fk.w) <= 1, JSON.stringify(fk));
      if (SHOTS && prof.label.startsWith('desktop')) { const b2 = await page.locator('#sarees article[data-weave]').nth(2).boundingBox(); await page.screenshot({ path: SHOTS + '/sarees-focus-1440.png', clip: { x: 0, y: Math.max(0, b2.y - 120), width: 1440, height: 720 } }); }
    }
    if (SHOTS && !prof.opts.reducedMotion) {
      await page.evaluate(() => document.activeElement && document.activeElement.blur());
      await page.mouse.move(2, 2);
      await page.waitForTimeout(1000);
      const sec = await page.evaluate(() => { const s = document.getElementById('sarees'); const r = s.getBoundingClientRect(); return { y: r.top + scrollY, h: r.height }; });
      const pngTag = mobile ? 'sarees-390' : 'sarees-1440';
      await page.screenshot({ path: `${SHOTS}/${pngTag}.png`, fullPage: true, clip: { x: 0, y: sec.y, width: prof.opts.viewport.width, height: sec.h } });
    }
    check(`T10 [${prof.label}] no page errors`, errs.length === 0, errs.join());
    await ctx.close();
  }
}

// ---- T11: plain labels, one heading system, less repetition, partner row, FAQ measure, honest footer, JSON-LD ----
{
  const css11 = fs.readFileSync(path.join(ROOT, 'src/styles.css'), 'utf8');
  check('T11 collaborations section and its CSS are gone', !/id="collab"|collab-tag/.test(html + css11));
  const SHOTS11 = process.env.T11_SHOTS || '';
  for (const prof of PROFILES) {
    const mobile = !!prof.opts.isMobile;
    const ctx = await browser.newContext(prof.opts);
    await ctx.route(CDN, r => r.abort());
    await ctx.addInitScript(() => { try { sessionStorage.setItem('bk:woven', '1'); } catch (e) {} });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await page.waitForTimeout(600);
    const norm = t => t.replace(/\s+/g, ' ').trim();
    const d = await page.evaluate(() => {
      const nm = t => t.replace(/\s+/g, ' ').trim();
      const eyebrows = ['sarees', 'weaves', 'story', 'help', 'faq'].map(id => {
        const h2 = document.querySelector('#' + id + ' h2');
        const p = h2.previousElementSibling;
        return { id, label: p ? nm(p.textContent) : null, tag: p ? p.tagName : null, h2: nm(h2.textContent) };
      });
      const levels = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map(h => +h.tagName[1]);
      const skips = levels.filter((l, i) => i > 0 && l > levels[i - 1] + 1);
      const ems = [...document.querySelectorAll('em')].map(e => ({ ok: !!e.closest('h1, #story h2, #cta h2'), txt: e.textContent }));
      const clayItalic = [...document.querySelectorAll('body *')].filter(e => {
        if (e.closest('svg, .loom, .wm-text')) return false;
        const cs = getComputedStyle(e);
        return e.getClientRects().length && cs.fontStyle === 'italic' && (cs.color === 'rgb(169, 68, 42)' || cs.color === 'rgb(229, 154, 130)') && !e.closest('h1, #story h2, #cta h2');
      }).map(e => e.tagName + '.' + String(e.className).slice(0, 30) + ' ' + e.textContent.trim().slice(0, 24));
      const tag = [...document.querySelectorAll('footer p')].find(p => /Slow cloth/.test(p.textContent));
      const fh2 = document.querySelector('footer > h2');
      // visible body text, minus FAQ answers, the delivery ruler, decoration and alt text
      const parts = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        const el = n.parentElement;
        if (!el || el.closest('svg, [aria-hidden="true"], script, style, noscript, .loom, .faq-a, .faq-q, .ruler, .sr-only, [hidden]')) continue;
        if (!el.getClientRects().length) continue;
        parts.push(n.textContent);
      }
      const body = nm(parts.join(' '));
      window.__body = body;
      const proof = document.querySelector('section[aria-label="Why order from BEKHOJ"]');
      const row = document.querySelector('.partners');
      const imgs = row ? [...row.querySelectorAll('img')] : [];
      const cs0 = imgs[0] ? getComputedStyle(imgs[0]) : null;
      const rects = imgs.map(i => i.getBoundingClientRect());
      const pr = proof.getBoundingClientRect(), steps = proof.querySelector('ul.steps').getBoundingClientRect();
      const map = document.querySelector('footer svg[role="img"]');
      return {
        eyebrows, levels, skips, h1n: document.querySelectorAll('h1').length, ems, clayItalic,
        tagPx: parseFloat(getComputedStyle(tag).fontSize), fh2: fh2 ? { t: nm(fh2.textContent), sr: fh2.classList.contains('sr-only') } : null,
        days: (body.match(/2 to 3 business days/gi) || []).length, odop: (body.match(/ODOP|One District One Product/gi) || []).length,
        tax: (body.match(/tax and shipping/gi) || []).length,
        row: row ? { inProof: proof.contains(row), below: row.getBoundingClientRect().top >= steps.bottom - 1, n: imgs.length, filter: cs0.filter, op: cs0.opacity,
          alts: imgs.map(i => i.alt), sameRow: rects.length === 2 && Math.abs((rects[0].top + rects[0].height / 2) - (rects[1].top + rects[1].height / 2)) < 12, text: nm(row.textContent), loaded: imgs.every(i => i.naturalWidth > 0 || i.loading === 'lazy') } : null,
        map: map ? { label: map.getAttribute('aria-label'), texts: [...map.querySelectorAll('text')].map(t => nm(t.textContent)) } : null,
        footerAll: nm(document.querySelector('footer').textContent),
      };
    });
    check(`T11 [${prof.label}] section eyebrows are plain labels, no numerals`,
      JSON.stringify(d.eyebrows.map(e => e.label)) === JSON.stringify(['The sarees', 'The weaves', 'Our story', 'Delivery and returns', 'Questions']) && d.eyebrows.every(e => e.tag === 'P' && !/^[IVX]+\./.test(e.label)), JSON.stringify(d.eyebrows));
    check(`T11 [${prof.label}] italic clay emphasis only in H1, story H2 and CTA H2 (3 <em>, no other clay italics)`,
      d.ems.length === 3 && d.ems.every(e => e.ok) && d.clayItalic.length === 0, JSON.stringify({ ems: d.ems, clayItalic: d.clayItalic }));
    check(`T11 [${prof.label}] footer tagline <= 28px and footer has a visually hidden <h2>Site links</h2>`,
      d.tagPx <= 28 && d.fh2 && d.fh2.t === 'Site links' && d.fh2.sr, JSON.stringify({ px: d.tagPx, h2: d.fh2 }));
    check(`T11 [${prof.label}] heading outline: one H1, first heading is the H1, no skipped levels`,
      d.h1n === 1 && d.levels[0] === 1 && d.skips.length === 0 && d.levels.filter(l => l === 2).length === 7, JSON.stringify(d.levels));
    check(`T11 [${prof.label}] visible body text: "2 to 3 business days" <= 3, ODOP / One District One Product <= 2, "tax and shipping" <= 3`,
      d.days <= 3 && d.days >= 1 && d.odop <= 2 && d.odop >= 1 && d.tax <= 3, JSON.stringify({ days: d.days, odop: d.odop, tax: d.tax }));
    check(`T11 [${prof.label}] peek-tags no longer repeat delivery text`, !(await page.$$eval('.peek-tag', ts => ts.some(t => /business days/i.test(t.textContent)))));
    check(`T11 [${prof.label}] partner logos: one muted row inside the proof strip section, below the four reasons; grayscale(1) opacity .75; Shoppre caption`,
      d.row && d.row.inProof && d.row.below && d.row.n === 2 && d.row.filter === 'grayscale(1)' && d.row.op === '0.75' && (mobile || d.row.sameRow)
      && /International shipping partner/.test(d.row.text) && d.row.alts.join('|') === 'ODOP, One District One Product|Shoppre.com, delivering happiness', JSON.stringify(d.row));
    if (d.row) {
      const li = page.locator('.partners .partner').nth(1);
      await page.evaluate(() => document.querySelector('.partners').scrollIntoView({ behavior: 'instant', block: 'center' }));
      await page.waitForTimeout(700);
      await li.hover();
      await page.waitForTimeout(400);
      const hv = await page.evaluate(() => { const c = getComputedStyle(document.querySelector('.partners .partner:nth-child(2) img')); return { f: c.filter, o: c.opacity }; });
      await page.mouse.move(2, 2);
      check(`T11 [${prof.label}] partner logo returns to full colour on hover`, hv.f === 'none' && hv.o === '1', JSON.stringify(hv));
      await page.evaluate(() => document.querySelector('.partners').insertAdjacentHTML('afterbegin', '<li class="partner" id="fp"><a href="#" id="fpa">x</a><img src="assets/odop-logo.png" width="10" height="10" alt=""></li>'));
      await page.focus('#fpa');
      await page.waitForTimeout(400);
      const fc = await page.evaluate(() => { const c = getComputedStyle(document.querySelector('#fp img')); return { f: c.filter, o: c.opacity }; });
      await page.evaluate(() => document.getElementById('fp').remove());
      check(`T11 [${prof.label}] partner logo returns to full colour when a control inside it has focus`, fc.f === 'none' && fc.o === '1', JSON.stringify(fc));
    }
    check(`T11 [${prof.label}] footer map says Maheshwar (the town), in <text> and aria-label`,
      d.map && /Maheshwar in the south west/.test(d.map.label) && !/Maheshwari/.test(d.map.label) && d.map.texts.includes('Maheshwar') && !d.map.texts.includes('Maheshwari'), JSON.stringify(d.map));
    // FAQ answer measure: open each answer and compare its width with a 65ch probe in the same font
    const faqm = await page.evaluate(async () => {
      const out = [];
      for (const det of document.querySelectorAll('#faq details')) {
        det.open = true;
        const a = det.querySelector('.faq-a');
        const probe = document.createElement('div');
        probe.style.cssText = 'width:65ch;height:1px;visibility:hidden;position:absolute;left:0;top:0';
        probe.style.font = getComputedStyle(a).font;
        a.parentElement.appendChild(probe);
        out.push({ w: a.getBoundingClientRect().width, ch65: probe.getBoundingClientRect().width, mw: getComputedStyle(a).maxWidth });
        probe.remove();
        det.open = false;
      }
      return out;
    });
    check(`T11 [${prof.label}] every FAQ answer is <= 65ch wide`, faqm.length === 6 && faqm.every(x => x.w <= x.ch65 + 0.5 && parseFloat(x.mw) <= x.ch65 + 0.5), JSON.stringify(faqm));
    // JSON-LD equals the visible FAQ
    const ld = await page.evaluate(() => {
      const nm = t => t.replace(/\s+/g, ' ').trim();
      const g = JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent)['@graph'];
      const f = g.find(x => x['@type'] === 'FAQPage').mainEntity;
      return { ld: f.map(q => [nm(q.name), nm(q.acceptedAnswer.text)]), vis: [...document.querySelectorAll('#faq details')].map(det => [nm(det.querySelector('.faq-q').textContent), nm(det.querySelector('.faq-a').textContent)]) };
    });
    check(`T11 [${prof.label}] FAQPage JSON-LD questions and answers equal the visible FAQ, in order`, ld.vis.length === 6 && JSON.stringify(ld.ld) === JSON.stringify(ld.vis), JSON.stringify(ld));
    check(`T11 [${prof.label}] no page errors`, errs.length === 0, errs.join());
    if (SHOTS11 && !prof.opts.reducedMotion) {
      await page.evaluate(() => document.querySelectorAll('#faq details').forEach(x => x.open = false));
      const w = prof.opts.viewport.width, tag = mobile ? '390' : '1440';
      for (const [name, sel] of [['proof-partners', 'section[aria-label="Why order from BEKHOJ"]'], ['weaves', '#weaves'], ['help', '#help'], ['faq', '#faq'], ['cta', '#cta'], ['footer', 'footer']]) {
        await page.evaluate(s => document.querySelector(s).scrollIntoView({ behavior: 'instant', block: 'start' }), sel);
        await page.waitForTimeout(900);
        const box = await page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { y: r.top + scrollY, h: r.height }; }, sel);
        await page.screenshot({ path: `${SHOTS11}/${name}-${tag}.png`, fullPage: true, clip: { x: 0, y: box.y, width: w, height: box.h } });
      }
    }
    await ctx.close();
  }
  // static: the sticky nav and anchors still resolve and README records the owner actions
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  check('T11 README: WhatsApp number has no leading 0 or 00; Shoppre role to confirm', /no leading 0|without a leading 0/i.test(readme) && /Shoppre/.test(readme) && /OWNER ACTION/.test(readme));
  check('T11 README lists collection slugs and founder name under OWNER ACTION: verify', /OWNER ACTION: verify/.test(readme) && /texttiles/.test(readme) && /founder/i.test(readme));
}

// ---- T12: responsive images, social meta, photography brief, final QA ----
{
  const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const sh = await import('sharp').then(m => m.default);
  const css12 = read('src/styles.css');
  // pipeline: sources in assets/img/src, generated sizes next to them
  const srcDir = path.join(ROOT, 'assets/img/src');
  const srcs = fs.readdirSync(srcDir).filter(f => /\.(jpe?g|png)$/i.test(f));
  check('T12 package.json: sharp pinned exactly (devDependency) and `images` script runs scripts/build-images.mjs',
    /^\d+\.\d+\.\d+$/.test(pkg.devDependencies.sharp || '') && /scripts\/build-images\.mjs/.test(pkg.scripts.images || '') && fs.existsSync(path.join(ROOT, 'scripts/build-images.mjs')), JSON.stringify([pkg.devDependencies.sharp, pkg.scripts.images]));
  const WIDTHS12 = [480, 800, 1200, 1600];
  const missing = [], extra = [];
  const want = new Set();
  for (const f of srcs) {
    const name = f.replace(/\.[^.]+$/, '');
    const { width } = await sh(path.join(srcDir, f)).metadata();
    for (const w of [...WIDTHS12.filter(x => x < width), width]) for (const e of ['avif', 'webp', 'jpg']) { const o = `${name}-${w}.${e}`; want.add(o); if (!fs.existsSync(path.join(ROOT, 'assets/img', o))) missing.push(o); }
  }
  want.add('saree-purple-hero-376.avif'); want.add('saree-purple-hero-376.webp'); want.add('saree-purple-hero-376.jpg');
  for (const f of fs.readdirSync(path.join(ROOT, 'assets/img'))) if (/-\d+\.(avif|webp|jpg)$/.test(f) && !want.has(f)) extra.push(f);
  check('T12 assets/img/src holds the 6 source JPEGs; every <name>-<w>.{avif,webp,jpg} (w in 480/800/1200/1600 <= source, plus source width) exists, none stale',
    srcs.length === 6 && missing.length === 0 && extra.length === 0, JSON.stringify({ missing, extra }));
  // determinism: run the pipeline and compare every generated file byte for byte (the run rewrites them; identical bytes => clean git diff)
  {
    const outs = [...fs.readdirSync(path.join(ROOT, 'assets/img')).filter(f => /-\d+\.(avif|webp|jpg)$/.test(f)).map(f => 'assets/img/' + f), 'assets/og.jpg', 'assets/favicon.svg', 'assets/favicon-32.png', 'favicon.ico'];
    const crypto = await import('node:crypto');
    const hash = () => Object.fromEntries(outs.map(f => [f, crypto.createHash('sha1').update(fs.readFileSync(path.join(ROOT, f))).digest('hex')]));
    const before = hash();
    execSync('node scripts/build-images.mjs', { cwd: ROOT, stdio: 'pipe' });
    const after = hash();
    const changed = outs.filter(f => before[f] !== after[f]);
    check('T12 `npm run images` is deterministic: rerunning rewrites every output with identical bytes', changed.length === 0 && outs.length > 40, changed.join());
  }
  // head
  const meta = (a, v) => { const m = html.match(new RegExp(`<meta ${a}="${v}" content="([^"]*)"`)); return m && m[1]; };
  check('T12 head: og:title, og:description, og:image (absolute), og:type, twitter:card=summary_large_image, theme-color #faf7f1, robots noindex kept',
    meta('property', 'og:title') && meta('property', 'og:description') && /^https:\/\/.+\/assets\/og\.jpg$/.test(meta('property', 'og:image') || '') && meta('property', 'og:type') === 'website'
    && meta('name', 'twitter:card') === 'summary_large_image' && meta('name', 'theme-color') === '#faf7f1' && /noindex/.test(meta('name', 'robots') || ''),
    JSON.stringify(['og:title', 'og:description', 'og:image', 'og:type'].map(k => meta('property', k))));
  const ogm = await sh(path.join(ROOT, 'assets/og.jpg')).metadata();
  check('T12 assets/og.jpg is 1200x630 JPEG', ogm.width === 1200 && ogm.height === 630 && ogm.format === 'jpeg', JSON.stringify([ogm.width, ogm.height, ogm.format]));
  check('T12 head: icon links to assets/favicon.svg and a 32px PNG, favicon.ico committed (ICO header + PNG)',
    /<link rel="icon" href="assets\/favicon\.svg" type="image\/svg\+xml">/.test(html) && /<link rel="icon" href="assets\/favicon-32\.png" type="image\/png" sizes="32x32">/.test(html)
    && fs.existsSync(path.join(ROOT, 'favicon.ico')) && fs.readFileSync(path.join(ROOT, 'favicon.ico')).subarray(0, 4).toString('hex') === '00000100' && (await sh(path.join(ROOT, 'assets/favicon-32.png')).metadata()).width === 32);
  // polish follow-ups (static)
  const tagRule = css12.match(/@layer components \{[^]*?\n\}/);
  check('T12 .tag lives in @layer components (no unlayered position rule beating utilities)', tagRule && /\.tag \{ position: relative/.test(tagRule[0]) && !/^\.tag \{/m.test(css12.replace(tagRule[0], '')));
  check('T12 proof item 4 is "On the handloom / Woven in Chanderi and Maheshwar." with a hand icon (not the badge-check)',
    /On the handloom<\/p>\s*<p[^>]*>Woven in Chanderi and Maheshwar\.<\/p>/.test(html) && !/Made by hand/.test(html) && !/M3\.85 8\.62/.test(html) && /M18 8a2 2 0 1 1 4 0v6/.test(html));
  check('T12 footer tagline no longer echoes the H1 ("named it" gone); FAQ says "no surprises at checkout" in markup and JSON-LD, "holds no surprise" gone',
    !/from the towns that named it/.test(html) && (html.match(/no surprises at checkout/g) || []).length === 2 && !/holds no surprise/.test(html));
  check('T12 hero figure precedes the hero text in the source (md:order-last), no order-first', /<section id="hero">[^]*?<figure data-hero class="relative md:order-last[^]*?<\/figure>[^]*?<h1/.test(html) && !/order-first/.test(html));
  // docs
  const brief = fs.existsSync(path.join(ROOT, 'docs/photography-brief.md')) ? read('docs/photography-brief.md') : '';
  check('T12 docs/photography-brief.md: shot list (drape per weave, flat-lays on sand #f2ece1 at 4:5, macro zari/weave, weaver/loom, OG 1200x630), specs, naming, maker-chapter template',
    [/drape/i, /flat-?lay/i, /#f2ece1/i, /4:5/, /macro/i, /zari/i, /loom/i, /1200\s*[x×]\s*630/, /1600\s*px/i, /sRGB/, /assets\/img\/src\//, /consent/i, /years at the loom/i, /quote/i, /not published until/i].every(r => r.test(brief)), String(brief.length));
  const readme12 = read('README.md');
  check('T12 README: structure, build (build:css, vendor, images, test), owner-actions checklist items',
    [/npm run build:css/, /npm run vendor/, /npm run images/, /npm test/, /assets\/img\/src\//, /scripts\/build-images\.mjs/, /docs\/photography-brief\.md/, /OWNER ACTION: WhatsApp/, /OWNER ACTION: new photography/, /OWNER ACTION: confirm district/, /OWNER ACTION: confirm the Shoppre/,
      /texttiles/, /founder/i, /remove the `?noindex/i, /canonical/i, /bekhoj\.com/, /480 plus|only 480/i].every(r => r.test(readme12)));
  check('T12 index.html < 120 KB', Buffer.byteLength(html) < 120 * 1024, String(Buffer.byteLength(html)));
  console.log(`      index.html: ${Buffer.byteLength(html)} bytes`);

  for (const prof of PROFILES) {
    const mobile = !!prof.opts.isMobile;
    const ctx = await browser.newContext(prof.opts);
    await ctx.route(CDN, r => r.abort());
    await ctx.addInitScript(() => { try { sessionStorage.setItem('bk:woven', '1'); } catch (e) {} });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await page.waitForTimeout(600);
    const total = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < total + 600; y += 500) { await page.evaluate(v => window.scrollTo({ top: v, behavior: 'instant' }), y); await page.waitForTimeout(70); }
    await page.waitForTimeout(500);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    const pic = await page.evaluate(() => [...document.querySelectorAll('img[src*="saree-"]')].map(i => {
      const p = i.parentElement, srcs = p.tagName === 'PICTURE' ? [...p.querySelectorAll('source')] : [];
      return { src: i.getAttribute('src'), inPicture: p.tagName === 'PICTURE', types: srcs.map(s => s.type), sets: srcs.every(s => /\d+w/.test(s.getAttribute('srcset') || '') && s.getAttribute('sizes')), imgSet: !!i.getAttribute('srcset') && !!i.getAttribute('sizes'),
        w: i.getAttribute('width'), h: i.getAttribute('height'), shown: i.getClientRects().length > 0, cur: i.currentSrc, complete: i.complete && i.naturalWidth > 0 };
    }));
    check(`T12 [${prof.label}] all 10 saree images are <picture> with AVIF then WebP <source> (srcset + sizes), width/height kept`,
      pic.length === 10 && pic.every(p => p.inPicture && p.types.join() === 'image/avif,image/webp' && p.sets && p.imgSet && +p.w > 0 && +p.h > 0), JSON.stringify(pic.filter(p => !(p.inPicture && p.types.join() === 'image/avif,image/webp' && p.sets && p.imgSet))));
    check(`T12 [${prof.label}] every displayed saree image resolves to an .avif or .webp (currentSrc) and decodes`,
      pic.filter(p => p.shown).length >= 8 && pic.filter(p => p.shown).every(p => /\.(avif|webp)$/.test(p.cur) && p.complete), JSON.stringify(pic.filter(p => p.shown).map(p => p.cur.split('/').pop())));
    const hero = await page.evaluate(() => {
      const i = document.querySelector('.hero-photo img'), c4 = document.querySelectorAll('#sarees article')[3].querySelector('img'), r = i.getBoundingClientRect();
      const fig = document.querySelector('#hero figure').getBoundingClientRect(), ph = document.querySelector('.hero-photo').getBoundingClientRect(), tg = document.querySelector('#hero figcaption'), t = tg.getBoundingClientRect();
      return { fp: i.getAttribute('fetchpriority'), cur: i.currentSrc.split('/').pop(), c4: c4.currentSrc.split('/').pop(), ratio: r.width / r.height, nat: [i.naturalWidth, i.naturalHeight],
        figBottom: fig.bottom, photoBottom: ph.bottom, tagPos: getComputedStyle(tg).position, tagOverlap: t.top < ph.bottom && t.bottom > ph.bottom - 1 && t.left < ph.left + 80 + 0.1 && t.right > ph.left, tagLeftOfPhoto: t.left < ph.left };
    });
    check(`T12 [${prof.label}] hero uses its own 4:5 crop (differs from grid card 4), fetchpriority high kept`, hero.fp === 'high' && /^saree-purple-hero-/.test(hero.cur) && !/hero/.test(hero.c4) && Math.abs(hero.nat[0] / hero.nat[1] - 0.8) < 0.01, JSON.stringify(hero));
    if (!mobile) {
      check(`T12 [${prof.label}] desktop hero is a 4:5 box and the tag overlaps the photo's lower-left edge; the figure ends at the photo (frame encloses no empty space)`,
        Math.abs(hero.ratio - 0.8) < 0.02 && hero.tagPos === 'absolute' && hero.tagOverlap && hero.tagLeftOfPhoto && Math.abs(hero.figBottom - hero.photoBottom) <= 1, JSON.stringify(hero));
      // loupe uses the hero source the browser actually picked (currentSrc), so hovering needs no extra download
      await page.mouse.move(2, 2);
      const box = await page.evaluate(() => { const r = document.querySelector('.hero-photo').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await page.mouse.move(box.x, box.y); await page.mouse.move(box.x + 5, box.y + 5);
      await page.waitForTimeout(200);
      const lens = await page.evaluate(() => document.querySelector('.hero-photo .lens').style.backgroundImage);
      check(`T12 [${prof.label}] loupe reads the hero crop the browser picked`, /saree-purple-hero-\d+\.(avif|webp|jpg)/.test(lens), lens);
      await page.mouse.move(2, 2);
    } else {
      check(`T12 [${prof.label}] mobile hero tag sits below the photo (static)`, hero.tagPos === 'relative' && !hero.tagOverlap, JSON.stringify(hero));
    }
    // Tab order inside the hero follows the visual order (never jumps back up)
    await page.evaluate(() => { window.scrollTo({ top: 0, behavior: 'instant' }); document.activeElement && document.activeElement.blur(); });
    const tops = [];
    for (let k = 0; k < 14; k++) {
      await page.keyboard.press('Tab');
      const r = await page.evaluate(() => { const a = document.activeElement, h = a && a.closest('#hero'); return h ? { t: Math.round(a.getBoundingClientRect().top + scrollY), id: (a.className || a.tagName).toString().slice(0, 24) } : null; });
      if (r) tops.push(r);
    }
    check(`T12 [${prof.label}] Tab order in the hero never moves up the page (photo link, then CTAs, then partner link)`, tops.length >= 3 && tops.every((x, i) => i === 0 || x.t >= tops[i - 1].t - 1), JSON.stringify(tops));
    check(`T12 [${prof.label}] no page errors`, errs.length === 0, errs.join());
    if (process.env.T12_SHOTS && !prof.opts.reducedMotion) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${process.env.T12_SHOTS}/hero-${mobile ? 390 : 1440}.png` });
    }
    await ctx.close();
  }

  // proof strip at 320 is not cramped: one column, titles on one line, text <= 2 lines, no sideways scroll
  {
    const ctx = await browser.newContext({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
    await ctx.route(CDN, r => r.abort());
    await ctx.addInitScript(() => { try { sessionStorage.setItem('bk:woven', '1'); } catch (e) {} });
    const page = await ctx.newPage();
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await page.waitForTimeout(600);
    const s = await page.evaluate(() => {
      const lines = e => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight));
      const li = [...document.querySelectorAll('.steps .step')];
      return { cols: new Set(li.map(l => Math.round(l.getBoundingClientRect().left))).size, titles: li.map(l => lines(l.querySelector('p.font-display'))), bodies: li.map(l => lines(l.querySelector('p:not(.font-display)'))), overflow: document.documentElement.scrollWidth > innerWidth };
    });
    check('T12 [320px] proof strip: one column, every title on one line, every sentence <= 2 lines, no horizontal scroll', s.cols === 1 && s.titles.every(n => n === 1) && s.bodies.every(n => n <= 2) && !s.overflow, JSON.stringify(s));
    if (process.env.T12_SHOTS) {
      const el = await page.$('section[aria-label="Why order from BEKHOJ"]'); await el.scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
      await el.screenshot({ path: `${process.env.T12_SHOTS}/proof-320.png` });
    }
    await ctx.close();
  }

  // first-load transfer at 390x664: everything the page requests up to load plus 1.5s, fonts excluded
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });
    await ctx.route(CDN, r => r.abort());
    const page = await ctx.newPage();
    const sizes = [];
    page.on('response', async r => {
      const u = new URL(r.url());
      if (/fonts\.(googleapis|gstatic)\.com$/.test(u.host)) return;
      try { const b = await r.body(); sizes.push({ u: u.pathname, n: b.length }); } catch (e) {}
    });
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await page.waitForTimeout(1500);
    const sum = sizes.reduce((a, b) => a + b.n, 0);
    console.log(`      first-load transfer 390x664 (no fonts, uncompressed): ${sum} bytes in ${sizes.length} requests`);
    check('T12 [mobile 390x664] first-load transfer < 400 KB excluding fonts', sum < 400 * 1024 && sizes.length > 5, `${sum} bytes: ` + sizes.map(s => s.u + ':' + s.n).join(' '));
    // no 404s for the icons
    const st = await Promise.all(['/favicon.ico', '/assets/favicon.svg', '/assets/favicon-32.png', '/assets/og.jpg'].map(async u => (await ctx.request.get(BASE + u)).status()));
    check('T12 /favicon.ico, favicon.svg, favicon-32.png and og.jpg all answer 200', st.every(s => s === 200), st.join());
    await ctx.close();
  }
}

// ---- T12: every picture's sizes matches its rendered width (390, 768 tablet, 1440) ----
for (const vp of [{ width: 390, height: 664 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
  const ctx = await browser.newContext({ viewport: vp, reducedMotion: 'reduce' });
  await ctx.route(CDN, r => r.abort());
  await ctx.addInitScript(() => sessionStorage.setItem('bk:woven', '1'));
  const page = await ctx.newPage();
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.evaluate(() => document.querySelectorAll('picture img').forEach(i => { i.loading = 'eager'; }));
  await page.waitForFunction(() => [...document.querySelectorAll('picture img')].every(i => i.complete), null, { timeout: 10000 }).catch(() => {});
  // with a w-descriptor srcset, naturalWidth equals the width the sizes attribute resolves to
  const bad = await page.evaluate(() => [...document.querySelectorAll('picture img')].filter(i => i.getClientRects().length && i.naturalWidth).map(i => ({ src: i.currentSrc.split('/').pop(), r: Math.round(i.getBoundingClientRect().width), s: i.naturalWidth })).filter(x => Math.abs(x.s - x.r) / x.r >= 0.1));
  check(`T12 [${vp.width}x${vp.height}] every displayed picture's sizes is within 10% of its rendered width`, bad.length === 0, JSON.stringify(bad));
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
