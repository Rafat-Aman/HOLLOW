# HOLLOW: implementation plan (3D)

Source of truth for the story: `HOLLOW_Storyline.md`. Asset contract: `docs/ASSETS.md`. The earlier 2D Phaser prototype is in git history (commit `fe26a06`); the 3D rebuild replaces it.

## 1. Key decisions

| Topic | Decision | Why |
|---|---|---|
| Engine | **Three.js** + TypeScript (strict), Vite | Keeps the working TS/Capacitor/Android pipeline, testable headless and on the emulator |
| Physics | **Rapier** (`@dimforge/rapier3d-compat`), fixed 60 Hz step, render interpolation | Fast WASM physics with joints for ragdolls, grabs and wobbly bridges |
| Android | Capacitor 8, landscape, fullscreen | Already working (APK built and run in P1) |
| View | Third-person, free-look orbit camera with wall collision | User choice; usual mobile adventure setup |
| World | Each chapter = 2–4 **bounded open areas** (about 60–140 m across). Edges held by natural barriers, then deterrents, then invisible walls | Free roaming without a huge world |
| Characters | **Procedural cute 3D characters** built from primitives (bean body, big head, stubby limbs, mitten hands), face expressions from a generated texture atlas, accessories per friend | Real 3D, consistent cute style, and primitives make ragdolls and wobble physics robust |
| Feel | **Goofy physics**: springy procedural animation, ragdoll tumbles, grab/carry/throw friends, emotes, shouts | Friends enjoy messing around; the same verbs solve co-op traversal and puzzles |
| Party | Always 4 friends. Each is local, remote or bot | Solo works, co-op fills slots with people |
| Failure | No health, no combat. Falling into chasms or deep currents, or being caught: goofy "poof", party respawns at the checkpoint | Casual tone |
| Multiplayer | Node `ws` relay, 4-letter rooms; **host simulates physics**, guests send inputs and predict their own character | Grab/throw between players needs one authority |
| Art | Codex image generation for textures, face atlases, decals, foliage billboards, skies, story panels, UI; the painted 2D backgrounds become chapter cards and loading art | Reuses the art already made |
| Audio | CC0/CC-BY music and SFX (done, `docs/CREDITS.md`); music streamed, SFX buffered, positional sounds in 3D | Licence-safe, low memory |

## 2. Repository layout

```
src/
  main.ts                 boot: renderer, physics init (await RAPIER.init()), scene manager, DOM UI
  config.ts               constants: physics step, speeds, camera, quality presets
  core/                   Loop (fixed step + interpolation), SceneManager, Input (touch/keyboard/mouse), Assets, Quality
  render/                 Renderer setup, materials (toon ramp, outline hull), Lighting (headlamps, light budget), Sky/Fog, BlobShadow, Particles, Decals
  physics/                World wrapper, collision groups, queries (ray/shape casts), Ragdoll
  characters/             Rig (procedural mesh + bones), Face (atlas expressions), Animator (procedural poses + springs),
                          Character (controller, states), Friend (accessories per friend), Lizard (guards, villagers, Sketch)
  controllers/            InputSource; LocalInput (touch + keyboard), BotController (breadcrumbs), RemoteInput (P5)
  social/                 Grab/Carry/Throw, Emotes (wave, point, high-five, dance, sit, shout, flop, headlamp), Pings
  world/                  Area (build + boundaries + deterrents), kit/ (terrain, cave shell, rocks, crystals, mushrooms,
                          water, waterfall, bridge, stairs, buildings, machinery, foliage), entities/, Triggers
  game/                   Game (area lifecycle), Party, Script (ScriptContext, WorldEvents), Stealth (P3), Save, Audio, PhotoAlbum
  chapters/               ch1.ts .. ch7.ts, epilogue.ts (data + scripts; format in docs/LEVELS.md)
  ui/                     DOM HUD, touch controls, emote wheel, menus, bubbles, captions, chapter cards
  net/                    protocol.ts (shared with server), NetClient, Session (P5)
server/                   relay (Node 22, ws, tsx), Dockerfile, README (P5)
tools/art/  tools/audio/  art/raw/  public/assets/{images,audio}/  android/
```

## 3. Core systems

