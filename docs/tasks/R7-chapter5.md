# R7 · Chapter 5 "Strangers in the streets" (one continuous world)

Read first: `CLAUDE.md`, `docs/ENGINE.md`, `docs/LEVELS.md`, `src/chapters/ch4.ts` (the newest
chapter, same structure; it uses guards, crowds and the town builder), `src/world/Guard.ts`,
`src/world/Town.ts`. Story: `HOLLOW_Storyline.md` § Chapter 5. Tension 7–8, falling to 4 for the
friendly encounter. The friends come up out of the drain into the lizard town, sneak through
alleys, across (or over) the market street and into the storage district, learn that the lizards
call the surface "the Burning World", and hide in an abandoned storeroom where a young lizard
finds them. Instead of raising the alarm it brings food, talks in drawings, and leads them along
a forgotten route to a hidden way into the temple. Mechanics: stealth with distractions (throw
a crate: guards go and look), a rooftop route, a companion who guides.

The young lizard is called **Sketch** by the friends (it draws). Sprite sheet `chars/sketch`:
4 frames of 112 × 128 (stand, walk, walk, wave). It never speaks: it shows drawings
(`panel('sketch_drawings')`), waves, beckons; the friends say what they think it means.

## Progress (update as you go; the unattended runner reads it)
- [x] 1. Engine: walkable town houses (`Town.houses(list, {solid:true})`: stem and roof colliders, flatter walkable roofs), noises (`Kit.noise(at)`; a loose prop hitting the ground hard makes one) and guards that investigate them, a `Companion` (`src/world/Companion.ts`: sprite NPC that walks a route and waits for the leader), unit tests
- [x] 2. `src/chapters/ch5.ts`: height function, tubes, zones, stages, mood; 5a the drain
- [x] 3. 5b the streets: alleys, the Burning World tablet, the market street (crowd, two guards), the crossing (distraction) and the rooftop route (bridge)
- [x] 4. 5c the storage district: the abandoned storeroom, Sketch's arrival and drawings, the forgotten route, the hidden door, chapter end
- [x] 5. Register chapter 5 (`chapters`, `areas` 5a/5b/5c, card `ch5_streets`), tests (heights)
- [x] 6. Verify headless (full playthrough, both crossings, caught once) and on the emulator (fps per zone), docs, commit with `scripts/commit_push.sh`, mark R7 done in `docs/PLAN.md`

## Result (2026-12-14)
Implemented by Codex (items 1–5), reviewed and verified by Claude. Headless: 5a → 5c plays start
to end: the drain grates (steps and the passing shadow), the Burning World tablet, the west
crossing with a dropped crate (the market guards within 12 m approach, search 4 s and return), the
rooftop route (crate steps → roof → bridge → down; `5b-roof` collected), being caught standing in
the market lane returns to the street checkpoint, the storeroom meeting (drawings panel, Sketch
joins), following Sketch past the temple patrol (it spawns while Sketch waits at z −137), the hidden
door and the end card (Chapter 6 unlocked). The door does not open before Sketch arrives. Stages
5b/5c start correctly. Emulator: 60 fps at ten spots across all zones (47–148 draw calls, 60–115k
triangles). Typecheck clean, 53 tests pass. Also fixed on the way: sprites flip by mirroring UVs
(Three ignores a negative sprite scale) in `Guard`, Chapter 3 grazers and the Chapter 4 capture.

## Engine (item 1)
- **Solid houses.** `Town.houses(list, {solid})`: when `solid`, each house gets a cylinder collider
  for its stem and a convex-hull collider for its roof, and the roof dome is flatter (height 0.45 ×
  radius, so all but the outer rim is walkable, `MOVE.slopeCos`). Colliders are `scenery` (the
  camera avoids them). Also return the list of roof tops `{x, z, top, radius}` so a chapter can
  put planks between them. Chapter 4 keeps the current non-solid look (default `solid:false`).
