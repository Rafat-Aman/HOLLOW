import type Phaser from 'phaser'
import { depth } from '../../config'
import type { Friend } from '../Friend'
import type { Level } from '../Level'
import type { Point } from '../map'

interface Source extends Point { radius: number, reactive?: boolean, intensity: number }

export class Lighting {
  private shade: Phaser.GameObjects.RenderTexture
  private brushes: Phaser.GameObjects.Image[] = []
  private lights: Source[] = []
  constructor(private scene: Phaser.Scene, private level: Level, private party: Friend[]) {
    if (!scene.textures.exists('halo')) {
      const brush = document.createElement('canvas')
      brush.width = brush.height = 256
      const ctx = brush.getContext('2d')!
      const radial = ctx.createRadialGradient(128,128,0,128,128,128)
      radial.addColorStop(0,'white')
      radial.addColorStop(.3,'#ffffffbc')
      radial.addColorStop(1,'#ffffff00')
      ctx.fillStyle = radial
      ctx.fillRect(0,0,256,256)
      scene.textures.addCanvas('halo',brush)
    }
    this.shade = scene.add.renderTexture(0,0,Math.ceil(scene.scale.width/4)*2,360).setOrigin(0).setScrollFactor(0).setScale(2).setDepth(depth.shade)
    for (let i = 0; i < party.length; i++) this.brush()
    scene.events.once('shutdown', () => { for (const b of this.brushes) b.destroy() })
  }

  private brush() {
    this.brushes.push(this.scene.make.image({ key: 'halo', add: false }))
  }

  add(x: number, y: number, radius: number, reactive?: boolean) {
    const light = {x,y,radius,reactive,intensity:1}
    this.lights.push(light)
    this.brush()
    return () => {
      this.lights.splice(this.lights.indexOf(light),1)
      this.brushes.pop()?.destroy()
    }
  }

  update() {
    const camera = this.scene.cameras.main
    const width = Math.ceil(camera.width/4)*2
    if (this.shade.width !== width) this.shade.resize(width,360)
    const dark = this.level.area.darkness
    const alpha = typeof dark === 'number' ? dark :
      dark[0]+(dark[1]-dark[0])*this.party[0].x/this.level.width
    this.shade.clear().fill(0x030912, Math.max(0,Math.min(.95,alpha)))
    for (let i = 0; i < this.brushes.length; i++) {
      const f = this.party[i]
      const b = this.brushes[i]
      if (f) {
        b.setPosition((f.x+f.facing*45-camera.scrollX)/2, (f.head-camera.scrollY)/2).setScale(.94)
      } else {
        const light = this.lights[i-this.party.length]
        if (light.reactive) {
          let target = 1
          for (let j = 0; j < this.party.length; j++) {
            const p = this.party[j]
            if (Math.abs(p.x-light.x)<60 && Math.abs(p.y-light.y)<100) target = 2.2
          }
          light.intensity += (target-light.intensity)*.06
        }
        b.setPosition((light.x-camera.scrollX)/2,(light.y-camera.scrollY)/2).setScale(light.radius*light.intensity/256)
      }
    }
    this.shade.erase(this.brushes)
  }
}
