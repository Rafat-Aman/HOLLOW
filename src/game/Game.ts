import * as T from 'three'
import { STEP } from '../config'
import { Camera } from '../render/Camera'
import { Debug,type Renderer } from '../render/Renderer'
import type { Kit, Spot } from '../world/Kit'
import { Character } from '../characters/Character'
import { Loop } from '../core/Loop'
import { HUD } from '../ui/HUD'
import { element } from '../ui/dom'
import { LocalInput } from '../controllers/LocalInput'
import { BotController,Trail } from '../controllers/BotController'
import { sound } from './systems/Audio'
import { bumps, grab, release, take, toss } from '../social/Grab'
import { matches,type Emote } from '../social/Emotes'
import { capture } from './PhotoAlbum'
import { ScriptRunner, WorldEvents, type Location, type Script } from './systems/Script'
import { persist, remember, save } from './systems/Save'
import { areas, chapterInfo, chapterLabel } from '../chapters'

export interface Start { area:string, story:boolean }
const poses:Emote[]=['wave','dance','high-five']

/** One play session: the party, bots, camera and HUD, across the areas of a chapter. */
export class Game {
  area!:Kit
  party:Character[]=[]
  readonly camera=new Camera()
  readonly local:LocalInput
  readonly hud:HUD
  readonly loop:Loop
  events!:WorldEvents
  scripts!:ScriptRunner
  readonly bots=[new BotController(),new BotController(),new BotController()]
  trail=new Trail()
  debug?:Debug
  /** Story flags for this session, e.g. `photo:1a-photo`. */
  readonly flags=new Set<string>()
  private debugEl?:HTMLElement
  private time=0
  private ping!:T.Object3D
  private pingTime=0
  private sparkle!:T.Group
  private sparkTime=0
  private shutter=false
  private lineTimer=0
  private boostTimer=0
  private helper?:Character
  private boostDir=new T.Vector3()
  private offer=false
  private onPhotoSpot=false
  private action=''
  private focus?:Spot
  private locked=false
  private changing=false
  private timers:{at:number,done:()=>void}[]=[]
  private walks=new Map<number,{to:T.Vector3,until:number,done:()=>void}>()
  private frameTime=performance.now()
  private tmp=new T.Vector3()
  private zone=''
  constructor(readonly renderer:Renderer,pause:()=>void,debug:boolean,readonly start:Start,
    private finish:(chapter:number)=>void) {
    this.local=new LocalInput(this.camera,pause)
    this.hud=new HUD(this.local,pause)
    if(debug) this.debugEl=element(this.hud.el,'div','debug')
    this.load(start.area)
    this.loop=new Loop(()=>this.tick(),(alpha,dt)=>this.draw(alpha,dt))
    this.resume()
  }

