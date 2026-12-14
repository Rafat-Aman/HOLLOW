import type { Expression } from '../../characters/Face'
import type { Emote } from '../../social/Emotes'

export interface Location { x: number, y: number, z: number }
interface Entity { id: string, kind: string, at: Location, [key: string]: unknown }
interface Rect extends Location { width: number, height: number, depth: number }

export interface Commands {
  shot: [position: Location, target: Location, ms: number]
  pan: [position: Location, target: Location, ms: number]
  follow: [yaw?: number]
  emote: [friend: number, name: Emote]
  face: [friend: number, expression: Expression]
  walkTo: [friend: number, at: Location]
  ragdoll: [friend: number]
  caption: [text: string, ms?: number]
  bubble: [friend: number, text: string, ms?: number]
  wait: [ms: number]
  shake: [ms: number, strength: number]
  panCamera: [at: Location | null, ms: number]
  spawn: [entity: Entity]
  remove: [id: string]
  deactivate: [id: string]
  engage: [id: string]
  setObjective: [text: string]
  setFlag: [key: string]
  clearFlag: [key: string]
  /** Resolves once the flag is set, or after `ms`. */
  waitFor: [key: string, ms: number]
  playMusic: [key: string, fadeSeconds?: number]
  sfx: [key: string]
  panel: [image: string, ms: number, title?: string, small?: string]
  fade: [direction: 'in' | 'out', ms: number, color?: number]
  gotoArea: [id?: string]
  checkpoint: [at: Location]
  gather: [at: Location]
  lock: [enabled: boolean]
  debris: [region: Rect, rocks?: boolean]
  photo: [id: string]
  collect: [id: string]
  respawn: []
  hint: [text: string, ms?: number]
}
type Name = keyof Commands
export type ScriptContext = { [K in Name]: (...args: Commands[K]) => Promise<void> }
export type Script = (ctx: ScriptContext) => Promise<void>
export type WorldEvent = { [K in Name]: { type: K, args: Commands[K] } }[Name]
type Handlers = { [K in Name]: (...args: Commands[K]) => void | Promise<void> }

export class WorldEvents {
  readonly context: ScriptContext
  private listeners = new Set<(event: WorldEvent) => void>()
  constructor(handlers: Partial<Handlers>) {
    const wrap = <K extends Name>(type: K) => async (...args: Commands[K]) => {
      if (this.closed) return
      const event = { type, args } as WorldEvent
      for (const listener of this.listeners) listener(event)
      await handlers[type]!(...args)
    }
    this.context = Object.fromEntries((Object.keys(handlers) as Name[]).map(k => [k, wrap(k)])) as ScriptContext
  }
  private closed = false
  subscribe(listener: (event: WorldEvent) => void) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }
  close() {
    this.closed = true
    this.listeners.clear()
  }
}

export class ScriptRunner {
  private tail = Promise.resolve()
  private pending = 0
  get busy() { return this.pending > 0 }
  constructor(readonly events: WorldEvents) {}
  run(script: Script) {
    this.pending++
    const result = this.tail.then(() => script(this.events.context)).finally(() => { this.pending-- })
    this.tail = result.catch(console.error)
    return result
  }
}