### Look and performance
- Stylised, cosy look: toon-ramp or Lambert materials with generated textures, soft fog (`FogExp2`) for cave depth and darkness, hemisphere fill light, an inverted-hull outline on characters and key props, **blob shadows** (no shadow maps), emissive crystals/mushrooms/plants with sprite glow halos.
- Lights: one headlamp `SpotLight` per friend plus at most 4 nearby point lights chosen each frame from the area's light sources (the rest stay emissive only).
- Budgets per frame: ≤ 150 draw calls (instancing for rocks, crystals, stalactites, mushrooms, foliage; merged static terrain), ≤ 150k visible triangles, textures ≤ 1024 px, pixel ratio capped by the quality setting (Low 1.0 / Medium 1.5 / High 2.0), physics bodies sleep. Target 60 fps on a mid-range phone; ≥ 30 fps on the emulator.

### Characters and goofy physics
- **Body**: a dynamic Rapier capsule kept upright (rotations locked) and driven by velocity steering: acceleration, ground friction, limited air control, coyote time, jump buffering, step-up on small ledges, slope limit, swimming in water volumes (slow cute doggy-paddle, can't sink), sneak (crouch: slower, quieter, lower).
- **Rig**: procedural mesh hierarchy (pelvis, chest, head, upper/lower arms, hands, legs, feet) of rounded primitives; big head with a face plane using the expression atlas (neutral, blink, happy, laugh, surprised, scared, determined, dizzy, sleepy). Friends wear their accessories (see ASSETS.md). Everyone wears a headlamp.
- **Animator**: procedural walk/run (phase-driven leg and arm swing), idle breathing and look-around, spring-damped head and hand wobble, squash and stretch on jump and landing, lean into turns, arm flail in free fall, sneaking pose, swimming, climbing/hanging, carried wiggle, emote poses. Blink randomly; the face reacts to events (scared when falling, happy when high-fiving, dizzy after a tumble).
- **Ragdoll**: on Flop, a fall above about 4 m, being thrown, or a sprint collision with another friend, the capsule is swapped for a 6-body ragdoll (torso, head, arms, legs; spherical joints with limits) seeded with the current pose and velocity. After it settles (or after about 2.5 s) the friend pops back up with a shake-off animation. Ragdolls never hurt anyone.

### Social mechanics (cute, and used by the levels)
| Verb | What it does | Level use |
|---|---|---|
| **Grab** (hold) | Grab a nearby friend (hand or backpack), a grabbable object (rock, crate, crystal core, raft rope) or a ledge edge. Physics joint while held | Pull a friend up a ledge, chain across a current, carry puzzle objects, hang and mantle |
| **Carry and throw** | Grab a friend while they are idle or crouched to lift them overhead (they wiggle and can break free with Jump). Release with Throw to toss them in the camera direction | Throw a friend onto a high ledge; they then grab and pull the others up |
| **Flop** | Voluntary ragdoll | Tumble down slopes, play dead to fool a guard who only glances, comedy |
| **Emotes** | Wave, point (places a ping marker everyone sees), high-five (two friends emote facing each other: synced slap, sparkle, sound), dance, sit, headlamp on/off | Communication without voice; headlamp off helps stealth |
| **Shout** | "HEY!" with an echo in caves; calls bots to you | Answer the distant voices (Ch2); distraction in stealth, but it alerts nearby guards |
| **Photo** | Raise the camera anywhere; friends near the shot auto-pose; saves a small JPEG of the real frame to the album | Collectible photo spots; the epilogue reviews your own photos |
| **Bump** | Sprinting into a friend knocks both over | Comedy |

### Controls
- **Touch** (landscape): floating analog stick on the left third; drag anywhere else on the right side to look; buttons on the right: Jump (large), Grab (hold), Throw (shown while carrying), Interact (context icon: hand, camera, lever, talk, hide), Crouch (toggle), Emote (opens the radial wheel). Pause top-left. Sizes follow the "control size" setting.
- **Desktop**: WASD, mouse look (pointer lock on click), Space jump, Shift walk-slow, E interact, right mouse or F grab, left mouse throw, C crouch, G flop, H shout, 1–6 emotes, Q photo, Esc pause.

### Camera
Orbit around the player at about 4.5 m, slightly over the shoulder; yaw/pitch from look input with pitch clamps; auto-recentres behind the player after 1.5 s without look input while moving; sphere-cast from the head to the desired position and pull in before walls (caves are tight); smooth zoom-in when crouched in crawlspaces. Scripts can take over for cinematic shots (`shot(position, lookAt, ms)`, `pan`, `follow`) and hand back control.

### Areas, boundaries and deterrents
- An area is data plus builder calls: terrain, cave shell, features, props, lights, water, entities, triggers, spawn, checkpoints, exits, `bounds`.
- Keeping players in, from soft to hard: natural barriers (cave walls, cliffs, rubble, dense mushrooms); **deterrents**: deep currents that push swimmers back, "too dark" zones where the headlamps flicker and a friend says "Nope. Not going in there." while a gentle force turns the player around, crumbling edges, chasm fog with a respawn; finally **invisible walls** (thin colliders) on the bounds polygon.
- Exits are passages. **Since R3 a chapter is one continuous world** (no fades between its parts): the areas are *zones* of one scene and physics world, laid out along the descent. Each zone has its own terrain patch, rock and props; only the current zone and its neighbours render. Crossing into a zone switches mood (fog, light), music and ambience, and saves the furthest *stage* reached (`save.area`, e.g. `1b`), so Continue starts there. Friends can walk back out until the story seals the way (the Chapter 1 collapse). Only a chapter's end fades out.
- Rock is built, not boxed: `crag` (noise-displaced rounded mass, faceted, strata, trimesh collider), `tube` (one cave passage along a path with rough walls, ceiling, flaring into rooms, stalactites, split per zone), `pillar`, faceted boulders. Plain boxes are only for made things (the smooth wall, cut stone).

### Bots
Follow the nearest human's **breadcrumb trail** (positions recorded every 0.5 m) at a spacing offset, jump when the next crumb is higher or blocked, swim, sneak and switch headlamps with the leader, wander a little and look at interesting things when the leader idles, copy emotes (wave back, high-five back, dance along). Fill co-op points automatically. Can be grabbed and thrown (they giggle). If stuck for 3 s or far behind and out of view, they catch up out of sight. Never cause failure; excluded from stealth detection.

### Scripts, entities, saves, audio
- Port the P1 ScriptContext and WorldEvents (caption, bubble, hint, wait, lock, gather, shake, panel, fade, spawn, remove, deactivate, setObjective, setFlag, playMusic, sfx, photo, collect, checkpoint, respawn, gotoArea) and add camera `shot`/`pan`, `emote(friend, name)`, `face(friend, expression)`, `walkTo(friend, point)`, `ragdoll(friend)`. Every world-changing call goes through WorldEvents (broadcast in P5).
- Entity kinds: prop, light, collectible, examine, photo spot, checkpoint, exit, coop point (plates, levers, heavy push), throw ledge marker, crumble, faller, creature, raft, NPC (guard, villager, Sketch), hiding spot, water and current volumes, deterrent volumes.
- Save `localStorage['hollow.save.v1']` as before, plus photo thumbnails (max 24 × ~20 KB JPEG) in IndexedDB.
- Audio: music and ambience streamed with `HTMLAudioElement` (crossfade), SFX as small WebAudio buffers, positional voices, shouts, water and steam via `PannerNode`. Fixes the P1 issue of decoding whole music tracks into memory.

## 4. Chapters (bounded areas)

1. **Just a weekend trip** (1 → 7): 1a forest trailhead and cave mouth in daylight (tutorial: move, look, jump, grab, throw a friend onto a rock, emotes, group photo); 1b stream grotto (stepping stones, pretty rocks, a crawlspace); 1c the smooth wall chamber (carvings, rumble, collapse, rubble seals the way back, the floor opens downward).
2. **The descent** (5–6): 2a broken ledges going down (drops, pools, throw-assisted climbs); 2b the waterfall cavern (river, a wobbly rope bridge made of jointed planks that snaps, extinguished torches, footprints); 2c crystal galleries (falling stalactites, recently used tools, carvings, distant voices: shout back, silence).
3. **The world beneath** (3 → 6): 3a the squeeze (crawl, then the reveal); 3b mushroom forest (bouncy mushroom caps, glow plants, grazers, glow moths, monuments); 3c the lake (everyone boards the raft and paddles, smoke beyond the trees).
4. **The hidden civilization** (6–7): 4a overlook (the living town below, the mural, guards capture a grazer); 4b cliff path (first sneaking past lantern patrols).
5. **Strangers in the streets** (7–8, dips to 4): 5a drainage tunnel; 5b streets, rooftops and market (stealth sandbox); 5c storage room (Sketch: food, drawings, the forgotten route).
6. **The forbidden temple** (6 → 9): 6a temple halls (four plates, dials, crystal cores carried by grabbing); 6b machine room (power on, bells, guards, chase to the lift); 6c lift ride and breakdown.
7. **The final ascent** (10 → 1): 7a shaft climb (throws, collapsing stairs); 7b geothermal chamber (steam vents, river current, rising water); 7c roots and birdsong; 7d the mountainside at sunrise (sit together).
- **Epilogue**: photo review of the player's own photos (glitch-corrupted), one intact photo of the town, zoom to the carving of four humans, closing line, credits.

## 5. Multiplayer (P5)
Relay server unchanged from the original plan (rooms, max 4, host = creator). The host runs the full simulation (physics, bots, NPCs, scripts). Guests send input frames at 30 Hz and render host snapshots at 20 Hz with 100 ms interpolation; each guest also simulates its own capsule locally and reconciles smoothly, so moving feels instant. Grabs, throws, ragdolls and emotes are host events. Android needs cleartext `ws://` for LAN servers (already configured).

## 6. Phases and lanes
| Phase | Lane | Work | Done when |
|---|---|---|---|
| R1 | Code | 3D core: renderer, physics, cute characters, animator, ragdoll, controls, camera, social mechanics, bots, a test **playground** area | **Done 2026-12-14** (Codex, finished by Claude after the Codex limit): Trailhead playground runs in Chrome and on the emulator at 60 fps (host GPU) |
| A3 | Art | 3D art: face atlases, more seamless textures (+ derived normal maps), foliage/glow billboards, decals, sky panorama, new UI icons | **Done 2026-12-14**: all 113 manifest images pass `tools/art/check.py` |
| R2 | Code | Area kit and boundaries, entities/scripts port, menus/HUD port, audio fix, Chapter 1 in 3D | **Done 2026-12-14** (Claude, Codex at its limit): Chapter 1 playable start to end |
| R3 | Code | User feedback 2026-12-14: walk and look at once on touch (per-finger tracking, drag a button to look, optional camera follow when walking, arrow-key look); organic rock and cave shells instead of boxes; Chapter 1 as one seamless world (trailhead → tunnel → grotto → lane → chamber) with zones, a pooled set of four glow lights and zone culling | **Done 2026-12-14** (Claude, Codex at its limit): two-finger walk+look verified; Chapter 1 walkable end to end without fades; ≥ 50 fps on the emulator |
| R4 | Code | Chapter 2 "The descent" as one continuous world (brief: `docs/tasks/R4-chapter2.md`): broken ledges, waterfall cavern with a snapping rope bridge, crystal galleries with tools, falling rocks and the voices that stop | **Done 2026-12-14** (Claude, Codex at its limit): Chapter 2 plays start to end headless (bridge snaps, swim, voices stop after a shout, end card); 60 fps in every zone on the emulator |
| R5 | Code | Chapter 3 "The world beneath" as one continuous world (brief: `docs/tasks/R5-chapter3.md`): the squeeze and the reveal, a glowing mushroom forest (mushroom stairs, bouncy caps, grazers, moths, lizard monuments), a raft across the lake to the smoke; engine: moving platforms | **Done 2026-12-14** (Claude, Codex at its limit): Chapter 3 plays start to end headless (crawl, reveal, mushroom stairs, bounce shelf, raft ride, end card); 60 fps in every zone on the emulator |
| R6 | Code | Chapter 4 "The hidden civilization" as one continuous world (brief: `docs/tasks/R6-chapter4.md`): the overlook over a living lizard town, the ridge and farm terraces, the mural (a way home), guards with vision cones, the capture, the drain; engine: crowds, guards, a reusable town backdrop | **Done 2026-12-14** (Claude, Codex at its limit): Chapter 4 plays start to end headless (reveal, spy spots, mural, caught → checkpoint, two guards passed crouching, capture, drain, end card); 60 fps in every zone on the emulator |
| R7 | Code | Chapter 5 "Strangers in the streets" as one continuous world (brief: `docs/tasks/R7-chapter5.md`): the drain, alleys and the Burning World tablet, the market street crossed by distraction or over the rooftops, the abandoned storeroom where Sketch finds the friends, the forgotten route to the temple; engine: solid town houses, noises that guards investigate, a companion NPC | **Done 2026-12-14** (Codex, reviewed by Claude): Chapter 5 plays start to end headless by either crossing (crate distraction, rooftop bridge), caught → checkpoint, Sketch leads to the hidden door, end card; 60 fps in every zone on the emulator |
| R8 | Code | Chapter 6 "The forbidden temple" as one continuous world (brief: `docs/tasks/R8-chapter6.md`): the undercroft and the carving, the machine hall (three sun cores: a boost to a shelf, a plate and gate, a cistern drained together), the seal of linked cranks and rings, the alarm and the escape from running guards, Sketch's lever, the lift ride, the breakdown and the climb; engine: repeatable levers, plates, gates, cores and sockets, moving water, vertical shafts, ring logic | **Done 2026-12-14** (Codex, reviewed and fixed with Claude): Chapter 6 plays start to end headless (three cores carried, the seal, the alarm, caught → seal, the lift and Sketch's lever, the breakdown, the climb, end card); 60 fps in every zone on the emulator |
| R9 | Code | Chapter 7 "The final ascent" as one continuous world (brief: `docs/tasks/R9-chapter7.md`): the mine chimney and the collapsing stairs, the river (stepping stones, washed back if you fall), the waterfall climb, the geothermal chambers (steam vents that lift you, side vents that knock you off, dying lamps), the breeze, the forks and the last squeeze, the mountainside at sunrise and the last group photo; engine: vents, crumbling pieces, a respawn hook, headlamp power, the breeze, a reusable waterfall, the end card before the epilogue | **Done 2026-12-14** (Claude, Codex at its usage limit): Chapter 7 plays start to end headless (the collapse outrun and failed once, the river and stones, the waterfall climb, the vents and the shelf, the breeze, the forks, the squeeze, the sunrise, the photo, end card with the epilogue line); 60 fps in every zone on the emulator (≤ 115 calls). Also fixed: rocks sharing ids with look spots in chapters 2 and 4, standing up under a low ceiling |
| R10 | Code | Epilogue "Nobody will believe us" (brief: `docs/tasks/R10-epilogue.md`): Jonah's backyard at night, optional look spots, a projector showing the player's own album photos corrupted, the one intact photo of the town, the zoom to the carving of four humans, the closing line and "The End"; engine: the epilogue as chapter 8, panel titles and a quote style, menus and save | **Done 2026-12-14** (Codex, reviewed by Claude): the epilogue plays from Chapter 7's end card to "The End" headless (intro, look spots, corrupted slides, town photo, zoom, carving, quotes, end card); 60 fps on the emulator (≤ 139 calls) |
| R10.1 | Code | Getting out of water (user report: "i cannot get up from the water bodies", brief: `docs/tasks/R10.1-wading.md`): haul out onto low banks (done in R10), wade in shallow water so sloped shores can be walked out of, a skipped-by-default swim survey | **Done 2026-12-14** (Codex in three rounds, reviewed by Claude): friends stand in water up to 0.5 m deep and walk out of sloped shores; swimmers and blocked waders haul out onto banks up to 1 m above the water, probing straight into steep faces even on a diagonal; survey 176/186 low-bank starts out (the rest face the pond's boundary current or cave walls over 1 m) plus all four Chapter 1 stream cases; in the game, 24 of 24 swims in chapters 1, 3 and 7 get out |
| P2–P4 | Code | Chapters 2–7 and the epilogue | Whole game finishable solo |
| P5 | Code | Multiplayer | 2+ clients play together |
| M | Code | **Mobile HUD pass** (requested 2026-12-14, PUBG Mobile style, done last so earlier phases stay easy to debug): fixed left joystick with sprint lock (push past the ring to auto-run), customizable control layout (drag, resize, opacity per button, presets), backpack/bag inventory (rocks, food, tools, crystal cores, notes), a friendly health bar (falls, steam, currents; knocked down → friends revive or checkpoint), text chat with quick messages and mic on/off (WebRTC voice through the P5 relay for signalling), full settings for tuning (look sensitivity per mode, camera distance, gyro look, graphics, audio, haptics, controls) | Plays comfortably one-handed-plus-thumb on a phone; layout editor saves |
| P6 | Code | Polish, performance, Android | APK runs on the emulator at ≥ 30 fps |

## 7. Verification
- `npm run typecheck`, `npm test` (Vitest: controller maths, breadcrumbs, save, scripts, protocol), `npm run build`.
- Headless Chrome driver (reviewer's tool) for scripted runs and screenshots; `?area=<id>&debug=1` dev URLs; debug overlay (fps, draw calls, triangles, bodies).
- `npm run android:apk` (defaults `JAVA_HOME` to `/opt/android-studio/jbr`), installed on the `Frames_A33` emulator. Start the emulator with `-gpu host`: the default falls back to SwiftShader, which runs 3D at about 10 fps and says nothing about phones.
