# R10 · Epilogue "Nobody will believe us"

Read first: `CLAUDE.md`, `docs/ENGINE.md`, `docs/LEVELS.md`, `src/chapters/ch7.ts` (the newest
chapter: structure, stages, moods, the sky group, the sitting ending), `src/world/Trailhead.ts`
(an outdoor area), `src/ui/HUD.ts` (`panel`, captions), `src/ui/Menus.ts` (`chapters`, `end`),
`src/main.ts` (`start`, `finished`), `src/game/systems/Save.ts`, `src/game/PhotoAlbum.ts`.
Story: `HOLLOW_Storyline.md` § Epilogue. Tension 1 → 4: warm, funny, then a quiet mystery.

Several days later the four friends meet in Jonah's backyard at night to look at the expedition
photos on a projector. Every photo is corrupted, except one: the underground town. Zoomed in, a
carving on a building shows four humans with lamps on their heads walking into a cave, and the
carving is hundreds of years old. Fade to black on the closing line, then "The End".

The player's **own** photos (the album in IndexedDB) are the corrupted ones. The intact photo and
the close-up already exist: `story/photo_town.jpg` (the carving is the relief band in the lower
left, about x 0.08–0.39, y 0.64–0.78 of the image) and `story/carving_four.jpg`, both in the
image manifest. No new art.

## Progress (update as you go; the unattended runner reads it)
- [x] 1. Engine and menus: the epilogue as chapter 8 (area `8a`), "Epilogue" labels, the Chapter 7
      end card offering it, the epilogue's own end card, the save clamp, `panel` titles and the
      quote style, tests
- [x] 2. `src/chapters/epilogue.ts`: the backyard (ground, house, fence, bounds, props, sky,
      mood), the optional look spots, the intro
- [x] 3. The projector: the sheet as a canvas screen, album photos drawn corrupted, the intact
      photo, the zoom, the reveal and the ending; pure helpers with unit tests
- [x] 4. Verify headless (start → look spots → projector → end card → credits), emulator fps,
      docs, commit with `scripts/commit_push.sh`, mark R10 done in `docs/PLAN.md`

## 1 · Engine and menus
- `src/chapters/index.ts`: register `{number: 8, title: 'Nobody will believe us', first: '8a',
  rocks: 0, card: 'surface_sunrise'}` and `areas['8a']`. Add `export const EPILOGUE = 8` and a
  `chapterLabel(n)` helper: `'Epilogue'` for 8, otherwise `'Chapter ' + n`. Keep `chapterTitles`
  the seven chapter titles plus the epilogue title only if every use is updated; whatever you
  choose, no menu may say "Chapter 8".
- `Menus.chapters()`: the epilogue row reads `Epilogue    Nobody will believe us` (locked until
  unlocked, like the others).
