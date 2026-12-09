// Responsive image pipeline (npm run images). Deterministic: same inputs, same sharp version, same bytes.
//
//   assets/img/src/<name>.{jpg,png}  ->  assets/img/<name>-<w>.{avif,webp,jpg}
//
// Widths are the ones in WIDTHS that do not exceed the source, plus the source width itself as the largest
// candidate (so a 640px seller photo yields 480 and 640 only; new 1600px+ photography yields all four).
// Also writes the hero crop, the 1200x630 social image and the favicons (see the end of this file).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'assets/img/src');
const OUT = path.join(ROOT, 'assets/img');
const WIDTHS = [480, 800, 1200, 1600];
sharp.concurrency(1);   // single-threaded encoders: byte-for-byte repeatable

// Derived sources: a crop of another source, written as its own image set.
// The hero shows the purple saree without the chair and the floor, so it differs from grid card 4.
// Rectangle is in source pixels (4:5). The crop is re-cut from the original, never from an already cropped file.
const CROPS = {
  'saree-purple-hero': { from: 'saree-purple', region: { left: 200, top: 170, width: 376, height: 470 } },
};

const ENC = {
  avif: img => img.avif({ quality: 52, effort: 6, chromaSubsampling: '4:2:0' }),
  webp: img => img.webp({ quality: 78, effort: 6 }),
  jpg: img => img.jpeg({ quality: 80, mozjpeg: true, progressive: true }),
};

const sources = fs.readdirSync(SRC).filter(f => /\.(jpe?g|png)$/i.test(f)).sort();
const wanted = new Set();
const manifest = {};

async function emit(name, input, srcW) {
  const widths = [...WIDTHS.filter(w => w < srcW), srcW];
  manifest[name] = { widths };
  for (const w of widths) {
    for (const [ext, enc] of Object.entries(ENC)) {
      const file = `${name}-${w}.${ext}`;
      wanted.add(file);
      const img = sharp(input).rotate().resize({ width: w, withoutEnlargement: true }).toColourspace('srgb');
      await enc(img).toFile(path.join(OUT, file));
    }
  }
}

for (const f of sources) {
  const name = f.replace(/\.[^.]+$/, '');
  const input = path.join(SRC, f);
  const { width } = await sharp(input).metadata();
  await emit(name, input, width);
}
for (const [name, c] of Object.entries(CROPS)) {
  const input = await sharp(sources.map(f => path.join(SRC, f)).find(f => path.basename(f).startsWith(c.from + '.'))).extract(c.region).png().toBuffer();
  await emit(name, input, c.region.width);
}

// remove generated files that no longer belong to any source
for (const f of fs.readdirSync(OUT)) {
  if (/-\d+\.(avif|webp|jpg)$/.test(f) && !wanted.has(f)) fs.rmSync(path.join(OUT, f));
}

// ---- favicon: the horse mark from logo.svg on a paper tile ----
const logo = fs.readFileSync(path.join(OUT, 'logo.svg'), 'utf8');
const horse = logo.match(/<path class="cls-1" d="([^"]+)"/)[1];   // first path: the horse and its ground line
const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="21 -6 38 38"><rect x="21" y="-6" width="38" height="38" rx="7" fill="#faf7f1"/><path fill="#c35a28" d="${horse}"/></svg>\n`;
fs.writeFileSync(path.join(ROOT, 'assets/favicon.svg'), favicon);
const png32 = await sharp(Buffer.from(favicon), { density: 384 }).resize(32, 32).png({ compressionLevel: 9 }).toBuffer();
fs.writeFileSync(path.join(ROOT, 'assets/favicon-32.png'), png32);
// favicon.ico at the site root (browsers ask for /favicon.ico regardless of <link>): one 32x32 PNG-in-ICO entry
const ico = Buffer.alloc(22);
ico.writeUInt16LE(0, 0); ico.writeUInt16LE(1, 2); ico.writeUInt16LE(1, 4);
ico[6] = 32; ico[7] = 32; ico[8] = 0; ico[9] = 0; ico.writeUInt16LE(1, 10); ico.writeUInt16LE(32, 12);
ico.writeUInt32LE(png32.length, 14); ico.writeUInt32LE(22, 18);
fs.writeFileSync(path.join(ROOT, 'favicon.ico'), Buffer.concat([ico, png32]));

// ---- social image: 1200x630, the hero saree and the logo on paper ----
const W = 1200, H = 630, PH = 630, PW = 504;   // photo panel on the right, full height
const photo = await sharp(path.join(OUT, 'saree-purple-hero-376.jpg')).resize(PW, PH, { fit: 'cover' }).toBuffer();
const logoPng = await sharp(path.join(OUT, 'logo.svg'), { density: 600 }).resize({ width: 400 }).png().toBuffer();
const lm = await sharp(logoPng).metadata();
const left = W - PW;   // 696
const rules = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <rect x="${left}" y="0" width="6" height="${H}" fill="#a9442a"/>
  <rect x="${left - 22}" y="0" width="2" height="${H}" fill="#a9442a" fill-opacity=".5"/>
  <rect x="84" y="${Math.round((H - lm.height) / 2) - 46}" width="${left - 84 - 80}" height="2" fill="#a9442a" fill-opacity=".6"/>
  <rect x="84" y="${Math.round((H - lm.height) / 2) + lm.height + 44}" width="${left - 84 - 80}" height="2" fill="#a9442a" fill-opacity=".6"/>
</svg>`);
await sharp({ create: { width: W, height: H, channels: 3, background: '#faf7f1' } })
  .composite([
    { input: photo, left: W - PW, top: 0 },
    { input: rules, left: 0, top: 0 },
    { input: logoPng, left: 84 + Math.round((left - 84 - 80 - 400) / 2), top: Math.round((H - lm.height) / 2) },
  ])
  .jpeg({ quality: 84, mozjpeg: true, progressive: true })
  .toFile(path.join(ROOT, 'assets/og.jpg'));

console.log('images:', JSON.stringify(manifest));
