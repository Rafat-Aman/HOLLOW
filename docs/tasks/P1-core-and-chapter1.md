# Codex task P1: project scaffold, core engine, Chapter 1

Repository: `/home/rafat/Storage/PERSONALPROJECTS/Hollow`. Read first: `HOLLOW_Storyline.md`, `docs/PLAN.md` (architecture, systems, phases), `docs/ASSETS.md` (asset contract). This task is phase **P1** of the plan.

## Environment facts
- Dependencies are **already installed** (`node_modules/`): phaser 3.90, vite 8, typescript 7, vitest 5, @capacitor/{core,cli,android,haptics,status-bar,app,screen-orientation} 8.x, @fontsource/cinzel, @fontsource/nunito, @types/node. **There is no network access**: do not run `npm install`. If you truly need another package, stop and say so in your report.
- If TypeScript 7 refuses an option, adjust `tsconfig.json` rather than adding packages.
- Do **not** run Gradle (no network, and `~/.gradle` is outside your sandbox). The reviewer runs the Android build.
- Do **not** run `git commit`, `git push` or change git config. Leave all changes in the working tree.

## Files you must not create or modify
`public/assets/images/**`, `public/assets/audio/**`, `art/**`, `tools/art/**` (another agent is producing art there right now), `server/**` (phase P5), `docs/PLAN.md`, `docs/ASSETS.md`, `docs/TASK.md`, `docs/tasks/**`, `HOLLOW_Storyline.md`, `CLAUDE.md`, `scripts/**`, `.gitignore`.

## Deliverables

### 1. Project setup
- `index.html`, `vite.config.ts` (`base: './'` so it works inside Capacitor), strict `tsconfig.json`, `vitest` config.
- `package.json` scripts: `dev`, `build` (typecheck then `vite build`), `typecheck`, `test` (`vitest run`), `android:sync` (`npm run build && npx cap sync android`), `android:apk` (`npm run android:sync && cd android && ./gradlew assembleDebug`).
- `capacitor.config.ts`: appId `com.hollowgame.beneath`, appName `HOLLOW`, webDir `dist`, `server: { androidScheme: 'http', cleartext: true }` (LAN `ws://` must work later), `android.allowMixedContent: true`.
- Run `npx cap add android` if it works offline. Then in the Android project: lock `sensorLandscape`, fullscreen/immersive (hide status and navigation bars), keep the screen on while playing, allow cleartext traffic. If `cap add` needs the network, skip it and say so.

