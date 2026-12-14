# HOLLOW: implementation plan

Source of truth for the story: `HOLLOW_Storyline.md`. Asset contract: `docs/ASSETS.md`.

## 1. Key decisions

| Topic | Decision | Why |
|---|---|---|
| Engine | Phaser 3.90.x + TypeScript (strict), Vite | Fast to iterate, testable in a desktop browser, well-known API |
| Android | Capacitor (latest), landscape, fullscreen | Wraps the web build into an APK with the installed SDK |
| View | 2D side-view platformer, darkness + light overlay | Fits caves, descent, climbing, the vertical final ascent and side-view stealth |
| Party | Always 4 friends. Each slot is local, remote or bot | Solo play works, co-op fills slots with people |
| Co-op mechanics | "Co-op points" (plates, levers, boosts, raft) with N slots; bots auto-fill free slots when a human engages | Cooperation matters, and solo stays playable |
| Stealth | Guards with vision cones and a detection meter; hiding spots; thrown pebbles distract | Suspense without combat |
| Failure | Respawn the party at the last checkpoint (fade out/in). No health, no combat | Casual tone |
| Multiplayer | Node `ws` relay with 4-letter room codes; host-authoritative world, each client owns its avatar | Simple, no NAT punching, can run on a LAN PC or any VPS |
| Art | Codex image generation, processed (chroma key, trim, slice) by Python/PIL scripts in `tools/art/` | One consistent painted style |
| Audio | CC0/CC-BY music and SFX, downloaded and credited | Licence-safe |

## 2. Repository layout

```
HOLLOW_Storyline.md
docs/        TASK.md PLAN.md ASSETS.md LEVELS.md CREDITS.md ART_LOG.md
index.html  vite.config.ts  tsconfig.json  package.json  capacitor.config.ts
src/
  main.ts                 Phaser config, scale (logical height 720, width follows aspect, 1280..1680)
  config.ts               constants: TILE=48, gravity, speeds, depths
  assets/manifest.ts      every asset key -> path (mirrors docs/ASSETS.md); missing files fall back to generated placeholders
  scenes/                 Boot, Preload, Title, Lobby, ChapterCard, Game, Epilogue, Credits, Settings, PauseOverlay
  game/
    Friend.ts             party member entity (run, jump, climb, crouch, hide, ride, hang)
    controllers/          InputSource interface; TouchInput, KeyboardInput, BotController, RemoteInput
    Level.ts              ASCII map -> solids, one-way platforms, ladders, water, hazards, entity anchors
    entities/             PhotoSpot, Collectible, Examine, Checkpoint, Exit, Lever, PressurePlate, BoostSpot,
                          Door/Gate, FallingRock, CrumblePlatform, MovingPlatform, Raft, Guard, Villager,
                          Creature, HidingSpot, Pebble, SteamVent, RisingWater, Sketch (the lizard child)
    systems/              Lighting, Captions/Bubbles, Objectives, Stealth, CameraDirector, Audio, Save,
                          PhotoAlbum, Script (async scripted sequences), WorldEvents (broadcastable)
  chapters/               ch1.ts .. ch7.ts, epilogue.ts  (data + scripts; format documented in docs/LEVELS.md)
  ui/                     TouchControls, HUD, menu widgets
  net/                    protocol.ts (shared with server), NetClient, Session (host/guest), snapshot interpolation
server/                   relay (Node 22, ws, TypeScript run via tsx), Dockerfile, README
tools/art/                image post-processing scripts (Python 3 + PIL)
art/raw/                  untouched generated images (kept for re-processing)
public/assets/images/     processed images (owned by the art lane)
public/assets/audio/      music + sfx (owned by the audio lane)
android/                  Capacitor project
```

## 3. Core systems (behaviour the code must have)

