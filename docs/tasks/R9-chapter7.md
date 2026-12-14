# R9 · Chapter 7 "The final ascent" (one continuous world)

Read first: `CLAUDE.md`, `docs/ENGINE.md`, `docs/LEVELS.md`, `src/chapters/ch6.ts` (the newest
chapter, same structure: `well`, `crumble`-like slab, climbs with fall recovery, scripted cameras),
`src/chapters/ch2.ts` (its private waterfall), `src/world/Trailhead.ts` (the outdoor sky and sun).
Story: `HOLLOW_Storyline.md` § Chapter 7. Tension 10 → 1: the climax and the release. From the top
of the temple shaft the friends climb an abandoned mine chimney whose stairs collapse under them,
follow an underground river upstream past a waterfall, cross geothermal chambers where steam
vents throw them upward, and with their lamps dying they feel fresh air for the first time since
the cave collapsed. They follow the breeze through a narrowing passage full of roots and
birdsong, squeeze through a crack in a mountainside and step out above an enormous forest as the
sun rises. They sit together, exhausted and laughing. One last group photo.

Mechanics: a collapse that chases you up a stairway, stepping stones in a fast river (falling in
washes you back, never kills), climbing beside a waterfall, steam vents that launch you (and side
vents that knock you over), dying headlamps, following drifting leaves at forks, a final squeeze,
an outdoor sunrise, a photo that ends the chapter.

## Progress (update as you go; the unattended runner reads it)
- [x] 1. Engine: steam vents, crumbling pieces, a respawn hook, per-friend headlamp power, the breeze, a reusable waterfall, the end card after Chapter 7, unit tests, ENGINE.md
- [x] 2. `src/chapters/ch7.ts`: height function, shells, zones, stages, mood; 7a the chimney and the collapse
- [x] 3. 7b the river and the waterfall; 7c the geothermal chambers and the breeze
- [x] 4. 7d the breeze passage, the crack and the mountainside at sunrise, the ending
- [x] 5. Register chapter 7 (`chapters`, `areas` 7a/7b/7c/7d, card `ch7_geothermal`), tests (heights, vents, crumbles)
- [x] 6. Verify headless (full playthrough, the collapse failed once, a fall into the river, a vent knock-off, stages 7b–7d) and on the emulator (fps per zone), docs, commit with `scripts/commit_push.sh`, mark R9 done in `docs/PLAN.md`

## Engine (item 1)
- **Steam vents.** `vent(id, x, z, {y, period = 4.5, blast = 1.2, warn = .8, phase = 0, power = 13, radius = .9, dir})`:
  a rock cone with a glowing mouth (`steam_vent` colours), wisps while idle; `warn` seconds before
  each blast it shakes and hisses; during the blast a tall steam column (`smoke` sprites, a few
  draw calls at most) and `sfx('steam')` (positional). Vertical vents (no `dir`): any party
  character or loose prop inside the column gets vertical speed `power` (like bouncy caps;
  `power` 13 ≈ a 5 m rise), so standing on a vent when it blasts throws you up to a ledge. Side
  vents (`dir` a horizontal vector): the blast pushes along `dir` at ~7 m/s and the friend
  `flop()`s (goofy, harmless). Pure `ventPhase(t, period, blast, warn, phase)` →
  `'idle' | 'warn' | 'blast'` for tests.
- **Crumbling pieces.** `crumble(x, y, z, w, h, d, {yaw, pitch, material, step})`: a solid slab or
  plank (box collider) with `fall()` (collider off, the mesh shakes briefly then tumbles down
  and disappears, `sfx('crumble')`), `restore()` and `fallen`. With `step: seconds`, it falls that
  long after any party member first stands on it. `Kit.crumbles` lists them; one call restores all.
- **Respawn hook.** `Kit.respawned()` (no-op by default), called by `Game` after every respawn
  (killY, a guard's catch, a script's `respawn`) once the party is placed, so a chapter can reset
  the attempt (restore crumbles, restart a collapse). Ch6 keeps working.
- **Headlamp power.** `Kit.lamps = [1, 1, 1, 1]` (per friend, 0 = dead … 1 = full) and
  `Kit.flicker` (0 … 1): each friend's headlamp intensity and beam scale with its power, and a lamp
  below 1 blinks off for a moment now and then (more often with `flicker`). 0 turns it off.
  Default behaviour unchanged.
- **The breeze.** `breeze(points, {count = 36, speed = 1.6, key = 'leaf', spread = .6})`: leaf or
  dust sprites drifting along a polyline of world points (looping, gently tumbling, faded at the
  ends), one draw call; returns `{visible}`.
