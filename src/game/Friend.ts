import type Phaser from 'phaser'
import { FRIENDS, JUMP, RUN, depth } from '../config'
import { impact, sound } from './systems/Audio'
import type { Level } from './Level'
import type { InputSource, InputState } from './controllers/InputSource'

export class Friend {
  readonly body: Phaser.Physics.Arcade.Body
  readonly image: Phaser.GameObjects.Image
  private readonly frames: number
  private coyote = 0
  private buffer = 0
  private fallSpeed = 0
  private walk = 0
  private wet = false
  private step = 0
  crouching = false
  climbing = false
  facing = 1

  get x() { return this.body.center.x }
  get y() { return this.body.bottom }
  get head() { return this.y - (this.crouching ? 44 : 78) }

  constructor(scene: Phaser.Scene, readonly index: number, readonly input: InputSource, level: Level) {
    const feet = scene.add.zone(0, 0, 36, 80).setOrigin(.5, 1)
    scene.physics.add.existing(feet)
    this.body = feet.body as Phaser.Physics.Arcade.Body
    this.body.setCollideWorldBounds(true).setMaxVelocity(360, 960)
    scene.physics.add.collider(feet, level.solids)
    this.image = scene.add.image(0, 0, FRIENDS[index], 0).setOrigin(.5,1).setDepth(depth.friend-index)
    this.frames = this.image.texture.frameTotal - 1
  }

  place(x: number, y: number) {
    this.crouching = this.climbing = false
    this.coyote = this.buffer = this.fallSpeed = 0
    this.body.setAllowGravity(true).setSize(36,80,false).setOffset(0,0)
    this.body.reset(x,y)
    this.image.setPosition(x,y)
  }

  freeze(locked: boolean) {
    this.body.stop()
    this.body.moves = !locked
  }

  move(input: InputState, level: Level, dt: number) {
    const b = this.body, x = this.x, y = this.y
    const grounded = b.blocked.down || b.touching.down
    const wet = !!level.at(x,y-4,'~')
    const local = this.index === 0
    if (local && wet && !this.wet) void sound.sfx('splash')
    this.wet = wet
    if (grounded && this.fallSpeed > 420 && local) {
      void sound.sfx('land')
      if (this.fallSpeed > 630) impact()
    }
    this.fallSpeed = b.velocity.y
    const low = input.crouch || (this.crouching && level.low(x,y))
    if (low !== this.crouching) {
      this.crouching = low
      const offset = low ? 28 : 0
      b.setSize(36,80-offset,false).setOffset(0,offset)
      // Arcade applies position minus prevFrame to the feet in postUpdate.
      b.prevFrame.y += y - b.height - b.position.y
      b.position.y = y - b.height
      b.updateCenter()
    }
    this.coyote = grounded ? 115 : Math.max(0, this.coyote-dt)
    this.buffer = input.jump ? 145 : Math.max(0, this.buffer-dt)
    const ladder = level.at(x, y-1,'H') ?? level.at(x, y+4,'H')
    if (!ladder || (grounded && input.y >= 0)) this.climbing = false
    if (ladder && (input.y < -.3 || (input.y > .3 && !grounded))) this.climbing = true
    if (input.x) this.facing = Math.sign(input.x)
    b.setVelocityX(input.x * RUN * (low ? .52 : wet ? .56 : 1))
    if (this.climbing && ladder) {
      b.setVelocityY(input.y * 158)
      b.setVelocityX(input.x * 94)
      if (input.y < 0 && y <= ladder.y + 4) {
        b.setVelocityY(-145)
        this.climbing = false
      }
    }
    if (this.buffer && (this.coyote || this.climbing) && !level.low(x,y)) {
      b.setVelocityY(-JUMP * (wet ? .94 : 1))
      this.coyote = this.buffer = 0
      this.climbing = false
      if (local) { void sound.sfx('jump'); impact() }
    } else if (!this.climbing && !input.held && b.velocity.y < -300) b.setVelocityY(-300)
    b.setAllowGravity(!this.climbing)
    if (grounded && Math.abs(b.velocity.x) > 5) {
      this.walk += dt
      if (local && (this.step -= dt) <= 0) {
        if (!low) void sound.sfx(wet ? 'splash' : 'step')
        this.step = 330
      }
    }
  }

  draw(time: number) {
    const v = this.body.velocity
    const running = Math.abs(v.x) > 5
    const air = !this.body.blocked.down && !this.body.touching.down
    const frame = this.crouching ? 7 : this.climbing ? 6 : air ? 5 : running ? 1+Math.floor(this.walk/105)%4 : 0
    const pose = frame < this.frames ? frame : 0
    const bob = this.climbing ? Math.sin(this.y*.12)*2 : running && !air ? Math.abs(Math.sin(this.walk*.016))*4 : 0
    const h = this.crouching && !pose ? .59 : 1
    this.image.setFrame(pose).setFlipX(this.facing < 0)
      .setPosition(Math.round(this.x), Math.round(this.y-bob))
      .setScale(.6, .6*h + .012*Math.sin(time*.005 + this.index) - bob*.003)
      .setAngle(v.x * .024)
  }
}
