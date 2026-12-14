# R2: area framework and Chapter 1 in 3D

Read `docs/ENGINE.md` first. R1 hard-wired `Game` to the Trailhead (`area.boost`,
`area.mushroom`, `area.dark`, a pond current keyed on `x < -16`). R2 makes areas generic,
adds entities, triggers and the full script command set, and builds Chapter 1 as three
bounded areas with the collapse set piece.

## 1. Generic areas (`src/world/Kit.ts` becomes the base for every area)
- `terrain({ fn, width, depth, base, blend, paint })`: heightfield from any height function,
  two tile textures blended by vertex colour. `heightAt(x, z)` for placing things.
- `water(x, z, w, d, level, current?)`: surface plus swim sensor; `level` drives bobbing;
  an optional current pushes swimmers.
- `deterrent(center, half, push, line?)`: soft push volume (dark zones, currents, rubble);
  a friend comments with `line` (rate limited). Can be switched off by id.
- `bouncy(collider)`, `boost(point)` (throw spots, any number), `ledge`, `prop`, `bridge(x, z0, z1, y)`.
- `volume(id, center, half, script, { once, when })`: trigger that runs a script when the
  leader enters (optionally only when `when()` is true).
- `spot(kind, id, at, opts)`: `examine` (prompt label, script on Interact), `collectible`
  (pretty rock, auto-collected by the leader, saved per chapter), `photo` (◉ ring; a photo
  snapped while the leader stands on it records the spot and sets flag `photo:<id>`).
- Named groups: `group(id, { colliders, meshes, hidden })`; `spawn(id)` shows and enables,
  `remove(id)` hides and disables. Used for rubble that seals a tunnel and a floor plug that drops away.
- `spawn` points (4 + yaw), `checkpoint`, `killY` (fall below: fade and respawn at the checkpoint).
- Mood: `sky` (outdoor) or cave darkness (black background, dense fog, dim fill, headlamps
  do the work), ≤ 4 point lights for glow crystals/mushrooms.

## 2. Game
- `Game` loads areas by id from a registry (`src/chapters/index.ts`) and owns the party,
  bots, HUD, camera and scripts across areas. `gotoArea(id)`: fade out, dispose the area
  and party, build the next, place the party, fade in, run the area's `enter` script.
- Story mode (chapter areas, objectives, saves progress) and playground mode (Trailhead free play).
- Script commands implemented: caption, bubble, hint (these wait for their duration),
  wait (game time, pauses with the game), lock (player input off), walkTo / gather
  (autopilot for any friend), shake, panel (story image), fade, spawn/remove/deactivate,
  setObjective, setFlag, playMusic, sfx, photo, collect, checkpoint, respawn, gotoArea,
  shot/pan/follow, emote, face, ragdoll, debris (falling grabbable rocks plus dust).
- Interact prompt and touch Interact button come from the nearest active spot or boost.

## 3. HUD and menus
Objective line (top left), caption (bottom), rock counter, fade layer, story panel,
chapter card (`bg/ch1_entrance.jpg` + "Chapter 1 · Just a weekend trip"), end card.
Title: Play (continue the story), Chapters (1 playable, 2–7 "coming soon", Trailhead
playground), Photo album, Settings, Credits. Save: current chapter and area.

## 4. Chapter 1 areas
- **1a Cave mouth** (the Trailhead with story): tutorial lines, three pretty rocks (one
  only reachable by a boost or a friend throw), group photo spot in front of the cave.
  The cave stays a deterrent ("Group photo first!") until the photo is taken, then the
  dark tunnel is the exit.
- **1b Stream grotto**: cave bowl about 40 × 70 m. A cold stream with a current crosses
  it on stepping stones (falling in sweeps you downstream to a gravel bank); a low
  crawlspace (crouch) to a nook with a rock; a calm pool photo spot "Four lights in the
  water"; glow crystals; a boost ledge with a rock; the stream vanishes under the rock;
  exit tunnel north. Lines from the 2D chapter.
- **1c The smooth wall**: chamber with a smooth carved wall (decals from `props/carved_wall`
  and `decals/glyphs`). Examine "Trace the carvings" → lock, gather, caption, rumble, shake,
  falling rocks, everyone flops, rubble seals the tunnel back, `story/collapse.jpg` panel,
  "Everyone okay?", a floor plug drops away to reveal a shaft down, objective "Find another
  way out". Dropping in ends the chapter: end card, Chapter 2 unlocked, back to the title.

## 5. Checks
Typecheck, tests (add: save area field, trigger `when` gating, collectible counting) and
build pass; play Chapter 1 start to end in headless Chrome and on the emulator.
