# Building a chapter

Chapter data lives in `src/chapters`. Use `ch1.ts` as a working example. The public types are in `src/game/types.ts`, `map.ts` and `systems/Script.ts`. All map geometry and script locations use **tiles**. Entity image sizes, interaction radii and light radii use **logical pixels**. Script durations use **milliseconds** except music fades, which use seconds.

## Coordinates and terrain

One tile is 48 × 48 logical pixels. The origin is the upper left, x increases rightward, y increases downward. A map is an array of equal-length strings, one per row. Use at least 35 columns and 15 rows to fill the widest camera. The parser merges matching cells rightward first, then downward as far as the full width permits. Thin ledges and low roofs merge only horizontally. Static Arcade bodies match the resulting rectangles. Terrain is painted once in chunks.

| Cell | Meaning |
| --- | --- |
| `.` or space | Air. A shaft left open through the bottom is a pit. The party returns to the checkpoint when the player falls out. |
| `#` | Full solid rock, using the area's tile texture. |
| `v` | Solid rock hanging 36 px down from the top of its cell. For a crawl, put a row of `v`, one row of air and then the floor. That leaves 60 px. |
| `-` | 12 px one-way ledge at the top of the cell. Jump through it from below. |
| `H` | Climbable ladder, vine or wall. Put a continuous column **beside** a cliff from its top row to the row immediately above the lower floor. Move vertically on it, then sideways onto the upper floor. |
| `~` | Shallow water. Put rock underneath. Walking in it slows the player. |
| `!` | Deep water. Contact by the player's feet triggers a party respawn. |
| Any other single ASCII character | Named anchor in air. It must occur once per map. Reserve unique letters for each position, e.g. `S`, `P`, `X`. |

A `Location` is a string anchor or a numeric `{ x, y }` in tiles. A character in column 7, row 10 resolves to `{ x: 7.5, y: 11 }`, the bottom centre of the cell. Entity images and friends stand on this point. Solids and regions use the top left. A `Rect` is `{ x, y, w, h }`. A region includes its top and left edges and excludes its bottom and right edges. When testing feet on a floor at y = 11, extend the region to at least y = 12.

The standing body is 36 × 80 px, crouched 36 × 52 px. The image is about 96 px tall. At full speed a held jump rises about 2.6 tiles and travels about 3 tiles on level ground. Use gaps of 1–2 tiles for reliable landings. Leave flat ground for at least four tiles behind spawns and checkpoints. Group photos and gatherings need about three tiles of clearance either side of the centre. Avoid putting an anchor inside solid rock. Anchor cells replace their map content.

Controls are left stick or WASD/arrows, Jump or Space, Interact or E, Crouch toggle or C, Action or Q for a photo, Pause or Esc/Android Back. Up/down engages a ladder. A tap gives a shorter jump. Crouching persists under a roof until there is standing room.

## Minimal chapter

This is a single playable area. Replace the chapter number, text, keys and layout with the chapter you are writing.

```ts
import type { Area, Chapter } from '../game/types'

const shore: Area = {
  id: '2a', title: 'The shore', start: 'S',
  tile: 'rock_crystal', bg: 'ch2_cavern', darkness: [0.48, 0.78],
  music: 'descent', ambient: 'water', objective: 'Cross the shore',
  map: [
    ...Array<string>(10).fill('.'.repeat(40)),
    '.....S........A......................X..',
    ...Array<string>(4).fill('#'.repeat(40)),
  ],
  entities: [
    { kind: 'examine', id: 'tracks', at: 'A', image: 'footprints', once: true },
    { kind: 'exit', id: 'leave', at: 'X', requires: 'seen' },
  ],
  triggers: [
    { enter: { x: 6, y: 0, w: 4, h: 15 }, run: async c => {
      await c.bubble(2, 'Look down.')
    }},
    { interact: 'tracks', run: async c => {
      await c.caption('Three toes. The mud is still wet.')
      await c.setFlag('seen')
    }},
    { flag: 'seen', run: async c => {
      await c.setObjective('Follow the prints')
      await c.checkpoint('A')
    }},
  ],
}
export const ch2: Chapter = { number: 2, title: 'The descent', areas: [shore] }
```