  // ---- areas ----------------------------------------------------------------------------
  private load(id:string) {
    const area=this.area=(areas[id]??areas.trailhead)()
    this.events=this.makeEvents()
    this.scripts=new ScriptRunner(this.events)
    const first=area.spawn[0]
    this.party=[0,1,2,3].map(i=>{
      const at=area.spawn[i]??new T.Vector3(first.x+Math.sin(i*2.1)*1.3,first.y,first.z+Math.cos(i*2.1)*1.3)
      const c=new Character(i,area,i?this.bots[i-1].input:this.local.input,at)
      c.yaw=area.spawnYaw
      return c
    })
    this.trail=new Trail()
    this.trail.record(first)
    if(area.checkpoint.lengthSq()===0) area.checkpoint.copy(first)
    area.physics.step()
    this.ping=area.art.light(0xffed60,1.6)
    this.ping.add(new T.Mesh(new T.TorusGeometry(.19,.043,6,18),new T.MeshBasicMaterial({color:0xffc94c})))
    this.sparkle=new T.Group()
    for(let j=0;j<9;j++) this.sparkle.add(area.art.light(j%2?0xffed5d:0xffffff,.32))
    area.scene.add(this.ping,this.sparkle)
    if(this.debugEl) this.debug=new Debug(this.debugEl,area.scene)
    for(const s of area.spots) if(s.kind==='collectible' && this.found().includes(s.id)) area.deactivate(s.id)
    this.camera.reset(Math.PI-area.spawnYaw)
    this.hud.objective('')
    this.refreshRocks()
    sound.loop('music',area.music)
    sound.loop('ambient',area.ambient)
    this.zone=''
    this.enterZone()
    const chapter=chapterInfo(area.chapter)
    if(this.start.story && chapter) {
      save.chapter=chapter.number
      save.area=id
      persist()
    }
    // A chapter opens with its title card, then the area's own script.
    if(area.startBlack) void this.hud.fade(true,0)
    const intro=this.start.story && chapter?.first===id ?
      this.hud.panel(chapter.card,2800,chapter.title,chapterLabel(chapter.number)) : Promise.resolve()
    const enter=area.enter
    void this.scripts.run(async c=>{
      await intro
      if(enter) await enter(c)
    })
  }
  private unload() {
    this.events.close()
    for(const t of this.timers) t.done()
    for(const w of this.walks.values()) w.done()
    this.timers=[]
    this.walks.clear()
    this.helper=undefined
    this.locked=false
    this.camera.photo=false
    this.camera.follow()
    this.area.dispose()
  }
  /** Track which part of a continuous world the leader is in: what is drawn, heard and saved. */
  private enterZone() {
    const id=this.area.zoneAt(this.party[0].p)
    if(id===this.zone) return
    this.zone=id
    const zone=this.area.enterZone(id)
    if(!zone) return
    if(zone.music!==undefined) sound.loop('music',zone.music)
    if(zone.ambient) sound.loop('ambient',zone.ambient)
    const order=this.area.stages
    if(this.start.story && zone.stage && order.indexOf(zone.stage)>order.indexOf(save.area)) {
      save.area=zone.stage
      persist()
    }
  }
  /** Fade to the next area, or with no id finish the chapter. */
  async gotoArea(id?:string) {
    if(this.changing) return
    this.changing=true
    this.locked=true
    await this.hud.fade(true,700)
    if(!id) return this.finish(this.area.chapter)
    this.unload()
    this.load(id)
    await this.hud.fade(false,700)
    this.changing=false
  }
  private async respawn() {
    if(this.changing) return
    this.changing=true
    await this.hud.fade(true,450)
    const at=this.area.checkpoint
    this.party.forEach((c,i)=>{
      if(c.heldBy) release(c.heldBy)
      release(c)
      c.place(this.tmp.set(at.x+Math.sin(i*2.1)*(i?1.3:0),at.y,at.z+Math.cos(i*2.1)*(i?1.3:0)),this.area.spawnYaw)
    })
    this.trail=new Trail()
    this.trail.record(at)
    this.area.respawned()
    this.camera.reset(Math.PI-this.area.spawnYaw)
    await this.hud.fade(false,450)
    this.changing=false
  }

  // ---- scripting ------------------------------------------------------------------------
  /** Trigger and photo scripts run side by side, so chatter never delays a door. */
  private react(script:Script) {
    script(this.events.context).catch(console.error)
  }
  private wait(ms:number) {
    return new Promise<void>(done=>this.timers.push({at:this.time+ms/1000,done}))
  }
  private walk(id:number,at:Location) {
    return new Promise<void>(done=>{
      this.walks.get(id)?.done()
      this.walks.set(id,{to:new T.Vector3(at.x,at.y,at.z),until:this.time+8,done})
    })
  }
  private makeEvents() {
    const hud=this.hud,camera=this.camera
    return new WorldEvents({
      caption:(text,ms=3200)=>{hud.caption(text,ms/1000);return this.wait(ms)},
      bubble:(id,text,ms)=>{
        const time=ms??1200+text.length*55
        hud.say(id,text,time/1000)
        return this.wait(time)
      },
      hint:(text,ms=4500)=>hud.message(text,ms/1000),
      wait:ms=>this.wait(ms),
      lock:on=>{this.locked=on},
      walkTo:(id,at)=>this.walk(id,at),
      gather:async at=>{
        await Promise.all(this.party.map((_,i)=>this.walk(i,
          {x:at.x+Math.sin(i*1.57+.8)*1.3,y:at.y,z:at.z+Math.cos(i*1.57+.8)*1.3})))
      },
      shake:(ms,strength)=>camera.shake(ms/1000,strength),
      panel:(...args)=>hud.panel(...args),
      fade:(direction,ms)=>hud.fade(direction==='out',ms),
      spawn:entity=>this.area.show(entity.id),
      remove:id=>this.area.hide(id),
      deactivate:id=>this.area.deactivate(id),
      setObjective:text=>hud.objective(text),
      setFlag:key=>{this.flags.add(key)},
      clearFlag:key=>{this.flags.delete(key)},
      waitFor:async(key,ms)=>{
        const end=this.time+ms/1000
        while(!this.flags.has(key) && !this.area.signals.has(key) && this.time<end) await this.wait(250)
      },
      playMusic:(key,fade)=>sound.loop('music',key,fade),
      sfx:key=>sound.sfx(key),
      photo:id=>{
        this.flags.add('photo:'+id)
        if(this.start.story) remember(save.photos,id)
      },
      collect:id=>this.collect(id),
      checkpoint:at=>{this.area.checkpoint.set(at.x,at.y,at.z)},
      respawn:()=>this.respawn(),
      gotoArea:id=>this.gotoArea(id),
      shot:(p,target,ms)=>camera.shot(p,target,ms),
      pan:(p,target,ms)=>camera.shot(p,target,ms),
      follow:yaw=>{
        camera.follow()
        if(yaw!==undefined) camera.reset(yaw)
      },
      emote:(id,name)=>this.emote(this.party[id],name),
      face:(id,name)=>this.party[id].anim.react(name,2),
      ragdoll:id=>this.party[id].flop(),
      debris:(r,rocks=true)=>{
        if(rocks) this.area.debris(r.x,r.z,r.width,r.depth,Math.min(16,Math.round(r.width*r.depth/10)),r.height||7)
        void sound.sfx('crumble')
      },
    })
  }

