# R4 · Chapter 2 "The descent" (one continuous world)

Read first: `CLAUDE.md`, `docs/ENGINE.md`, `docs/LEVELS.md`, `src/chapters/ch1.ts` (the
reference chapter: one world, zones, stages, `tube`, `crag`, scripts). Story source:
`HOLLOW_Storyline.md` § Chapter 2. Tension 5–6: quiet traversal after the collapse, hazards
and growing evidence that *someone* lives down here.

## Progress (update this list as you go; the unattended runner reads it)
- [ ] 1. Engine additions (Kit `floorDecal`, `effect`; Script `waitFor`, `clearFlag`; shout sets flag `shout`; end card "Play Chapter 2")
- [ ] 2. `src/chapters/ch2.ts`: height function, tube, zones, stages, mood
- [ ] 3. 2a Broken ledges content and scripts
- [ ] 4. 2b Waterfall cavern content and scripts (river, snapping bridge, waterfall, torches)
- [ ] 5. 2c Crystal galleries content and scripts (tools, falling rocks, voices → silence, squeeze = chapter end)
- [ ] 6. Register chapter 2 (`chapters`, `areas` 2a/2b/2c), tests (`tests/world.test.ts`: seams, slopes)
- [ ] 7. Verify headless (full playthrough) and on the emulator (fps per zone), docs, commit with `scripts/commit_push.sh`, mark R4 done in `docs/PLAN.md`

## World layout (world coordinates, walk toward −z, everything is cave)
| Zone id | z range | Floor | What |
| --- | --- | --- | --- |
| `ledges` (stage `2a`) | 3 … −43 | 12 → 0 in six 2.4 m terraces | Landing from the Chapter 1 shaft; broken ledges going down; pool at the bottom |
| `falls` (stage `2b`) | −43 … −91 | 0, river channel at z = −62 | Waterfall cavern: river with current, rope bridge that snaps, torches |
| `gallery` (stage `2c`) | < −91 | 0 → −3 | Crystal galleries: tools, falling rocks, voices, the squeeze (chapter end) |

Height function `chapter2Height(x, z)` (export it; test seams at z = −43 and −91 like Chapter 1):
- ledges: `terrace(12 + (z + 5 + 1.5·noise2(x·0.15, z·0.05))·0.3, 2.4, 0.8)` so terraces are
  flat for ~6 m then drop 2.4 m (below `MOVE.fall`, no ragdoll), with jagged edges; sides rise
  `S(|x|, 6, 10)·3`; a pool hollow (−2.2, radius ~3.5) at (4, −40); value 0 at z = −43.
- falls: 0 with bumps; river channel along x at z = −62: bottom −3 for |z + 62| < 3.2, a steep
  near bank (z > −62) and a gentle far-bank ramp from z = −66 (−1.2) to −70 (0) so swimmers walk out.
- gallery: `−3·S(−z, 92, 135)` plus small fbm bumps.

Tube path `[x, z, floor, halfWidth, height]` (one `tube` call, `cap: true`, drips where high):
`[0,3,12,5,7] [0,-2,12,8,10] [1,-12,9.6,10,14] [-1,-24,6,10,16] [0,-34,2.5,10,16] [0,-40,0,8,12]`
`[0,-44,0,9,10] [0,-48,0,16,14] [0,-62,0,17,15] [0,-78,0,16,13] [0,-88,0,8,8]`
`[0,-93,-0.3,4.5,6] [2,-100,-0.8,5,7] [-2,-110,-1.5,6,8] [1,-120,-2.2,5,7] [0,-130,-2.8,6,8] [0,-137,-3,3,4] [0,-141,-3,1.6,2]`

Terrain patches: ledges `x 0, z −20, 24 × 46`, falls `x 0, z −67, 36 × 48`, gallery `x 0, z −116, 24 × 50`
(0.5 m cells; `rock_cave`/`sand_wet`, gallery base `rock_crystal`).
Mood (override `draw` like `Trailhead`, or set fog per zone): ledges dark teal, falls misty blue
(lighter, denser fog near the waterfall), gallery cyan from crystals; music `descent` (2a),
`wonder` (2b), none in 2c (silence matters there). Ambient `cave`, `water` (2b), `cave`.
Stages: spawns `2a [[0,0],[-1.2,1],[1.2,1],[0,2]]`, `2b` at z −44, `2c` at z −92; later stages
deactivate earlier deterrents/volumes like `Chapter1.begin`. `killY` −20. Collectibles: 8 total.