- **Waterfall.** `waterfall(x, z, width, top, bottom, {yaw})`: a scrolling water sheet, a foam disc
  at its foot and mist halos (ch2's look, animated in `Kit.draw`), plus a positional water sound if
  the audio system has one (`ambient` 'water' is fine at the zone level otherwise).
- **End card.** After Chapter 7 the card says "Next: Epilogue · Nobody will believe us (coming
  soon)".
- Unit tests for `ventPhase`, crumble timing (step delay, restore) and the respawn hook. ENGINE.md.

## World layout (world coordinates, walk toward −z, climbing)
| Zone id | Where | Floor | What |
| --- | --- | --- | --- |
| `chimney` (stage `7a`) | z 4 … −30 | 0 | The tunnel from the temple shaft, the mine chimney and its wooden stairs up to y 32 |
| `river` (stage `7b`) | z −30 … −100 | 32, the upper basin 38 | The upper tunnel, the river cavern, stepping stones, the waterfall, the upper basin and a log bridge |
| `vents` (stage `7c`) | z −100 … −146 | 38, tiers up to 50 | The geothermal chamber: hot cracks, vents, the side-vent path, the breeze moment |
| `surface` (stage `7d`) | z < −146 | 50 rising to 56 | The breeze passage, forks, roots, the squeeze, the crack, the mountainside ledge outside |

`chapter7Height(x, z)` (export it): 0 for z ≥ −29.5 (tunnel and chimney floor); 32 for −29.5 >
z ≥ −88, with the river channel (x 1 … 10, z −40 … −88) down to a bed at 30.2 (banks blend over
0.8 m); 38 for −88 > z ≥ −146 (the upper basin channel x −2 … 10, z −90 … −98, bed 36.8); then a
smooth rise from 50 at z −146 to 56 at z −186, and 56 beyond (the ledge), falling away steeply
past z −212 (the mountain below, outside the bounds). The steps at z −29.5, −88 and −146 sit
inside rock (the chimney wall, the waterfall cliff, the vent tiers): give each zone its own
terrain patch so no patch spans a cliff. Bumps ≤ 0.15 in caves, gentle rolls outside.

Shells: rock `tube`s for the tunnels and caverns (`maxRough` ≈ 1.2), `well(0, -21, 7.5, -0.5, 37,
{openings: [{yaw: 0, width: 4, bottom: -0.5, top: 3.5}, {yaw: Math.PI, width: 4, bottom: 31.5, top: 35.5}]})`
for the chimney; the river cavern ~34 m wide and 14 m tall; the vent chamber ~30 m wide, 22 m
tall; the breeze passage 3–4 m wide narrowing to 1.4 m at the crack (z −192). Bounds keep friends
inside, and outside keep them on the ledge (x −10 … 10, z −194 … −211).
Mood: chimney dark (fog `0x0c0e12`, ~0.05), river cool teal (`0x0e1a1e`, ~0.03), vents orange
(`0x2a140a`, ~0.025, warm fill, orange glows from cracks), the passage dark warming toward the
crack, outside dawn (fog `0xf3c9a0`, ~0.006; a sky like Trailhead's with a sunrise gradient, the
`mountains_sunrise` panorama and `forest_horizon` below; a low warm sun ahead, −z; its elevation
rises a little during the ending). Music: chimney none (ambient `cave`), the collapse `chase`,
river and vents `ascent` (ambient `water`, then `cave`), the passage none (ambient `wind`), outside
`ending` (ambient `forest`, `sfx('birds')`). Rocks: 8. `killY` −20. Stages: `7a` in the tunnel at
(0, 2); `7b` at the river cavern's mouth (0, −38) on 32; `7c` at the vent chamber's entrance
(−4, −104) on 38; `7d` at the start of the breeze passage (0, −150) on 50.

## Supplies (all chapter)
The friends are spent. Lamps: full at the start; Jonah's flickers in the chimney (`lamps[1]` .8,
`flicker` .3); in the vents Kai's dies (`lamps[3]` 0: Kai "My lamp's dead." Mira "Stay close to
mine.") and the rest sit at ~.6; in the passage all flicker; outside nobody needs them. Lines
along the way: Tess (start) "That's the last of the water." Kai "My legs are noodles now too."