  // ---- collectibles ---------------------------------------------------------------------
  private found() {
    return save.collectibles[String(this.area.chapter)]??[]
  }
  private refreshRocks() {
    const total=chapterInfo(this.area.chapter)?.rocks??0
    this.hud.rocks(this.found().length,this.start.story?total:0)
  }
  private collect(id:string) {
    const s=this.area.spots.find(s=>s.id===id)
    if(!s?.active) return
    this.area.deactivate(id)
    void sound.sfx('pickup')
    this.sparkle.position.copy(s.at)
    this.sparkTime=.56
    this.party[0].anim.react('happy',1.2)
    if(this.start.story && this.area.chapter) {
      const key=String(this.area.chapter)
      save.collectibles[key]??=[]
      remember(save.collectibles[key],id)
      this.refreshRocks()
      const total=chapterInfo(this.area.chapter)?.rocks??0
      this.hud.message('Pretty rock!   '+this.found().length+' / '+total,2.4)
    } else this.hud.message('Pretty rock!',2)
  }

  // ---- play -----------------------------------------------------------------------------
  private emote(c:Character,name:Emote) {
    if(name==='headlamp') {c.lamp=!c.lamp;return}
    c.emote=c.emote===name && name==='sit'?undefined:name
    c.emoteTime=name==='sit'?Infinity:name==='dance'?5:name==='high-five'?4:2
    if(c.id) return
    if(name==='point') {
      const {lens,forward}=this.camera
      const hit=this.area.physics.ray(lens.position,forward,45)
      this.ping.position.copy(lens.position).addScaledVector(forward,hit?.timeOfImpact??13)
      this.ping.position.y+=.32
      this.pingTime=4
      c.yaw=Math.atan2(forward.x,forward.z)
      sound.sfxAt('bell',this.ping.position)
    }
    let nearest=Infinity,chosen=0
    for(let j=1;j<4;j++) {
      const bot=this.party[j]
      if(bot.doll||bot.heldBy) continue
      if(name==='dance'||name==='wave') this.emote(bot,name)
      const distance=c.p.distanceToSquared(bot.p)
      if(distance<nearest) {nearest=distance;chosen=j}
    }
    if(name==='high-five'&&chosen) this.bots[chosen-1].greeting=4
  }
  private social(c:Character) {
    const i=c.input
    const free=!c.doll && !c.heldBy && !c.held
    if(i.emote&&!c.doll) void this.events.context.emote(c.id,i.emote)
    if(i.shout) {
      this.hud.say(c.id,'HEY!',1.4)
      this.flags.add('shout')
      sound.sfxAt('voices',c.p)
      for(const bot of this.bots) bot.called=3.2
    }
    if(i.photo) this.camera.photo=!this.camera.photo
    if(this.camera.photo) {
      this.shutter ||= i.interact||i.toss
      i.interact=i.toss=false
      for(const friend of this.party) {
        if(!this.camera.visible(friend.p)||friend.doll||friend.heldBy) continue
        friend.yaw=Math.atan2(this.camera.lens.position.x-friend.p.x,this.camera.lens.position.z-friend.p.z)
        if(friend.emoteTime<.15 || !friend.emote) friend.emote=poses[Math.floor(Math.random()*poses.length)]
        friend.emoteTime=.47
        friend.input.x=friend.input.z=0
      }
    }
    // What Interact would do here: an examine spot first, then a boost.
    this.focus=undefined
    this.action=''
    let best=Infinity,onPhoto=false
    for(const s of this.area.spots) {
      if(!s.active) continue
      const d=c.p.distanceTo(s.at)
      if(d>s.radius) continue
      if(s.kind==='collectible') {
        if(!c.doll) this.collect(s.id)
      } else if(s.kind==='photo') onPhoto=true
      else if(d<best) {best=d;this.focus=s;this.action=s.label}
    }
    if(onPhoto && !this.onPhotoSpot) this.hud.message(this.local.input===i && navigator.maxTouchPoints>0 ?
      'Photo spot! Tap the camera, frame your friends, then tap ✋' : 'Photo spot! Press Q, frame your friends, then E to snap',4.5)
    this.onPhotoSpot=onPhoto
    const mark=this.area.boosts.find(b=>c.p.distanceToSquared(b.at)<1.59)
    if(!this.focus && mark && free) this.action='Ask for a boost'
    const onMark=!!mark && free
    if(onMark&&!this.offer) this.hud.say(2,'Need a boost?')
    this.offer=onMark
    if(i.interact && this.focus) {
      const s=this.focus
      if(!s.repeat) this.area.deactivate(s.id)
      if(s.script && !s.running) {
        // Mark it before queuing. A cutscene may still be ahead of us.
        s.running=true
        const done=()=>{s.running=false}
        void this.scripts.run(s.script).then(done,done)
      }
    } else if(i.interact && mark && free) {
      let near=Infinity
      for(const bot of this.party) {
        if(!bot.id||bot.doll||bot.held||bot.heldBy) continue
        const d=bot.p.distanceToSquared(c.p)
        if(d<near) {near=d;this.helper=bot}
      }
      if(this.helper) {
        this.helper.warp(this.tmp.copy(mark.at))
        this.helper.yaw=Math.atan2(mark.dir.x,mark.dir.z)
        this.boostDir.copy(mark.dir)
        take(this.helper,c,true)
        this.boostTimer=.62
        this.hud.say(this.helper.id,'Up you go!',1.1)
      }
    }
    if(this.helper) {
      this.boostTimer-=STEP
      if(!this.helper.held) this.helper=undefined
      else if(this.boostTimer<=0) {
        toss(this.helper,this.boostDir,true)
        this.helper=undefined
      }
    }
    const line=c.deterrent?.line
    if(line && this.time>this.lineTimer) {
      this.hud.say(line[0],line[1],3)
      this.lineTimer=this.time+5
    }
  }
  private triggers() {
    const leader=this.party[0]
    const body=leader.body.collider(0)
    for(const v of this.area.volumes) {
      if(!v.active) continue
      const allowed=!v.when || v.when(this.flags)
      const inside=!leader.doll && allowed && this.area.physics.world.intersectionPair(body,v.collider)
      if(inside && !v.inside) {
        if(v.once) v.active=false
        this.react(v.script)
      }
      v.inside=inside
    }
    if(leader.p.y<this.area.killY) void this.respawn()
    for(const bot of this.party) {
      if(bot.id && bot.p.y<this.area.killY) bot.place(this.tmp.copy(this.trail.back(4)))
    }
  }
  private autopilot() {
    for(const [id,w] of this.walks) {
      const c=this.party[id]
      const dx=w.to.x-c.p.x, dz=w.to.z-c.p.z, d=Math.hypot(dx,dz)
      if(d<.45 || this.time>w.until) {
        c.input.x=c.input.z=0
        this.walks.delete(id)
        w.done()
        continue
      }
      const k=Math.min(1,d)*.8/d
      c.input.x=dx*k
      c.input.z=dz*k
    }
  }
  private tick() {
    this.time+=STEP
    this.camera.autoTurn=save.settings.autoCamera && navigator.maxTouchPoints>0
    this.local.sample()
    const leader=this.party[0]
    if(this.locked) {
      const i=leader.input
      i.x=i.z=0
      i.jump=i.grab=false
      i.clearEdges()
    }
    this.trail.record(leader.p)
    for(let j=1;j<4;j++) {
      const bot=this.party[j]
      this.bots[j-1].update(bot,leader,this.trail,this.time,this.camera.visible(bot.p,1.18))
    }
    // Cutscenes and rides hold everyone still unless a script walks them.
    if(this.locked) for(let j=1;j<4;j++) {
      const i=this.party[j].input
      i.x=i.z=0
      i.jump=i.grab=false
      i.clearEdges()
    }
    this.autopilot()
    if(!this.changing) {
      this.social(leader)
      this.triggers()
      this.enterZone()
    }
    bumps(this.party)
    for(const c of this.party) {
      if(c!==this.helper) grab(c,this.party,this.camera.forward)
      c.tick(this.time)
      c.input.clearEdges()
    }
    if(!this.camera.photo && !leader.slap) for(let j=1;j<4;j++) {
      const b=this.party[j]
      if(!matches(leader,b)) continue
      leader.slap=b.slap=.55
      leader.emoteTime=b.emoteTime=.56
      this.bots[j-1].greeting=0
      this.sparkle.position.lerpVectors(leader.p,b.p,.5).y+=.47
      this.sparkTime=.82
      leader.anim.react('laugh',.85)
      b.anim.react('laugh',.85)
      break
    }
    if(this.sparkTime>.56 && this.sparkTime-STEP<=.56) sound.sfxAt('pickup',this.sparkle.position)
    this.sparkTime-=STEP
    this.pingTime-=STEP
    for(let n=this.timers.length-1;n>=0;n--) {
      const t=this.timers[n]
      if(t.at>this.time) continue
      this.timers.splice(n,1)
      t.done()
    }
    this.area.held=this.locked
    this.area.step(this.time,this.party)
    for(const script of this.area.alerts.splice(0)) this.react(script)
    this.area.physics.step()
  }
  private draw(alpha:number,dt:number) {
    const {camera,area,party,renderer}=this
    for(const c of party) c.draw(alpha,this.time)
    camera.update(dt,party[0],area.physics)
    sound.listener(camera.lens.position,camera.forward)
    area.draw(alpha,this.time,camera.lens.position,party[0].p)
    this.ping.visible=this.pingTime>0
    this.ping.quaternion.copy(camera.lens.quaternion)
    this.sparkle.visible=this.sparkTime>0&&this.sparkTime<.56
    if(this.sparkle.visible) {
      const r=(.56-this.sparkTime)*1.48
      for(let i=0;i<this.sparkle.children.length;i++) {
        const s=this.sparkle.children[i]
        s.position.set(r*Math.sin(i*7),r*Math.cos(i*7),r*Math.sin(i*4))
        s.scale.setScalar(this.sparkTime*.76)
      }
    }
    const gl=renderer.gl
    gl.render(area.scene,camera.lens)
    if(this.shutter) {
      this.shutter=false
      void capture(gl.domElement).then(()=>this.hud.message('Saved to photo album'),()=>this.hud.message('Album storage unavailable'))
      void sound.sfx('shutter')
      camera.photo=false
      const spot=area.spots.find(s=>s.active && s.kind==='photo' && party[0].p.distanceTo(s.at)<s.radius+.4)
      if(spot) {
        area.deactivate(spot.id)
        void this.events.context.photo(spot.id)
        setTimeout(()=>this.hud.message('Group photo: '+spot.label,3),900)
        if(spot.script) this.react(spot.script)
      }
    }
    this.hud.update(dt,party,camera,this.action)
    const now=performance.now()
    this.debug?.update((now-this.frameTime)/1000,area.physics,gl)
    this.frameTime=now
  }
  pause() {
    this.loop.stop()
    this.local.pause()
    this.hud.el.hidden=true
    sound.pause(true)
  }
  resume() {
    this.frameTime=performance.now()
    this.hud.el.hidden=false
    this.local.active=true
    sound.pause(false)
    this.loop.start()
  }
  dispose() {
    this.loop.stop()
    this.local.dispose()
    this.hud.el.remove()
    this.events.close()
    this.area.dispose()
  }
}