All shown chapter and area fields are required. `areas[0]` is the initial area. Use unique area IDs within the chapter. Give the area a `title` for the chapter card and album. `darkness` is a number from 0 to 0.95 or a pair of values interpolated by player x across the map. `bg`, `tile`, image and panel keys are filenames without directories or extensions from ASSETS.md. Music, SFX and ambient keys are scoped to their respective directories. An empty music or ambient key means silence.

For wide levels, the private `strip(floor, rows)` helper in ch1.ts makes a 24 × 15 section. Omitted rows above the floor are air and those at or below it are stone. `join(...strips)` concatenates rows horizontally. Ordinary arrays work for taller or irregular levels. Check each final row length with `parseMap`.

## Entities

Every entity has `kind`, a stable string `id` and a location `at`. IDs must be unique in an area. Use chapter-wide unique collectible IDs and globally unique photo IDs, including across future chapters. Optional `image` draws a bottom-centred prop, with `size` setting its longest side in pixels (default 96). Interactive types accept a `label` override and `radius` for horizontal reach (default 94). Vertical reach is 84 px or 64 px for an exit. The closest manually usable marker wins. Checkpoints and exits trigger automatically.

| Kind | Additional fields and behavior |
| --- | --- |
| `prop` | Decoration only. Supply an image. |
| `light` | Required `glow` is the soft radius in pixels. Optional `reactive: true` smoothly brightens it near any friend. Use lights for daylight, lanterns, crystals, torches and plants. The brush is centred on `at`. An image is optional. |
| `collectible` | Required `item: 'rock' \| 'lore'` and `text`. Interact plays pickup audio, saves the ID, removes the prop and shows the text. Previously collected items stay collected on replay. Keep essential clues separate from saved pickups. |
| `photo` | Required `title` for the album. Action or Interact gathers everyone, flashes the camera, plays the shutter and saves the shot by ID. Repeat shots share an album entry. |
| `examine` | Optional `text` caption and `once: true` to disable the marker on use. Its interaction script follows the caption. The prop remains. |
| `checkpoint` | Automatic one-time party restart point at `at`. The area starts with an implicit checkpoint at `start`. |
| `exit` | Optional `requires` flag hides and disables it until set. Optional `to` is the next area ID in this chapter. Omitting `to` finishes the chapter, unlocks the next number and shows its card. Put a drop exit above the bottom of the map. |
| `solid` | Required `w` and `h` in tiles, measured from the top left at `at`. A removable full collision rectangle. Its image stretches to fit, defaulting to the terrain texture. Optional `rubble: true` adds fractured stone. Use this over an air gap to make a breakable floor. |
| `coop` | Required `slots: Location[]` of length 1–4 and `flag`. Optional `icon: 'hand' \| 'lever'` controls the prompt and plate/lever sound. Interaction fills the slots and latches the flag once. |

### Co-op and bots

The party always contains four slots. Slot 0 is the local player. Slots 1–3 are bots in P1. They follow the nearest human with spacing, jump over obstructions and gaps, climb, mimic crouching and catch up if stranded out of view. Human falls cause the party respawn. A bot falling behind never costs the player their progress.

Place the interaction point at the first slot. Put each slot on a clear walking surface. A co-op interaction locks movement, positions the player on the first slot and fills each remaining requested position with a companion. Unneeded friends stay where they are. The sound plays, the flag is set, movement resumes and the marker is disabled. React with a flag trigger. For instance, a two-lever gate can use these entries in `entities` and `triggers` respectively.

```ts
{ kind: 'coop', id: 'levers', image: 'lever_off', at: 'L',
  slots: ['L', 'R'], flag: 'opened', icon: 'lever', label: 'Pull together' }
```
```ts
{ flag: 'opened', run: async c => {
  await c.sfx('stone_slide')
  await c.remove('gate')
  await c.spawn({ kind: 'prop', id: 'pulled', at: 'R', image: 'lever_on' })
}}
```

Define `gate` as a solid and put `L` and `R` in the map. This mechanism is a one-shot synchronized activation. Continuous occupancy logic, moving rafts, boosts, stealth and remote players belong to later phases.

## Triggers and ScriptContext

