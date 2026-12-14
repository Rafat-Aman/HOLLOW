import { Vector3 } from 'three'
import { STEP } from '../config'
import { angleDelta } from '../social/Emotes'
import type { Character } from '../characters/Character'
import { Intent } from './InputSource'

export class Trail {
  private crumbs=Array.from({length:96},()=>new Vector3())
  private end=0
  size=0
  record(p:Vector3) {
    if(this.size && this.back(0).distanceToSquared(p)<.25) return
    this.end=(this.end+1)%this.crumbs.length
    this.crumbs[this.end].copy(p)
    this.size=Math.min(this.size+1,this.crumbs.length)
  }
  back(n:number) {
    return this.crumbs[(this.end-Math.min(n,this.size-1)+this.crumbs.length)%this.crumbs.length]
  }
  next(p:Vector3,spacing:number) {
    let closest=spacing,best=Infinity
    for(let j=spacing;j<this.size;j++) {
      const d=p.distanceToSquared(this.back(j))
      if(d<best) {closest=j;best=d}
    }
    return this.back(Math.max(spacing,closest-2))
  }
}
export function catchUp(visible:boolean,stuck:number,distance:number) {
  return !visible && (stuck>3 || distance>20)
}
export function needsJump(rise:number,blocked:number) {return rise>.36 || blocked>.55}

export class BotController {
  readonly input=new Intent()
  private stuck=0
  private idle=0
  private goal=new Vector3()
  private delta=new Vector3()
  private cooldown=0
  called=0
  greeting=0
  update(bot:Character,leader:Character,trail:Trail,t:number,visible:boolean) {
    const i=this.input
    i.x=i.z=0
    i.jump=false
    this.cooldown-=STEP
    this.called-=STEP
    this.greeting-=STEP
    i.crouch=leader.input.crouch
    bot.lamp=leader.lamp
    if(bot.doll||bot.heldBy||bot.held) { this.stuck=0;return }
    const d=bot.p.distanceTo(leader.p)
    this.idle=Math.hypot(leader.v.x,leader.v.z)<.3 ? this.idle+STEP : 0
    if(catchUp(visible,this.stuck,d) && d>3 && !leader.doll) {
      const at=trail.back(2+bot.id*2)
      bot.warp(this.goal.copy(at).addScalar(0))
      this.stuck=0
      return
    }
    const five=this.greeting>0 && leader.emote==='high-five'
    if(five) {
      this.goal.set(Math.sin(leader.yaw),0,Math.cos(leader.yaw)).multiplyScalar(.94).add(leader.p)
    } else if(this.called>0 || (this.idle>.75 && d<5)) {
      const angle=leader.yaw+(bot.id-2)*1.34+.35*Math.sin(t*.78+bot.id)
      const r=this.called>0?1.24:1.89+.51*Math.sin(t*1.15+bot.id)
      this.goal.set(Math.sin(angle)*r,0,Math.cos(angle)*r).add(leader.p)
    } else this.goal.copy(trail.next(bot.p,bot.id*2+1))
    const dir=this.delta.subVectors(this.goal,bot.p)
    const rise=dir.y
    dir.y=0
    const distance=dir.length()
    const near=five?.16:.49
    if(distance>near && !(bot.slap>0) && (d>1.12||five||this.called>0)) {
      const speed=Math.min(d>7?1:.865,distance*.91+(five?.15:0))
      dir.multiplyScalar(speed/distance)
      i.x=dir.x
      i.z=dir.z
      this.stuck=Math.hypot(bot.v.x,bot.v.z)<.36 ? this.stuck+STEP : 0
      if(bot.grounded && this.cooldown<=0 && needsJump(rise,this.stuck)) {
        i.pressed=true
        this.cooldown=.89
      }
    } else {
      this.stuck=0
      const watch=this.idle>3&&!five&&Math.sin(t*.72+bot.id)>.58?bot.area.boosts[0]?.at??leader.p:leader.p
      bot.yaw+=angleDelta(Math.atan2(watch.x-bot.p.x,watch.z-bot.p.z),bot.yaw)*.28
      if(five && !bot.slap) {bot.emote='high-five';bot.emoteTime=.55}
    }
    i.jump=this.cooldown>.46
  }
}
