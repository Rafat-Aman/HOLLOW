import type Phaser from 'phaser'
import type { Entity, Trigger } from '../types'
import type { Level } from '../Level'
import type { Friend } from '../Friend'
import type { Lighting } from '../systems/Lighting'
import type { Script, ScriptContext } from '../systems/Script'
import type { InputState } from '../controllers/InputSource'
import { depth, TILE } from '../../config'
import { save } from '../systems/Save'
import { rubble } from './rubble'
import type { ContextIcon } from '../../ui/TouchControls'

interface Item {
  spec: Entity
  x: number
  y: number
  image?: Phaser.GameObjects.Image
  overlay?: Phaser.GameObjects.Graphics
  removeLight?: () => void
  marker?: Phaser.GameObjects.Text
  solid?: ReturnType<Level['add']>
  used: boolean
  icon: ContextIcon
  label: string
}
const labels = { collectible: 'Pick up', photo: 'Group photo', examine: 'Examine', coop: 'Work together' }

export class Entities {
  private items = new Map<string, Item>()
  private interactive: Item[] = []
  private fired = new Set<Trigger>()
  private flags = new Set<string>()
  private pending?: Item
  current?: Item
  constructor(private scene: Phaser.Scene, private level: Level, private lighting: Lighting,
    private chapter: number, private queue: (script: Script) => void) {}

  spawn(spec: Entity) {
    if (this.items.has(spec.id)) throw Error('Duplicate entity ' + spec.id)
    if (spec.kind === 'collectible' && save.collectibles[this.chapter]?.includes(spec.id)) return
    const {x,y} = this.level.point(spec.at)
    const item: Item = { spec, x,y,used:false,icon:'hand',label:'' }
    this.items.set(spec.id,item)
    if (spec.kind === 'light') item.removeLight = this.lighting.add(x,y,spec.glow,spec.reactive)
    if (spec.kind === 'solid') {
      const w = spec.w*TILE, h = spec.h*TILE
      item.solid = this.level.add('#',x,y,w,h)
      item.image = this.scene.add.image(x,y,spec.image ?? this.level.area.tile).setOrigin(0).setDisplaySize(w,h)
      item.overlay = spec.rubble ? rubble(this.scene,x,y,w,h) :
        this.scene.add.graphics().fillStyle(0x96b7ab).fillRect(x,y,w,5)
    } else if (spec.image) {
      const image = item.image = this.scene.add.image(x,y,spec.image).setOrigin(.5,1).setDepth(depth.item)
      image.setScale((spec.size ?? 96)/Math.max(image.width,image.height))
    }
    if (spec.kind === 'light' || spec.kind === 'prop' || spec.kind === 'solid') return
    this.interactive.push(item)
    if (spec.kind === 'coop' && (spec.slots.length < 1 || spec.slots.length > 4)) {
      throw Error('Expected one to four slots for ' + spec.id)
    }
    const photo = spec.kind === 'photo'
    const auto = spec.kind === 'exit' || spec.kind === 'checkpoint'
    if (!auto) {
      item.icon = photo ? 'camera' : spec.kind === 'coop' ? spec.icon ?? 'hand' : 'hand'
      item.label = (photo ? 'Q  ·  ' : 'E  ·  ') + (spec.label ?? labels[spec.kind])
    }
    const symbol = spec.kind === 'exit' ? '››' : spec.kind === 'checkpoint' ? '⚑' :
      photo ? '◉' : spec.kind === 'collectible' ? '✦' : '◇'
    item.marker = this.scene.add.text(x, y - (spec.kind === 'collectible' ? 74 : 128), symbol, {
      fontFamily:'Nunito',fontStyle:'bold',fontSize:'36px',color:photo ? '#8cfff1' : '#ffe3a2',
      stroke:'#102129',strokeThickness:5,
    }).setOrigin(.5).setDepth(depth.bubble)
    if (photo && save.photos.includes(spec.id)) item.marker.setAlpha(.55)
  }

  remove(id: string) {
    const item = this.items.get(id)
    if (!item) return
    const index = this.interactive.indexOf(item)
    if (index >= 0) this.interactive.splice(index,1)
    item.image?.destroy()
    item.overlay?.destroy()
    item.removeLight?.()
    item.marker?.destroy()
    if (item.solid) this.level.remove(item.solid)
    this.items.delete(id)
  }

  deactivate(id: string) {
    const item = this.items.get(id)
    if (item) {
      item.used = true
      item.marker?.setVisible(false)
    }
  }

  flag(key: string) {
    if (this.flags.has(key)) return
    this.flags.add(key)
    for (const t of this.level.area.triggers) if ('flag' in t && t.flag === key) this.queue(t.run)
  }

  private async interact(item: Item, ctx: ScriptContext) {
    const s = item.spec
    switch (s.kind) {
      case 'collectible':
        await ctx.collect(s.id)
        await ctx.sfx('pickup')
        await ctx.caption(s.text, 2100)
        break
      case 'photo':
        await ctx.lock(true)
        await ctx.gather(s.at)
        await ctx.wait(380)
        await ctx.photo(s.id)
        await ctx.wait(360)
        await ctx.lock(false)
        await ctx.hint('Saved to album  ·  ' + s.title, 2300)
        break
      case 'examine':
        if (s.once) await ctx.deactivate(s.id)
        if (s.text) await ctx.caption(s.text)
        break
      case 'coop':
        await ctx.lock(true)
        await ctx.engage(s.id)
        await ctx.sfx(s.icon === 'lever' ? 'lever' : 'plate')
        await ctx.setFlag(s.flag)
        await ctx.lock(false)
        await ctx.deactivate(s.id)
        break
      case 'checkpoint':
        await ctx.checkpoint(s.at)
        await ctx.hint('Checkpoint reached',2000)
        break
      case 'exit': await ctx.gotoArea(s.to); return
    }
    for (const t of this.level.area.triggers) {
      if ('interact' in t && t.interact === s.id) await t.run(ctx)
    }
  }

  slots(id: string) {
    const spec = this.items.get(id)?.spec
    if (spec?.kind !== 'coop') throw Error('Unknown co-op point ' + id)
    return spec.slots
  }

  update(player: Friend, input: InputState) {
    const x = player.x, y = player.y
    for (const t of this.level.area.triggers) {
      if (!('enter' in t) || this.fired.has(t)) continue
      const r = t.enter
      if (x>=r.x*TILE && x<(r.x+r.w)*TILE && y>=r.y*TILE && y<(r.y+r.h)*TILE) {
        this.fired.add(t)
        this.queue(t.run)
      }
    }
    this.current = undefined
    let best = Infinity
    for (let i = 0; i < this.interactive.length; i++) {
      const item = this.interactive[i]
      const s = item.spec
      if (item.used || !item.marker) continue
      const allowed = s.kind !== 'exit' || !s.requires || this.flags.has(s.requires)
      item.marker.visible = allowed
      if (!allowed) continue
      const dx = Math.abs(x-item.x), dy = Math.abs(y-item.y)
      if (dx > (s.radius ?? 94) || dy > (s.kind === 'exit' ? 64 : 84)) continue
      if (s.kind === 'checkpoint' || s.kind === 'exit') {
        item.used = true
        item.marker.setAlpha(.4)
        this.queue(ctx => this.interact(item,ctx))
      } else if (dx+dy < best) {
        this.current = item
        best = dx+dy
      }
    }
    const target = this.current
    if (target && !this.pending && (input.interact || input.action && target.spec.kind === 'photo')) {
      this.pending = target
      this.queue(async ctx => {
        try { await this.interact(target,ctx) }
        finally { this.pending = undefined }
      })
    }
  }
}
