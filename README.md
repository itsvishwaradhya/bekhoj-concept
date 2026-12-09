# BEKHOJ INDIA homepage concept

Concept redesign of the BEKHOJ INDIA homepage, shared as a preview for review.
Not the live store; shop links point to bekhoj.com.

- `index.html`: the one source file; the page GitHub Pages serves
- `bekhoj_landing_concept.html`: a redirect stub to `./` only (noindex, canonical `./`); do not edit it as a second copy
- `assets/img/`: saree photos (`saree-<key>.jpg`, 640x640) and `logo.svg`
- `assets/odop-logo.png`, `assets/shoppre-logo.png`: partner logos (one muted row under the proof strip)
- `src/styles.css`: Tailwind source (`@theme` tokens plus custom CSS); edit this, not the output
- `assets/css/styles.css`: compiled, minified stylesheet that `index.html` links (committed build output)
- `assets/js/config.js`: contact settings (`window.BEKHOJ_CONTACT`), loaded before main.js
- `assets/js/main.js`: all page behaviour (deferred; no inline script except the loom intro and JSON-LD)
- `assets/js/vendor/motion-11.18.2.min.js`: pinned Motion build, committed; no CDN is used at runtime and Lenis is gone (native smooth scrolling)
- `tests/smoke.mjs`: Playwright smoke test (`npm test`); uses a globally installed Playwright, not a dependency of this repo

## Build

```
npm ci
npm run build:css
```

`npm run build:css` compiles `src/styles.css` (scanning `index.html` and `assets/js`) with the pinned Tailwind CLI (4.3.5) into `assets/css/styles.css`. The output is committed because the site is served as static files from GitHub Pages with no build step and nothing is fetched at runtime. Rerunning the build on an unchanged source leaves `git diff --exit-code assets/css` clean. Any change to Tailwind classes in `index.html` needs a rebuild and a commit of the new stylesheet.

```
npm run vendor   # copies node_modules/motion/dist/motion.js (already minified) to assets/js/vendor/motion-11.18.2.min.js
```

## Owner actions

- **OWNER ACTION: WhatsApp number.** Set `whatsapp` in `assets/js/config.js` to the full number with country code, digits only (for example `"919876543210"`), with no leading 0 or 00 and no `+`, spaces or dashes (India is `91` followed by the ten-digit mobile number). Until then the "Ask us" button is an email link to care@bekhoj.com (the address already used in the FAQ). Once set, the button becomes "Ask on WhatsApp" with a prefilled message and the number shows in the "Ask us first" card and the footer.
- **OWNER ACTION: confirm district names.** Each saree card says where the weave comes from ("Chanderi · Chanderi, Ashoknagar district", "Maheshwari · Maheshwar, Khargone district"). These are the standard districts for the two towns but were not supplied by the owner; confirm or correct them in the `#sarees` cards in `index.html`.
- **OWNER ACTION: confirm the Shoppre.com role.** The partner row captions the Shoppre logo "International shipping partner". Confirm that is what the collaboration is, or give the exact wording.
- **OWNER ACTION: verify** before launch: the collection slugs `madhya-pradesh-texttiles-chanderi` and `madhya-pradesh-texttiles-maheshwari` (they spell "textiles" with two t's; check they match the store), and the founder's name (the story says only "our founder"; it is unnamed on purpose).
