# HOLLOW 3D engine

How the game is put together and how to build new areas with it. Every chapter is
built from the pieces described here, so update this file when the engine changes.

Stack: TypeScript, three.js 0.187 (rendering), Rapier 0.21 `rapier3d-compat`
(physics, WASM inlined), Vite 8, Capacitor 8 for Android. No game framework.

## Map of the source

| Folder | What lives there |
| --- | --- |
| `src/main.ts` | Boot: `await RAPIER.init()`, renderer, menus, pause/resume, Escape/back button, app lifecycle |
| `src/core/Loop.ts` | Fixed 60 Hz simulation with render interpolation |
| `src/render/` | `Renderer` (WebGL, quality presets), `Debug` overlay, `Art` (toon materials, outlines, textures, glow sprites, blob shadows), `Camera` (third-person orbit) |
| `src/physics/` | `World.ts` (Rapier wrapper, collision groups, ray/shape casts, interpolated `Motion`), `Ragdoll.ts` |
| `src/characters/` | `Rig` (procedural chibi model), `Face` (expression atlas), `Animator` (springs, procedural animation), `movement.ts` (steering and jump maths), `Character` (controller) |
| `src/controllers/` | `Intent` (what a friend wants to do this tick), `LocalInput` (keyboard, mouse, touch), `BotController` (breadcrumb follower) |
| `src/social/` | `Grab.ts` (grab, carry, throw, hang, bump knockdowns), `Emotes.ts` |
| `src/world/` | `Kit` (area builder: terrain patches, crags, cave tubes, zones), `Trailhead` (outdoors and the playground), `noise.ts` (value noise, fbm, terraces) |
| `src/game/` | `Game` (one running area: party, bots, social rules, photo mode), `PhotoAlbum`, `systems/` (`Audio`, `Save`, `Script`) |
| `src/ui/` | `dom.ts` helpers, `Menus` (title, pause, settings, credits, album), `HUD` (touch controls, bubbles, prompts, emote wheel), `style.css` |
| `src/assets/manifest.ts` | Every image and audio key with its path |

## Frame and tick

`Loop` runs `tick()` at a fixed `STEP = 1/60` s and `draw(alpha, dt)` once per
animation frame. A frame never runs more than `MAX_STEPS = 4` ticks (slow devices
slow the game down instead of spiralling). The next frame is scheduled before any
work, and errors are caught and logged, so one bad frame cannot freeze the game.

`Game.tick()` order:
1. `LocalInput.sample()` turns held keys and the stick into a camera-relative move vector.
2. The leader's position goes into the bots' `Trail`; each `BotController.update()` fills its friend's `Intent`.
3. `social()` handles the leader's emotes, shout, photo mode, the boost spot and the dark-zone line;
   `triggers()` runs trigger volumes and falls; `enterZone()` notices when the leader crosses into
   another zone of a continuous world.
4. `bumps()` knocks over friends hit by sprinting friends or flying props.
5. For each friend: `grab()` then `Character.tick()`, then edge-triggered input is cleared.
6. High-five matching, effect timers, `Kit.step(time, party)`, then `physics.step()`.

`Game.draw()` interpolates bodies into meshes (`Motion.interpolate`), updates the
camera, positions the audio listener, updates the area (fog, water, sky), renders,
takes a queued photo, and updates the HUD.

Gameplay code must not allocate in `tick()` or `draw()`: reuse module-level or
member `Vector3`s.

## Rendering and look

- `Renderer`: `WebGLRenderer`, sRGB output, neutral tone mapping, no shadow maps.
  Quality: Low/Medium/High = pixel ratio 1/1.5/2 (capped by the device); High also
  enables MSAA (the renderer is recreated when that changes). `resize()` re-applies settings.
- `Art.toon(color, tileKey?)`: `MeshToonMaterial` with a 3-step gradient ramp and an
  optional tiling texture from `tiles/`. Missing images fall back to generated noise.
