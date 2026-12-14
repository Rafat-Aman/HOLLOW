# HOLLOW: asset contract

The code loads assets by key from `src/assets/manifest.ts`, which mirrors this file. **Paths here are a contract**: the art and audio lanes write exactly these files; the code lane must not depend on any other image or audio file, and must draw a placeholder when a file is missing.

All paths are relative to `public/assets/`.

## Art style guide (use in every image prompt)

> Hand-painted 2D video game art, stylized and slightly cartoonish like a modern indie adventure game. Soft painterly shading, clean readable shapes, gentle dark outlines on characters and props. Palette: muted earthy cave tones (umber, slate blue, moss) with bioluminescent teal/cyan and warm amber lantern light as accents. No text, no letters, no watermark, no UI, no frame or border.

- **Sprites and props**: side view, isolated on a perfectly flat solid `#FF00FF` magenta background, no cast shadow, no ground, no gradient, nothing touching the image edges. Never use magenta or pink in the subject itself.
- **Backgrounds**: full-bleed paintings, slightly desaturated and lower contrast than sprites (they sit behind gameplay), the lower 20% kept fairly plain and dark (terrain is drawn over it), no characters unless stated.
- **Lizard people are not monsters**: dignified, expressive, ordinary people (families, merchants, workers, guards).

## Characters (transparent PNG frame strips)

A strip is one row of equally sized frames, character facing **right**, feet on the frame's bottom edge, horizontally centred. Same scale in every frame of a strip.

| Path | Frame (w×h) | Frames, in order |
|---|---|---|
| `images/chars/friend_red.png` | 128×160 | idle, walk1, walk2, walk3, walk4, jump, climb, crouch |
| `images/chars/friend_blue.png` | 128×160 | same 8 |
| `images/chars/friend_yellow.png` | 128×160 | same 8 |
| `images/chars/friend_green.png` | 128×160 | same 8 |
| `images/chars/lizard_guard.png` | 144×192 | idle, walk1, walk2, walk3, walk4, alert |
| `images/chars/lizard_villager_a.png` | 128×176 | idle, walk1, walk2 |
| `images/chars/lizard_villager_b.png` | 128×176 | idle, walk1, walk2 |
| `images/chars/sketch.png` | 112×128 | idle, walk1, walk2, wave |
| `images/chars/grazer.png` | 192×144 | idle, walk1, walk2 |
| `images/chars/glowmoth.png` | 64×64 | wings up, wings down |

If a pose cannot be generated consistently, the strip may repeat the idle frame; the code animates single-frame strips procedurally. The real frame count of each strip is recorded in `images/manifest.json` (see below).

The four friends (default names, players may rename):
- **Red, Mira**: red rain jacket, dark curly hair in a bun, headlamp, small backpack with carabiners.
- **Blue, Jonah**: tall and lanky, blue hoodie, grey beanie, headlamp, camera on a neck strap.
- **Yellow, Tess**: mustard-yellow windbreaker, short blond bob, coiled climbing rope over one shoulder, headlamp.
- **Green, Kai**: stocky, olive field vest over a grey shirt, backwards cap, large hiking pack, headlamp.

Lizard people: upright humanoid reptiles, slender, teal-green scales with a sandy belly, large amber eyes, small head frills; woven fabric clothes and leather. Guards: carved stone-bead armour, long staff topped with a glowing crystal lantern. **Sketch**: a small young lizard, round head, huge curious eyes, striped scarf, satchel with charcoal sticks.

Grazer: gentle deer-sized cave herbivore, pale hide, long drooping ears, small eyes, glowing teal spots along its back. Glow moth: small moth with softly glowing cyan wings.

## Props (transparent PNG, one object per file, trimmed, longest side ≤ 512 px)

| Path | Object |
|---|---|
| `images/props/rock_a.png`, `rock_b.png`, `rock_c.png` | collectible pretty rocks (geode, banded agate, fossil) ~96 px |
| `images/props/carved_wall.png` | smooth stone wall section covered in unfamiliar carvings, ~400×400 |
| `images/props/stalactite.png` | hanging rock spike |
| `images/props/torch_out.png` | extinguished wall torch |
| `images/props/tools.png` | small pile of primitive but well-made tools (pick, chisel, basket) |
| `images/props/footprints.png` | three clawed footprints in mud, seen slightly from above |
| `images/props/crystal_cluster.png` | glowing teal crystal cluster |
| `images/props/mushroom_giant_a.png`, `mushroom_giant_b.png` | giant glowing mushrooms (tall, up to 512 high) |
| `images/props/glow_plant.png` | small luminous plant |
| `images/props/monument.png` | small stone monument of a humanoid reptile figure |
| `images/props/raft.png` | makeshift raft of mushroom stalks and rope, side view, wide |
| `images/props/crate.png`, `barrel.png` | storage crate, barrel |
| `images/props/market_stall.png` | stall with glowing fruit and a cloth awning |
| `images/props/hanging_cloth.png` | hanging fabric sheets (a hiding spot) |
| `images/props/lantern_post.png` | street post with a crystal lantern |
| `images/props/lore_tablet.png` | carved stone tablet with pictographs |
| `images/props/lever_off.png`, `lever_on.png` | ancient bronze lever, up and down |
| `images/props/pressure_plate.png` | stone floor plate with a glyph |
| `images/props/dial.png` | round stone dial with symbols around its rim |
| `images/props/crystal_core.png` | carryable glowing power crystal in a bronze cage |
| `images/props/lift_platform.png` | ancient bronze and stone lift platform, wide |
| `images/props/temple_door.png` | heavy carved temple gate |
| `images/props/steam_vent.png` | rock vent with mineral crust |
| `images/props/roots.png` | tangle of hanging tree roots |
| `images/props/bridge_plank.png` | single wooden bridge plank segment |

