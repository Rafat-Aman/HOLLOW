# Codex task R1: 3D core, cute goofy characters, and the playground

Repository: `/home/rafat/Storage/PERSONALPROJECTS/Hollow`. Read first: `docs/PLAN.md` (the 3D plan; this task is phase **R1**), `docs/TASK.md`, `docs/ASSETS.md` (especially the first note and the "3D art" section), `HOLLOW_Storyline.md` (tone). The current `src/` is the old 2D Phaser prototype you wrote in P1 (kept in git as commit `fe26a06`).

The game is now **3D, third-person, free-look**, with **cute characters and goofy physics** so friends enjoy messing around together. This task builds the foundation and one test area that already feels fun. Feel matters more than feature count: if something has to give, keep the movement, camera, wobble, ragdoll, grab and throw excellent and simplify the rest.

## Environment and limits
- Installed (no network, do not `npm install` anything new): `three` 0.187, `@types/three`, `@dimforge/rapier3d-compat` 0.21, Capacitor 8 plugins, `@fontsource/cinzel`, `@fontsource/nunito`, vite 8, typescript 7, vitest 5. Remove Phaser with `npm uninstall phaser` (works offline); if that fails, just stop importing it and say so.
- No Gradle, no git commits, no network.
- **Do not modify** `public/assets/**`, `art/**`, `tools/**`, `server/**`, `docs/PLAN.md`, `docs/ASSETS.md`, `docs/TASK.md`, `docs/CREDITS.md`, `docs/ART_LOG.md`, `docs/tasks/**`, `HOLLOW_Storyline.md`, `CLAUDE.md`, `scripts/**`, `.gitignore`. Another Codex task is generating the new 3D art into `public/assets/images/{faces,sprites,decals,sky,tiles,ui}/` right now: **every image must have a fallback** (procedural canvas texture) so the game runs whether or not those files exist yet.
- The Android WebView on the test emulator is Chrome 113: set the Vite build target accordingly (e.g. `es2020` / `chrome100`) and avoid newer browser APIs without a fallback.

## What to keep from the 2D prototype
Port and adapt, then delete the rest of the Phaser code: `Save` (same key, add new settings), DOM UI helpers and `style.css`, Capacitor hooks (Android back button, fullscreen/immersive, keep awake), font loading, the `ScriptRunner`/`WorldEvents` design (it will be extended in R2). **Rewrite `Audio`**: music and ambience must stream through `HTMLAudioElement` with crossfades (never decode whole music files into AudioBuffers); SFX stay small WebAudio buffers; add a positional `sfxAt(key, position)` using a `PannerNode` relative to the camera listener.

## Deliverables

### 1. Engine core
- `main.ts` boot: `await RAPIER.init()`, renderer, DOM UI, scene manager, then the Title menu.
- Fixed-step loop (60 Hz physics, max 4 substeps, render interpolation of body transforms), pause/resume (also on window blur and app background), delta clamping.
- Renderer: WebGL2 `WebGLRenderer`, sRGB output, ACES or neutral tone mapping, quality presets Low/Medium/High (pixel ratio 1.0/1.5/2.0, antialias on High only), resize and orientation handling, landscape.
- Look: toon materials (3-step gradient ramp) with the tile textures (fallback: generated noise), inverted-hull outlines on characters and key props, `FogExp2`, hemisphere fill, **blob shadows** (soft dark disc under characters and loose objects, projected to the ground with a downward ray), emissive glow sprites. No shadow maps.
- Physics wrapper: collision groups (world, character, ragdoll, grabbable, sensor, camera-blocker), helpers for ray casts, shape casts and sensors.
- Debug overlay with `?debug=1`: fps, draw calls, triangles, active bodies; F1 toggles collider wireframes.

