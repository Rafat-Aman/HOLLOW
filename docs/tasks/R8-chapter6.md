# R8 · Chapter 6 "The forbidden temple" (one continuous world)

Read first: `CLAUDE.md`, `docs/ENGINE.md`, `docs/LEVELS.md`, `src/chapters/ch5.ts` (the newest
chapter, same structure; it uses the `Companion`, `boxes`, guards and `update`), `src/chapters/ch3.ts`
(the raft: a kinematic ride that raises a signal), `src/world/Companion.ts`. Story:
`HOLLOW_Storyline.md` § Chapter 6. Tension 6 (puzzles) → 9 (alarm and escape). Sketch leads the
friends through the root door into the forgotten undercroft beneath the temple and on to a vast
dark hall holding the ancestors' machine, a lift that once carried people between the layers of
the Earth. They restore its power (three sun cores into the dynamo), line up the seal over the
lift shaft, and the machine roars awake: the whole town hears it, bells ring, guards burst in.
The friends reach the lift platform just ahead of them; Sketch pulls the lever that sends them
up and stays behind. Halfway up the shaft the machine fails, and they climb the rest themselves.

Mechanics: carrying things (cores, crates), pressure plates and gates, a boost to a ledge, a
"push together" wheel, linked cranks turning rings, a timed escape from running guards, a ride, a
climb up a spiral of broken stairs.

## Progress (update as you go; the unattended runner reads it)
- [x] 1. Engine: repeatable interact spots and levers, pressure plates, gates, sun cores and sockets, pools whose level moves, vertical shafts (`well`), the ring puzzle logic (`src/world/Rings.ts`), unit tests, ENGINE.md
- [x] 2. `src/chapters/ch6.ts`: height function, shells, zones, stages, mood; 6a the undercroft (Sketch, the carving, the reveal)
- [x] 3. 6b the hall: the dynamo and three side chambers (gallery, vault, cistern), the seal and cranks, the alarm and the escape, Sketch's lever
- [x] 4. 6c the shaft: the ride, the breakdown, the climb, the end
- [x] 5. Art: the story panel `temple_lift` (see Art); register chapter 6 (`chapters`, `areas` 6a/6b/6c, card `ch6_temple`), tests (heights, rings)
- [x] 6. Verify headless (full playthrough, caught once in the escape, stages 6b/6c) and on the emulator (fps per zone), docs, commit with `scripts/commit_push.sh`, mark R8 done in `docs/PLAN.md`

## Result (2026-12-14)
Implemented by Codex (items 1–5 and one round of fixes), reviewed and verified by Claude.
Headless: 6a → 6c plays start to end: Sketch leads to the carving (`temple_lift` panel, painted
for this chapter) and the balcony reveal; in the hall all three cores are carried to the dynamo
(the vault crate locks the plate and the gate stays open; the boost to the gallery shelf; the
cistern drained together), the power cutscene, the seal solved with A, B, B, C, the alarm, being
caught by the running guards returns to the seal with the guards reset, the lift with Sketch's
lever, the ride and the breakdown, the climb (hop, boost and ledge, three gaps, the crumbling slab)
and the end card (Chapter 7 unlocked). Stages 6b/6c start correctly. Emulator: 60 fps at fifteen
spots across all three zones (35–118 draw calls, ≤ 125k triangles; the ride, seeing hall and shaft,
peaks at about 133 calls). Typecheck clean, 77 tests pass, build passes.
Fixed after the first playthrough: following friends knocked the crate off the plate (the plate
now latches), carried cores missed the sockets by centimetres (1.2 m capture, a socket takes a core
from a friend's hands, rims glow nearby), the intro chatter delayed the carving (now a volume), the
ride camera went behind the masonry (a scripted camera rises with the lift), and a missed jump on
the spiral's upper turn fell onto the lower turn (falls are caught 4 m below the last checkpoint;
1.2 m run-up before every gap).

