import type { Friend } from '../Friend'
import type { Level } from '../Level'
import { InputState, type InputSource } from './InputSource'

export class BotController implements InputSource {
  readonly bot = true
  private state = new InputState()
  private stuck = 0
  private lastX = 0
  private lastY = 0

  read(me: Friend, party: Friend[], level: Level, dt: number) {
    let leader = party[0], distance = Infinity
    for (let i = 0; i < party.length; i++) {
      const f = party[i]
      if (f.input.bot) continue
      const d = Math.hypot(f.x-me.x, f.y-me.y)
      if (d < distance) { leader = f; distance = d }
    }
    const camera = me.image.scene.cameras.main
    const dx = Math.max(24, leader.x - me.index*58) - me.x
    const dy = leader.y - me.y
    if (Math.abs(me.x-this.lastX) + Math.abs(me.y-this.lastY) > 24 || Math.abs(dx)+Math.abs(dy) < 50) {
      this.stuck = 0
      this.lastX = me.x
      this.lastY = me.y
    } else this.stuck += dt
    const view = camera.worldView
    if ((distance > camera.width*1.5 || this.stuck >= 3000 || me.y > level.height) &&
        (me.x < view.left-40 || me.x > view.right+40 || me.y > view.bottom+100 || me.y < view.top)) {
      const near = leader.x - me.index*38
      me.place(near > 18 && !level.low(near,leader.y) && level.at(near,leader.y+5,'#-') ? near : leader.x, leader.y)
      this.stuck = 0
    }
    const s = this.state, b = me.body
    const direction = Math.sign(dx)
    const high = dy < -35
    const ladder = level.at(me.x,me.y-2,'H')
    const climb = ladder && (high || me.climbing || Math.abs(dx)>80 && dy <= 5)
    const front = me.x + direction*39
    s.crouch = leader.crouching || !!level.at(front,me.y-76,'v')
    s.x = climb ? 0 : Math.abs(dx)>9 ? direction * (Math.abs(dx)>110 ? 1.18 : 1) : 0
    s.y = climb ? -1 : 0
    const gap = !level.at(front,me.y+8,'#-~') && Math.abs(dx)>56
    s.jump = !climb && s.x !== 0 && !s.crouch && b.blocked.down &&
      (b.blocked.left || b.blocked.right || high || gap)
    s.held = true
    return s
  }
}