- `Art.outlined(geometry, material?)`: mesh plus an inverted-hull ink outline
  (back faces pushed out along normals in the vertex shader).
- `Art.light(color, size)`: additive glow sprite. `Art.blob(scene, physics, size)`
  returns an updater that drops a soft shadow disc onto the ground with a ray.
- Fog is `FogExp2`; areas drive colour and density for mood (see `Trailhead.draw`).
- Budgets (mid-range phone, Medium): ≤ 150 draw calls, ≤ 150k triangles, 4 friend
  spotlights plus 4 shared point lights, textures ≤ 1024 px. Use `InstancedMesh` for
  repeated scenery; static rock (crags, walls, tubes, pillars) is merged into one faceted
  mesh per zone in `finish()`. Only the current zone and its neighbours are drawn.
  Chapter 1 measures about 50–140 calls and 65–150k triangles depending on the zone.
- `?debug=1` shows fps, draw calls, triangles and active bodies; F1 toggles collider wireframes.
  In debug mode `window.hollow` is the running `Game`.

## Physics

`Physics` wraps a Rapier `World` (gravity `MOVE.gravity` = 17 m/s², 6 solver iterations).

Collision groups (`Group`): `world` 1, `character` 2, `doll` 4 (ragdoll parts), `loose` 8
(grabbable props), `sensor` 16, `camera` 32. `solid = world | loose` is what feet and rays
stand on; `scenery = world | camera` is static level geometry that also blocks the camera.
`groups(member, filter)` packs Rapier's interaction bits.

Helpers: `create(bodyDesc, colliderDesc, member, filter)` returns a `Motion`
(position, rotation and velocity read back every step, with previous values for
interpolation); `fixed(colliderDesc, member)`; `sensor(center, halfExtents)`;
`ray(origin, dir, length, mask, exclude)`; `cast(origin, dir, shape, length, mask, exclude)`.

Rapier quirk: `createImpulseJoint` returns a plain `ImpulseJoint` for spherical joints,
so `configureMotorPosition` is borrowed from `R.SphericalImpulseJoint.prototype` (see `Ragdoll.ts`).

## Characters

### Rig and face
`Rig` builds a friend (about 1.25 m tall, head about 40%) from merged, vertex-coloured
spheres, tori and boxes, one outlined mesh per segment: `parts[0]` torso, `[1]` head,
`[2,3]` arms, `[4,5]` legs, all children of `pose` under `root`. Outfits per friend id:
0 Mira (red rain jacket, dark curly bun, small backpack), 1 Jonah (blue hoodie, grey
beanie, camera), 2 Tess (mustard windbreaker, blond bob, coiled rope), 3 Kai (olive vest,
backwards cap, big pack). Each has a headlamp: a `SpotLight` (about 12 m), a beam cone
and a lens glint; `lighting(on)` toggles it.

`Face` is a curved plane on the head that shows one cell of `faces/friend_faces.png`
(3×3: neutral, blink, happy, laugh, surprised, scared, determined, dizzy, sleepy).
Without the image a canvas fallback draws the same expressions.

### Controller (`Character`)
A dynamic Rapier capsule with locked rotations (radius `MOVE.radius` 0.3, half height
`MOVE.half` 0.57). Velocity is steered toward the input each tick (`steer()` in
`movement.ts`). Tuning constants are in `src/config.ts` `MOVE`:

| Constant | Value | Meaning |
| --- | --- | --- |
| `run` / `sneak` / `swim` | 4.5 / 1.8 / 2.55 m/s | Top speeds (Shift or crouch = sneak) |
| `acceleration` / `braking` / `air` | 26 / 32 / 8 m/s² | Ground speed-up, ground stop, air control |
| `jump` | 6.75 m/s | Take-off speed (about 1.3 m with gravity 17); releasing early cuts the rise to 48% |
| `coyote` / `buffer` | 0.115 / 0.14 s | Late jump after leaving a ledge / early press before landing |
| `step` | 0.265 m | Automatic step-up height |
| `slopeCos` | 0.67 | Steepest walkable slope (about 48°) |
| `fall` | 4 m | Falls higher than this ragdoll on landing |
| `bounce` | 12.8 m/s | Mushroom bounce speed |

