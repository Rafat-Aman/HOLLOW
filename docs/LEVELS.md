# Building chapters

Read [ENGINE.md](ENGINE.md) first. `src/chapters/ch1.ts` is the reference: one continuous
world from a sunny trailhead, down a tunnel, through a stream grotto and a narrow lane to
the smooth-wall chamber. Nothing fades between those parts: friends walk, and can walk back.

## 1. Register the chapter
In `src/chapters/index.ts`, add a `ChapterInfo` (`number`, `title`, `first` stage id,
`rocks` total, `card` image key from `bg/`) and one `areas` entry per stage, each building
the same world started at that stage: `'2a': () => new Chapter2('2a')`. Stage ids are
`<chapter><letter>`. Saves keep the furthest stage reached; Continue starts there.

## 2. Lay out the world
Sketch the walk as a line, usually descending toward −z, and split it into zones (a zone is
roughly a room or a passage). Write one height function for the whole chapter, piecewise by
zone, and make neighbouring pieces agree where they meet (a unit test like
`tests/world.test.ts` catches steps). Then:
1. `super()`, set `id`, `chapter`, `title`, `killY`, `stages`, `zones`, and override `zoneAt(p)`.
2. Mood: override `mood(p)` (outdoor → cave → deep) if you extend `Trailhead`, or drive fog
   and lights from the player's position in `draw`.
3. Ground: one `terrain(fn, {x, z, width, depth, cols, rows, base, blend, paint})` patch per
   zone, called after `zone(id)`. Use finer cells only where precision matters (pits, crawls).
4. Rock: `tube(path)` for every cave passage and room (one call for the whole chain; it splits
   per zone), `crag` for cliffs and lumps, `pillar` for columns, `wall` where gameplay needs
   exact boxes (crawl gaps), `ledge` for climbable shelves. Avoid plain boxes for natural rock.
   Hops a player makes without help stay at or under 0.8 m: a tap of jump is cut short, and only
   a held jump reaches the full 1.34 m. Higher steps want a ledge, a boost or a vent.
5. For each zone: `zone(id)`, then `at(origin)` and build its features in local coordinates:
   pools and currents, ledges and boost rings, props, bridges, deterrents, boulders, crystals
   with `glow()`, plants, decals. Reset with `at(0, 0, 0)` before `tube`.
6. Stages: per stage, a `spawn` (leader first, before that zone's entry volume) and what is
   already done (deactivate deterrents, volumes and photo spots behind it).
7. Story: `spot`s, `volume`s, named groups, `enter` (first stage only). Then `finish()`.

## 3. Write the story
- Each zone has an entry volume: `checkpoint` (a point captured at build time with `world()`),
  the zone's objective, and a line or two.
- Volumes carry short lines (`bubble(friend, text)`) and objective changes. Keep chatter in
  volumes so it plays while the player keeps moving.
- Gate the way on with deterrents ("Group photo first!") and `when: flags => …` on volumes;
  set flags from scripts (`setFlag`, or `photo:<id>` automatically from photo spots).
- Seal the way back only when the story does it (the Chapter 1 collapse spawns named rubble).
- Cutscenes go in `examine` spots: `lock(true)`, `gather`, captions, camera `pan`/`shot`/
  `follow`, `shake`, `debris`, `ragdoll`, `panel('<story image>', ms)`, then `lock(false)`
  and a clear objective and hint. Script coordinates are world coordinates.
- Rides and machines: a kinematic body moved in `update(time)`, started by an `effect` that a
  script triggers with `remove(id)`; the area adds a `signals` entry when it is done and the
  script `waitFor`s it (see the Chapter 3 raft).
- Stealth: `guard()` patrols across a lane (not along the friends' path) with cover on both sides
  (`wall(..., visible=false)` colliders under bushes, `boxes` of crates), so the player waits for
  it to walk away, crouches and crosses. Put a checkpoint volume before every guard, out of sight.
- Distractions (Chapter 5 on): a loose prop that lands hard makes a `noise()`; every guard within
  12 m walks over, searches for 4 s and walks back, still watching. Leave a crate within throwing
  range of the lane and a hidden place to cross from, and offer a second way for players who don't
  throw (Chapter 5's rooftops: `Town.houses(list, {solid:true})` plus a `bridge` between roofs).
- Guides outside the party: a `Companion` walks a route of waypoints that wait for seconds or for
  the leader (`'leader'`, within 4 m). Drive it from the area's `update`/`draw`, gate the last
  volume on it (`when: () => guide.done`), and spawn trouble ahead of it from `update` (Chapter 5's
  patrol near the temple).
- Puzzles (Chapter 6 on) must be solvable by one player whose friends only follow: weights on a
  `plate` (latch the plate once a prop has rested on it, or following friends knock it off),
  carried `core`s dropped into a `socket` (it takes a core from a friend's hands within 1 m),
  repeatable `lever`s and cranks driving pure, unit-tested logic (`src/world/Rings.ts`), and
  "all together" moments as scripted `gather`s. Count on the bots for throws (`boost`), never
  for staying behind.
- Climbs: keep at least 1 m of level run-up before each gap and mark the lip. When a route
  passes over itself (a spiral), catch falls relative to the last checkpoint (respawn once the
  leader is 4 m below it) instead of with one volume at the bottom.
- End a chapter with `gotoArea()` from the last volume (or an `examine` spot).
- Friends: 0 Mira, 1 Jonah, 2 Tess, 3 Kai. Keep lines short; the bubble shows for about
  1.2 s plus 55 ms per character.

## 4. Pretty rocks and photos
Each chapter hides `rocks` collectibles (ids unique within the chapter, e.g. `2b-ledge`).
Spots, volumes and deterrents share one id space: `deactivate(id)` switches off all of them,
so a rock named like a look spot or a checkpoint vanishes when the other is used. Give look
spots their own id (`2b-torch-look`); a test in `tests/engine.test.ts` checks every chapter.
Put at least one where a friend throw or boost is needed and one behind a small detour.
Give each zone at most one photo spot with a caption-worthy view.

## 5. Check it
`?debug=1` shows fps, draw calls and triangles (≤ 150 calls, ≤ 150k triangles in every zone)
and exposes `window.hollow`: `hollow.party[0].place({x,y,z})`, `hollow.walk(0,{x,y,z})`,
`hollow.zone`, `hollow.flags`. Walk the chapter start to end and back out again in Chrome and
on the emulator (`-gpu host`).
