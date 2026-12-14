# Codex task A2: second image batch (Chapters 4–7, epilogue)

Repository: `/home/rafat/Storage/PERSONALPROJECTS/Hollow`. Same lane, rules and pipeline as task A1 (`docs/tasks/A1-art-priority-1-2.md`): reuse the scripts already in `tools/art/`, follow `docs/ASSETS.md` exactly, log every prompt in `docs/ART_LOG.md`, and keep the style of the images already in `public/assets/images/` (look at `bg/title.jpg`, `bg/ch1_entrance.jpg` and `chars/friend_red.png` before you start, and match them).

## Files you may create or modify (only these)
`art/raw/**`, `tools/art/**`, `public/assets/images/**`, `docs/ART_LOG.md`. Another Codex task is writing game code elsewhere; touch nothing else. No commits.

## Batch (priority order)
**Priority 3 (Chapters 4–5)**
1. `chars/lizard_guard.png` (6 frames), `chars/lizard_villager_a.png`, `chars/lizard_villager_b.png` (3 frames each), `chars/sketch.png` (4 frames). Make the lizard people dignified and expressive, never monstrous (see ASSETS.md). Generate one line-up of guard, two villagers and Sketch together first to lock the style, then a pose sheet per character.
2. `bg/ch4_town.jpg` (the big reveal, the most important background of the game: make it rich and full of life), `bg/ch5_streets.jpg`.
3. Tiles `town_stone.png`.
4. Town props: `crate`, `barrel`, `market_stall`, `hanging_cloth`, `lantern_post`, `lore_tablet`.
5. Story panels `story/mural.jpg`, `story/sketch_drawings.jpg`.

**Priority 4 (Chapters 6–7, epilogue)**
6. `bg/ch6_temple.jpg`, `bg/ch6_shaft.jpg` (1024×1536 portrait), tile `temple_stone.png`.
7. Temple props: `lever_off`, `lever_on` (same lever, two states, generate together so they match), `pressure_plate`, `dial`, `crystal_core`, `lift_platform`, `temple_door`.
8. `bg/ch7_shaft.jpg` (1024×1536 portrait), `bg/ch7_geothermal.jpg`, tile `ascent_rock.png`, props `steam_vent`, `roots`.
9. `bg/surface_sunrise.jpg`, story panels `story/friends_sunrise.jpg` (the four friends as designed in ASSETS.md, seen from behind), `story/photo_town.jpg` (must clearly show the same town as `bg/ch4_town.jpg`, as an imperfect handheld photo), `story/carving_four.jpg`.

## Checks
Same as A1: view every processed file; clean alpha edges; consistent scale within each strip; feet on the bottom edge; facing right; no text or watermark. Regenerate `public/assets/images/manifest.json` at the end.

## Report
List finished files and any contract files still missing. If you hit an image-generation limit, stop, process and log what you have, and list what is missing.
