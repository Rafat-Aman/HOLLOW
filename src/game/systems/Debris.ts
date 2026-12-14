import type Phaser from 'phaser'
import { depth, TILE } from '../../config'
import type { Rect } from '../map'

export class Debris {
  private dust: Phaser.GameObjects.Particles.ParticleEmitter
  private rocks: Phaser.GameObjects.Particles.ParticleEmitter
  constructor(scene: Phaser.Scene) {
    this.dust = scene.add.particles(0,0,'halo',{
      lifespan: 1900, speedX: {min:-110,max:110}, speedY: {min:20,max:190},
      scale: {start:.05,end:.49}, alpha:{start:.84,end:0}, tint: 0xf4deae,
      emitting:false, maxParticles:130,
    }).setDepth(depth.effects).reserve(130)
    this.rocks = scene.add.particles(0,0,'rock_c',{
      lifespan: 1400, speedX: {min:-95,max:95}, gravityY:1100, rotate:{min:0,max:360},
      scale:{min:.15,max:.75}, tint:0x8b8077, emitting:false, maxParticles:46,
    }).setDepth(depth.effects+1).reserve(46)
  }

  burst(r: Rect, rocks = false) {
    for (let i = 0; i < 75; i++) {
      const x = (r.x + Math.random()*r.w)*TILE, y = (r.y + Math.random()*r.h)*TILE
      this.dust.emitParticleAt(x,y)
      if (rocks && i%2 === 0) this.rocks.emitParticleAt(x,y)
    }
  }
}