Ground is found with a ball shape cast under the capsule. Water sensors make a friend
swim when the cast finds no contact within wading depth. Even a steep face counts
for depth, but only a walkable surface supports standing. Swimmers bob at the
surface and cannot drown. They stand up in water up to 0.50 m deep. A friend walking
into water keeps wading until it gets deeper than 0.55 m. The gap prevents switching
back and forth as the swimmer bobs. Wading uses normal ground movement, including
slopes and steps. Pool currents push only swimmers.

Pressing toward a steep bank for 0.12 s hauls a swimmer out if the top is more than a step
above their feet and at most 1 m above the water. Jump hauls swimmers out immediately or
gives them a small hop in open water. Waders can haul out if they press for 0.12 s
while moving into the bank at less than 40% of their intended speed in that direction.
Even on a diagonal approach, the friend probes straight into the steep face at 0.72,
1.10 and 1.50 m, then launches toward the first reachable walkable top with enough
speed to cover that distance. Higher walls keep them in.

Crouching shrinks the capsule (a 1.06 m ceiling
fits). Letting go of crouch under a lower ceiling keeps the friend crawling until a sweep above
their head is clear, then they stand: `Character.crouching` is that state, and speed, pose,
camera distance and lifting follow it, not the raw input.
Landing squashes the rig, plays a sound and, for the local player, a haptic tick.

### Animator
Procedural, no clips. A `Spring` (`tick(goal, k, drag)`) gives lag and overshoot.
Inputs: speed (stride), vertical speed (nod), acceleration (lean), turn rate (tilt).
Poses: walk/run cycle with arm swing, idle breathing and look-around, sneak, swim
paddle, ledge hang, being carried (wiggle), lifting, free-fall flail with scared face,
sit, dance, wave, point, high five. `react(expression, seconds)` overrides the face
briefly; blinking is random.

### Ragdoll
`Character.flop(velocity)` disables the capsule and builds a 6-body ragdoll from the
current pose: torso capsule, head ball, four limb capsules, joined to the torso with
spherical joints (soft position motors) plus rope joints that cap how far limbs swing.
It is seeded with the friend's velocity and a little spin. `Recovery` gets the friend
up once the doll has been quiet for 0.26 s (after at least 0.72 s) or after 2.5 s at
most; the capsule is placed on the ground under the torso, with a dizzy face, a shake
and 0.88 s of knockdown immunity.

Triggers: Flop button (G), falls over `MOVE.fall`, being thrown, being bumped by a
friend running faster than 4 m/s, being hit by a prop moving faster than about 5.5 m/s.

## Social mechanics (`social/`, `Game.social`)

- **Grab** (hold F / right mouse / Grab button): picks the best target in front within
  1.8 m (friends or `Kit.loose` props). A friend who is still or crouching is **lifted
  overhead**; a moving friend is towed by a spring joint. Props are held in front.
  Grabbing near a `Kit.ledge` edge **hangs** from it; Jump **mantles** up. A friend
  pulling a hanging friend away from the wall hauls them up.
- **Throw** (left mouse / Throw button while holding): friends fly in the camera's
  direction at about 7.3 m/s and ragdoll; props spin. Being held: press Jump to wriggle free.
- **Boost spot** (`Kit.boost`, the gold ring): stand on it and Interact; the
  nearest bot lifts and throws you high onto the ledge (the throw-only shortcut).
- **Emotes** (1–6 or the emote wheel): wave, point (drops a ping where the camera
  looks), high five (bots walk over; matching facing friends slap with sparkles),
  dance (bots join in), sit, headlamp toggle.
- **Shout** (H): "HEY!" bubble with an echo; bots hurry to you for about 3 s.
- **Photo mode** (Q): narrower view and a viewfinder; friends in frame turn and pose;
  Interact or click saves a 320×180 JPEG to IndexedDB (`hollow.album`, newest 24 kept),
  shown in the Photo album menu.