## Engine (item 1)
- **Repeatable interact.** `spot('examine', id, at, {label, radius, script, repeat: true})`: Game
  does not deactivate it on use (it stays focusable); ignore presses while its script is still
  running. `lever(id, x, z, yaw, onPull, {label = 'Pull', kind: 'lever' | 'crank'})`: a bronze lever
  or crank mesh on a stone base (toon, outlined) with a repeatable interact spot in front;
  each use animates it (lever: down and back up; crank: one turn) over ~0.7 s, plays `sfx('lever')`
  and calls `onPull()` (a plain function, so chapters can count pulls). Returns `{spot, mesh}`.
- **Pressure plates.** `plate(id, x, z, w = 1.6, d = 1.6)`: a bronze-rimmed stone slab flush with the
  ground (`pressure_plate` look). `pressed` is true while any party character (not a ragdoll
  floating above it) or any loose prop rests on it (position inside the footprint, 0 … 1.3 m above
  its top). The slab sinks 5 cm while pressed; `sfx('plate')` on press; raises signal
  `plate:<id>` while pressed and clears it on release. Checked in `Kit.step` (party is passed in).
  Pure helper `onPlate(plate, point)` for tests.
- **Gates.** `gate(id, x, y, z, w, h, d)`: a cut-stone slab (temple_stone) on a kinematic
  position-based body; `open(true|false)` slides it up by `h` (into a slot) or back down at
  3 m/s, `sfx('stone_slide')` when it starts moving. It never closes onto a character or a loose
  prop under it (wait until clear). `isOpen` once fully open.
- **Sun cores and sockets.** `prop('core', x, z, y?)`: a carryable glowing crystal (faceted, warm
  amber with a teal heart, emissive, `crystal_core` colours), ball collider r 0.3, mass 3; a
  `glow` follows it. `socket(id, x, y, z)`: a stone cup with a bronze rim. When a core that is not
  held comes to rest (or passes) within 0.8 m of the cup centre, snap it in: it stops being loose
  or grabbable (fixed in the cup), `sfx('plate')`, raise signal `socket:<id>`; `filled` is true.
  Pure helper for the capture test (`captures(socket, core, held)`).
- **Moving water.** `pool(...)` returns a handle with `setLevel(y)` that moves the surface and the
  swim sensor (and `remove()`), so a chapter can drain a pool over a few seconds.
- **Vertical shafts.** `well(x, z, radius, bottom, top, {rough, openings})`: a rough rock cylinder
  seen from inside (rock material, strata like `tube`), with a matching trimesh collider
  (`scenery`), open at the top and bottom. `openings: [{yaw, width, bottom, top}]` cut arched holes
  in the wall (yaw 0 faces +z). Part of the current zone.
- **Rings.** `src/world/Rings.ts`: three concentric rings, each at a quarter turn `0..3` (0 = its
  sun mark points at the shaft). `CRANKS = [[0, 1], [1, 2], [2]]` (crank A turns the inner and
  middle ring, crank B the middle and outer, crank C the outer one, each a quarter turn).
  `turn(state, crank)`, `solved(state)`, `presses(state)` (how many pulls of each crank solve it).
  Tests: the start `[3, 1, 1]` is solved by A, B, B, C in any order; every one of the 64 states is
  solvable.
- Unit tests for plates, socket capture and rings. ENGINE.md: document the new builders.

## World layout (world coordinates, walk toward −z)
| Zone id | Where | Floor | What |
| --- | --- | --- | --- |
| `undercroft` (stage `6a`) | z 4 … −34 | 0, steps down to −3 at z −22 … −28, the balcony −3 | The root door, a cut-stone corridor 4 m wide with roots, the carving, the balcony over the hall |
| `hall` (stage `6b`) | z −34 … −89, and the shaft below y 4 | grand stair −3 → −8 at z −34 … −40, then −8 | The machine hall (round, ~50 m across), the dynamo, three side chambers, the seal, the lift at the bottom of the shaft |
| `shaft` (stage `6c`) | inside the shaft (within 9.5 m of (0, −98)) above y 4, and the top tunnel | — | The shaft from −8 up to +52: the ride, the breakdown, the spiral climb, the tunnel out at the top |

