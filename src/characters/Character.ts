import R from '@dimforge/rapier3d-compat'
import * as T from 'three'
import { MOVE, STEP } from '../config'
import { down, Group, type Motion, solid } from '../physics/World'
import { Ragdoll } from '../physics/Ragdoll'
import { Jump, steer } from './movement'
import { Animator } from './Animator'
import { Rig } from './Rig'
import type { Deterrent, Kit, Ledge, Loose, Water } from '../world/Kit'
import type { Intent } from '../controllers/InputSource'
import { angleDelta, type Emote } from '../social/Emotes'
import { sound, impact } from '../game/systems/Audio'

const foot=new R.Ball(.273)
// The top of a crouched capsule, swept up to where a standing one would reach.
const head=new R.Ball(.28)
const skyward={x:0,y:1,z:0}
const along=new T.Vector3()
/** Make sure velocity carries at least `flow` along its direction (currents, deterrents). */
function push(v:T.Vector3,flow:T.Vector3) {
  const speed=flow.length()
  along.copy(flow).divideScalar(speed||1)
  const current=v.x*along.x+v.z*along.z
  if(current<speed) {
    v.x+=along.x*(speed-current)
    v.z+=along.z*(speed-current)
  }
}
const zero=new T.Vector3()
/**
 * A headlamp's brightness this frame (0 … 1): its battery `power`, blinking off for a moment now
 * and then when it is weak (more often when the area makes lamps `flicker`). Full power is a steady 1.
 */