## Bots

`BotController` steers a friend through its own `Intent`, like a player would.
- Follows the leader's breadcrumb `Trail` (96 crumbs, one per 0.5 m), each bot a
  different number of crumbs behind; jumps when the path rises or it is stuck.
- When the leader idles, bots gather around and look about (sometimes at the boost spot).
- Copies crouch and headlamp state. Answers a shout, joins dances and high fives.
- If a bot is off-screen and stuck for 3 s or more than 20 m away, it teleports to a
  crumb behind the leader (`catchUp`).

## Camera

Third-person orbit around a smoothed pivot above the leader. `look(dx, dy)` from mouse,
pointer lock or a right-side touch drag; pitch is clamped (`CAMERA.minPitch`/`maxPitch`).
Distance `CAMERA.distance` 4.5 m (3 m when crouching, 5.4 m in photo mode) with a
0.43 m shoulder offset. A sphere cast against `Group.camera` pulls it in front of walls
(snaps in fast, eases out slowly). After `CAMERA.delay` 1.5 s without looking, moving
toward the camera swings it back behind the leader. Landings from big falls kick the FOV.
`shot(position, target, ms)` and `follow()` are for scripted camera moves.
The shot tracks both positions by reference. After a ride, `c.follow(yaw)` resets the
camera at the leader with the given yaw in radians, avoiding a sweep from the old position.

## Controls

Touch: each finger is tracked on its own, so walking, looking and buttons all work at once.
A touch on the left 40% spawns a floating stick; a touch anywhere else looks; dragging a
held action button (Jump, Grab, Throw…) also turns the camera, like aiming while firing.
With "Camera follows when walking" on (default, touch only), walking sideways swings the
view round gently, so one thumb can steer.
Buttons: Jump, Grab (hold), Throw (shown while holding), Interact (shown when there is
something to do), Photo, Crouch (toggle), Emote (opens the wheel: wave, point, high five,
dance, shout, flop, sit, headlamp), Pause. Icons come from `ui/icons3d.png`, then
`ui/icons.png`, then text glyphs. Control size and look sensitivity are in Settings.

Desktop: WASD move, mouse look (click to lock the pointer), Space jump, Shift walk,
C crouch, F or right mouse grab, left mouse throw, E interact, G flop, H shout,
1–6 emotes, Q photo, Esc pause. Arrow keys also look (handy on an emulator).

## Building an area (`Kit`)

Every area is a `Kit` subclass, registered by id in `src/chapters/index.ts`. `Game` builds
areas from that registry, so nothing in `Game`, `Character` or `Grab` knows about a
particular area. A chapter is **one continuous world** (`Chapter1` in `src/chapters/ch1.ts`):
its registry ids (`1a`, `1b`, `1c`) are *stages* it can be started from. See
`docs/LEVELS.md` for the step-by-step format.

Coordinates: `at(x, y, z)` moves the builder origin, so a part of the world (a grotto, a
chamber) can be written in its own local coordinates; every builder below and `heightAt`
respect it, and `world(x, y, z)` converts a local point (do it at build time, not inside a
script). Script commands (`gather`, `pan`, `checkpoint`, `debris`) take world coordinates.

Zones: `zone(id)` makes the following meshes part of zone `id`; `zones` lists each zone's
`near` neighbours, `music`, `ambient` and save `stage`; override `zoneAt(p)`. Entering a
zone shows it and its neighbours, switches sound, and saves the furthest stage reached.