- `Menus.end(7)`: "Next: Epilogue · Nobody will believe us" and a primary "Play the epilogue"
  button. `Menus.end(8)`: small "Epilogue", title "Nobody will believe us", a line "The End",
  a line "Thanks for playing HOLLOW: Beneath the Surface.", the pretty rocks found across all
  chapters ("◆ N / M pretty rocks found in all", M = the sum of every chapter's `rocks`), then
  "Credits" and a primary "Back to title".
- `main.ts`: the loading card says "Epilogue" for `8a` (use `chapterLabel`).
- `Save.ts`: a saved `chapter` may be up to 9 (finishing the epilogue sets 9; "Play" then opens
  the chapter list because `chapterInfo(9)` is undefined, which `play` already handles).
- Scripts: extend the `panel` command to `panel(image, ms, title?, small?)` (the HUD already takes
  titles). An empty or unknown `image` shows titles alone on black: add a `quote` style, the text
  centred on the screen, no box, larger and calmer (Cinzel, ~34 px, soft fade). Chapter cards
  keep their look.
- Tests: the unique-id test in `tests/engine.test.ts` also builds `8a`; save keeps chapter 9;
  `chapterLabel(8)` is "Epilogue".

## 2 · The backyard (`src/chapters/epilogue.ts`, class `Epilogue extends Kit`, stage `8a`)
One zone `yard`, `killY` −10, night. Coordinates in metres, y up, walk toward −z.

| What | Where |
| --- | --- |
| Lawn | `epilogueHeight(x, z)` (export it): 0 inside the fence with bumps ≤ 0.05, gentle rolls outside (≤ 1.5 m) rising toward the pines; one terrain patch about 60 × 50 centred on (0, −5), `base: 'forest_floor'`, moss blend, a mown look inside the fence |
| House back wall | z 10, x −13 … 13, 6 m tall (warm plaster or wood, not cave rock: `block` with a material or `boxes`), a roof edge, the back door at x −3, two warm lit windows (emissive planes), a porch light |
| Porch deck | x −6 … 6, z 7 … 10, top 0.45, two 0.22 m steps along z 6.6 … 7 (step height under `MOVE.step`), a rail with gaps, a small table |
| Fence | wooden boards 1.3 m tall along x = ±12.5 (z −10.5 … 10) and z = −10.5, posts every 2 m; tall invisible `bounds` just inside so nobody hops it |
| Projector screen | a white sheet 3.2 × 1.8 m, centre (0, 1.9, −4.5), facing +z, hung on two poles at x ±1.75 (3 m tall) with a rope along the top |
| Projector | on a camping table (0, 0.8, 2.2) facing −z, a laptop beside it; when on, a faint additive light cone from its lens to the sheet corners |
| Blanket | 3 × 2.4 m at (0, −1), four sitting places x −1.35, −0.45, 0.45, 1.35 at z −0.9 facing the sheet |
| Fire pit | (−6.5, 1): a ring of stones, flickering flames (glow sprites), a warm `glow`, three log seats (colliders) |
| Tent | (7, −5.5): a small orange A-frame with a collider |
| String lights | from the eave (y 3.2, z 9.8) to the screen poles (y 3, z −4.5), sagging, instanced warm bulbs in one draw call, two or three shared glows |
| Loose props | three crates by the porch, two logs by the fire, two stones (`prop`), for goofy throwing |
| Beyond the fence | instanced pines (with trunk colliders only where reachable), a dark meadow, fireflies (a few drifting additive points) |
| Sky | a night gradient sphere, ~600 stars (one `Points`), a moon sprite, the `mountains_sunrise` panorama tinted night blue (multiply ~0x2b3a5c) as a distant silhouette with `forest_horizon` tinted below it; the sky group follows the eye like Chapter 7's |

Mood: fog ~0x0e1a2c at ~0.018, a cool moonlit hemisphere (~0x6f86b8 / 0x1c1a16), a weak blue
moon light, warm glows from the fire, porch and windows. Ambient `forest`, music `ending` (soft).
Headlamps stay on (lamps 1, no flicker): it is a joke in the intro. No pretty rocks here (`rocks`
0; the HUD hides the count).

Spawn: the leader at (0, 0, 5.2) on the lawn below the steps facing −z, the others around.
Intro (`enter`, the stage's start): fade in, caption "Several days later." (3200 ms), then
Jonah "Projector's ready! Everybody grab a spot." · Kai "I brought snacks. So many snacks. I'm
never being hungry again." · Tess "You know you can take the headlamps off now." · Kai "No." ·
objective "Look at the photos".

Optional look spots (`examine`, not repeatable, each id unique and distinct from everything else):
- `e-paper` (the newspaper on the porch table): Kai "'Four hikers found safe after four days lost
  in the hills.'" · Tess "Lost. We were NOT lost." · Jonah "We were a little bit lost."
- `e-boots` (muddy boots by the door): Tess "I washed these three times. Still cave mud."
- `e-rocks` (a jar of pretty rocks on the porch rail; N = rocks found across all chapters):
  Mira "N pretty rocks. Not bad." (N = 0: "Not one pretty rock. Next time.") · Kai "My mum says
  they're just rocks." · Mira "They ARE just rocks." · Kai "PRETTY rocks."
- `e-tent` (the tent): Kai "I'm never sleeping under a rock again. Tent only."
- `e-mountain` (at the back fence, x −8, looking at the panorama): Mira "That's the mountain. We
  came out right up there." · Jonah "It looks so normal from here."
- A photo spot `e-yard` by the fire, label "Back home" (an ordinary group photo, optional).

## 3 · The projector
A spot `e-projector` at the projector, label "Start the projector" (`examine`, not repeatable).

The sheet is a plane with an unlit material whose map is a `CanvasTexture` (about 1024 × 576,
16:9). Draw everything into that canvas; set `needsUpdate` only when it changes. Off: a dim
off-white cloth. Put the drawing maths in pure exported helpers so it can be unit tested:
- `crop(imageW, imageH, aspect, focus?)` → the source rect `{sx, sy, sw, sh}`: without `focus`,
  "cover" (centred, keeps the aspect); with `focus {x, y, width}` (fractions of the image), a rect
  of that width and the aspect centred there and clamped inside the image. `photo_town`'s carving
  focus: `{x: 0.235, y: 0.71, width: 0.34}`.
- `glitch(seed, severity)` → a deterministic plan of corruption bands (shifted horizontal slices,
  colour-channel offsets, grey and green macroblocks, a frozen lower part like a half-loaded
  JPEG); severity 0 means no bands. Draw the photo, then apply the plan.

Photos: `photos()` from `PhotoAlbum` (newest first, `data:` JPEGs 320 × 180), loaded when the
script starts, with a timeout and `catch` (no IndexedDB in tests or private modes). Show up to the
six most recent; when there are fewer than four, fill up to four with frames that are pure
corruption (no source photo). Severity rises from ~0.45 to 1 across the slides.

Script (`lock` for all of it):
1. `playMusic('', 2)`. The friends walk to the blanket and sit (`emote` `sit`, facing the sheet).
   The camera from behind them, the whole sheet in frame. `sfx('ui_click')`, the sheet lights up.
2. Slide 1 (1600 ms) → Jonah "Huh. That one's broken." · slide 2 → Tess "So is that one." ·
   slides 3 and 4 (1000 ms each) → Kai "And that one. And that one. And THAT one." · the rest
   500 ms each.
3. Jonah "They're all corrupted. Every single one." · Mira "Something down there messed with the
   camera." · Kai "The cave ate our photos."
4. Jonah "Wait. There's one more…" The town photo appears line by line from the top like a slow
   download (~2 s), `playMusic('wonder', 2)`. Every face `happy`. Kai "It's the TOWN!" · Tess "It
   worked. That one actually worked." · Mira "Nobody is ever going to believe us." · Jonah "Now
   they have to."
5. Tess "Wait. Zoom in. Bottom left, on that wall." The canvas zooms smoothly (eased, ~3 s) from
   the full photo to the carving focus while the camera pushes in toward the sheet;
   `playMusic('town', 3)`. Kai "Is that… people?" · Jonah "Four people. With lamps on their heads."
6. `panel('carving_four', 6000)`.
7. The camera turns to the friends' faces, lit by the projector; faces `surprised`. Mira "That
   carving is old. Hundreds of years old." · Tess "Then how is it us?" · `wait(1600)`.
8. `fade('out', 2500)`, `panel('', 4200, 'Some places are waiting to be discovered.')`,
   `panel('', 5200, 'Others are waiting for someone to return.')`, `gotoArea()` (the end card).

## Done when
Chapter 7's end card → "Play the epilogue" → the backyard at night: the intro, the look spots,
throwing a crate around, the projector with the player's own photos corrupted (and the fill
frames when the album is empty), the intact town photo, the zoom, the carving, the closing lines
and the epilogue's end card with the rock total and Credits; the chapter list shows "Epilogue";
typecheck, tests and build pass; ≥ 50 fps on the emulator (≤ 150 draw calls); docs (ENGINE.md for
`panel` titles and the quote style, LEVELS.md if useful) updated; committed and pushed.

## As built
- Verified headless: "Several days later." intro, the rocks jar, newspaper, boots and tent look
  spots, the projector (fill frames corrupted with an empty album, the town photo drawn line by
  line, the zoom to the carving, the carving panel, the two quote panels), the epilogue end card
  ("The End", the thanks line, rocks found of 56, Credits, Back to title), and Chapter 7's end card
  "Next: Epilogue · Nobody will believe us" with "Play the epilogue" opening the backyard.
- Emulator: 60 fps in the yard and through the whole projector sequence, at most 139 draw calls
  (at the back fence looking at the house).
- Slide 2 uses 1600 ms like slide 1. While everyone sits during the projector, their speech
  bubbles sit at the bottom centre of the screen (`.bubble.seated`), which also applies to
  Chapter 7's sitting ending.
