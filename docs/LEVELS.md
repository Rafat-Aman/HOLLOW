# Building chapters and areas

Read [ENGINE.md](ENGINE.md) first. `src/chapters/ch1.ts` is the reference: a configured
Trailhead (1a), a cave built from a height function (1b) and a set-piece chamber (1c).

## 1. Register the chapter
In `src/chapters/index.ts`, add a `ChapterInfo` (`number`, `title`, `first` area id,
`rocks` total, `card` image key from `bg/`) and each area factory under `areas`.
Area ids are `<chapter><letter>`: `2a`, `2b`… Saves remember the current area, and the
Chapters menu enables a chapter once it is unlocked and registered.

## 2. Build the area
1. `super()`, then set `id`, `chapter`, `title`, `music`, `ambient`.
2. Mood: `cave(fog, density, fill)` underground, or your own sky and sun outdoors.
3. Ground: `terrain(heightFn, {width, depth, base, blend, paint})`. Write the height function
   so walls rise at the edges, lanes stay open for entrances and exits, and set pieces are
   flat where precision matters (crawlspaces, plates).
4. `spawn` (leader first), `spawnYaw` (π faces −z), `bounds([...])`, `killY`.
5. Features: pools and currents, ledges and boost rings, props, bridges, deterrents.
6. Dress: boulders, stalactites, crystals with `glow()` (max 4 lights), plants, decals.
7. Story: `spot`s, `volume`s, named groups, `enter`. Then `finish()`.

## 3. Write the story
- Volumes carry short lines (`bubble(friend, text)`) and objective changes. Keep chatter
  in volumes so it plays while the player keeps moving.
- Gate exits with `when: flags => flags.has('…')` and set flags from scripts
  (`setFlag`, or `photo:<id>` automatically from photo spots).
- Cutscenes go in `examine` spots or the `enter` script: `lock(true)`, `gather`, captions,
  camera `pan`/`shot`/`follow`, `shake`, `debris`, `ragdoll`, `panel('<story image>', ms)`,
  then `lock(false)` and a clear objective and hint.
- End a chapter with `gotoArea()` from the last area's exit volume.
- Friends: 0 Mira, 1 Jonah, 2 Tess, 3 Kai. Keep lines short; the bubble shows for about
  1.2 s plus 55 ms per character.

## 4. Pretty rocks and photos
Each chapter hides `rocks` collectibles (ids unique within the chapter, e.g. `2b-ledge`).
Put at least one where a friend throw or boost is needed and one behind a small detour.
Give each area at most one photo spot with a caption-worthy view.

## 5. Check it
`?debug=1` shows fps, draw calls and triangles (≤ 150 calls, ≤ 150k triangles) and
exposes `window.hollow`: `hollow.gotoArea('2b')`, `hollow.party[0].place({x,y,z})`.
Play the area start to end in Chrome and on the emulator (`-gpu host`).