Each trigger has an async `run` and exactly one selector. `enter: Rect` runs once when the player's feet first enter a region. `interact: id` runs after built-in behavior on a usable entity. `flag: key` runs once on the first setting of that key. Flags and fired regions are local to this visit to an area. Respawning keeps flags, active geometry and collected items. Leaving the area resets transient state. Persistent data uses `hollow.save.v1` for unlocked chapters, unique collectible IDs per chapter, photo IDs and settings.

Use only the supplied context for scripted world changes. Every method returns a promise. Await each step for ordering. The runner serializes scripts. Flag reactions join the queue after the active script, so a script must never wait for its own flag reaction. A scene change closes its event dispatcher. Use `WorldEvents.subscribe` to observe typed `{type, args}` messages before application. Keep chapter code independent of Phaser, wall-clock timers and the DOM. Scene waits and tweens respect pause.

| Call | Behavior |
| --- | --- |
| `caption(text, ms = 2900)` | Centre narration or examine text, wait, then clear. |
| `bubble(friend, text, ms = 2400)` | Follow the indexed speaker, then clear. Indices 0–3 are Mira (nickname), Jonah, Tess and Kai. |
| `hint(text, ms = 4300)` | Replace the timed instructional prompt and continue immediately. |
| `wait(ms)` | Delay on the scene clock. |
| `lock(enabled)` | Freeze or release movement for the party. Pause stays available. Pair locks with releases. |
| `gather(at)` | Animate the four friends into a group around a clear point. Lock first. |
| `engage(id)` | Position friends at the named co-op slots. The co-op interaction handles this automatically. |
| `shake(ms, strength)` | Start camera shake and haptic pulse immediately. Try 0.003 for tremors or 0.018 for collapse. |
| `panCamera(at, ms)` | Ease to the chosen location and wait. Use `null` to return to the player. |
| `debris(region, rocks = false)` | Emit pooled dust in a tile rectangle. Add falling stones with `true`. |
| `panel(image, ms)` | Cover the screen with a story image until the time elapses. |
| `fade('out' \| 'in', ms, color = 0x000000)` | Wait for a fade to or from the specified colour. Change geometry between fades. |
| `spawn(entity)` | Create an entity using the same format as the area. |
| `remove(id)` | Remove the image, marker, light and collision if present. |
| `deactivate(id)` | Disable use and hide a marker, preserving the object. |
| `setObjective(text)` | Replace the HUD objective. |
| `setFlag(key)` | Set the local flag, enable gated exits and queue matching triggers. |
| `playMusic(key, fadeSeconds = 1.2)` | Begin a crossfade. Use an empty key and a short fade to cut music. |
| `sfx(key)` | Start a one-shot sound with pitch variation. Missing files are silent. |
| `photo(id)` | Flash, play the shutter and record the photo. Define a matching photo spot for the album. |
| `collect(id)` | Record the collectible and remove its entity. |
| `checkpoint(at)` | Replace the party respawn point. Set a safe one after geometry changes. |
| `respawn()` | Fade out, reset the party at the current checkpoint, fade in. |
| `gotoArea(id?)` | End the script with a transition. Omit the ID to finish the chapter. |

## Register and verify

1. Export a `Chapter` in `src/chapters/chN.ts`. Import it in `src/chapters/index.ts` and add it to the array that constructs `chapters`. The menu already lists the seven planned titles. Update `chapterTitles` if needed.
2. Use the manifest keys assigned to that chapter. Common textures persist. The chapter card loads the chapter's large textures and releases other chapters' backgrounds and panels. Missing images receive placeholders. If the next chapter has no registered implementation yet, its card says “To be continued” and returns to the title.
3. Run `npm run dev` and use `?chapter=1&area=1b&debug=1` with the intended number and area. Development builds accept direct starts. With debug enabled, F1 toggles Arcade bodies and N advances in registry order. The final skip finishes the chapter and updates the local save.
4. Test the whole route with keyboard and touch, including hazards, restarts after changes, optional items, a replay, both aspect limits and a missing-art run. Add map, link and sequence checks under `tests/`. Run `npm run typecheck`, `npm test` and `npm run build`.

For behavior beyond the listed kinds, extend the discriminated union in `src/game/types.ts`, add the behavior under `src/game/entities/`, and wire it into `Entities`. Add new broadcastable commands to `Commands` and the matching handlers in `Game.commands()`. Keep chapter-specific choices inside area data and scripts.