- **Scale/input.** Landscape. Logical height 720; width adapts to the device aspect. Touch: floating stick in the left 40% of the screen; right side has Jump (large), Interact (icon changes with context: hand, camera, lever, hide), Crouch (toggle) and Action (photo or throw pebble when available). Pause button top-left. Keyboard: arrows/WASD, Space, E, C, Q, Esc. Haptics on Android for jumps landing hard, being spotted, rumbles.
- **Friend movement.** Arcade physics. Run, variable-height jump with coyote time and jump buffering, ladders/vines/climb walls (`H`), crouch (smaller hitbox, slower, quieter), shallow water slows, deep water/chasm = respawn. Animations from frame strips (see ASSETS.md); if a strip has only one frame, animate procedurally (bob, squash, lean).
- **Bots.** Follow the leader (nearest human) with a spacing offset; jump when blocked or when the target is higher; climb ladders toward the target; mimic crouch; teleport next to the leader if stuck for 3 s or more than 1.5 screens away (out of the camera's view only). Bots fill co-op point slots automatically. Bots are excluded from stealth detection.
- **Lighting.** Darkness overlay (half-resolution RenderTexture) per area (`darkness` 0..0.95). Light sources erase it with a soft radial brush: each friend's headlamp, crystals, glow plants, torches, guard lanterns, daylight zones. Glow plants brighten when touched.
- **Captions.** Speech bubbles over a friend's head for short chatter; centred narration line for thoughts and examine text; chapter cards. Keep scripted dialogue short and sparse (storyline principle). Friends have default names (Mira, Jonah, Tess, Kai) that players can rename.
- **Scripts.** Chapters define triggers (enter region, interact, flag set) that run async scripts through a `ScriptContext` (`caption`, `bubble`, `wait`, `shake`, `panCamera`, `spawn`, `setObjective`, `setFlag`, `playMusic`, `sfx`, `panel` (full-screen story image), `fade`, `gotoArea`, `checkpoint`). Every world-changing call goes through `WorldEvents` so the host can broadcast it to guests.
- **Stealth.** Guards patrol waypoints with a lantern and a vision cone (drawn as a translucent wedge). A visible friend in the cone with line of sight raises a shared detection meter (faster when close or lit, slower when crouched). Full meter: "Spotted!", fade, respawn at checkpoint. Hiding spots make a friend invisible while crouched inside. Pebbles make noise; guards nearby walk to the noise, look around, return. Villagers who see you shriek, which sends the nearest guard to investigate.
- **Collectibles and photos.** Rocks and lore items per chapter. Photo spots: Action takes a photo (flash, shutter sound, the shot is stored by id). The epilogue shows the photos you took.
- **Save.** `localStorage['hollow.save.v1']`: unlocked chapters, best collectibles per chapter, photos taken, settings (music/sfx volume, control size, haptics, nickname, server URL).
- **Audio.** Music per area with crossfade; SFX helper with small random pitch variation; ambient loops per area.
- **Performance.** 60 fps target on mid-range phones: pooled particles, half-res lighting, textures under 2048 px, no per-frame allocations in hot loops.

## 4. Chapters (summary; details in docs/LEVELS.md once written)

Each chapter is 2–4 areas, about 4–8 minutes solo, with a checkpoint every area.

1. **Just a weekend trip.** Daylit cave mouth, tutorial prompts (move, jump, climb, crouch, interact, photo), collect rocks, photo spots, stepping stones across a stream, joking bubbles. Carved smooth wall → rumble, shake, dust, ceiling collapse seals the way back; a new passage opens downward. Objective: find another way out.
2. **The descent.** Huge caverns, waterfall, crystals that light the way, wooden bridges (one breaks), boost ledges, falling stalactites. Clues to examine: strange footprints, bridges, carvings, extinguished torches, recently used tools. Compass HUD spins. Distant voices: the friends shout back and the voices stop.
3. **The world beneath.** Crouch-squeeze through a narrow tunnel, then the reveal of the mushroom forest with its mineral "night sky". Glow plants, harmless creatures (grazers flee, glow moths), lizard-people monuments to examine. Raft across the lake (speed grows with the number of friends paddling). Smoke above the trees; objective: head toward the smoke.
4. **The hidden civilization.** Overlook with a slow pan over the living town. Mural of the vertical passage to the surface. Scripted scene: guards capture a wandering grazer. The friends decide to stay hidden. First light stealth: descend a cliff path past lantern patrols.
5. **Strangers in the streets.** Drainage tunnel entry; rooftops, alleys, market, storage rooms; guards, villagers, hiding spots, pebbles. Lore tablets: "The Burning World" myth, the transport system, the sealed temple. Storage room: the young lizard (nicknamed **Sketch**) finds them, brings food and communicates through drawings (story panel). Sketch leads them along a forgotten route to the temple; tension drops during the meeting.
6. **The forbidden temple.** Puzzles: four pressure plates that must be held together; dials aligned to symbols found on murals; two crystal cores carried to sockets plus a simultaneous double lever. The machine starts, bells ring, guards rush in: chase to the lift. The lift rises, then breaks halfway.
7. **The final ascent.** Vertical climb: crumbling stairs, a river current, timed steam vents, rising water from below, one scripted slip where a friend hangs and others pull them up. Headlamps flicker (supplies low). A breeze, roots, birdsong. Out through a crack in the mountain at sunrise; the friends sit together.
- **Epilogue.** "Several days later." Photo review: the player's photos shown corrupted (glitch effect), one intact photo of the town; zoom into the carving of four human figures. Fade to black, closing line, credits.

## 5. Multiplayer design

- `server/`: rooms keyed by 4-letter code, max 4 clients, first client is host; relays messages (`host->all`, `guest->host`); heartbeat; room closes when the host leaves. `GET /health`. Configurable port (default 8787). Dockerfile.
- Client: Lobby scene with Solo / Host / Join (code) and server URL in Settings. Lobby shows the 4 slots (nickname, colour, ready); the host picks an unlocked chapter and starts.
- Sync: each client sends its own friend state at 15 Hz (pos, vel, anim, facing, crouch/hidden/climb). Host sends a world snapshot at 10 Hz (bots, guards, movable objects, raft, lift, puzzle state, detection meter) plus reliable events (captions, scripts, checkpoints, respawns, area and chapter changes). Guests interpolate remote entities with a 100 ms buffer. Guest interactions are requests to the host, which applies and broadcasts them.
- Android: Capacitor WebView must be allowed to open `ws://` (cleartext) for LAN servers: `androidScheme: 'http'` or `allowMixedContent`, plus cleartext permitted in the manifest/network security config.

## 6. Phases and lanes

Lanes never touch each other's files. Each Codex task starts from a committed checkpoint.

| Phase | Lane | Work | Done when |
|---|---|---|---|
| P1 | Code (Codex) | Scaffold, core systems (section 3), touch + keyboard, menus, save, placeholder-asset fallback, Chapter 1 complete, Capacitor Android project, `docs/LEVELS.md` | build/test pass, Ch1 playable in browser, debug APK builds |
| A1 | Art (Codex) | Art pipeline scripts + priority-1/2 images (ASSETS.md) | files at contract paths, `docs/ART_LOG.md` |
| M1 | Audio (Claude) | Source CC0/CC-BY music + SFX, transcode, `docs/CREDITS.md` | files at contract paths |
| P2 | Code | Chapters 2–3 (bridges, boosts, falling rocks, raft, creatures, glow plants) | playable solo |
| A2 | Art | Priority-3/4 images | contract paths filled |
| P3 | Code | Chapters 4–5 (stealth system, villagers, Sketch) | playable solo |
| P4 | Code | Chapters 6–7 + epilogue + credits | whole game finishable solo |
| P5 | Code | Multiplayer (server + client sync) | 2+ clients play a chapter together |
| P6 | Code | Polish, performance, Android build + emulator test | APK runs on emulator |

## 7. Verification

- `npm run build`, `npm test` (Vitest for level parsing, save, stealth maths, protocol), `npx tsc --noEmit`.
- Desktop browser run of each chapter (Claude drives Chrome, takes screenshots).
- `npm run android:apk` → `android/app/build/outputs/apk/debug/app-debug.apk`, installed on the `Frames_A33` emulator via `adb`.
- Debug helpers (dev builds only): `?chapter=N&area=K` URL params, `F1` to toggle physics debug, a "skip to next area" key.
