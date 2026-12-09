# BEKHOJ photography brief

The photos on the site today are 640px seller snapshots (a floor, a chair leg, uneven light). The image pipeline is ready for real photography: drop the files into `assets/img/src/`, run `npm run images`, and the site serves AVIF, WebP and JPEG at up to 1600px. Until then, the pipeline only has 640px to work with, so it emits a 480px and a 640px version of each photo.

## What to shoot

One consistent set per saree, so every product page and card looks like it belongs to the same shop.

1. **Drape, per weave.** One model draped in a Chanderi and one in a Maheshwari, three-quarter and full length, pallu in frame, standing and walking. Plain, uncluttered background in daylight. Show how the cloth falls; this is what the sarees are bought for.
2. **Flat-lays, one per saree.** The saree folded to show body, border and pallu, on a sand background (`#f2ece1`, the site's sand tone), shot from above, framed 4:5 (portrait) with an even margin so the product grid can crop cleanly.
3. **Macro of zari and weave.** Close, sharp shots (about 2 cm of cloth across the frame) of the zari border, the butis and the thread structure, one per saree where possible. The "Look closer at the weave" loupe on the hero reads these at full size, so sharpness matters more here than anywhere.
4. **Weavers and looms (2 to 3 images).** The handloom with warp threads set, hands at work, a finished piece coming off the loom. Real people, in Chanderi and Maheshwar, with their consent (see the maker chapter below).
5. **Social image, 1200 x 630.** A clean landscape of the hero saree, with free space on the left for the logo. `npm run images` composes the current `assets/og.jpg` from the hero crop and logo; replace the hero source and it regenerates.

## Technical specs

- Long edge at least 1600px; shoot larger, do not upscale.
- sRGB colour profile, JPEG at high quality (the pipeline re-encodes; do not pre-sharpen or add watermarks).
- Consistent light: the same time of day or the same softbox, white balance set once. Colour accuracy matters (a saree cannot be returned for a change of mind, so the photo has to be the saree).
- Shoot the saree as it will arrive: no heavy filters, no saturation boost.
- Keep the floor, furniture and clips out of frame.

## File naming

Files go in `assets/img/src/` and are named `saree-<key>.jpg` for the main product shot (`saree-pink`, `saree-blue`, `saree-yellow`, `saree-purple`, `saree-magenta`, `saree-mustard`), for example `saree-purple.jpg`. Extra shots use a suffix: `saree-purple-drape.jpg`, `saree-purple-flatlay.jpg`, `saree-purple-macro.jpg`. Looms and weavers: `loom-chanderi-01.jpg`, `loom-maheshwar-01.jpg`. Keep the same key as the existing file so the page picks the new photo up without markup changes; a new name means adding it to `index.html` and, for a crop, to `CROPS` in `scripts/build-images.mjs`.

The hero shows a 4:5 crop of `saree-purple` (`saree-purple-hero`, see `CROPS`). With new photography, shoot or supply the hero as its own 4:5 file and remove the crop.

## Maker chapter template (not published until real)

The page has no weaver names, photos or quotes today, on purpose: nothing about a person is invented. When a weaver agrees to be featured, collect:

- **Name** (as they want it written), with written consent to use their name and photo.
- **Town** (Chanderi or Maheshwar) and the weave they make.
- **Years at the loom.**
- **One quote**, in their own words (and the language it was said in, if translated).
- **One photo** at the loom, shot to the specs above.

Format on the page: photo, name and town, "N years at the loom", the quote. This chapter is not published until real details and consent are in hand.