| Builder | Makes |
| --- | --- |
| `terrain(fn, {x, z, width, depth, cols, rows, base, blend, paint})` | A heightfield patch centred on (x, z) sampling a world height function; a chapter uses several patches of one function (they meet without seams). `paint` tints vertices and returns the base/blend tile weight. UVs slide up steep slopes |
| `heightAt(x, z)` | The terrain height, for placing things |
| `crag(x, y, z, w, h, d, {rough, round, strata, flatTop, angle})` | A weathered rock mass (rounded, noise-displaced, layered) with a matching triangle-mesh collider: cliffs, shoulders, cave lumps |
| `tube(path, {rough, strata, cap, drips, shade})` | A cave passage along `[x, z, floor, halfWidth, height]` points: rough walls and ceiling, flaring into rooms, optional end wall and stalactites, collider included. Split per zone automatically |
| `well(x, z, radius, bottom, top, {rough, openings})` | An open-ended rock shaft in the current zone, with a matching scenery trimesh. Each `{yaw, width, bottom, top}` cuts an arch. Yaw 0 faces +z and π faces −z |
| `pillar(x, z, radius, height)` | A waisted rock column with a collider |
| `wall(x, y, z, w, h, d, visible?, angle?)` | Exact box collider (crawl gaps, ledges) with a lightly rough rock look |
| `block(x, y, z, w, h, d, material?)` | A separate block scripts can hide; rough rock, or a plain box with `material` (made things: the smooth wall, cut stone) |
| `bounds(points, open?)` | 40 m invisible walls along a polygon or polyline: the last line of the play space |
| `ledge(x, y, z, w, d, foot?)` | A rock shelf whose +z top edge can be grabbed (hang, mantle). Set `foot` to the local base height on elevated stairs |
| `boost(x, z, dir?, floor?)` | Interact on the gold ring for a bot throw along `dir`. For an elevated ring, pass the local floor height |
| `pool(x, z, w, d, level, current?, color?)` | Water surface and swim sensor with an optional current. Returns `{setLevel(y), remove()}` to move or remove both |
| `deterrent(id, center, half, push, line?, dark?)` | Soft push volume with a friend's line; `dark` also darkens headlamps |
| `volume(id, center, half, script, {once, when})` | Trigger: runs `script` when the leader enters (and `when(flags)` allows) |
| `spot(kind, id, at, {label, radius, script, repeat})` | Returns a `Spot`. A `collectible` is picked up automatically and saved per chapter. A snap at a `photo` ring sets `photo:<id>` and runs the script. An `examine` prompt runs once unless `repeat: true` |
| `lever(id, x, z, yaw, onPull, {label, kind})` | A bronze handle on a stone base with a repeatable prompt in front (+z at yaw 0). Defaults to `label: 'Pull'` and `kind: 'lever'`. Use `'crank'` for a wheel. Returns `{spot, mesh}` |
| `plate(id, x, z, w = 1.6, d = 1.6)` | A bronze-rimmed floor plate. Its `pressed` property and the `plate:<id>` signal stay true while occupied or locked |
| `gate(id, x, y, z, w, h, d)` | A sliding stone slab centred at (x, y, z) when shut. Call `open(true)` to raise it by h or `open(false)` to lower it. Read `isOpen` for full clearance |
| `name(id, colliders, meshes, hidden?)` | Named group that scripts `spawn` (show) and `remove` (hide) |
| `prop(kind, x, z, y?)`, `debris(x, z, w, d, count)` | Grabbable log, crate, stone or `'core'` (an amber crystal with a teal heart and a following glow). Debris drops stones |
| `socket(id, x, y, z)` | A stone cup with a bronze rim. Captures one loose or carried core, sets `filled` and raises `socket:<id>` permanently |
| `bridge(x, z0, z1, y)`, `snap(joints, from, to)` | Jointed wobbly plank bridge (returns its joints); `snap` breaks some so planks fall |
| `effect(id, fn)` | Run `fn` when a script calls `remove(id)`: breaking bridges, dropping things, starting a ride |
| `boxes([[x, y, z, w, h, d, yaw?], …], material)` | Made boxes (crates, wall stones) in one draw call, each with an exact collider |
| `guard({path, speed, range, angle, wait, look, yaw})` | A patrolling lizard guard (`src/world/Guard.ts`): walks `path` back and forth (one point: stands and sweeps its look), shows its cone of sight on the ground and a ?/! marker; spots the leader inside the cone (crouching: 55% range) with a clear line of sight from its eye to the chest (crops, crates and rock hide you); the meter fills in ~0.7 s, then the area's `caught` script runs (default: "Hide!", back to the checkpoint) |
| `noise(at, radius = 12)` | Draws guards within horizontal range to a world position. Repeated sounds within 2 m of their current target are ignored |
| `new Town(kit).houses([[x, z, size, yaw], …], {solid})` | Returns world-space roofs `{x, z, top, radius}`. Houses are decorative by default. `solid:true` adds stem colliders and flatter, walkable roof hulls |
| `new Companion(kit, root, route)` | A guide outside the party. Call `start()`, then `update(dt, leader)` and `draw(t, right)`. World waypoints `{x, z, wait?, wave?}` can wait for seconds or for `'leader'` within 4 m. `place(x, z)` teleports the guide and `done` signals arrival at the last point |
| `crowd(key, cols, width, height, count, sheet)` | Animated sprite-sheet characters in one draw call (camera-facing quads, frame and flip per instance); `set(i, x, y, z, frame, flip, scale)` from `draw` |
| `everywhere()`, `add(...objects)` | Build into the scene itself (seen from every zone: a town on the horizon); add ready-made meshes to the current root |
| `mushrooms([[x, z, top, radius, bouncy?], …])` | Giant mushrooms, instanced (stems, caps, glowing bouncy caps, gills: one draw call each); caps get walkable convex colliders, bouncy ones launch whoever lands on them. Overlapping caps 2 m apart in height make a staircase |
| `floorDecal(key, x, z, w, h, yaw)` | A picture lying on the ground (footprints) |
| `instances`, `boulder`, `stone`, `ball`, `plants`, `decal` | Instanced scenery, faceted boulders (one with a collider), ball colliders, plant billboards, wall pictures (frames of a sheet) |
| `glow(x, y, z, color, intensity, distance)` | A glow halo; the four nearest the player get the four real point lights, so place as many as you like |
| `cave(fog, density, fill)` | Mood for a single-zone underground area (a chapter world drives mood from the player's depth instead, see `Trailhead.mood`) |

Area fields: `id`, `title`, `chapter`, `music`, `ambient`, `spawn` (up to 4 points, leader
first), `spawnYaw`, `checkpoint`, `killY` (fall below → fade and respawn), `enter` script,
`bouncy` collider handles, `signals` (strings the area raises for scripts' `waitFor`, e.g. a ride
ending). Call `finish()` at the end of the constructor.

Towns: `src/world/Town.ts` builds a lizard town as scenery from a `Kit` (instanced mushroom
houses with glowing windows, lanterns, a market, the temple and the light shaft from the passage
home, mine carts, chimney smoke, a crowd of villagers, children and guards); call its `draw` from
the area's `draw`. About twenty draw calls.

**Guards and alerts** `Game` calls `step(time, party)` every tick. From Chapter 5 onward, hard
prop landings trigger `noise` after the first second in an area. Guards show a ? on approach,
stop 1 m short, look around for 4 s and return to their patrol point or post. They keep watching
the leader throughout and ignore companions. A script holding `lock` suspends detection via
`held`. Guards run before the area's `update`. `Game` runs and clears scripts in `alerts`, including
the guard's `caught` script.

Machines: override `update(time, party)`; `Game` calls it every fixed tick just before the physics
step. A moving platform is a kinematic velocity-based body (`physics.create(RigidBodyDesc
.kinematicVelocityBased(), …, scenery)`) whose velocity `update` sets; a friend standing on any
kinematic body inherits its velocity, so riders stay put without input (`Chapter3` raft).

**Plates and gates** — `Kit.step` checks plates and sockets before the chapter's `update`.
Call `gate.open(plate.pressed)` there to link them. The position-based gate moves at 3 m/s
after `update` and waits while any character, ragdoll part or loose prop overlaps the doorway.
The plate sinks 5 cm on a press and rises when clear unless the chapter sets `plate.locked`.
The Chapter 6 vault locks after the same unheld prop rests on it for 0.6 s. A friend
alone can only hold it down temporarily. `onPlate(plate, point)` in `Kit.ts`
checks the rectangle centred at `{x, y, z}` with full dimensions `w, d` and accepts heights
from y through y + 1.3 m. Use the centre of a standing or crouching character or an unheld prop.

**Cores and water** — A sun core has mass 3 and a 0.3 m ball collider.
An empty socket's rim glows when a core is within 3 m. The pure helper
`captures(socket, core, held)` measures 3D distance between world positions. Unheld cores
snap to the cup centre within 1.2 m, even in flight. Within 1 m a carried core calls
`releaseGrip()` to release the holder and remove the joint before snapping in. Either way
the core becomes fixed and leaves `loose`, so it cannot be grabbed again.
To drain a pool, call `setLevel(y)` from `update`
using the same local coordinates as the original level, then `remove()` when dry.

**Linked rings** — `src/world/Rings.ts` stores quarter turns from the inner ring outward.
`CRANKS` lists the ring indices moved by A, B and C (crank indices 0, 1 and 2).
`turn(state, crank)` returns a new state, `solved(state)` checks for three zeros and
`presses(state)` returns the required pull counts in crank order. For example, `[3, 1, 1]`
needs `[1, 2, 1]` pulls in any order.

**Steam vents** (Chapter 7) — `vent(id, x, z, {y, period = 4.5, blast = 1.2, warn = .8, phase = 0,
power = 13, radius = .9, dir, reach = 3.2})`. Each cycle starts with `blast` seconds of steam,
idles, then shakes for the last `warn` seconds; `phase` is how far into its cycle the vent is at
t = 0. The pure `ventPhase(t, period, blast, warn, phase)` returns `'idle' | 'warn' | 'blast'`.
A floor vent is a low crusted mound (0.24 m, walkable) with a glowing mouth: during a blast,
anyone within `radius` and up to 2.2 m above it gets vertical speed `power` (13 ≈ a 5 m rise)
and 2.4 s of fall immunity, so dropping back onto the vent never flops. A side vent (`dir`, a
horizontal direction; its mouth sits in a wall at (x, z), 0.9 m up) shoves friends inside
`reach` × `radius` along `dir` at 7 m/s and knocks them over. Loose props ride the steam too.
Ragdolls, carried friends and friends hanging from a ledge are left alone. Vents run in
`Kit.step` after plates and sockets. The steam plays `sfx('steam')` at blast start within 30 m
of the leader. All vents in one zone draw as three instanced meshes (mounds merge into the zone
rock; mouths; billboard steam with per-puff fade).

**Crumbling pieces** — `crumble(x, y, z, w, h, d, {yaw, pitch, material = wood, step})` is a box
centred at (x, y, z); positive `pitch` raises its +z end (ramps, stair flights). `fall(delay = .3)`
shakes it for `delay` seconds, then removes its collider (`sfx('crumble')`) and tumbles it out of
sight over `CRUMBLE_FALL` (1.6 s). With `step`, the first friend standing on it starts that same
shake for `step` seconds. `restore()` puts it back solid; `restoreCrumbles()` restores every
piece and `crumbles` lists them; `remove()` takes one away at once, silently. `fallen` is true from the first shake. The pure
`crumbleTick(clock, dt, touched, step)` drives a piece (`'solid' → 'shaking' → 'falling' →
'gone'`). Build pieces before `finish`: each material in each zone becomes one instanced mesh.

**Respawns** — `Game` calls the area's `respawned()` after every respawn (falling below `killY`,
a guard's catch, a script's `respawn`) once the party stands at the checkpoint, before the fade
in. The default does nothing; override it to reset an attempt (restore crumbles, restart a chase).