## 2a · Broken ledges
- Enter script (stage 2a only): all four `ragdoll` (they just fell down the shaft), wait, then
  "Ow." / "Everyone in one piece?" / "I landed on Kai." objective "Find a way down".
- Volume lines: Jonah "No signal. Obviously." (phone), Tess "My compass is spinning." on terrace 2.
- A side shelf needs a boost: `ledge(-7, 13, -10.5, 4, 3)` on terrace 9.6 with `boost(-7, -8.5)`;
  pretty rock `2a-shelf` on it. Others: `2a-pool` (in the bottom pool), `2a-crack` behind a crag.
- Footprints: `floorDecal('footprints', …)` on mud near the pool (z ≈ −40) with an `examine`
  spot "Strange tracks": Tess "Those are not animal tracks." Kai "Bare feet? Down here?"
  Objective "Follow the tracks".
- Entry volume to `falls` at z ≈ −45: checkpoint, stage 2b.

## 2b · Waterfall cavern
- River: `pool(0, -62, 34, 8, -0.4, current (2.2,0,0))`; deterrent at the east end pushing toward
  the far bank (−z) so nobody is swept into the wall. Waterfall at x ≈ −15 from the ceiling into
  the river: a tall plane with a scrolling streak texture, a foam disc, white mist glows; sfx
  `splash` loop is fine via ambient `water`.
- Rope bridge: `bridge(0, -57.5, -66.5, 0.2)` (wood planks, jointed). When the leader reaches the
  middle (volume over the bridge), it snaps: register an `effect('bridge-snap', …)` that removes
  the middle joints so planks fall; script: `sfx('crumble')`, `shake`, Jonah "Who builds a bridge
  out of STRING?", everyone ends up swimming; the current carries them; they climb out on the
  far bank. Kai, dripping: "I said I'd get the wet socks. I didn't mean ALL of me."
- Photo spot `2b-photo` "The waterfall" on the near bank.
- Torches: three extinguished torches (stick + charred head + faint orange ember glow) on the
  far bank; `examine` "Still warm" → Mira "These are still warm." Objective "Follow the torches".
- Pretty rocks: `2b-spray` (near the waterfall), `2b-shallows` (downstream), `2b-torch`.
- Entry volume to `gallery` at z ≈ −91: checkpoint, stage 2c.

## 2c · Crystal galleries
- Crystal clusters with `glow` along the walls (the four nearest get real lights), `rock_crystal` floor.
- Tools: a pickaxe (wood handle, bronze head), a chisel and a half-cut crystal block; `examine`
  "Tools" → "Someone was cutting crystals. Today." Pretty rock `2c-tools` near it, `2c-nook` in a side pocket.
- Falling rocks: volume at z ≈ −114: rumble, `shake`, `debris` just ahead (4 × 3 m, ~6 stones),
  Mira "Run!"; harmless but they knock friends over.
- Voices: volume at z ≈ −124: `clearFlag('shout')`, `sfx('voices')` a few times, Tess "Do you hear that?",
  hint "Shout back! (H, or the emote wheel)", `waitFor('shout', 20000)` then voices stop,
  `playMusic('')`, captions "…", Jonah "They stopped." Kai "Like they heard us." objective
  "Keep going. Quietly." `setFlag('silence')`.
- The squeeze: the tube narrows to a crawl at z ≈ −137; volume `when: silence` → `gotoArea()`
  (chapter end; Chapter 3 begins with the squeeze).

## Engine additions (small, generic)
- `Kit.floorDecal(key, x, z, w, h, yaw)` lying on the ground; `Kit.effect(id, fn)` run by
  `remove(id)`/`hide(id)` (for breaking things such as the bridge); `bridge()` returns its joints
  and planks so an effect can break them.
- `Commands.waitFor: [flag, ms]` (resolves when the flag is set or after ms) and
  `clearFlag: [key]`; `Game` sets flag `shout` whenever the leader shouts.
- End card: a "Play Chapter N+1" button when that chapter is registered.

## Done when
Chapter 1 end → Chapter 2 plays start to end without fades, ending at the squeeze with the end
card; stages 2b/2c start correctly from the Chapters menu/Continue; typecheck, tests and build
pass; ≥ 50 fps per zone on the emulator; docs updated; committed and pushed.