- **Noises.** `Kit.noise(at, radius = 12)`: every guard within `radius` stops its patrol, walks to
  `at`, looks around (sweeping, about 4 s) and walks back to where it left its route, then carries
  on. While investigating it still sees (it is the distraction's risk). Shows "?" while walking
  there. `Kit.step` makes a noise when a loose prop (`this.loose`, e.g. a thrown crate) lands: its
  speed drops by more than 4 m/s in one tick (also play `sfx` `'pebble'`/`'land'` at it if there is a
  positional sfx helper). Unit-test the pure parts (e.g. "which guards hear it", "impact detected").
- **Companion.** `new Companion(kit, root, sheet, route)`: a camera-facing sprite (frames: stand,
  walk, walk, wave) that walks a route of waypoints `{x, z, wait?: 'leader' | number, wave?: boolean}`:
  at a `'leader'` waypoint it waits until the leader is within 4 m, then goes on; at a number it
  waits that many seconds; `wave` plays the wave frame while waiting (beckoning). `update(dt,
  leader)` in `Kit.update`, `draw(t, right)` in `draw`. Speed about the friends' walking pace (2.6
  m/s), slower when the leader lags. `start()`, `done` (true at the last waypoint). Guards never
  see the companion.

## World layout (world coordinates, walk toward −z)
| Zone id | z range | Floor | What |
| --- | --- | --- | --- |
| `drain` (stage `5a`) | 4 … −34 | −4, a ramp up to 0 at z −30 … −34 | The drain under the town: a brick tunnel with a shallow channel, ceiling grates with lantern light and footsteps passing over |
| `streets` (stage `5b`) | −34 … −90 | 0 | North alleys between houses, the tablet, the market street along x at z −58 … −66, the crossing (west) and the rooftop bridge (east) |
| `stores` (stage `5c`) | < −90 | 0 | Warehouses, the abandoned storeroom, the forgotten route along the east wall, the hidden door at the temple's foot |

`chapter5Height(x, z)` (export it): drain floor −4 for z > −26, smooth ramp to 0 at z −34; the
town 0 with bumps ≤ 0.08 (flat ground for cones and props). Tubes: the drain
`[0,4,-4,2.2,3] [0,-12,-4,2.2,3] [0,-26,-4,2.4,3.2] [0,-31,-2,3,4] [0,-35,0,6,7] [0,-40,0,40,30]`
continuing as the district cavern `[0,-100,0,42,30] [0,-150,0,40,28] [0,-178,0,20,16] [0,-186,0,8,8]`
(one tube, cap; `maxRough` ≈ 1.5). Town patch x −40 … 40 at 1 m in the streets/stores zones; the
drain patch x ±5 at 0.5 m. Bounds keep friends inside x −36 … 36 and z > −172.
Mood: drain dark and wet (fog `0x0c1214`, ~0.05), town warm (`0x2a2232`, ~0.012, fill ~2.4).
Music: drain and streets none (tension; ambient `cave` in the drain, `town` above), Sketch's scene
`wonder`, the route `town`. Rocks: 8. `killY` −30. Stages: `5a` in the drain at z ≈ 2; `5b` at
the top of the ramp (0, −36); `5c` in the storage district by the storeroom door (12, −92).

## 5a · The drain
- Enter: objective "Follow the drain", Kai "It smells like… everything." (that line was used at the
  drain grate in Chapter 4: use Jonah "I've been in worse. No I haven't."), Tess "Shh. Listen."
- A shallow channel along the middle (`pool`, gentle current toward +z, knee-deep: friends wade on
  a walkway beside it or swim), side walkways 1 m wide.
- Three ceiling grates (z −8, −16, −24): a square of warm light falling through (additive quad or
  light beam), and when the leader is under one: `sfx('step')` ×3 and a crowd shadow (dark blob
  decal) sliding across it; Mira "Someone's right above us." once.
- Pretty rocks `5a-channel` (in the water), `5a-alcove` (a side alcove).
- The ramp up at z −30 … −34 and the drain mouth opening into a dark back alley (an iron grate
  frame lying open beside it). Entry volume at z −36: checkpoint, objective "Cross the town
  unseen", Tess "We're IN the town." Jonah "Inside the town is the opposite of hidden."

## 5b · The streets
- North alleys (z −36 … −56): two rows of solid mushroom houses (size 1–1.4) with 3–4 m alleys,
  crates, barrels, hanging cloth between roofs, lanterns (`glow` for those near the path).
  One guard walks a short loop across an alley mouth (like Chapter 4: cross when it walks away).
- **The Burning World**: a small shrine in a courtyard (≈ (−10, −46)) with a carved tablet
  (`lore_tablet` decal or a `block` with `glyphs` decals: sun, flames, lizards going down);
  `examine`: Tess "The sun… and everything under it burning." Mira "That's how they see the
  surface. The Burning World." Kai "To be fair, I did get sunburnt on Friday." Objective unchanged.
