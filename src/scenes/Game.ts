import Phaser from 'phaser'
import { chapters } from '../chapters'
import { depth, HEIGHT } from '../config'
import { Friend } from '../game/Friend'
import { Level } from '../game/Level'
import { BotController } from '../game/controllers/BotController'
import { KeyboardInput, LocalInput } from '../game/controllers/InputSource'
import { Entities } from '../game/entities/Entities'
import type { Point } from '../game/map'
import { impact, sound } from '../game/systems/Audio'
import { CameraDirector, cover } from '../game/systems/CameraDirector'
import { Debris } from '../game/systems/Debris'
import { Lighting } from '../game/systems/Lighting'
import { persist, remember, save } from '../game/systems/Save'
import { ScriptRunner, WorldEvents } from '../game/systems/Script'
import type { Chapter, Location } from '../game/types'
import { HUD } from '../ui/HUD'
import { back } from '../ui/dom'

export interface Start { chapter: number, area?: string }
export class Game extends Phaser.Scene {
  private chapter!: Chapter
  private level!: Level
  private party!: Friend[]
  private hud!: HUD
  private local!: LocalInput
  private lighting!: Lighting
  private director!: CameraDirector
  private debris!: Debris
  private checkpoint!: Point
  private entities!: Entities
  private runner!: ScriptRunner
  private locked = false
  private changing = false
  private resetting = false
  private panel?: Phaser.GameObjects.Image
  constructor() { super('Game') }

  create(start: Start) {
    this.locked = this.changing = this.resetting = false
    this.panel = undefined
    this.chapter = chapters.get(start.chapter)!
    const area = this.chapter.areas.find(a => a.id === start.area) ?? this.chapter.areas[0]
    this.level = new Level(this,area)
    this.hud = new HUD(this,() => this.pauseGame())
    this.local = new LocalInput(new KeyboardInput(),this.hud.touch.state)
    this.party = []
    for (let i = 0; i < 4; i++) this.party.push(new Friend(this,i,i ? new BotController() : this.local,this.level))
    this.checkpoint = this.level.point(area.start)
    this.placeParty()
    this.director = new CameraDirector(this,this.level,this.party[0])
    this.lighting = new Lighting(this,this.level,this.party)
    this.debris = new Debris(this)
    this.runner = new ScriptRunner(this.commands())
    this.entities = new Entities(this,this.level,this.lighting,start.chapter,script => void this.runner.run(script))
    for (const entity of area.entities) this.entities.spawn(entity)
    this.hud.setObjective(area.objective)
    this.hud.counts(start.chapter)
    sound.loop('music',area.music)
    sound.loop('ambient',area.ambient)
    this.cameras.main.fadeIn(650)
    back(this,() => this.pauseGame())
    this.events.on('resume',this.onResume,this)
    const debug = import.meta.env.DEV && new URLSearchParams(location.search).get('debug') === '1'
    if (debug) window.addEventListener('keydown',this.debug)
    window.addEventListener('blur',this.blur)
    this.events.once('shutdown',() => {
      this.runner.events.close()
      this.local.keyboard.destroy()
      this.events.off('resume',this.onResume,this)
      window.removeEventListener('keydown',this.debug)
      window.removeEventListener('blur',this.blur)
    })
  }

  private debug = (e: KeyboardEvent) => {
    if (!this.scene.isActive() || e.repeat) return
    if (e.code === 'F1') {
      e.preventDefault()
      const world = this.physics.world
      if (!world.debugGraphic) world.createDebugGraphic().setDepth(100)
      else world.drawDebug = !world.drawDebug
      world.debugGraphic.visible = world.drawDebug
    }
    if (e.code === 'KeyN') {
      const areas = this.chapter.areas
      void this.runner.events.context.gotoArea(areas[areas.indexOf(this.level.area)+1]?.id)
    }
  }
  private blur = () => { if (this.scene.isActive()) this.pauseGame() }
  private pauseGame() {
    if (this.changing) return
    this.local.reset()
    this.hud.touch.resetStick()
    sound.pause(true)
    this.scene.pause().launch('Pause')
  }
  private onResume() {
    this.local.reset()
    this.hud.touch.resize()
    sound.pause(false)
  }
  restartCheckpoint() {
    void this.runner.run(ctx => ctx.respawn())
  }
  private placeParty() {
    for (const f of this.party) f.place(this.checkpoint.x-f.index*54,this.checkpoint.y)
  }
  private wait(ms: number) {
    return new Promise<void>(resolve => this.time.delayedCall(ms, () => resolve()))
  }
  private lock(value: boolean) {
    this.locked = value
    for (const f of this.party) f.freeze(value)
    this.hud.root.classList.toggle('locked',value)
  }

