# Codex task A1: art pipeline and first image batch

Repository: `/home/rafat/Storage/PERSONALPROJECTS/Hollow`. Read first: `docs/ASSETS.md` (the asset contract and style guide, follow it exactly) and `HOLLOW_Storyline.md` (mood).

You are the **art lane**. Use your built-in image generation tool to make the images, then process them with Python 3 + PIL (installed; there is no network, so do not install packages).

## Files you may create or modify (only these)
`art/raw/**` (untouched generated images; git-ignored), `tools/art/**` (processing scripts), `public/assets/images/**` (final processed files), `docs/ART_LOG.md`.
Another agent is writing game code in `src/` and project config right now. Do not touch anything else. Do not run git commands that change history.

## Pipeline (`tools/art/`)
Write reusable, documented scripts (a `README.md` there explains usage):
1. **Chroma key**: remove the flat `#FF00FF` background with a soft edge (distance-based alpha) and despill magenta fringes on edge pixels.
2. **Slice and normalise sheets**: find the poses/objects on a sheet (connected components after keying, or a declared grid), trim each, and for character strips scale all frames of one character by the same factor (fit the tallest pose into the frame height minus 4 px), bottom-align and centre each into its frame, and write the strip at the frame size in ASSETS.md.
3. **Tiles**: crop a square, make it seamless (offset by half and blend the seams, or mirror-blend), resize to 256×256.
4. **Backgrounds and story panels**: resize/crop to the contract size and save as JPG quality 85.
5. **Props**: trim, cap the longest side at 512 px, save as PNG.
6. **Manifest**: regenerate `public/assets/images/manifest.json` from what exists on disk (strips with `frameWidth`, `frameHeight`, `frames`; other images with `width`, `height`).

Keep the original output of every generation in `art/raw/<asset-name>[-vN].png`. If you are unsure where your image tool saves files, look under your Codex home directory for the newest generated image and copy it.

## Batch for this task (priority order; finish each item before the next)
**Priority 1 (Chapter 1 and menus)**
1. Four friends. First generate one line-up image of all four together to lock the style, then for each friend a pose sheet: 8 poses in a 4×2 grid, same character and scale, facing right: idle, walk 1–4 (a proper walk cycle), jump, climbing a ladder (side view), crouch. Look at each result; if poses are inconsistent (different outfit, scale or style), regenerate at most twice, then fall back to fewer good frames (repeat idle as needed).
2. `bg/title.jpg`, `bg/ch1_entrance.jpg`, `bg/ch1_cave.jpg`.
3. Tiles `rock_cave.png`, `wood.png`.
4. Cave props sheet(s): `rock_a/b/c`, `carved_wall`, `stalactite`, `torch_out`, `tools`, `footprints`, `crystal_cluster`, `bridge_plank`. Several props per generated sheet is fine, well separated on magenta.
5. `ui/icons.png` (8 icons, generated as a sheet, sliced to 128×128 cells) and `ui/app_icon.png`.
6. `story/collapse.jpg`.

**Priority 2 (Chapters 2–3)**
7. `bg/ch2_cavern.jpg`, `bg/ch2_crystals.jpg`, `bg/ch3_forest.jpg`, `bg/ch3_lake.jpg`.
8. Tiles `rock_crystal.png`, `forest_floor.png`.
9. Forest props: `mushroom_giant_a/b`, `glow_plant`, `monument`, `raft`.
10. `chars/grazer.png` (3 frames), `chars/glowmoth.png` (2 frames).

## Quality checks (do these yourself)
- View every processed file. Sprites must have clean transparent edges (no magenta halo), consistent scale within a strip, feet at the bottom edge, facing right.
- Backgrounds: no text or watermark, nothing that looks like UI, lower area calm and dark.
- The four friends must be recognisable at 96 px tall: distinct jacket colours and silhouettes.

## Log and report
`docs/ART_LOG.md`: for every asset, the exact prompt, the raw file name(s), attempts and a one-line verdict. If you hit an image-generation limit, stop generating, process and log everything you already have, and list exactly which contract files are still missing. Report the list of finished files at the end.
