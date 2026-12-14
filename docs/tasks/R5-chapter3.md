# R5 · Chapter 3 "The world beneath" (one continuous world)

Read first: `CLAUDE.md`, `docs/ENGINE.md`, `docs/LEVELS.md`, `src/chapters/ch2.ts` (the newest
chapter: same structure). Story: `HOLLOW_Storyline.md` § Chapter 3. Tension 3 → 6: after the
squeeze, wonder replaces fear (a glowing mushroom forest under a ceiling like a night sky),
then a new mystery (lizard monuments) and false hope (smoke beyond the lake: "They are wrong.").

## Progress (update as you go; the unattended runner reads it)
- [x] 1. Engine: moving platforms (`Character` inherits a kinematic ground body's velocity), `Kit.update(time)` hook called each tick, `lock` freezes bots too (cutscene/ride), `Kit.mushroom(...)`, glow moths and grazer billboards helpers
- [x] 2. `src/chapters/ch3.ts`: height function, tube, zones, stages, mood, ceiling "stars"
- [x] 3. 3a The squeeze (crouch crawl) and the overlook reveal cutscene
- [x] 4. 3b Mushroom forest: mushroom stairs down, bouncy caps, glow plants, moths, grazers, monuments
- [x] 5. 3c The lake: deterrent, raft ride (scripted, kinematic), far shore, smoke, chapter end
- [x] 6. Register chapter 3 (`chapters`, `areas` 3a/3b/3c, card `ch3_forest`), tests (seams)
- [x] 7. Verify headless (full playthrough) and on the emulator (fps per zone), docs, commit with `scripts/commit_push.sh`, mark R5 done in `docs/PLAN.md`

## Result (2026-12-14)
Implemented by Claude (Codex at its limit). Headless: 3a → 3c plays start to end (standing is
blocked by the slab, crouching passes; reveal; the five mushroom stairs without a ragdoll; monument
and grazer scenes; the deterrent pushes swimmers back, also along the side walls; the raft ride;
end card). Bounce to the high shelf collects `3b-high`. Stages 3b/3c start correctly. Emulator:
60 fps in every zone (45–139 draw calls, 31–88k triangles). Notes: the overlook is a rock `wall`
block (exact top), not terrain; the raft is kinematic velocity-based and raises signal `landed`.

## World layout (world coordinates, walk toward −z)
| Zone id | z range | Floor | What |
| --- | --- | --- | --- |
| `squeeze` (stage `3a`) | 3 … −12 | 0 | Crawl tunnel (crouch under an exact slab ceiling ~1.05 m for 6 m), opens onto the overlook |
| `forest` (stage `3b`) | −12 … −88 | overlook plateau 0 (|x| < 9, z > −22), forest floor −12 with soft hills | Giant mushroom forest in a huge cavern (ceiling ~18 m above the floor) |
| `lake` (stage `3c`) | < −88 | lake bowl −3.5 for |x| < 24, z −94 … −126; water −12.4 | Raft crossing, far shore, smoke, tunnel on (chapter end) |

One height function `chapter3Height(x, z)` (export it, test there are no steps at z = −12):
- z > −12: `0 + small bumps`.
- else: `floor = −12 + 1.2·fbm(x·0.06, z·0.06, 4)`; overlook `plateau = (1 − S(|x|, 8, 9.5))·(1 − S(−z, 21, 23))`
  lifts it to 0; the lake bowl `−3.5·(1 − S(distanceOutsideRect, 0, 5))` for the rectangle above.
Tube path `[x, z, floor, halfWidth, height]`:
`[0,4,0,1.8,2.4] [0,-2,0,1.6,2.4] [0,-8,0,1.8,2.6] [0,-12,-1,6,6] [0,-16,-12,30,30] [0,-50,-12,32,30]`
`[0,-90,-12,32,26] [0,-120,-12,30,24] [0,-136,-12,14,14] [0,-146,-11,6,7] [0,-152,-10.5,4,5]` (cap, few drips).
Patches: squeeze `x 0, z −5, 12 × 14` (0.5 m), forest `x 0, z −50, 64 × 76` (1 m), lake `x 0, z −120, 64 × 64` (1 m).
Mood: squeeze dark; forest bright cool teal/violet fill (~2.3), light fog (~0.016); lake bluer.
Music `wonder` from the reveal on; ambient `cave` (squeeze), `forest`, `water` (lake). Rocks: 8. `killY` −40.
Stages: `3a` spawn in the tunnel at z ≈ 1; `3b` on the forest floor at z ≈ −34; `3c` at z ≈ −86.

## 3a · The squeeze and the reveal
- Enter (3a): objective "Squeeze through", hint "Crouch (C, or the crouch button) to crawl."
  Mira "I can't feel my elbows." Jonah "I can feel Kai's boots."
- A rough `wall` slab ceiling at 1.05 m over z −2 … −8 makes crouching necessary.
- Reveal volume at the overlook (z ≈ −15): `lock`, `shot` from the plateau edge across the cavern
  to the lake, caption "…", bubbles: Tess "Is that a FOREST?", Kai "Mushrooms. Giant. Mushrooms.",
  Jonah "And the ceiling… it looks like stars." `playMusic('wonder')`, `follow`, `lock(false)`,
  objective "Find a way down".

## 3b · Mushroom forest
- `Kit.mushroom(x, z, height, capRadius, {bouncy, glow})`: stem + cap (tiles `mushroom_stem`,
  `mushroom_cap`, emissive), cylinder colliders (cap top walkable), bouncy ones registered in `bouncy`.
- Mushroom stairs from the overlook's east edge: caps with tops at −1.8, −3.8, −5.8, −7.8, −9.8
  stepping east/south (overlapping in plan so walking off one lands on the next). Jumping straight
  off the overlook ragdolls the friend down (fine, harmless, funny).
- ~25 giant mushrooms (instanced where possible), 3–4 glowing bouncy ones; one bounce chain reaches
  a rock shelf with pretty rock `3b-high`. Others: `3b-stairs`, `3b-roots`, `3b-grazer`.
- Glow plants (`glow_flower`, `glow_grass` billboards), ~30 glow moths (additive sprites drifting in
  loops, animated in `draw`), 3–4 grazers: billboards of `chars/grazer` wandering slowly and stepping
  away from the leader within 3 m; one grazes in place with an `examine` "It's eating the glowing
  moss." Kai "Can we keep it?"
- Monuments: 4 small stone blocks with a lizard glyph decal; `examine` one: Mira "Someone carved
  this. A lizard… standing like a person." Kai "Wearing a hat?" objective "Keep exploring".
- Ceiling stars: one `THREE.Points` of a few hundred white/cyan points near the ceiling.
- Entry volume to `lake` at z ≈ −88: checkpoint, stage 3c.

## 3c · The lake
- `pool(0, −110, 48, 32, −12.4)`; deterrent over the deep middle pushing swimmers back (+z):
  Jonah "Too far to swim. We need a boat."
- Raft at the near shore (centre (0, −93), 3.6 m square, deck at water level): a kinematic body
  (`Kit.update` moves it). Boarding volume on the raft: `lock(true)`, `gather` on the raft,
  `remove('raft-go')` (effect: deactivate the deterrent, start the ride), bubbles while it glides
  ~24 s to z −127.5 ("Paddle, everyone!", "This is the best day of my life and also the worst."),
  then `lock(false)`, objective "Head for the smoke".
- Smoke column (rising `smoke` sprites) far beyond the far shore (z ≈ −150). End volume at z ≈ −138:
  Tess "Smoke! That means fire. That means PEOPLE." Mira "We're saved!" caption "They were wrong."
  `gotoArea()` (chapter end).
- Pretty rocks `3c-shore`, `3c-raft` (on an islet seen during the ride? or the far shore), `3c-cove`.

## Done when
Chapter 2 end → "Play Chapter 3" → plays start to end; stages 3b/3c start correctly; typecheck,
tests and build pass; ≥ 50 fps per zone on the emulator; docs updated; committed and pushed.