## 7a · The chimney and the collapse
- Enter: objective "Keep going up", the two supply lines above.
- The chimney (centre (0, −21), r 7.5): an old miners' stairway of wooden flights zigzagging across
  it between stone landings on the west and east walls, alternating between the north and south
  halves so flights never stack within 7 m: W(−5, 0) → E(5, 4) at z −17.5, E → W(8) at z −24.5,
  and so on up to ~32, where the last landing meets the exit in the south wall (y 31.5). Flights are
  `crumble` planks (≈ 1.6 m long, 1.6 m wide, ramps ≤ 25°, handrail posts), landings are solid
  stone. Rocks `7a-niche` (a niche in the chimney floor behind the first flight), `7a-landing` (a
  side landing at y ≈ 12, one hop off the path).
- **The collapse** (volume on the landing at y 16): `shake`, `sfx('collapse')`, debris falling from
  above, a quick `shot` down at the lowest flights already splintering, Mira "The stairs— RUN!"
  `playMusic('chase')`, checkpoint here, objective "Run!". Two seconds later a collapse front starts
  at the bottom and climbs the stairway plank by plank (~3.4 m/s along the path, slower than
  running), each plank shaking 0.3 s then falling. If the leader drops 4 m below the checkpoint,
  respawn there (via `respawned()`): every plank above it restored, the front restarted 2 s after
  the fade, Jonah "Again. Go go go!". At the top the last flights fall behind them; Jonah "There
  goes the way back." Tess "We weren't going back anyway." Checkpoint, music fades, objective
  "Find the water" (ambient water ahead), Tess "Listen. Water. Moving water."

## 7b · The river and the waterfall
- The upper tunnel (y 32) opens into the river cavern at z −40. The river runs toward +z along
  x 1 … 10 (water level 31.4, a strong current +z). The friends go upstream on the west bank
  (x −14 … 1). Entry volume: checkpoint, objective "Follow the river upstream", Mira "It comes from
  higher up. We follow it."
- **Stepping stones** at z −64 … −70 where the west bank ends in a wall: five round stone tops
  (r ≈ .7, 32.0 … 32.6 high, gaps 1.2–1.5 m) zigzag across to the east bank (x 10 … 17); one more
  stone off the line holds rock `7b-stone`. Falling in: the current carries you back to a pebble
  beach on the west bank at z −46 (a shallow ramp out); first time Kai "COLD! Cold cold cold!"
  No respawn needed.
- **The waterfall** at z −88: the river drops 6 m from the upper basin (38) in a sheet across
  x 2 … 9 (`waterfall`). The east bank climbs beside it: a boulder step, then a `boost` ring and a
  `ledge` (top 35.6, grabbable edge facing +z), then a second ledge to the basin rim at 38. Jonah
  "Of course it's a waterfall. Of course we're climbing it." A narrow ledge from the east bank
  leads behind the sheet to an alcove with rock `7b-falls`.
- **The upper basin** (z −88 … −100, floor 38, calm water 37.4): a fallen-log `bridge` across it
  from the east rim to the west side and the tunnel to the vents at (−4, −100). Tess "We can at
  least refill the bottles." Kai "Best water I ever had. Tastes like rocks."

## 7c · The geothermal chambers
- Entry (−4, −104): checkpoint, objective "Climb out of the heat", the air shimmers orange, Jonah
  "It's like a sauna made of danger." Hot cracks glow in the floor (emissive decals); two hot
  patches are deterrents: Kai "Ow ow ow! Hot floor!" Lamps drop here (see Supplies).
- Tiers built of rock (crags, `wall`, `ledge`): floor 38 → tier 1 at 42 (east side) → tier 2 at 46
  → the exit tunnel at 50 (0, −146). Vertical vents carry you up: V1 on the floor beside tier 1,
  V2 on tier 1 beside tier 2, V3 on tier 2 beside the exit (each 1.2–1.6 m from the ledge it
  serves; air control lands you on it). Phases staggered so the next vent is about to blast as
  you land. Tess (first vent, as a hint the first time a vent blasts nearby) "It's pushing UP.
  Stand on it!"
- **The side-vent path**: on tier 2, a 1.4 m wide shelf along the west wall (12 m) to V3, with
  three side vents in the wall blowing toward the chamber's middle on staggered cycles: walk
  through between blasts; a blast knocks you off to tier 1 (≈4 m, a goofy flop), climb back via V2.
  Rocks `7c-vent` (on a pillar top reached only by a vent launch, a detour from tier 1) and
  `7c-path` (in a niche on the side-vent shelf).
