# BEKHOJ INDIA homepage concept

Concept redesign of the BEKHOJ INDIA homepage, shared as a preview for review.
Not the live store; shop links point to bekhoj.com.

- `index.html`: the one source file; the page GitHub Pages serves
- `bekhoj_landing_concept.html`: a redirect stub to `./` only (noindex, canonical `./`); do not edit it as a second copy
- `assets/img/`: saree photos (`saree-<key>.jpg`, 640x640) and `logo.svg`
- `assets/odop-logo.png`, `assets/shoppre-logo.png`: collaboration logos
- `tests/smoke.mjs`: Playwright smoke test (`npm test`); uses a globally installed Playwright, not a dependency of this repo