- **The market street** (along x, z −58 … −66): stalls (`Town.market`-like but in a line), a
  crowd walking along it (`Town.people`), two guards: guard A walks the street (x −30 ↔ 30) and
  guard B stands at the west crossing (−26, −62) facing north (+z), sweeping. A deterrent over the
  busy middle (x −18 … 30, both street edges): Jonah "Too many of them. Find another way."
- **The crossing (west)**: loose crates (`prop('crate')`) piled at (−18, −52): throw one so it
  lands east of guard B: the guard goes to look and turns its back; sneak across at x −32.
  Hint on arrival at the street: "Throw something (grab F, click) to make the guard look away. Or
  find a way over."
- **The rooftop route (east)**: a stack of crates (`boxes`, 1 m steps) to the roof of a house at
  (24, −54), a wobbly plank `bridge` from its roof over the street to the roof of a house at
  (24, −70); jump down onto crates on the far side. Kai "I'm not looking down. I'm not looking
  down." Tess (when the bridge wobbles) "Stop BOUNCING, Kai!"
- Pretty rocks `5b-shrine`, `5b-roof` (on the north roof), `5b-stall` (under a stall, near guard A's
  turn).
- South of the street (z −68): volume `5b-across`: checkpoint, objective "Find somewhere to hide",
  Mira "Somewhere quiet. Now."

## 5c · The storage district and Sketch
- Warehouses (big hollow buildings from `boxes`: walls 0.4 m thick, a flat roof, doorways) along
  z −80 … −120; crates, barrels, a cart. Two guards: one standing by the main warehouse door,
  one walking between the warehouses (only on the way to the storeroom).
- **The abandoned storeroom** at (14, −98), about 10 × 8 m, doorway on its north wall, dusty,
  dim, a broken shelf, sacks, a lantern. Entering (volume inside): checkpoint, guards stop
  mattering (they are outside), objective "Rest a moment", Jonah "Okay. Okay. Nobody saw us."
- **Sketch** (cutscene, after a short wait inside): a creak, Sketch steps in through the doorway
  carrying a basket of glowing fruit, freezes; the friends freeze (`lock`, faces `surprised`).
  Kai "…Hi?" Sketch drops the basket (fruit rolls: a few small glowing loose balls) and hides
  behind a crate; peeks out (wave frame). Tess "It's a kid. It's just a kid." Mira kneels
  (`emote` sit/wave). Sketch comes closer, offers a fruit: Kai "Is it… for us?" Jonah "Don't eat
  the glowing fruit." Kai eats the glowing fruit. "It tastes like Tuesday." Music `wonder`.
- Sketch draws on the floor: `panel('sketch_drawings', 6000)`: four stick figures, the temple, an
  arrow up to the sun. Tess "That's us. And the temple. And… up." Mira "It knows a way. Into the
  temple." Sketch waves (beckons). Objective "Follow Sketch". Then the companion route starts.
- **The forgotten route**: Sketch leads out a back door (south wall), along the east cavern wall
  (x 30 … 34) behind the warehouses through an old dry aqueduct channel (a trench with low walls:
  cover), stopping at `'leader'` waypoints; once it waits for a guard to pass (a guard crosses the
  aqueduct's far end on a loop; Sketch's waypoint waits 6 s with the wave frame: "Sketch says
  wait."). It ends at the temple's foot (the temple from `Town.temple` at (0, −165), guards on
  its front steps as crowd sprites) by a small old door overgrown with roots on its east side
  (≈ (14, −160)).
- The end (volume at the door when Sketch is done): Sketch pulls the roots aside (named group
  `roots` removed), waves; Tess "A door nobody remembers." Kai "Sketch, you're the best." Mira
  "Into the temple, then." caption "Sketch had always wanted to see the sun." `gotoArea()`.
- Pretty rocks `5c-storeroom`, `5c-aqueduct`, `5c-roots`. (Eight in all: 2 in the drain, 3 in the
  streets, 3 in the stores.)
- The town backdrop (`Town`) fills the rest of the cavern outside the play space as scenery
  (non-solid houses, lanterns, people, the temple, the light shaft), like Chapter 4.

## Done when
Chapter 4 end → "Play Chapter 5" → plays start to end by either crossing; a thrown crate makes a
guard investigate; being caught returns to the last checkpoint; Sketch leads the way and waits for
the leader; stages 5b/5c start correctly; typecheck, tests and build pass; ≥ 50 fps per zone on
the emulator (≤ 150 draw calls where possible); docs updated; committed and pushed.