### 2. Cute procedural characters
- **Rig**: friends about 1.25 m tall, chibi proportions (head about 40% of height): bean-shaped torso, big round head, stubby arms with mitten hands, short legs with chunky boots, all rounded primitives with toon material and outline. A face plane on the head shows one cell of `faces/friend_faces.png` (3×3 atlas: neutral, blink, happy, laugh, surprised, scared, determined, dizzy, sleepy); fallback: draw simple cute eyes and mouth on a canvas per expression.
- **The four friends**, per ASSETS.md: Mira (red rain jacket, dark curly hair bun, small backpack), Jonah (tall-ish and lanky, blue hoodie, grey beanie, camera on a strap), Tess (mustard-yellow windbreaker, blond bob, coiled rope on a shoulder), Kai (stocky, olive vest over grey shirt, backwards cap, big hiking pack). All wear a **headlamp** (a real `SpotLight` per friend, warm, about 12 m range, plus a visible beam cone sprite).
- **Animator** (procedural, no clips): phase-driven walk/run legs and arm swing, idle breathing, occasional look-around, spring-damped head and hand wobble (secondary motion lags and overshoots), squash and stretch on jump take-off and landing, lean into acceleration and turns, flailing arms and scared face in free fall, sneaking pose, doggy-paddle swimming, hanging from a ledge, carried wiggle, emote poses. Random blinking; faces react to events.
- **Controller**: dynamic Rapier capsule (radius about 0.3 m) kept upright; velocity steering with acceleration and friction; run about 4.5 m/s, sneak about 1.8 m/s; variable jump (about 1.3 m max) with coyote time and jump buffer; small step-up; slope limit; limited air control; water volumes make you swim (can't drown); a small "boing" squash when landing on bouncy surfaces. Tune numbers for a slightly floaty, playful feel.
- **Ragdoll**: swap to a 6-body ragdoll (torso, head, two arms, two legs; spherical joints with limits) seeded with the current pose and velocity on: Flop button, landing after a fall above about 4 m, being thrown, being bumped by a sprinting friend, getting hit by a loose object at speed. Dizzy face; after it settles or 2.5 s, pop up with a little shake-off. The ragdoll never hurts anyone.

### 3. Social, goofy mechanics (see PLAN.md table)
- **Grab** (hold): grabs the best target in front: a friend (joint to the hand or backpack), a grabbable object (`grabbable` physics body: rocks, crates, logs), or a ledge (hang, then Jump to mantle up). Holding a friend drags them along; holding a ledge-hanging friend and walking away pulls them up.
- **Carry and throw**: grabbing an idle or crouched friend (human or bot) lifts them overhead; they wiggle and can break free with Jump. **Throw** launches them along the camera direction (about 8–9 m/s, upward bias) into a ragdoll that recovers on landing. Objects can be thrown too.
- **Flop**: voluntary ragdoll.
- **Emotes** through a radial wheel: wave, point (puts a ping marker at the aimed spot, visible to everyone for 4 s), high-five (when two friends emote high-five facing each other within 1.5 m they play a synced slap with sparkles and a sound), dance, sit, headlamp on/off.
- **Shout**: "HEY!" bubble, echo sound, bots turn and come to you.
- **Bump**: a friend moving faster than about 4 m/s into another knocks both over.
- **Photo**: raise the camera (Q or the camera button) to enter a framed photo view; friends within the shot turn to camera and pose (random cute poses); capture saves a 320×180 JPEG of the rendered frame to an album in IndexedDB (max 24, oldest dropped) and plays the shutter.

### 4. Controls and camera
- **Touch**: floating analog stick on the left third (analog magnitude: walk vs run); drag anywhere on the right side to look (sensitivity setting, invert Y option); buttons: Jump (large), Grab (hold), Throw (only while carrying), Interact (context icon), Crouch (toggle), Emote (opens the wheel). Use icons from `ui/icons3d.png` (16 icons, see ASSETS.md) with a fallback to `ui/icons.png` and then to drawn glyphs. Multi-touch must work (move, look and jump together).
- **Desktop**: WASD, mouse look with pointer lock, Space jump, Shift slow walk, E interact, F or right mouse grab, left mouse throw, C crouch, G flop, H shout, 1–6 emotes, Q photo, Esc pause.
- **Camera**: third-person orbit around the local friend (about 4.5 m, over the shoulder, pitch clamped), auto-recentres behind the player after 1.5 s without look input while moving, **sphere-casts to avoid passing through walls** (pull in smoothly, ease back out), closer when crouched, a gentle FOV kick on landing from big falls. Script API for cinematic shots will build on this in R2, so keep it as a separate controller.

### 5. Bots
Three AI friends follow the nearest human using a **breadcrumb trail** (leader positions every 0.5 m) with spacing; jump when the next crumb is higher or they are blocked; swim; copy crouch and headlamp; idle-wander and look at things when the leader stops; react to emotes (wave back, high-five back, join the dance), come when shouted at; can be grabbed, carried and thrown (they giggle); recover from ragdolls; teleport to catch up only when out of the camera's view and stuck for 3 s or far behind.

### 6. The playground area: "Trailhead"
One bounded outdoor-to-cave area (about 80 × 60 m) that will later become Chapter 1a. Build it with small reusable builder functions (they become the area kit in R2):
- Gentle hilly heightfield terrain (forest floor and moss textures), a path leading to a **cave mouth** in a cliff (rock texture, darker inside with fog).
- Pines from simple stylised geometry (instanced), rocks and boulders (displaced icospheres, instanced), ferns and grass billboards (`sprites/*` with fallbacks).
- A **high ledge** reachable only by being **thrown** by a friend (or boosted by a bot: bots should offer to throw you if you stand at a marked spot and press Interact), and a loose crate and logs to carry and stack.
- A **pond** with swimming and a gentle current deterrent at the far edge.
- A **wobbly log bridge** over a small stream made of planks joined to each other with joints (it sways and bounces when people jump on it).
- A **bouncy mushroom** near the cave mouth (launches you up with a squash).
- A slope that is fun to tumble down while flopped.
- **Boundaries**: cliffs and dense trees around the edges, a "too dark" deterrent volume deep in the cave mouth (headlamps flicker, a friend's bubble "Nope. Not going in there yet.", a gentle force turns the player back), and **invisible walls** on the outer bounds polygon.
- Daylight sky (gradient sky dome; `sky/forest_horizon.png` as a distant horizon ring if present), warm sun as a directional light without shadows.
- A few speech bubbles over heads for flavour (projected DOM bubbles), and an on-screen hint list of the controls the first time.

### 7. Menus
Port a minimal Title (painted `bg/title.jpg`, "HOLLOW", "Beneath the Surface"; buttons Play (loads the Trailhead), Co-op (disabled, "coming soon"), Settings, Credits), Pause (Resume, Settings, Quit to title), Settings (music, SFX, graphics quality, look sensitivity, invert Y, control size, haptics, nickname), Credits (reads `assets/audio/credits.json`; art and font credits as before).

### 8. Docs and tests
- `docs/ENGINE.md`: architecture, the loop, physics groups, the character controller and its tuning constants, the animator and springs, ragdoll lifecycle, grab/carry/throw, emotes, bots, camera, how to build an area with the builder functions, performance budgets. Later tasks build every chapter from this document, so make it complete. Replace the old `docs/LEVELS.md` content with a short pointer to ENGINE.md (R2 will rewrite LEVELS.md for 3D areas).
- Vitest: controller maths (acceleration/jump/coyote/buffer as pure functions), breadcrumb follower decisions, ragdoll state timers, high-five matching, save defaults/migration, input mapping. Keep tests independent of WebGL.
- Run `npm run typecheck`, `npm test` and `npm run build`; all must pass.

## Performance targets
Mid-range phone 60 fps, emulator ≥ 30 fps on Medium: ≤ 150 draw calls (instancing, merged static terrain), ≤ 150k triangles visible, ≤ 4 friend spotlights + ≤ 4 point lights, textures ≤ 1024, physics sleeping on, no per-frame allocations in hot paths.

## Report
Files created/removed, how to run, the controls, every mechanic and how to try it in the Trailhead, tuning constants, what is stubbed or rough, and known issues.