**Headlamps** — `Kit.lamps` holds each friend's battery (index = friend id, 0 = dead … 1 = full)
and `Kit.flicker` (0 … 1) makes weak lamps blink more. `headlamp(power, flicker, t, id)` in
`Character.ts` gives the brightness each frame; `Rig.lighting(power)` scales the spot light (12 at
full), the beam and the glint, and hides the lens glow at 0. Full power without flicker is steady,
as before. The headlamp emote and dark deterrents still switch the lamp off.

**Breeze and waterfalls** — `breeze(points, {count = 36, speed = 1.6, key = 'leaf', spread = .6,
size = .26})` drifts lit sprites along a polyline ([x, y, z] builder points), looping, tumbling
and shrinking away at both ends, in one draw call; set `visible` on the returned handle to show or
hide it. `waterfall(x, z, width, top, bottom, {yaw})` adds a scrolling sheet facing +z (turned by
`yaw`), a foam disc at its foot and three mist halos; all waterfalls share one material.
Chapter 2 keeps its own cascade.

Boundaries come in three layers: natural barriers first (cliffs, dense trees, boulders,
water), then **deterrents** that explain themselves (the cave mouth's "Group photo first!"),
and invisible walls (`bounds`) as the final guarantee. Never rely on walls alone.

## Scripts and events

Area `enter` scripts and `examine` scripts (cutscenes) run one after another through
`ScriptRunner`; trigger-volume and photo-spot scripts run side by side so chatter never
delays a door. Every script talks to the world through a `ScriptContext`
whose commands (`bubble`, `hint`, `playMusic`, `sfx`, `shot`, `pan`, `follow`, `emote`,
`face`, `ragdoll`, and the rest listed in `Commands`) come from `WorldEvents`.
`bubble`, `caption` and `wait` resolve after their duration in game time (they pause with
the game); `lock` takes control from the player and holds the bots still too (scripted
`walkTo`/`gather` still move them); `walkTo`/`gather` drive any friend;
`waitFor(flag, ms)` resolves when a flag or an area signal is set (or times out) and `clearFlag` resets one; the
leader's shout sets flag `shout`. `gotoArea()` ends the chapter (`gotoArea(id)` still fades to a stage or another area, but
inside a chapter friends just walk).