  private async gather(at: Location, slots?: Location[]) {
    const center = slots ? null : this.level.point(at)
    const count = slots?.length ?? this.party.length
    for (let i = 0; i < count; i++) {
      const f = this.party[i]
      const goal = slots ? this.level.point(slots[i]) : {x:center!.x+(1.5-i)*70,y:center!.y}
      if (Math.abs(f.x-goal.x) > 580 || Math.abs(f.y-goal.y)>130) {
        f.image.setPosition(goal.x-100,goal.y).setAlpha(0)
      }
      f.image.setFlipX(i<2).setScale(.6).setFrame(0).setAngle(0)
      this.tweens.add({ targets:f.image, x:goal.x, y:goal.y, alpha:1, duration:760, ease:'Sine.InOut',
        onComplete:() => { f.place(goal.x,goal.y); f.facing = i<2 ? -1 : 1 } })
    }
    await this.wait(820)
  }

  private async transition(id?: string) {
    if (this.changing) return
    this.changing = true
    this.lock(true)
    this.cameras.main.fadeOut(480)
    await this.wait(520)
    if (id) {
      this.scene.restart({chapter:this.chapter.number,area:id})
    } else {
      const next = this.chapter.number+1
      if (!save.unlocked.includes(next)) { save.unlocked.push(next); persist() }
      sound.loop('ambient')
      this.scene.start('ChapterCard',{chapter:next})
    }
  }

  private commands() {
    const camera = this.cameras.main
    return new WorldEvents({
      wait: ms => this.wait(ms),
      caption: async (text,ms=2900) => { this.hud.say(text); await this.wait(ms); this.hud.say('') },
      bubble: async (i,text,ms=2400) => {
        this.hud.speak(this.party[i],text)
        await this.wait(ms)
        this.hud.speak()
      },
      shake: (ms,strength) => { impact(true); camera.shake(ms,strength,true) },
      panCamera: (at,ms) => { this.director.pan(at,ms); return this.wait(ms) },
      spawn: entity => this.entities.spawn(entity),
      remove: id => this.entities.remove(id),
      deactivate: id => this.entities.deactivate(id),
      engage: id => {
        const slots = this.entities.slots(id)
        return this.gather(slots[0],slots)
      },
      setObjective: text => this.hud.setObjective(text),
      setFlag: key => this.entities.flag(key),
      playMusic: (key,fade) => sound.loop('music',key,fade),
      sfx: key => { void sound.sfx(key) },
      panel: async (image,ms) => {
        this.panel = cover(this.add.image(0,0,image).setScrollFactor(0).setDepth(depth.panel),camera.width,HEIGHT)
        await this.wait(ms)
        this.panel.destroy()
        this.panel = undefined
      },
      fade: (direction,ms,color=0) => {
        const effect = direction === 'out' ? camera.fadeOut : camera.fadeIn
        effect.call(camera,ms,color>>16,(color>>8)&255,color&255)
        return this.wait(ms)
      },
      gotoArea: id => this.transition(id),
      checkpoint: at => { this.checkpoint = this.level.point(at) },
      lock: enabled => this.lock(enabled),
      gather: at => this.gather(at),
      debris: (region,rocks) => this.debris.burst(region,rocks),
      hint: (text,ms=4300) => this.hud.tip(text,ms),
      photo: id => {
        void sound.sfx('shutter')
        camera.flash(360)
        remember(save.photos,id)
        this.hud.counts(this.chapter.number)
      },
      collect: id => {
        remember(save.collectibles[this.chapter.number] ??= [],id)
        this.entities.remove(id)
        this.hud.counts(this.chapter.number)
      },
      respawn: async () => {
        if (this.resetting || this.changing) return
        this.resetting = true
        this.lock(true)
        camera.fadeOut(330)
        await this.wait(370)
        this.placeParty()
        this.local.reset()
        this.director.update(10000)
        camera.fadeIn(430)
        this.lock(false)
        this.resetting = false
      },
    })
  }

  update(time: number, dt: number) {
    const leader = this.party[0]
    const input = this.local.read()
    if (!this.locked) {
      for (let i = 0; i < this.party.length; i++) {
        const f = this.party[i]
        f.move(i ? f.input.read(f,this.party,this.level,dt) : input,this.level,dt)
        f.draw(time)
      }
      if (leader.y > this.level.height + 70 || this.level.at(leader.x,leader.y-10,'!')) {
        void this.runner.events.context.respawn()
      } else {
        this.entities.update(leader,input)
        const near = this.entities.current
        this.hud.prompt(near?.label ?? '',near?.icon ?? 'hand',leader.crouching)
      }
    }
    this.director.update(dt)
    this.lighting.update()
    this.hud.update()
    if (this.panel) cover(this.panel,this.cameras.main.width,HEIGHT)
  }
}
