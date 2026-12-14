import * as T from 'three'
import { STEP } from '../config'
import { Camera } from '../render/Camera'
import { Debug,type Renderer } from '../render/Renderer'
import { disposeScene } from '../render/Art'
import { Trailhead } from '../world/Trailhead'
import { Character } from '../characters/Character'
import { Loop } from '../core/Loop'
import { HUD } from '../ui/HUD'
import { element } from '../ui/dom'
import { LocalInput } from '../controllers/LocalInput'
import { BotController,Trail } from '../controllers/BotController'
import { sound } from './systems/Audio'
import { bumps, grab, take, toss } from '../social/Grab'
import { matches,type Emote } from '../social/Emotes'
import { capture } from './PhotoAlbum'
import { ScriptRunner, WorldEvents } from './systems/Script'

const north=new T.Vector3(0,0,-1)
const poses:Emote[]=['wave','dance','high-five']
export class Game {
  readonly area=new Trailhead()
  readonly camera=new Camera()
  readonly party:Character[]=[]
  readonly local:LocalInput
  readonly hud:HUD
  readonly loop:Loop
  readonly scripts:ScriptRunner
  readonly bots=[new BotController(),new BotController(),new BotController()]
  readonly trail=new Trail()
  readonly debug?:Debug
  private time=0
  private ping=this.area.art.light(0xffed60,1.6)
  private pingTime=0
  private sparkle=new T.Group()
  private sparkTime=0
  private shutter=false
  private darkTimer=0
  private boostTimer=0
  private helper?:Character
  private offer=false
  private frameTime=performance.now()
  private tmp=new T.Vector3()
  constructor(readonly renderer:Renderer,pause:()=>void,debug:boolean) {
    this.local=new LocalInput(this.camera,pause)
    this.hud=new HUD(this.local,pause)
    const spots=[[0,16],[-1.35,14.7],[.22,14.29],[1.83,15]]
    spots.forEach(([x,z],id)=>{
      this.party.push(new Character(id,this.area,id?this.bots[id-1].input:this.local.input,new T.Vector3(x,.64,z)))
    })
    this.trail.record(this.party[0].p)
    this.area.physics.step()
    const ring=new T.Mesh(new T.TorusGeometry(.19,.043,6,18),new T.MeshBasicMaterial({color:0xffc94c}))
    this.ping.add(ring)
    for(let j=0;j<9;j++) this.sparkle.add(this.area.art.light(j%2?0xffed5d:0xffffff,.32))
    this.area.scene.add(this.ping,this.sparkle)
    if(debug) this.debug=new Debug(element(this.hud.el,'div','debug'),this.area.scene)
    this.scripts=new ScriptRunner(new WorldEvents({
      bubble:(id,text,ms)=>this.hud.say(id,text,(ms??2300)/1000),
      hint:(text,ms)=>this.hud.message(text,(ms??2300)/1000),
      playMusic:(key,fade)=>sound.loop('music',key,fade),
      sfx:key=>sound.sfx(key),
      shot:(p,target)=>this.camera.shot(p,target),
      pan:(p,target,ms)=>this.camera.shot(p,target,ms),
      follow:()=>this.camera.follow(),
      emote:(id,name)=>this.emote(this.party[id],name),
      face:(id,name)=>this.party[id].anim.react(name,2),
      ragdoll:id=>this.party[id].flop(),
    }))
    void this.scripts.run(async ctx=>{
      await ctx.playMusic('explore')
      await ctx.bubble(1,'Last one across gets the wet socks!')
    })
    sound.loop('ambient','forest')
    this.loop=new Loop(()=>this.tick(),(alpha,dt)=>this.draw(alpha,dt))
    this.resume()
  }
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
    if(i.emote&&!c.doll) void this.scripts.events.context.emote(c.id,i.emote)
    if(i.shout) {
      this.hud.say(c.id,'HEY!',1.4)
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
    const onMark=c.p.distanceToSquared(this.area.boost)<1.59 && !c.doll && !c.heldBy && !c.held
    if(onMark&&!this.offer) this.hud.say(2,'Need a boost?')
    this.offer=onMark
    if(onMark&&i.interact) {
      let best=Infinity
      for(const bot of this.party) {
        if(!bot.id||bot.doll||bot.held||bot.heldBy) continue
        const d=bot.p.distanceToSquared(c.p)
        if(d<best) {best=d;this.helper=bot}
      }
      if(this.helper) {
        this.helper.warp(this.tmp.copy(this.area.boost))
        this.helper.yaw=Math.PI
        take(this.helper,c,true)
        this.boostTimer=.62
        this.hud.say(this.helper.id,'Up you go!',1.1)
      }
    }
    if(this.helper) {
      this.boostTimer-=STEP
      if(!this.helper.held) this.helper=undefined
      else if(this.boostTimer<=0) {
        toss(this.helper,north,true)
        this.helper=undefined
      }
    }
    if(c.dark && this.time>this.darkTimer) {
      this.hud.say(1,'Nope. Not going in there yet.',3)
      this.darkTimer=this.time+5
    }
  }
  private tick() {
    this.time+=STEP
    this.local.sample()
    const leader=this.party[0]
    this.trail.record(leader.p)
    for(let j=1;j<4;j++) {
      const bot=this.party[j]
      this.bots[j-1].update(bot,leader,this.trail,this.time,this.camera.visible(bot.p,1.18))
    }
    this.social(leader)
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
    }
    this.hud.update(dt,party,camera,this.offer)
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
    this.scripts.events.close()
    disposeScene(this.area.scene)
    this.area.physics.world.free()
  }
}