`chapter6Height(x, z)` (export it): 0 for z > −22, smooth ramp to −3 at z −28, −3 to z −34, ramp
to −8 at z −40, −8 beyond, except: the cistern pit (x 10 … 20, z −74 … −84): a ramp down from −8
at z −74 to −10.5 at z −77, then −10.5 (sides blend within 0.6 m); and a 0.5 m recess under the
lift (within 3.4 m of (0, −98)) so the platform top is flush with the hall floor. Bumps ≤ 0.05
(made floors). Draw steps as step boxes over the ramps (no colliders; the terrain is the
collider), temple_stone tile.

Shells: the corridor and balcony are masonry (`boxes` walls and ceiling slabs, temple_stone),
wrapped by one rock `tube` for the whole chain
`[0,5,0,2.6,3.8] [0,-20,0,2.6,3.8] [0,-28,-3,4,5.5] [0,-34,-3,10,10] [0,-40,-8,22,15] [0,-62,-8,27,17] [0,-84,-8,20,15] [0,-89,-8,9,11]`
(cap; `maxRough` ≈ 1.2). Masonry inside the hall: a ring of pillars, the side chamber walls and
arches. The shaft: `well(0, -98, 9, -8.5, 52, {openings: [{yaw: 0, width: 8, bottom: -8.5, top: 2}, {yaw: Math.PI, width: 4, bottom: 49.5, top: 54}]})`
and the top tunnel: a short rough tube heading −z from (0, −107) at floor 49.6 for 12 m (cap).
Bounds keep friends inside the shells.
Mood: undercroft dark (fog `0x0d0f12`, ~0.05), hall dark until powered (fog `0x0b0d10`, ~0.03,
fill ~0.9) then warm (`0x2a2016`, ~0.02, fill ~2.2, the hall's glows switch on), shaft cool blue
(`0x141a22`, ~0.02). Music: undercroft none (ambient `cave`), hall `temple`, the escape `chase`,
the climb `ascent` (ambient `wind`). Rocks: 8. `killY` −30. Stages: `6a` at the root door (0, 2),
Sketch beside; `6b` at the foot of the grand stair (0, −42), Sketch waiting by the lever; `6c` on
the stuck platform (y ≈ 21), Sketch gone.

## 6a · The undercroft
- Enter: Sketch (the `Companion`, from ch5) stands at the door and leads. Objective "Follow
  Sketch". Kai "We're in a forbidden temple. Cool cool cool." Tess "Touch nothing." Kai "Define
  touch."
- Roots hang from the ceiling (roots sprites, `plants`), a few roots across the floor (low boxes,
  step over). Volume at z −6: `sfx('voices')` through the wall; Jonah "There are people right behind
  this wall." Mira "Then let's be quiet people."
- **The carving** (a carved wall on the corridor's west side at z −12, `carved_wall` look, glyphs
  decals), Sketch waits beside it (`'leader'`, wave). `examine`: `panel('temple_lift', 6000)`;
  Tess "People on a platform… going up through the rock." Mira "A lift. Between the layers. All the
  way to the surface." Jonah "And then everybody decided the surface was on fire." Kai "And lost
  the instructions."
- Steps down (z −22 … −28) to the balcony (z −28 … −34), a stone balustrade at its sides.
- **The reveal** (volume on the balcony, Sketch waits there): `lock`, `shot` over the dark hall
  toward the machine, a slow `pan`; Tess "Whoa." Jonah "They built THIS?" Mira "And then they
  forgot it was here." Kai "It's dead. Like, extra dead." `lock(false)`, Sketch walks down the grand
  stair to its spot by the lift lever (−5, −88) and stays there (stand frame, waves when the leader
  is near). Objective "Wake the machine". Hint "Three sockets on the machine are empty. Look in
  the side rooms."
- Photo spot `6a-hall` on the balcony. Pretty rocks `6a-roots` (in a niche behind roots),
  `6a-balcony` (east end of the balcony behind a pillar).

## 6b · The hall
- **The dynamo** at (0, −60): a stone drum (r 3, 1.4 m tall) under a stack of great bronze gears
  and a shaft rising into the dark ceiling. Three sockets on the drum's rim facing west (−3.3,
  −60), east (3.3, −60) and south (0, −63.3), cup at floor + 1.1. Three stone conduits run from
  the drum along the floor to the three side chambers and to the lift; each lights (emissive) when
  its socket is filled. A fallen gear (0.7 m high) leans against the drum: jump from it onto the
  drum top for rock `6b-drum`. Volume near the drum (once): Tess "Three empty sockets. Something round goes
  in there." Filling: first "One!" (Tess), second "Two!" (Kai), third → the power cutscene.
