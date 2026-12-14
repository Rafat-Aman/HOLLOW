# Codex task P2: Chapters 2 and 3

Repository: `/home/rafat/Storage/PERSONALPROJECTS/Hollow`. Read first: `HOLLOW_Storyline.md` (Chapters 2 and 3), `docs/PLAN.md` sections 3–4, `docs/LEVELS.md` (the chapter format you wrote in P1; keep it up to date), `docs/ASSETS.md`, and `src/chapters/ch1.ts` as the reference chapter.

## Environment and limits
Same as P1: dependencies installed, no network, no Gradle, no git commits. Do not modify `public/assets/**`, `art/**`, `tools/**`, `server/**`, `docs/PLAN.md`, `docs/ASSETS.md`, `docs/TASK.md`, `docs/tasks/**`, `HOLLOW_Storyline.md`, `CLAUDE.md`, `scripts/**`. Another Codex task is generating art in `public/assets/images/` right now.

Available art for these chapters (all present): backgrounds `ch2_cavern`, `ch2_crystals`, `ch3_forest`, `ch3_lake`; tiles `rock_crystal`, `forest_floor`, `wood`, `rock_cave`; props `footprints`, `torch_out`, `tools`, `crystal_cluster`, `bridge_plank`, `stalactite`, `mushroom_giant_a`, `mushroom_giant_b`, `glow_plant`, `monument`, `raft`; characters `grazer` (3 frames), `glowmoth` (2 frames). Music `descent`, `wonder`; ambient `cave`, `water`, `forest`; SFX `voices`, `drip`, `crumble`, `splash`, `rumble`, `wind`.

## 0. Fixes from the P1 review
(Filled in by the reviewer below, if any. Do these first.)

## 1. New engine features (generic, data-driven, documented in LEVELS.md)
- **Boost spot** (`boost` kind): a two-person leg-up. The player interacts at the spot; a companion (bot or human) moves to it and crouches; the player is launched to a ledge about 4.5 tiles up (beyond a normal jump). Bots follow the player up by being boosted in turn, the last one is pulled up (short scripted climb). Solo must work with bots.
- **Crumbling platform** (`crumble` kind): wooden planks or a rock ledge that shakes and drops a moment after someone stands on it, then reappears after a few seconds (or stays gone if `permanent`). Use for the breaking bridge.
- **Falling hazard** (`faller` kind): a stalactite that wobbles (dust, `crumble` sound) when a friend passes beneath, then falls; a hit on a human respawns the party at the checkpoint. A shadow on the floor warns before it falls.
- **Creatures** (`creature` kind, `species: 'grazer' | 'glowmoth'`): grazers wander slowly on the ground and trot away from friends who come close; glow moths flutter around a point in a small loop and carry a small light. Purely ambient, never harmful.
- **Raft** (`raft` kind): a floating platform that travels along a path of points over water between two docks. Friends standing on it ride it. It only moves while at least one friend is aboard and the player holds right (or after a co-op "Push off" interaction, then automatically); its speed scales with the number of friends aboard (1 friend slow, 4 friends full speed), with gentle bobbing and splash sounds. Bots board automatically when the player boards. Arriving at the far dock sets a flag.
- **Visual effects**, as script calls or entities: `waterfall` (animated falling water column with mist particles), `smoke` (distant rising smoke particles drawn behind terrain), `compass(spin: boolean)` HUD element that wobbles erratically when spinning.
- Extend tests: new entity parsing/validation, raft speed scaling, crumble timing.

## 2. Chapter 2 "The descent" (tension 5–6, uncertainty)
Three areas, about 6–8 minutes solo, a checkpoint per area plus mid-area ones where a fall would cost more than 30 s.
- **2a The passage down**: continues straight from the Ch1 drop. Descending ledges and ladders. Phones lose signal (bubble), the compass HUD starts spinning (bubble about it). First clue: strange three-toed **footprints** (examine). Crystal clusters start lighting the way.
- **2b The great cavern**: the waterfall cavern (`ch2_cavern`). A wooden **bridge** over an underground river (deep water below); its middle planks crumble as the party crosses (a scare, not a trap: a rope ladder `H` lets you climb back if you fall in a safe spot, or the deep water respawns at a checkpoint just before the bridge). Second clue: **extinguished torches** on the wall (examine: "Someone lit these."). A **boost ledge** the party must use to continue. Photo spot at the waterfall.
- **2c Crystal galleries** (`ch2_crystals`): old timber tunnel supports, **falling stalactites**, third clue **tools that were used recently** (examine), strange **carvings**. Scripted **distant voices**: `voices` SFX, the friends call out ("HELLO?", "We're stuck down here!"), the voices stop; silence, a caption ("Someone, or something, has been here."). The chapter ends entering a narrow crack.
- Collectibles: 3–4 rocks, 1–2 photo spots, at least 4 examine clues. Bubbles stay short and in character; some light humour remains between tense moments.

## 3. Chapter 3 "The world beneath" (tension 3 → 6, wonder)
Three areas, about 6–8 minutes solo.
- **3a The squeeze**: a long crouch-crawl through the narrow tunnel (use `v` cells), dark and close. It opens into the forest: lock, slow `panCamera` reveal across the mushroom forest, `wonder` music swells, awed bubbles ("...are those stars?" "Minerals. I think.").
- **3b Mushroom forest** (`ch3_forest`): platforming on giant mushroom caps (`-` one-way ledges with `mushroom_giant_*` props), reactive **glow plants** that brighten as you pass, **glow moths**, a few **grazers** that trot away. **Monuments** of humanoid reptiles to examine (two or three, each with a short caption that hints at a culture). Photo spot ("A sky underground"). Lore collectible.
- **3c The lake** (`ch3_lake`): build/board the **raft** (a co-op "Push off" interaction), cross the lake (about 40–60 s of calm travel, glow moths over the water, bubbles). Mid-crossing: **smoke** rises beyond the far trees; bubbles ("Smoke. Smoke means fire. Fire means people!"), objective "Head toward the smoke", music tension rises slightly. Landing on the far shore finishes the chapter (Ch4 not yet implemented: "To be continued").

## 4. Chaining and checks
- Ch1 → Ch2 → Ch3 in order, each unlocking the next in the save; chapter select shows them.
- Add map/link/sequence tests for both chapters like Ch1's.
- Update `docs/LEVELS.md` with every new entity kind and script call.
- Run `npm run typecheck`, `npm test`, `npm run build`; all must pass.

## Report
Files changed, the new entity kinds and calls, the flow of each area, and anything stubbed or known to be rough.