- **The breeze** (volume at the exit tunnel, y 50): `lock`; the steam from V3 bends back toward
  them; a few leaves drift past (`breeze` starts); Mira "Wait. Do you feel that?" Tess "Air. Cold
  air." Jonah "From where?" Kai "It smells like… outside." Music stops; ambient `wind`. Checkpoint,
  objective "Follow the breeze", `lock(false)`.

## 7d · The breeze passage and the mountainside
- The passage rises from 50 to 56. Two forks (z ≈ −156 and −170): the breeze (leaves) flows down
  the right branch each time; the wrong branch is a short dead end whose last metres carry a
  deterrent, Tess "No air this way." One dead end holds rock `7d-fork`.
- Roots appear from z −172 (root sprites, `bark_root` boxes), the light warms, birdsong
  (`sfx('birds')` at volumes, louder each time). Jonah "Are those… birds?"
- **The last squeeze** (z −182 … −186): a root tangle leaves 1.0 m of headroom: crouch through
  (like Chapter 3's squeeze; a deterrent with a crouch hint if they try standing). Jonah "Promise me
  this is the last squeeze." Kai "I promise nothing."
- **The crack** (z −192): a tall narrow slit full of golden light (a bright glow plane and fog
  turning peach as you approach).
- **Outside** (volume at z −196): `lock`, the camera follows them out, then a slow `pan` over the
  forest to the sun on the horizon (the sun rises a little); Kai "We're… outside." Jonah "There's
  the SUN." Tess "It's not burning." Mira "We made it. We actually made it." They laugh (face
  `laugh`, giggles), `playMusic('ending')`. `lock(false)`, objective "One last photo".
  The ledge: grass and moss, flowers, a few small pines, a big flat boulder near the edge to sit
  on; a deterrent at the edge, Mira "Careful! It's a long way down." Rock `7d-ledge` by the boulder.
- **The ending**: a photo spot `7d-sunrise` by the boulder. Snapping it: `lock`, the friends sit
  together on the boulder (`emote` sit), Jonah "Nobody is going to believe us." Kai "I'll believe
  us." `panel('friends_sunrise', 6500)`, caption "They sat on the mountainside for a long time,
  laughing about everything that happened.", caption "They had made it home." `gotoArea()`.

## Done when
Chapter 6 end → "Play Chapter 7" → plays start to end: the collapse (failing once restarts it),
the river (falling in washes you back), the waterfall climb, the vents (a side vent knocks you
off, vents carry you up), the breeze, the forks, the squeeze, the sunrise, the photo and the end
card (with the epilogue line); stages 7b–7d start correctly; typecheck, tests and build pass;
≥ 50 fps per zone on the emulator (≤ 150 draw calls, including outside); docs updated; committed
and pushed.

## As built (differences from the plan above)
- Zones are five: `chimney`, `river`, `vents`, `passage` and `outside` (the brief's `surface` split
  in two so the sky, the forest below and the dawn light only switch on outside). The chapter card
  is `ch7_geothermal`.
- Heights and stage starts moved a little: the river channel runs x 1.8 … 8.6 with a beach at
  z −41 … −50 (slopes under 25°), the upper basin x −0.4 … 9.2, the passage rises 50 → 56 over
  z −146 … −180. Stages: `7a` (0, 0, 2), `7b` (0, 32, −37), `7c` (−4, 38, −105), `7d` (8.4, 50, −151).
- The collapse front runs on a rubber band rather than a fixed speed: 3.2 m/s when more than 6 m
  below the leader's feet, 0.95 m/s within 6 m, 0.5 m/s within 2 m, and never above the leader's
  feet + 0.2. A steady runner pulls away, a friend who stops on a plank falls, and a landing is
  always safe (the flight above it still stands), so the climb can't soft-lock.
- Every landing is a checkpoint (once the chimney is reached), so a fall costs one flight.
- The shelf's side vents puff in a wave rolling east (left, middle, right, half a second apart,
  1 s blasts) and then rest for 2 s of the 4 s cycle: follow right behind the wave, or wait in
  the 1.2 m gaps between them.
- V3 stands on its own platform east of the shelf, and the exit is a block at 50 above it.
- The waterfall climb: the boost lands you on the ledge (35.6), then two blocks (36.4 and 37.2)
  and the rim (38), each a 0.8 m hop. The checkpoint volume there is `7b-climb` (the rock behind
  the falls keeps `7b-falls`).
- Letting go of crouch under the squeeze keeps you crawling until there is headroom (engine).
- Outside, the far forest is a dark canopy band under the two panoramas, and the floor under the
  real pines has the same colour, so there is no seam where the 3D forest ends.