## Terrain textures (opaque PNG, seamless/tileable, 256×256)

`images/tiles/rock_cave.png`, `rock_crystal.png`, `forest_floor.png`, `town_stone.png`, `temple_stone.png`, `ascent_rock.png`, `wood.png`.

## Backgrounds (opaque JPG, 1536×1024 unless noted)

| Path | Scene |
|---|---|
| `images/bg/ch1_entrance.jpg` | cave mouth from inside, daylight and forest beyond, warm and inviting |
| `images/bg/ch1_cave.jpg` | shallow cave with a small stream and rock formations, warm headlamp mood |
| `images/bg/ch2_cavern.jpg` | enormous cavern, distant underground waterfall, mist |
| `images/bg/ch2_crystals.jpg` | crystal cavern, old abandoned tunnel supports |
| `images/bg/ch3_forest.jpg` | forest of giant glowing mushrooms, ceiling minerals like a starry sky |
| `images/bg/ch3_lake.jpg` | vast underground lake, glowing shore plants, smoke rising far away |
| `images/bg/ch4_town.jpg` | panorama of the lizard-people town from a high overlook: terraces carved in rock, mushroom-stalk buildings, market lights, crystal street lamps, carts pulled by grazers, temple at the far end |
| `images/bg/ch5_streets.jpg` | street level in the town at night: houses, hanging cloth, lanterns |
| `images/bg/ch6_temple.jpg` | temple interior: ancient machinery, gears, bronze pipes, carvings |
| `images/bg/ch6_shaft.jpg` | huge vertical shaft with rails for a lift, 1024×1536 |
| `images/bg/ch7_shaft.jpg` | rough natural vertical tunnel with roots and a faint light above, 1024×1536 |
| `images/bg/ch7_geothermal.jpg` | geothermal chamber, steam, orange glow from below |
| `images/bg/surface_sunrise.jpg` | view from a crack in a mountainside over an enormous forest at sunrise |
| `images/bg/title.jpg` | key art: four tiny figures with headlamps at the edge of a vast glowing cavern |

## Story panels (opaque JPG, 1536×1024)

| Path | Panel |
|---|---|
| `images/story/collapse.jpg` | the cave ceiling collapsing in dust, four friends shielding themselves |
| `images/story/mural.jpg` | ancient stone mural: underground world linked to the sun-lit surface by a vertical passage |
| `images/story/sketch_drawings.jpg` | charcoal drawings on rough paper by a child: a sun, four humans, a temple, an arrow upward |
| `images/story/friends_sunrise.jpg` | the four friends sitting on a mountainside at sunrise, dirty and laughing, seen from behind |
| `images/story/photo_town.jpg` | slightly imperfect photograph of the lizard town, a building with carvings in view |
| `images/story/carving_four.jpg` | close-up of an old weathered carving showing four human figures with lights on their heads entering a cave |

## UI

| Path | Contents |
|---|---|
| `images/ui/icons.png` | transparent strip of 8 icons, 128×128 each: jump, interact (hand), camera, crouch, throw, pause, map pin, collectible rock. Simple light-coloured glyphs |
| `images/ui/app_icon.png` | 1024×1024 opaque app icon: a headlamp beam into a dark cave opening, glowing teal |

## Image manifest

The art lane also writes `images/manifest.json`:
```json
{ "chars/friend_red.png": { "frameWidth": 128, "frameHeight": 160, "frames": 8 }, "...": {} }
```
listing every strip with its real frame count, and every other image with `{ "width": w, "height": h }`.

## Audio (owned by the audio lane; OGG Vorbis, ~96 kbps music, mono SFX)

Music `audio/music/`: `title.ogg`, `explore.ogg` (ch1, calm), `descent.ogg` (ch2, uneasy), `wonder.ogg` (ch3), `town.ogg` (ch4–5, tense and mysterious), `temple.ogg` (ch6 puzzles), `chase.ogg` (alarm and lift), `ascent.ogg` (ch7, driving), `ending.ogg` (surface and epilogue).

SFX `audio/sfx/`: `step`, `jump`, `land`, `pickup`, `shutter`, `rumble`, `collapse`, `splash`, `lever`, `plate`, `stone_slide`, `bell`, `alert`, `spotted`, `throw`, `pebble`, `ui_click`, `ui_back`, `steam`, `crumble`, `voices`, `birds`, `drip`, `wind` (all `.ogg`).

Ambient loops `audio/ambient/`: `cave.ogg`, `water.ogg`, `forest.ogg`, `town.ogg`.

Licences and sources go in `docs/CREDITS.md`, and `audio/credits.json` (array of `{file, title, author, license, url}`) so the Credits scene can list them.
