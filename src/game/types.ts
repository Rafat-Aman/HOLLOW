import type { Point, Rect } from './map'
import type { Script } from './systems/Script'

export type Location = Point | string
interface Base {
  id: string
  at: Location
  image?: string
  size?: number
  label?: string
  radius?: number
}
export type Entity = Base & (
  | { kind: 'prop' }
  | { kind: 'light', glow: number, reactive?: boolean }
  | { kind: 'collectible', item: 'rock' | 'lore', text: string }
  | { kind: 'photo', title: string }
  | { kind: 'examine', text?: string, once?: boolean }
  | { kind: 'checkpoint' }
  | { kind: 'exit', to?: string, requires?: string }
  | { kind: 'coop', slots: Location[], icon?: 'lever' | 'hand', flag: string }
  | { kind: 'solid', w: number, h: number, rubble?: boolean }
)
export type Trigger = { run: Script } & (
  | { enter: Rect }
  | { interact: string }
  | { flag: string }
)
export interface Area {
  id: string
  title: string
  map: string[]
  start: Location
  bg: string
  tile: string
  darkness: number | [number, number]
  music: string
  ambient: string
  objective: string
  entities: Entity[]
  triggers: Trigger[]
}
export interface Chapter { number: number, title: string, areas: Area[] }