- **The gallery** (west chamber, x −34 … −24, z −54 … −68, through an arch): a high shelf along
  its south wall (top 3.6 m above the floor, grabbable edge facing +z) with a sun core and rock
  `6b-gallery` on it; a `boost` ring at its foot facing −z. On arrival: Jonah "It's up there. Of
  course it's up there." Picking up a core (first time): Kai "It's warm! Like a sleepy cat."
- **The vault** (east chamber, x 24 … 34, z −54 … −68): a masonry wall at x 27 with a gate
  (3 m wide, 3 m tall) at z −61; the vault behind holds a core on an altar and rock `6b-vault`.
  A pressure plate at (20, −55) opens the gate while pressed (7 m from the gate, so stepping off
  and running does not make it). Two crates near it ((17, −52), (18, −67)). The first time the
  leader steps off and it closes: Tess "It needs something heavy on it." Kai "I'm heavy!" Jonah
  "You're not staying here forever, Kai."
- **The cistern** (the pit x 10 … 20, z −74 … −84): water (level −8.3) over an altar at the bottom
  with a core held in a bronze cradle (fixed until the water is gone, then a normal loose core).
  A great wheel on the north rim (16, −72.5): `examine` "Turn": `lock`, `gather` the four friends
  around it, Mira "All together! PUSH!", the wheel turns, `sfx('stone_slide')`, the water drains
  over 4 s (`setLevel` to −10.8, then remove), Jonah "Teamwork!" Kai "I was mostly moral support."
  `lock(false)`. Rock `6b-cistern` in the drained pit.
- **Power** (all three sockets filled): `lock`, `shake`, `sfx('rumble')`, the gears turn slowly,
  conduits and lamps around the hall light up one after another, the mood turns warm; Kai "It's
  ALIVE!" Tess "Nobody say that again." Mira "The lift's still locked." `lock(false)`. Objective
  "Line up the seal". Hint "Every crank turns more than one ring. Point all three sun marks at the
  shaft."
- **The seal** at (0, −80) in front of the shaft mouth: three concentric stone-and-bronze rings
  flat on the floor (radii ≈ 0.6–1.3, 1.4–2.1, 2.2–2.9), each with a glowing sun mark, a fixed
  bronze arrow pointing at the shaft; start state `[3, 1, 1]`. Three cranks (`lever(..., {kind:
  'crank'})`): A west (−6, −77), B east (6, −77), C north (0, −72); each pull turns its rings a
  quarter turn clockwise over 0.6 s (`sfx('stone_slide')`). After six pulls without solving:
  Tess "Only the west crank turns the inner ring. Start there." Solved: the rings glow and sink 0.3 m, the cranks lock.