export function headlamp(power:number,flicker:number,t:number,id:number) {
  if(power<=0) return 0
  if(power>=1) return 1
  const chance=Math.min(.6,(1-power)*.18+Math.max(0,flicker)*.3)
  const roll=Math.sin((Math.floor(t*7)+id*131)*12.9898)*43758.5453
  return roll-Math.floor(roll)<chance?0:power*(.9+.1*Math.sin(t*23+id*2))
}
export class Character {
  readonly motion:Motion
  readonly rig:Rig
  readonly anim:Animator
  private shadow:(p:T.Vector3)=>void
  private probe=new T.Vector3()
  private dir=new T.Vector3()
  private jump=new Jump()
  private peak=0
  /** Seconds left of a hop out of the water, while the water lets go of you. */
  private leap=0
  /** How long a swimmer or blocked wader has been pushing into a reachable bank. */
  private reach=0
  private lastSpeed=0
  private footsteps=0
  private crouched=false
  /** Crouched right now: crouch is held, or the ceiling is still too low to stand up. */
  get crouching() { return this.crouched }
  yaw=Math.PI
  turn=0
  acceleration=0
  grounded=false
  swimming=false
  lamp=true
  dark=false
  deterrent?:Deterrent
  pool?:Water
  landing=0
  immunity=0
  emote?:Emote
  emoteTime=0
  slap=0
  doll?:Ragdoll
  held?:Character|Loose
  heldBy?:Character
  lifting=false
  hanging?:Ledge
  joint?:R.ImpulseJoint
  constructor(readonly id:number,readonly area:Kit,readonly input:Intent,spawn:T.Vector3) {
    this.rig=new Rig(id,area.art,area.scene)
    this.anim=new Animator(this.rig)
    this.shadow=area.art.blob(area.scene,area.physics,1.18)
    this.motion=area.physics.create(R.RigidBodyDesc.dynamic().lockRotations().setCcdEnabled(true)
      .setTranslation(spawn.x,spawn.y,spawn.z),
      R.ColliderDesc.capsule(MOVE.half-MOVE.radius,MOVE.radius).setMass(14).setFriction(0),Group.character)
    this.peak=spawn.y
    if(id) this.yaw=0
  }
  get body() {return this.motion.body}
  get p() {return (this.doll?.parts[0]??this.motion).p}
  get v() {return (this.doll?.parts[0]??this.motion).v}
  warp(to:T.Vector3) {
    this.body.setTranslation(to,true)
    this.body.setLinvel(zero,true)
    this.motion.reset()
    this.peak=to.y
    this.grounded=false
  }
  /** Put a friend somewhere at once, standing, whatever they were doing. */
  place(to:T.Vector3,yaw=this.yaw) {
    if(this.doll) {
      this.doll.dispose()
      this.doll=undefined
      this.body.setEnabled(true)
    }
    this.hanging=this.emote=undefined
    this.warp(to)
    this.yaw=yaw
  }
  flop(velocity=this.v) {
    if(this.doll || this.held || this.heldBy) return
    this.hanging=this.emote=undefined
    this.body.setEnabled(false)
    this.doll=new Ragdoll(this.area.physics,this.rig,this.p,velocity,this.yaw)
    sound.sfxAt('land',this.p)
    if(!this.id) impact(true)
  }
  private recover() {
    const pos=this.probe.copy(this.p)
    pos.y+=.68
    const hit=this.area.physics.ray(pos,down,1.63)
    if(hit) pos.y+=MOVE.half+.04-hit.timeOfImpact
    this.doll!.dispose()
    this.doll=undefined
    this.body.setEnabled(true)
    this.warp(pos)
    this.anim.shake=.45
    this.anim.squash.v=3.4
    this.anim.react('dizzy',.55)
    this.immunity=.88
  }
  private stepUp(dx:number,dz:number) {
    const {physics}=this.area
    const p=this.probe.copy(this.p)
    p.y-=MOVE.half-.055
    this.dir.set(dx,0,dz).normalize()
    const obstacle=physics.ray(p,this.dir,.39)
    if(!obstacle || obstacle.normal.y>=MOVE.slopeCos) return
    p.addScaledVector(this.dir,.4)
    p.y+=MOVE.step
    const top=physics.ray(p,down,MOVE.step)
    if(top && top.normal.y>=MOVE.slopeCos && top.timeOfImpact>0) {
      const lift=MOVE.step+.055-top.timeOfImpact
      p.copy(this.p)
      p.y+=lift
      this.body.setTranslation(p,true)
    }
  }
  /** Room to stand up here: letting go of crouch under a low ceiling keeps you crawling until clear. */
  private headroom() {
    const {p}=this
    return !this.area.physics.cast({x:p.x,y:p.y+.108,z:p.z},skyward,head,.18,solid,this.body)
  }
  /** Probe straight into a steep face, or along the input on an uneven shore. */
  private bankDirection(dx:number,dz:number) {
    const speed=Math.hypot(dx,dz)
    if(speed<=.6) return
    const into=this.dir.set(dx,0,dz).divideScalar(speed)
    const from=this.probe.copy(this.p)
    from.y+=MOVE.step-MOVE.half
    const face=this.area.physics.ray(from,into,1.5,solid,this.body)
    const steep=face && face.normal.y<MOVE.slopeCos
    if(steep) into.set(-face.normal.x,0,-face.normal.z).normalize()
    const intended=dx*into.x+dz*into.z
    if(intended<=.3*speed) return
    if(!this.swimming) {
      // Check the last physics step before steering. Sliding along a face isn't progress up it.
      const v=this.v
      if(this.grounded && v.y>.05 && this.acceleration>0) return
      const actual=steep?v.dot(into):Math.hypot(v.x,v.z)
      if(actual>=.4*intended) return
    }
    return into
  }
  /** Return the launch velocity once a reachable bank has been in range long enough. */
  private climbOut(dx:number,dz:number,pressed:boolean) {
    const into=this.bankDirection(dx,dz)
    if(into) {
      const level=this.pool!.level,feet=this.p.y-MOVE.half
      for(const distance of [.72,1.10,1.50]) {
        const from=this.probe.copy(this.p).addScaledVector(into,distance)
        from.y=level+1.35
        const hit=this.area.physics.ray(from,down,2.4,solid,this.body)
        if(!hit) break
        const top=from.y-hit.timeOfImpact
        if(top>level+1) break
        if(hit.normal.y<MOVE.slopeCos) continue
        // Don't reach past a walkable step on a beach to launch towards higher ground.
        if(top<=feet+MOVE.step) break
        this.reach+=STEP
        if(this.reach<.12 && !pressed) return
        // Cover the distance in 0.3 s, allowing for air steering during the 0.4 s leap.
        into.multiplyScalar(distance/.3)
        into.y=T.MathUtils.clamp(Math.sqrt(2*MOVE.gravity*(top+.2-feet)),3.5,7.6)
        return into
      }
    }
    this.reach=0
  }
  tick(t:number) {
    const {physics}=this.area
    const {input,v,p,anim}=this
    this.immunity-=STEP
    this.slap=Math.max(0,this.slap-STEP)
    this.emoteTime-=STEP
    this.landing*=.89
    if(this.doll) {
      this.reach=0
      if(this.doll.tick()) this.recover()
      return
    }
    if(this.emoteTime<=0 || input.pressed || Math.hypot(input.x,input.z)>.1) this.emote=undefined
    const collider=this.body.collider(0)
    const crouch=input.crouch || (this.crouched && !this.headroom())
    if(this.crouched!==crouch) {
      this.crouched=crouch
      const delta=this.crouched?.081:0
      collider.setHalfHeight(MOVE.half-MOVE.radius-delta)
      collider.setTranslationWrtParent({x:0,y:-delta,z:0})
    }
    this.deterrent=undefined
    for(const d of this.area.deterrents) {
      if(d.active && physics.world.intersectionPair(collider,d.collider)) {this.deterrent=d;break}
    }
    this.dark=!!this.deterrent?.dark
    if(this.heldBy || this.hanging) {
      this.reach=0
      this.peak=p.y
      if(this.hanging) this.body.setLinvel(zero,true)
      anim.update(this,t)
      return
    }
    const old=this.grounded,wasWet=this.swimming
    this.probe.copy(p).y-=MOVE.half-.32
    const hit=physics.cast(this.probe,down,foot,.123,solid,this.body)
    const ground=hit && hit.normal1.y>=MOVE.slopeCos ? hit : undefined
    // Even a face too steep to stand on tells us how deep the water is.
    const bed=hit?.witness1.y??-Infinity
    this.swimming=false
    this.pool=undefined
    if(this.leap>0) {
      this.leap-=STEP
      if(this.leap<=0) collider.setFrictionCombineRule(R.CoefficientCombineRule.Average)
    } else for(const water of this.area.water) {
      if(p.y<water.level+.31 && physics.world.intersectionPair(collider,water.collider)) {
        this.pool=water
        // A swimmer needs slightly shallower water to stand than a walker needs to keep wading.
        this.swimming=bed<water.level-(wasWet ? .5 : .55)
      }
    }
    if(!this.pool || this.swimming!==wasWet) this.reach=0
    if(this.swimming&&!wasWet) sound.sfxAt('splash',p)
    this.grounded=!this.swimming && !!ground && v.y<1.35
    if (this.grounded && !old) {
      const drop=this.peak-p.y
      this.landing=Math.max(0,drop-1.46)
      if(drop>.32) {
        anim.squash.v=-Math.min(9,3+drop)
        sound.sfxAt('land',p)
        if(!this.id) impact(drop>3)
      }
      if(ground && this.area.bouncy.has(ground.collider.handle)) {
        v.y=MOVE.bounce
        this.grounded=false
        anim.squash.v=-9
        this.area.boing=.72
        sound.sfxAt('bell',p)
      } else if(drop>MOVE.fall && this.immunity<=0 && !this.held) {
        this.flop()
        return
      }
    }
    if(this.grounded||this.swimming) this.peak=p.y
    else this.peak=Math.max(this.peak,p.y)
    const speed=this.swimming?MOVE.swim:this.crouched||input.slow?MOVE.sneak:MOVE.run
    const dx=input.x*speed,dz=input.z*speed
    this.turn=0
    if(dx*dx+dz*dz>.01) {
      this.turn=angleDelta(Math.atan2(dx,dz),this.yaw)
      this.yaw+=this.turn*.245
      if(this.grounded) this.stepUp(dx,dz)
    }
    const hop=this.swimming && input.pressed
    const climb=this.pool && this.climbOut(dx,dz,hop)
    // On a moving platform (a raft, a lift) steer relative to it, so standing still rides along.
    const base=this.grounded?ground?.collider.parent():undefined
    const carry=base?.isKinematic()?base.linvel():undefined
    const cx=carry?.x??0,cz=carry?.z??0
    v.x=steer(v.x-cx,dx,this.grounded||this.swimming)+cx
    v.z=steer(v.z-cz,dz,this.grounded||this.swimming)+cz
    if(climb || hop) {
      // Haul out onto the bank (or a little hop when there is none).
      if(climb) v.copy(climb)
      else {
        v.y=MOVE.jump*.8
        if(dx*dx+dz*dz>.36) {
          const k=Math.max(2.4,Math.hypot(v.x,v.z))/Math.hypot(dx,dz)
          v.x=dx*k
          v.z=dz*k
        }
      }
      this.swimming=false
      this.grounded=false
      this.leap=.4
      this.reach=0
      // Slide up the bank's face instead of sticking to it while pressing forward.
      collider.setFrictionCombineRule(R.CoefficientCombineRule.Min)
      anim.squash.v=5.4
      sound.sfxAt('splash',p)
    } else if(this.swimming) {
      const water=this.pool!
      v.y=T.MathUtils.clamp((water.level+.11-p.y)*9+.25+Math.sin(t*4)*.17,-2.8,3.5)
      if(water.current) push(v,water.current)
    } else {
      const vy=this.jump.update(this.grounded,input.pressed,input.jump,v.y)
      if(vy===MOVE.jump) {
        anim.squash.v=5.4
        this.grounded=false
        sound.sfxAt('jump',p)
        if(!this.id) impact()
      }
      v.y=vy
    }
    const d=this.deterrent
    if(d) {
      push(v,d.push)
      if(d.dark) this.yaw+=angleDelta(Math.atan2(d.push.x,d.push.z),this.yaw)*.25
    }
    const current=Math.hypot(v.x,v.z)
    this.acceleration=(current-this.lastSpeed)*10
    this.lastSpeed=current
    this.footsteps+=current*STEP
    if(!this.id && this.grounded && current>.42 && this.footsteps>1.61) {
      sound.sfxAt('step',p)
      this.footsteps=0
    }
    this.body.setLinvel(v,true)
    anim.update(this,t)
  }
  draw(alpha:number,t:number) {
    if(this.doll) this.doll.render(alpha)
    else {
      this.motion.interpolate(this.rig.root,alpha)
      this.rig.root.rotation.y=this.yaw
    }
    const power=this.lamp && (!this.dark||Math.sin(t*41+this.id)>.1) ?
      headlamp(this.area.lamps[this.id]??1,this.area.flicker,t,this.id) : 0
    this.rig.lighting(power)
    this.shadow(this.doll?this.rig.parts[0].position:this.rig.root.position)
  }
}