`panel(image, ms, title?, small?)` displays a full-screen image with optional titles.
An empty or unknown image key displays the text as a centred Cinzel quote on black
with a soft fade. A known image keeps the chapter card layout.

`WorldEvents.subscribe` sees every command before it runs; multiplayer will replicate
through it. Each area gets fresh events; the old ones close when the area unloads.

A repeatable `examine` spot keeps its prompt while its script is queued or running and
ignores extra presses until it finishes. A lever plays `lever` and calls `onPull()` at the
start of each 0.7 s animation. The handle dips and returns, or the crank turns once.
Call `deactivate(id)` to retire the prompt while leaving the mechanism in place.

## Audio

`sound` (`systems/Audio.ts`): music and ambience stream through `HTMLAudioElement`s
routed into WebAudio gain nodes with crossfades (`loop(channel, key, fade)`); short
effects are decoded once and played as buffers (`sfx(key)`, positional `sfxAt(key, p)`
with a panner, echo on voices); `giggle(p)` is a synthesized laugh; `listener()`
follows the camera. Audio unlocks on the first tap or key press.

## Saves

`localStorage` key `hollow.save.v1`: unlocked chapters, collectibles, photo spots,
`seenControls`, current `chapter` and furthest stage (`area`), settings (quality,
sensitivity, invert Y, music, SFX, control size, haptics, camera follow, nickname, server URL). `readSave` repairs damaged or partial saves.

## Tests

`npm test` (Vitest, no WebGL): save repair, manifest, script ordering, steering,
jump/coyote/buffer, breadcrumbs and catch-up, ragdoll recovery timing, high-five
matching, input mapping, noise, Chapter 1 ground seams and slopes, rock shape bounds. `npm run typecheck` and `npm run build` must pass too.
