import { FRIENDS } from '../config'

export type Category = 'chars' | 'props' | 'tiles' | 'bg' | 'story' | 'ui' | 'faces' | 'sky' | 'sprites' | 'decals'
export interface Asset {
  key: string
  path: string
  category: Category
  width: number
  height: number
  frames?: number
  chapter: number
}
export type Metadata = Record<string, {
  width?: number, height?: number, frames?: number, frameWidth?: number, frameHeight?: number
}>

export const images: Asset[] = []
function add(category: Category, keys: string, width: number, height: number, frames?: number, chapter = 0) {
  const ext = category === 'bg' || category === 'story' ? 'jpg' : 'png'
  for (const key of keys.split(' ')) {
    images.push({ key, category, path: `images/${category}/${key}.${ext}`, width, height, frames, chapter })
  }
}

add('chars', FRIENDS.join(' '), 128, 160, 8)
add('chars', 'lizard_guard', 144, 192, 6)
add('chars', 'lizard_villager_a lizard_villager_b', 128, 176, 3)
add('chars', 'sketch', 112, 128, 4)
add('chars', 'grazer', 192, 144, 3)
add('chars', 'glowmoth', 64, 64, 2)
add('props', 'rock_a rock_b rock_c', 96, 96)
add('props', 'carved_wall', 400, 400)
add('props', 'mushroom_giant_a mushroom_giant_b', 320, 512)
add('props', 'raft lift_platform bridge_plank', 448, 112)
add('props', 'stalactite torch_out tools footprints crystal_cluster glow_plant monument crate barrel market_stall hanging_cloth lantern_post lore_tablet lever_off lever_on pressure_plate dial crystal_core temple_door steam_vent roots', 192, 192)
add('tiles', 'rock_cave rock_crystal forest_floor town_stone temple_stone ascent_rock wood moss sand_wet mushroom_cap mushroom_stem bark_root fabric bronze plaster crystal caustics', 512, 512)
add('faces', 'friend_faces lizard_faces', 768, 768)
add('sky', 'forest_horizon mountains_sunrise', 2048, 512)
add('sprites', 'fern glow_grass glow_flower hanging_moss pebbles smoke dust spark drip leaf', 512, 512)
add('decals', 'glyphs', 128, 128, 8)
add('decals', 'handprint', 512, 512)
add('ui', 'icons3d', 128, 128, 16)
add('bg', 'title', 1536, 1024)
const backgrounds = ['ch1_entrance ch1_cave','ch2_cavern ch2_crystals','ch3_forest ch3_lake',
  'ch4_town','ch5_streets','ch6_temple','ch7_geothermal surface_sunrise']
backgrounds.forEach((keys, i) => add('bg', keys, 1536, 1024, undefined, i + 1))
add('bg', 'ch6_shaft', 1024, 1536, undefined, 6)
add('bg', 'ch7_shaft', 1024, 1536, undefined, 7)
add('story', 'collapse', 1536, 1024, undefined, 1)
add('story', 'mural', 1536, 1024, undefined, 4)
add('story', 'sketch_drawings', 1536, 1024, undefined, 5)
add('story', 'temple_lift', 1536, 1024, undefined, 6)
add('story', 'friends_sunrise photo_town carving_four', 1536, 1024, undefined, 7)
add('ui', 'icons', 128, 128, 8)
add('ui', 'app_icon', 1024, 1024)

function paths(folder: string, keys: string) {
  return Object.fromEntries(keys.split(' ').map(key => [key, `audio/${folder}/${key}.ogg`]))
}
export const audio = {
  music: paths('music', 'title explore descent wonder town temple chase ascent ending'),
  sfx: paths('sfx', 'step jump land pickup shutter rumble collapse splash lever plate stone_slide bell alert spotted throw pebble ui_click ui_back steam crumble voices birds drip wind'),
  ambient: Object.assign(paths('ambient', 'cave water forest town'), paths('sfx', 'wind')),
}

function size(value: number | undefined, fallback: number) {
  return value && Number.isInteger(value) && value > 0 && value <= 2048 ? value : fallback
}

export function resolveAsset(asset: Asset, info: Metadata, missing = false): Asset {
  const entry = info[asset.path.slice('images/'.length)]
  const frames = asset.frames && size(entry?.frames, asset.frames)
  return {
    ...asset,
    width: size(asset.frames ? entry?.frameWidth : entry?.width, asset.width),
    height: size(asset.frames ? entry?.frameHeight : entry?.height, asset.height),
    frames: missing && asset.category === 'chars' ? 1 : asset.category === 'ui' ? asset.frames : frames,
  }
}

export async function optionalJSON<T>(path: string, fallback: T): Promise<T> {
  try {
    const response = await fetch('assets/' + path)
    if (response.ok) return (await response.json()) ?? fallback
  } catch { /* This file can be absent from a development build. */ }
  return fallback
}
