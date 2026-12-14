import type { Friend } from '../Friend'
import type { Level } from '../Level'

export class InputState {
  x = 0
  y = 0
  jump = false
  held = false
  crouch = false
  interact = false
  action = false
  clear() {
    this.x = this.y = 0
    this.held = this.jump = this.crouch = this.interact = this.action = false
  }
  consume() {
    this.jump = this.interact = this.action = false
  }
}

export interface InputSource {
  readonly bot: boolean
  read(friend: Friend, party: Friend[], level: Level, dt: number): InputState
}

export class KeyboardInput {
  readonly state = new InputState()
  private keys = new Set<string>()
  private down = (e: KeyboardEvent) => {
    if (e.repeat) return
    this.keys.add(e.code)
    const s = this.state
    switch (e.code) {
      case 'KeyC': s.crouch = !s.crouch; break
      case 'KeyE': s.interact = true; break
      case 'KeyQ': s.action = true; break
      case 'Space': s.jump = s.held = true; break
    }
    this.axes()
  }
  private up = (e: KeyboardEvent) => {
    this.keys.delete(e.code)
    if (e.code === 'Space') this.state.held = false
    this.axes()
  }
  private axes() {
    const k = this.keys
    this.state.x = Number(k.has('KeyD') || k.has('ArrowRight')) - Number(k.has('KeyA') || k.has('ArrowLeft'))
    this.state.y = Number(k.has('KeyS') || k.has('ArrowDown')) - Number(k.has('KeyW') || k.has('ArrowUp'))
  }
  constructor() {
    window.addEventListener('keydown', this.down)
    window.addEventListener('keyup', this.up)
  }
  reset() { this.keys.clear(); this.state.clear() }
  destroy() {
    window.removeEventListener('keydown', this.down)
    window.removeEventListener('keyup', this.up)
  }
}

export class LocalInput implements InputSource {
  readonly bot = false
  private merged = new InputState()
  constructor(readonly keyboard: KeyboardInput, readonly touch: InputState) {}
  read() {
    const k = this.keyboard.state, t = this.touch, s = this.merged
    s.x = k.x || t.x
    s.y = k.y || t.y
    s.jump = k.jump || t.jump
    s.held = k.held || t.held
    s.interact = k.interact || t.interact
    s.action = k.action || t.action
    s.crouch = k.crouch !== t.crouch
    k.consume()
    t.consume()
    return s
  }
  reset() { this.keyboard.reset(); this.touch.clear(); this.merged.clear() }
}
