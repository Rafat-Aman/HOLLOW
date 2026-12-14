import type Phaser from 'phaser'
import { TILE as T } from '../config'
import { parseMap, type Point, type Rect } from './map'
import type { Area, Location } from './types'

interface Surface extends Rect { tile: string, zone?: Phaser.GameObjects.Zone }
const CHUNK = 1536

export class Level {
  readonly width: number
  readonly height: number
  readonly solids: Phaser.Physics.Arcade.StaticGroup
  private readonly anchors: Record<string, Point>
  private readonly surfaces: Surface[] = []
  private readonly keys: string[] = []

  constructor(private scene: Phaser.Scene, readonly area: Area) {
    const map = parseMap(area.map)
    this.anchors = map.anchors
    this.width = map.width*T
    this.height = map.height*T
    this.solids = scene.physics.add.staticGroup()
    scene.physics.world.setBounds(0, 0, this.width, this.height, true, true, true, false)
    for (const b of map.blocks) {
      this.add(b.tile, b.x*T, b.y*T, b.w*T, b.tile === 'v' ? 36 : b.tile === '-' ? 12 : b.h*T)
    }
    for (let x = 0; x < this.width; x += CHUNK) {
      for (let y = 0; y < this.height; y += CHUNK) this.paint(x,y)
    }
    scene.events.once('shutdown', () => {
      for (const key of this.keys) scene.textures.remove(key)
    })
  }

  point(loc: Location): Point {
    const p = typeof loc === 'string' ? this.anchors[loc] : loc
    if (!p) throw Error('Unknown anchor ' + loc + ' in ' + this.area.id)
    return { x: p.x*T, y: p.y*T }
  }

  add(tile: string, x: number, y: number, w: number, h: number) {
    const surface: Surface = { tile, x, y, w, h }
    this.surfaces.push(surface)
    if ('#v-'.includes(tile)) {
      const zone = surface.zone = this.scene.add.zone(x+w/2, y+h/2, w, h)
      this.solids.add(zone)
      const body = zone.body as Phaser.Physics.Arcade.StaticBody
      if (tile === '-') body.checkCollision.left = body.checkCollision.right = body.checkCollision.down = false
    }
    return surface
  }

  remove(surface: Surface) {
    surface.zone?.destroy()
    this.surfaces.splice(this.surfaces.indexOf(surface), 1)
  }

  at(x: number, y: number, types: string) {
    for (let i = 0; i < this.surfaces.length; i++) {
      const b = this.surfaces[i]
      if (x >= b.x && x < b.x+b.w && y >= b.y && y < b.y+b.h && types.includes(b.tile)) return b
    }
  }

  low(x: number, y: number) {
    return !!(this.at(x-17, y-78, '#v') || this.at(x+17, y-78, '#v'))
  }

  private paint(left: number, top: number) {
    const key = 'terrain:' + left + ',' + top
    const canvas = document.createElement('canvas')
    canvas.width = Math.min(CHUNK, this.width-left)/2
    canvas.height = Math.min(CHUNK, this.height-top)/2
    const c = canvas.getContext('2d')!
    c.scale(.5, .5)
    c.translate(-left, -top)
    const stone = c.createPattern(this.scene.textures.get(this.area.tile).getSourceImage() as CanvasImageSource, 'repeat')!
    for (const b of this.surfaces) {
      const { x,y,w,h,tile } = b
      if (x > left+CHUNK || x+w < left || y > top+CHUNK || y+h < top) continue
      if (tile === 'H') {
        c.fillStyle = '#b1814d'
        for (let j = x+6; j < x+w; j += w-12) c.fillRect(j, y, 5, h)
        c.fillStyle = '#f0ce88'
        for (let j = y+6; j < y+h; j += 22) c.fillRect(x+3, j, w-2, 5)
      } else if ('~!'.includes(tile)) {
        const water = c.createLinearGradient(0, y, 0, y+h)
        water.addColorStop(0, '#46bbcc99')
        water.addColorStop(1, tile === '!' ? '#061528' : '#286482ac')
        c.fillStyle = water
        c.fillRect(x,y,w,h)
        c.fillStyle = tile === '!' ? '#62bfd8' : '#b7f8ea'
        c.fillRect(x,y,w,4)
        for (let j = x; j < x+w-25; j+=37) c.fillRect(j,y+12+Math.sin(j)*5,21,2)
      } else {
        c.fillStyle = stone
        c.fillRect(x,y,w,h)
        c.fillStyle = '#070d18a1'
        c.fillRect(x,y+h-Math.min(h,16),w,Math.min(h,16))
        c.fillStyle = tile === '-' ? '#e2bb83' : '#96b7ab'
        c.fillRect(x,y,w,5)
        c.fillStyle = '#65898780'
        c.fillRect(x,y+5,w,6)
      }
    }
    this.scene.textures.addCanvas(key, canvas)
    this.keys.push(key)
    this.scene.add.image(left,top,key).setOrigin(0).setScale(2)
  }
}
