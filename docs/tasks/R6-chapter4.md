# R6 · Chapter 4 "The hidden civilization" (one continuous world)

Read first: `CLAUDE.md`, `docs/ENGINE.md`, `docs/LEVELS.md`, `src/chapters/ch3.ts` (the newest
chapter: same structure). Story: `HOLLOW_Storyline.md` § Chapter 4. Tension 6 → 7: awe and
apprehension. The friends watch a living town of lizard people from hiding, find the mural that
shows a way home (a vertical passage beyond the town), see guards capture a wandering animal, and
decide to stay hidden. Mechanic: observation, then light stealth (guards with vision cones).
Chapter 5 starts in the drain this chapter ends at.

## Progress (update as you go; the unattended runner reads it)
- [x] 1. Engine: `Kit.update(time, party)` (party positions for area logic), `Kit.alerts` (scripts the area queues; `Game` runs them), `Kit.crowd(...)` instanced animated billboards (sprite-sheet frame and flip per instance), `Kit.guard(...)` patrol + vision cone + detection meter → caught script, unit tests for the detection rule
- [x] 2. `src/world/Town.ts`: reusable town backdrop builder (mushroom houses with glowing windows, lantern posts, market stalls, temple, light shaft, mine-cart line), used by Chapter 4 now and Chapter 5 later
- [x] 3. `src/chapters/ch4.ts`: height function, tube, zones, stages, mood; 4a the tunnel, the overlook reveal, the ridge path with spy spots
- [x] 4. 4b the terraces: descent, farm rows (cover), workers, the first guard (stealth intro), the mural
- [x] 5. 4c the yard: capture cutscene, two guards, the drain, chapter end
- [x] 6. Register chapter 4 (`chapters`, `areas` 4a/4b/4c, card `ch4_town`), tests (heights, seams)
- [x] 7. Verify headless (full playthrough incl. being caught once) and on the emulator (fps per zone), docs, commit with `scripts/commit_push.sh`, mark R6 done in `docs/PLAN.md`

