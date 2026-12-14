import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { CAMERA } from '../config'
import { Group, type Physics } from '../physics/World'
import type { Character } from '../characters/Character'
import { angleDelta } from '../social/Emotes'
import type { Location } from '../game/systems/Script'

export class Camera {
  readonly lens=new T.PerspectiveCamera(54,1,.055,150)
  readonly forward=new T.Vector3(0,0,-1)
  private sphere=new R.Ball(.204)
  private pivot=new T.Vector3()
  private offset=new T.Vector3()
  private goal=new T.Vector3()
  private ndc=new T.Vector3()
  private distance=CAMERA.distance
  private idle=0
  private started=false
  private shotState?:{p:Location,target:Location,start:T.Vector3,from:T.Vector3,duration:number,time:number}
  yaw=0
  pitch=.245
  photo=false
  /** Swing the view toward sideways movement (touch players have one thumb for walking). */
  autoTurn=false
  private quake=0
  private quakeLength=1
  private quakeStrength=0
  /** Rumble the view for `seconds`, fading out. */
  shake(seconds:number,strength:number) {
    this.quake=this.quakeLength=seconds
    this.quakeStrength=strength
  }
  look(x:number,y:number) {
    this.yaw+=x
    this.pitch=T.MathUtils.clamp(this.pitch+y,CAMERA.minPitch,CAMERA.maxPitch)
    this.idle=0
  }
  shot(p:Location,target:Location,ms=0) {
    this.shotState={p,target,start:this.lens.position.clone(),from:this.forward.clone().add(this.lens.position),duration:ms/1000,time:0}
  }
  follow() {this.shotState=undefined}
  /** Snap to the leader next frame (new area, respawn). */
  reset(yaw=this.yaw) {
    this.started=false
    this.yaw=yaw
    this.pitch=.245
    this.quake=0
  }
  visible(p:T.Vector3,limit=1) {
    this.ndc.copy(p).project(this.lens)
    return Math.abs(this.ndc.x)<=limit && Math.abs(this.ndc.y)<=limit && Math.abs(this.ndc.z)<1
  }
  update(dt:number,c:Character,physics:Physics) {
    const cam=this.lens
    const aspect=innerWidth/innerHeight
    const fov=(this.photo?44:54)+Math.min(8,c.landing*1.6)
    if(cam.aspect!==aspect||cam.fov!==fov) {
      cam.aspect=aspect
      cam.fov=fov
      cam.updateProjectionMatrix()
    }
    const s=this.shotState
    if(s) {
      s.time+=dt
      const mix=s.duration?T.MathUtils.smoothstep(s.time/s.duration,0,1):1
      cam.position.lerpVectors(s.start,s.p as T.Vector3,mix)
      cam.lookAt(this.goal.lerpVectors(s.from,s.target as T.Vector3,mix))
    } else {
      this.idle+=dt
      if(this.idle>CAMERA.delay && c.input.z*Math.cos(this.yaw)-c.input.x*Math.sin(this.yaw)<-.15 && !this.photo) {
        this.yaw+=angleDelta(Math.PI-c.yaw,this.yaw)*(1-Math.exp(-dt*2.2))
        this.pitch+=(.22-this.pitch)*(1-Math.exp(-dt*1.4))
      } else if(this.autoTurn && this.idle>.35 && !this.photo) {
        const side=c.input.x*Math.cos(this.yaw)+c.input.z*Math.sin(this.yaw)
        this.yaw+=side*CAMERA.turn*dt
      }
      const sin=Math.sin(this.yaw),cos=Math.cos(this.yaw)
      const crouch=c.input.crouch
      this.goal.copy(c.doll?c.rig.parts[0].position:c.rig.root.position)
      this.goal.y+=crouch?.29:.48
      if(!this.started) this.pivot.copy(this.goal)
      this.started=true
      this.pivot.lerp(this.goal,1-Math.exp(-dt*22))
      const range=this.photo?5.4:crouch?CAMERA.crouch:CAMERA.distance
      this.forward.set(sin*Math.cos(this.pitch),-Math.sin(this.pitch),-cos*Math.cos(this.pitch))
      const shoulder=this.photo?0:.43
      this.offset.set(cos*shoulder,0,sin*shoulder).addScaledVector(this.forward,-range)
      const desired=this.offset.length()
      this.offset.normalize()
      const hit=physics.cast(this.pivot,this.offset,this.sphere,desired,Group.camera)
      const safe=hit?Math.max(.08,hit.time_of_impact-.045):desired
      this.distance=T.MathUtils.damp(this.distance,safe,safe<this.distance?23:5.6,dt)
      if(hit) this.distance=Math.min(this.distance,safe)
      cam.position.copy(this.pivot).addScaledVector(this.offset,this.distance)
      cam.lookAt(this.goal.copy(cam.position).add(this.forward))
      c.rig.root.visible=this.distance>.67
    }
    if(this.quake>0) {
      this.quake-=dt
      const k=this.quakeStrength*Math.max(0,this.quake/this.quakeLength)
      cam.position.x+=(Math.random()-.5)*k
      cam.position.y+=(Math.random()-.5)*k
      cam.rotation.z+=(Math.random()-.5)*k*.15
    }
    cam.updateMatrixWorld()
    cam.getWorldDirection(this.forward)
  }
}
