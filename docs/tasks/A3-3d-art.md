# Codex task A3: art for the 3D game

Repository: `/home/rafat/Storage/PERSONALPROJECTS/Hollow`. The game is now 3D (`docs/PLAN.md`). Read `docs/ASSETS.md`: the opening note and the **"3D art (task A3)"** section are this task's contract. Same lane, rules and pipeline as A1/A2: use your built-in image generation for every image, process with Python 3 + PIL scripts in `tools/art/` (extend them), keep originals in `art/raw/`, log every prompt in `docs/ART_LOG.md`, and match the style of the existing images (look at `bg/title.jpg`, `chars/friend_red.png`, `ui/icons.png` first).

## Files you may create or modify (only these)
`art/raw/**`, `tools/art/**`, `public/assets/images/**`, `docs/ART_LOG.md`. Another Codex task is rewriting the game code right now; touch nothing else. No commits, no package installs.

## Batch (priority order)
1. **Face atlases** `faces/friend_faces.png` and `faces/lizard_faces.png`: generate each as one sheet of 9 expressions in a 3×3 grid on magenta, then key, centre every expression in its 256×256 cell with identical eye placement (align by the eye centres, not by the bounding box), and check that swapping cells looks like the same face changing expression. These faces sit on cute chibi 3D characters; keep them simple, bold and readable at small sizes.
2. **UI icons** `ui/icons3d.png` (16 icons in the listed order), in the same style as `ui/icons.png` (generate in two sheets of 8 if needed, then slice to 128×128 cells).
3. **Seamless textures** at 512×512: re-export the 10 existing tiles from their `art/raw/` originals at 512, then generate the new ones (moss, sand_wet, mushroom_cap, mushroom_stem, bark_root, fabric, bronze, plaster, crystal, caustics). Make every tile seamless (verify by tiling 2×2 and looking at the seams) and write a `<name>_n.png` normal map for each.
4. **Billboard sprites** (10 files in `sprites/`).
5. **Decals** `decals/glyphs.png` (8 symbols, 128×128 each, strip) and `decals/handprint.png`.
6. **Horizon backdrops** `sky/forest_horizon.png` and `sky/mountains_sunrise.png` (2048×512, transparent sky, horizontally tileable: blend the left and right edges so the ring has no seam).
7. Regenerate `public/assets/images/manifest.json` (add every new file with its size; atlases with `cells: 9`, strips with `frames`).

## Checks
View every processed file. Faces: features centred and aligned across all 9 cells, clean alpha, no head outline or skin fill. Tiles: no visible seams when tiled 2×2, normal maps subtle (not noisy). Sprites: clean alpha edges, no magenta fringe. Horizons: seamless wrap.

## Report
List finished files and any contract files still missing. If you hit an image-generation limit, stop, process and log what you have, and list what is missing.
