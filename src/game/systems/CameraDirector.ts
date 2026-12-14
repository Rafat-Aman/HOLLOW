import type Phaser from 'phaser'
import type { Friend } from '../Friend'
import type { Level } from '../Level'
import type { Location } from '../types'
import type { Point } from '../map'

export function cover(image: Phaser.GameObjects.Image, w: number, h: number) {
  return image.setPosition(w/2,h/2).setScale(Math.max(w/image.width,h/image.height))
}

export class CameraDirector {
  private target: Point | null = null
  private camera: Phaser.Cameras.Scene2D.Camera
  private bg: Phaser.GameObjects.Image
  private ease = 150
  constructor(scene: Phaser.Scene, private level: Level, private player: Friend) {
    this.camera = scene.cameras.main
    this.camera.setBounds(0,0,level.width,level.height)
    this.bg = scene.add.image(0,0,level.area.bg).setScrollFactor(0).setDepth(-5)
    this.update(10000)
  }
  pan(at: Location | null, ms: number) {
    this.target = at === null ? null : this.level.point(at)
    this.ease = Math.max(1,ms/4)
  }
  update(dt: number) {
    const c = this.camera, p = this.target ?? this.player
    const alpha = 1 - Math.exp(-dt/this.ease)
    const x = Math.max(0,Math.min(this.level.width-c.width,p.x - c.width*.45))
    const y = Math.max(0,Math.min(this.level.height-c.height,p.y - 484))
    c.setScroll(c.scrollX+(x-c.scrollX)*alpha,c.scrollY+(y-c.scrollY)*alpha)
    const bg = this.bg
    bg.setScale(Math.max((c.width+120)/bg.width,c.height/bg.height))
    bg.setPosition(c.width/2 + 54 - 108*c.scrollX/this.level.width,
      bg.displayHeight/2 - (bg.displayHeight-c.height)*(this.level.height > c.height ? c.scrollY/(this.level.height-c.height) : .5))
  }
}