- **The alarm** (cutscene): the machine roars (`shake`, `rumble`, steam from vents (`smoke`
  sprites), the gears spin fast, the lift's lamps flash); then `sfx('bell')` again and again and
  `sfx('voices')`; caption "The whole town heard it." Tess "…Are those bells?" Jonah "That's an
  alarm. That is DEFINITELY an alarm." Mira "The lift! GO!" `playMusic('chase')`, checkpoint at
  the seal, `lock(false)`, objective "Get to the lift!".
- **The escape**: 2 s later the temple's great door in the hall's west wall (−25, −46) bursts open
  (dust) and four guards run in (crowd sprites `lizard_guard`, staggered 0.6 s) along
  (−24, −46) → (−10, −62) → (−3, −84) toward the shaft mouth at 3.8 m/s (friends run 4.5).
  The shaking hall drops `debris` in two places along the friends' way. Any guard within 1.3 m of
  the leader: caught (lock, `sfx('spotted')`, Jonah "They've got— no!", `respawn` to the seal
  checkpoint, guards back at the door, run again after 2 s, unlock).
- **The lift**: a round platform (r 3.2, `lift_platform` bronze and stone, rails up the shaft
  wall) at the shaft bottom (0, −98). Volume on the platform (only after the alarm): `lock`, guards
  freeze where they are, `gather` friends on the platform, Sketch at the lever (−5, −88) pulls it
  (wave frame, lever animation, `sfx('lever')`), Kai "Sketch! Come with us!", Sketch waves, the
  platform starts rising, the guards run up to the shaft mouth and stop at its edge; Sketch slips
  away west into the shadows (walk off, then hide); Mira "Thank you, Sketch." The ride carries on
  into 6c.

## 6c · The shaft
- **The ride**: the platform (kinematic velocity-based, like the raft) rises at 2.2 m/s from −8.
  Kai "Up! Up is where home is!" Jonah "Is it supposed to make that noise?" At y 21 (halfway):
  grinding (`sfx('crumble')`), sparks (`spark` sprites), the platform jolts down 0.6 m and stops
  for good. Tess "No no no no—" Jonah "Halfway. We're HALFWAY." Mira "Then we climb the rest."
  `playMusic('ascent')`, checkpoint on the platform, objective "Climb the shaft", hint "Jump the
  gaps. A friend can throw you up at a gold ring." `lock(false)`.
- **The climb**: old maintenance stairs spiral up the shaft wall (slabs 2 m deep between r 7 and
  r 9, cut stone with bronze brackets): a landing L1 at y 21 on the north wall, 1.5 m hop from the
  platform edge; ramps (≤ 25°) and landings rising about 1.25 turns to the top opening at y 50 on
  the south wall. Along the way:
  - two or three gaps of 1.0–1.4 m (rise ≤ 0.4 m) to jump;
  - one sheer 3.6 m step where the stair has fallen: a `boost` ring at its foot and a `ledge` at
    its top (grabbable edge facing +z, so put it where the stair climbs toward −z); Tess "Throw me!
    Gently!";
  - one crumbling slab that drops 1 s after the leader steps on it (it is back after a respawn);
    Kai "That one's going—";
  - checkpoint volumes at three landings; a fall-catch volume (`once: false`) filling the shaft
    below y 18 outside the platform: `respawn` to the last checkpoint.
  Jonah near the top: "My arms are noodles." Pretty rocks `6c-nook` (a wall niche off the stair,
  a small jump aside), `6c-top` (by the exit).
- **The end** (volume a few metres into the top tunnel): Mira "Everyone here? Everyone." Tess
  "Where does it go?" Mira "Up. That's all I need." caption "The machine had carried them halfway.
  The rest was up to them." `gotoArea()`.

## Art (item 5)
One story panel, `story/temple_lift.jpg` (1536 × 1024), made with the built-in image generation
tool like the earlier story panels (style and rules in `docs/ASSETS.md`, pipeline in
`tools/art/README.md`: raw file in `art/raw/`, register the stem in `STORY`, `paintings(...)`,
rebuild the manifest, add it to `src/assets/manifest.ts`, log the prompt in `docs/ART_LOG.md`):
an ancient carved stone relief, lit by warm lamplight, showing small lizard-like figures and
carts riding a round platform up a vertical shaft through layered rock toward a sun at the top,
with gears and chains along the sides. No text. If image generation is not available, leave the
`panel` call out (the lines still tell it) and say so in the Result.

## Done when
Chapter 5 end → "Play Chapter 6" → plays start to end: all three cores, the seal, the alarm, the
escape (being caught returns to the seal and resets the guards), the lift, the breakdown, the
climb and the end card; stages 6b/6c start correctly; typecheck, tests and build pass; ≥ 50 fps
per zone on the emulator (≤ 150 draw calls); docs updated; committed and pushed.