## Result (2026-12-14)
Implemented by Claude (Codex at its limit). Headless: 4a → 4c plays start to end: reveal, a spy
spot, the ramp, the mural (panel, flag `mural`), being caught in the fields returns to the field
checkpoint, crouch-crossing both guards unseen, the capture cutscene, the drain and the end card
(Chapter 5 unlocked). Stages 4b/4c start correctly (4c replays the capture, it is the yard's intro).
Emulator: 60 fps in every zone (78–162 draw calls, 66–120k triangles; 162 in the tunnel looking
out over the whole cavern). Notes: every zone is `near` every other (one open cavern), the town is
built into the scene root; walls/crates use `boxes`; tube roughness is capped with `maxRough`.

## World layout (world coordinates, walk toward −z)
One huge cavern, tube centred on x = 0: the friends keep to its west side (x −44 … −16); the
town fills the middle and east (x −12 … 50) on the floor at −12 and is scenery (not walkable;
built into the scene root so it is visible from every zone).

| Zone id | z range | Floor | What |
| --- | --- | --- | --- |
| `ridge` (stage `4a`) | 4 … −44 | tunnel 0, overlook block top 0 (x −16 … 10, z −11 … −22), west band 0 ramping down | Smoke tunnel out of Chapter 3, the overlook reveal, the ridge path along the west wall with spy spots |
| `terraces` (stage `4b`) | −44 … −100 | band ramps 0 → −12 (z −24 … −64), then farm terraces at −12 | Descent, glowing farm rows, workers, guard 1, the mural on the old quarry wall |
| `yard` (stage `4c`) | < −100 | −12 | Storage yard by the town gate: crates, carts, guards 2–3, capture cutscene, the drain (west wall, z ≈ −132) |

`chapter4Height(x, z)` (export it):
- z > −12: tunnel, 0 (bumps only for z > 0).
- overlook (−16 < x < 10, −22 < z ≤ −12): −0.5 (hidden under the `wall` block whose top is 0).
- west band x ≤ −16: `−12·S(−z, 24, 64)` + bumps ≤ 0.1 (flat enough for vision cones).
- cliff x −16 … −14: blend band → −12 (hidden behind crags; a parapet and `bounds` keep friends up).
- town x > −14: −12 + gentle bumps.
Tube path `[x, z, floor, halfWidth, height]`: `[0,4,0,1.8,2.6] [0,-6,0,2,2.8] [0,-11,-1,6,6] [0,-16,-12,50,34]`
`[0,-60,-12,52,34] [0,-110,-12,52,32] [0,-150,-12,50,30] [0,-175,-12,30,20] [0,-186,-12,10,10]` (cap; `rough`
≤ 0.04 for the cavern: at this size roughness is metres). Patches: tunnel x ±7, z 4 … −12 (0.5 m); band
x −48 … −12 per zone (1 m); town x −12 … 50, z −12 … −186 (2 m, scene root; flat at the x = −12 seam).
Mood: warm amber town light under a cool cave fog (`0x1b1a26`, density ~0.009 so the temple 150 m away
still shows); fill ~2. Music `town` (ridge, terraces), none in the yard (tension); ambient `town`.
Rocks: 8. `killY` −40. Stages: `4a` in the tunnel at z ≈ 2; `4b` on the band at z ≈ −46; `4c` at z ≈ −102.

## Engine
- `update(time, party)`: `party` = friends' `{p, crouched, doll}`; `Game` passes its party.
- `alerts: Script[]`: `Game.tick` runs and clears them (like volume scripts).
- `crowd(key, cols, width, height, count)`: one `InstancedMesh` of camera-facing quads (like
  `plants`) with an instanced `sheet` attribute (frame, flip); returns `set(i, x, y, z, frame, flip)`.
  Used for villagers (`lizard_villager_a/b`, 3 frames: stand, walk, walk), guards in town, children
  (scale 0.6), workers. Walkers follow looping polylines, animated in `draw` (visual only).
- `guard({path, speed, range, angle, wait, look})`: a `lizard_guard` sprite (6 frames: 0 stand,
  1–4 walk, 5 halt) walking a patrol path (pausing `wait` s at each end, `look` sweeps when standing),
  a translucent vision sector on the ground (warm; reddens while detecting) and a "?"/"!" marker.
  Detection (pure function `seen(...)`, unit-tested): the leader is inside `range` (crouching:
  ×0.55), within `angle` of the guard's facing, and a ray from the guard's eye (1.6 m) to the
  leader's chest (0.75 m, crouched 0.45 m) hits nothing (scenery). The meter fills at 1.4/s while
  seen, drains at 0.7/s; at 1 the area pushes the caught script: `lock`, `sfx('spotted')`,
  caption "!", a friend's "Hide!", `respawn()` (back to the checkpoint), `lock(false)`, hint
  "Stay out of the lantern light. Crouch behind cover." Guards pause while a script holds `lock`.
  Only the leader is tested (bots trail behind and crouch with the leader).

## Town backdrop (`src/world/Town.ts`)
Built into the scene root, instanced: ~60 mushroom houses (stone stems with a door, domed caps
`mushroom_cap`/plaster colours, round glowing windows as one `Points`), ~40 lantern posts with warm
glows (one `Points`; `glow()` only for the few near the friends' path), a market square (~8 stalls,
`fabric` canopies) at (10, −60) with a crowd of ~20 villagers walking loops, children chasing in a
circle, the temple at (8, −152) (stepped, `temple_stone`, a sun disc) under a faint vertical light shaft
from a crack in the ceiling (the passage home), a mine-cart rail from the yard gate (−12, −118) east
across town with 3 carts gliding, two chimneys with smoke (the smoke from Chapter 3). Budget: ≤ 25 draw
calls for the whole town.

## 4a · The tunnel, the overlook, the ridge
- Enter (4a): objective "Find the fire", Tess "Smoke, then fire, then people. Right?" Kai "Right?"
- Reveal volume at the overlook edge (z ≈ −18): `lock`, `shot` over the town to the temple and
  light shaft, caption "…", Tess "They're… people.", Kai "LIZARD people.", Jonah "With a MARKET.",
  Mira "Nobody move. Nobody make a sound." `playMusic('town')`, `follow`, `lock(false)`, objective
  "Stay out of sight", hint "Follow the ridge (west)."
- Spy spots (photo spots along the parapet, each pans the camera to what it shows, a line or two):
  `4a-market` (merchants selling glowing fruit), `4a-kids` (children playing), `4a-carts` (workers
  pushing mineral carts).
- Pretty rocks `4a-tunnel`, `4a-ledge` (needs a friend throw: `boost`).

## 4b · The terraces and the mural
- Entry volume (z ≈ −46): checkpoint, objective "Get down unseen".
- Farm rows (x −42 … −18, z −72 … −96): hedges of glowing fruit bushes running along z (box
  colliders, 1.1 m tall: crouching friends are hidden), lanes between them; a cross lane at z −84.
- Guard 1 patrols the cross lane along x (−42 ↔ −18), pausing and looking at each end: cross the
  cross lane while it walks away. Workers (crowd, not guards) harvest at the far ends.
- The mural: the old quarry face on the west wall at z ≈ −66 (a big `decal('mural')` 9 × 6 m with a
  frame of rock); `examine` → `panel('mural', 6000)`, Tess "It's a map. That's the town… and that's
  the SURFACE.", Mira "A passage. Straight up.", Jonah "There's a way home.", Kai "Beyond the town. Of
  course it's beyond the town." Objective "Get past the town unseen".
- Pretty rocks `4b-rows` (in a dead-end lane), `4b-mural`, `4b-ramp`.

## 4c · The yard
- Entry volume (z ≈ −102): checkpoint; capture cutscene: `lock`, `shot` toward the gate, a grazer
  wanders in through the gate, two guards close in, a net drops on it, they lead it out
  (effect `capture`, animated by the area); Tess "They're catching it.", Kai "Poor thing.", Mira
  "What would they do to us?", Jonah "Let's not find out." `lock(false)`, objective "Find a way in.
  Stay hidden."
- Guard 2 stands at the gate post (x −14, z −118) sweeping its look; guard 3 patrols the rail
  along z (−104 ↔ −128) at x −26. Crates, barrels, carts for cover. A deterrent at the gate: Jonah
  "Not through the gate. Too many of them."
- The drain: a round grate in the west wall at z ≈ −132; `examine`: Mira "An old drain. It goes
  under the town.", Kai "It smells like… everything.", caption "They decided to stay hidden. For
  now." `gotoArea()` (chapter end).
- Pretty rocks `4c-crates`, `4c-cart`, `4c-drain`.

## Done when
Chapter 3 end → "Play Chapter 4" → plays start to end; being caught returns you to the last
checkpoint; stages 4b/4c start correctly; typecheck, tests and build pass; ≥ 50 fps per zone on
the emulator; docs updated; committed and pushed.