### 2. Core engine (PLAN.md section 3; implement all of it except stealth, which is P3)
- Scale: logical height 720, width `clamp(720 × aspect, 1280, 1680)`, recomputed on resize/orientation change; `Scale.FIT`, centred.
- Asset loading: `src/assets/manifest.ts` mirrors ASSETS.md exactly (keys, paths, frame sizes). Boot loads `assets/images/manifest.json` if present (real frame counts), else uses the defaults from ASSETS.md. **Any missing image becomes a generated placeholder texture** of the right size (friends: a coloured figure with a head, body and headlamp in the friend's colour; backgrounds: a dark gradient with soft blobs; tiles: tinted noise; props: labelled rounded shape; icons: simple glyphs). Missing audio is a silent no-op. The game must be fully playable with zero art and audio files present.
- Load per chapter: common assets (characters, props, tiles, UI) at start; each chapter's backgrounds and story panels when its chapter card shows, unloading the previous chapter's large textures.
- Friend entity, InputSource abstraction (touch, keyboard, bot; a remote source will be added in P5), bot companions, co-op points with auto-filling bots, darkness/lighting overlay, captions and speech bubbles, objectives, collectibles, photo spots and album, checkpoints and party respawn, camera director, audio manager (music crossfade, SFX with pitch variance, ambient loops), save system, haptics (no-op on web).
- Friends render about 96 px tall (frames are 128×160; scale 0.6); body about 36×80, crouched about 36×52. Single-frame strips animate procedurally (bob, squash, lean).
- Level system: ASCII maps with a TILE of 48, greedy-merged static bodies, textured terrain (tile texture per area, a lighter top edge, darker underside), one-way platforms, climbables, shallow water (slows), deep water/pits (respawn), area exits, entity anchors.
- Script system: async `ScriptContext` (see PLAN.md), triggers on region enter, interact and flags. Every world-changing call goes through a `WorldEvents` dispatcher so P5 can broadcast it.
- Touch controls exactly as PLAN.md section 3, multi-touch (stick and jump at the same time), sizes scale with the "control size" setting; keyboard for desktop. Android back button → pause (and back out of menus).
- Scenes: Boot, Preload (progress bar), Title (title.jpg, "HOLLOW" in Cinzel, subtitle "Beneath the Surface", buttons: Play, Co-op (disabled, "coming soon"), Chapters, Settings, Credits), Chapters (only unlocked ones; locked ones greyed), ChapterCard, Game, Pause overlay (Resume, Restart from checkpoint, Settings, Quit to title), Settings (music, SFX, control size, haptics, nickname, server URL), Credits (reads `assets/audio/credits.json` when present, plus "Art generated with OpenAI image generation via Codex" and the OFL font credits).
- Fonts: import Cinzel (titles) and Nunito (UI and captions) from @fontsource; wait for them before showing text.
- Dev helpers: `?chapter=N&area=ID&debug=1`; with `debug=1`, F1 toggles physics debug and N skips to the next area.

### 3. Chapter 1 "Just a weekend trip", complete and polished
Follow the storyline and PLAN.md section 4. Three areas, about 5 minutes solo:
- **1a Cave mouth** (darkness ramps from about 0.1 to 0.5): tutorial prompts shown once (move, jump, climb, crouch under a low rock, interact, take a photo). A group-photo spot at the entrance: the friends gather, flash, shutter. Two collectible rocks. Light joking bubbles, for example about the villagers' story that the cave goes deeper than anyone has mapped.
- **1b Stream tunnels** (darkness about 0.65): stepping stones over a stream (shallow water slows, the deep pool respawns you), a crawl tunnel, three rocks, a photo spot, checkpoint.
- **1c The smooth wall** (darkness about 0.75): the carved wall (`props/carved_wall.png`). Examining it makes every friend gather. Then a scripted sequence: low rumble, escalating shake, dust particles, music cuts, a bubble ("Did the ground just..."), ceiling collapse (falling rocks, `story/collapse.jpg` panel briefly, white-dust fade), and the way back is now sealed by solid rubble. Short regroup bubbles ("Everyone okay?"). A section of floor has collapsed, revealing a passage down. Objective changes to "Find another way out". Dropping into the passage ends the chapter.
- Ending Chapter 1 unlocks Chapter 2 in the save. Since Chapter 2 does not exist yet, show a "To be continued" card and return to the title. Write the chapter registry so later chapters slot in without changing engine code.

### 4. Documentation and tests
- `docs/LEVELS.md`: the map legend, area and entity definition format, every entity type and its options, the ScriptContext API with examples, how co-op points and bots interact, how to add a chapter. Later tasks will build Chapters 2–7 from this document alone, so make it complete.
- Vitest tests for at least: ASCII map parsing and greedy merging, save defaults and corrupted-save recovery, manifest placeholder fallback logic, the script runner ordering.
- Before finishing, run `npm run typecheck`, `npm test` and `npm run build`; all must pass.

## Quality bar
- TypeScript strict, small focused modules, no `any` without reason, no allocations in per-frame hot paths, pooled particles.
- Must hold 60 fps on a mid-range phone: half-resolution lighting texture, few draw calls for terrain.
- Comments only where the reason isn't obvious.

## Report
At the end, list: files created, how to run (`npm run dev`), the Chapter 1 flow, anything skipped or stubbed, and any known issues.
