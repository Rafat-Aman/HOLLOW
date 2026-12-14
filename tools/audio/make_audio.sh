#!/usr/bin/env bash
# Converts downloaded CC0/CC-BY sources into the HOLLOW audio contract (docs/ASSETS.md).
set -euo pipefail
D="${1:?usage: make_audio.sh <download-dir>}"   # folder with the downloaded sources (see docs/CREDITS.md)
O="$(cd "$(dirname "$0")/../.." && pwd)/public/assets/audio"
mkdir -p "$O/music" "$O/sfx" "$O/ambient"
FF="ffmpeg -hide_banner -loglevel error -y"
K=$D/p_kenney_rpg/RPGsounds_Kenney_x/OGG; U=$D/p_kenney_ui/kenney_interfaceSounds_x/Audio
R=$D/p_rubberduck/100-CC0-SFX_0_x; A="$D/p_artisticdude/rpg_sound_pack_x/RPG Sound Pack"; S=$D/p_steam/steam_hisses_x

music(){ # src dst [extra filters]
  $FF -i "$1" -vn -af "loudnorm=I=-17:TP=-1.5:LRA=11${3:+,$3}" -ar 44100 -ac 2 -c:a libvorbis -q:a 3 "$O/music/$2.ogg"; }
sfx(){ # src dst [filters]  (peak-normalised to -1 dBFS; loudnorm is unreliable on sub-3s clips)
  local tmp; tmp=$(mktemp --suffix=.wav)
  $FF -i "$1" -vn -af "${3:-anull}" -ar 44100 -ac 1 "$tmp"
  local peak; peak=$(ffmpeg -hide_banner -nostats -i "$tmp" -af volumedetect -f null - 2>&1 | sed -nE 's/.*max_volume: (-?[0-9.]+) dB.*/\1/p')
  local gain; gain=$(python3 -c "print(round(-1.0-float('$peak'),2))")
  $FF -i "$tmp" -af "volume=${gain}dB" -c:a libvorbis -q:a 4 "$O/sfx/$2.ogg"; rm -f "$tmp"; }
amb(){ # src dst [filters]
  $FF -i "$1" -vn -af "${3:-anull},loudnorm=I=-24:TP=-3:LRA=7" -ar 44100 -ac 2 -c:a libvorbis -q:a 2 "$O/ambient/$2.ogg"; }

music "$D/m_title/012_Sirens_in_Darkness.mp3" title
music "$D/m_explore/exploration_theme.ogg" explore
music "$D/m_descent/dark_cavern_ambient_002.ogg" descent
music "$D/m_wonder/beautiful_forest_16bit_44.1khz_1.ogg" wonder
music "$D/m_town/infiltration_3.mp3" town
music "$D/m_temple/hidden_temple_0.wav" temple
music "$D/m_chase/determined_pursuit_loop.wav" chase
music "$D/m_ascent/climax.wav" ascent
music "$D/m_ending/Sunrise_over_Clear_Skies.mp3" ending

sfx "$K/footstep02.ogg" step
sfx "$K/cloth1.ogg" jump
sfx "$K/dropLeather.ogg" land
sfx "$U/confirmation_002.ogg" pickup
sfx "$D/s_camera/photo.ogg" shutter
sfx "$D/s_rumble/rumble.wav" rumble "atrim=0:8,afade=t=in:d=1,afade=t=out:st=6:d=2"
$FF -i "$R/explosion.ogg" -i "$D/s_rumble/rumble.wav" -filter_complex "[0]lowpass=f=1800,apad=pad_dur=4[a];[1]atrim=4:9,asetpts=PTS-STARTPTS,afade=t=out:st=2.5:d=2.5[b];[a][b]amix=inputs=2:duration=longest:normalize=0,loudnorm=I=-14:TP=-1" -ar 44100 -ac 1 -c:a libvorbis -q:a 4 "$O/sfx/collapse.ogg"
sfx "$R/splash_01.ogg" splash
sfx "$K/metalLatch.ogg" lever
sfx "$R/hit_02.ogg" plate "lowpass=f=2500"
sfx "$D/s_rumble/rumble.wav" stone_slide "atrim=9:11.5,asetpts=PTS-STARTPTS,highpass=f=120,afade=t=in:d=0.2,afade=t=out:st=2:d=0.5"
sfx "$D/s_bell/Tolling_Bell-Bright_3.mp3" bell
sfx "$U/question_002.ogg" alert
sfx "$R/gong_01.ogg" spotted
sfx "$A/battle/swing.wav" throw
sfx "$U/drop_002.ogg" pebble
sfx "$U/click_002.ogg" ui_click
sfx "$U/back_002.ogg" ui_back
sfx "$S/steam hisses - Marker #2.wav" steam
$FF -i "$R/slam_03.ogg" -i "$R/noise_01.ogg" -filter_complex "[0]lowpass=f=2000[a];[1]lowpass=f=3000,adelay=120[b];[a][b]amix=inputs=2:duration=longest:normalize=0,loudnorm=I=-16:TP=-1" -ar 44100 -ac 1 -c:a libvorbis -q:a 4 "$O/sfx/crumble.ogg"
sfx "$D/s_crowd/crowd_shouting.ogg" voices "atrim=3:9,asetpts=PTS-STARTPTS,lowpass=f=700,aecho=0.8:0.7:180|420:0.45|0.3,afade=t=in:d=1.2,afade=t=out:st=4:d=2"
sfx "$D/s_birds/birds-isaiah658.ogg" birds
sfx "$D/s_drip/water_drops.mp3" drip "atrim=0.45:3.2,asetpts=PTS-STARTPTS,afade=t=in:d=0.02,afade=t=out:st=2.4:d=0.35"
sfx "$D/a_wind/wind-01_0.ogg" wind "atrim=0:12,afade=t=in:d=1.5,afade=t=out:st=10:d=2"

amb "$D/a_cave/dungeon_ambient_1.ogg" cave
amb "$D/a_water/bg_water_running.wav" water
amb "$D/a_forest/Forest_Ambience.mp3" forest
amb "$D/s_crowd/crowd_shouting.ogg" town "lowpass=f=500,volume=0.6,aecho=0.8:0.6:250:0.4"
echo done
