import * as T from 'three'
import { texture } from '../render/Art'
import { Group, type Physics } from '../physics/World'

/** What area logic needs to know about a friend. */
export interface Actor { p:T.Vector3, input:{crouch:boolean}, doll?:unknown }

export interface GuardOptions {
  /** Patrol points [x, z] walked back and forth; one point stands guard there. */
  path:[number,number][]
  speed?:number
  /** Sight range in metres (crouching friends are seen at 55% of it). */
  range?:number
  /** Half the cone of sight, radians. */
  angle?:number
  /** Seconds standing at each end of the path. */
  wait?:number
  /** How far the guard sweeps its look while standing, radians each side. */
  look?:number
  /** Facing (yaw) while standing at a one-point post. */
  yaw?:number
}

export const SIGHT={eye:1.6,chest:.75,crouchChest:.45,crouchRange:.55,fill:1.4,drain:.7}

type Point={x:number,z:number}
interface Investigation {
  at:Point, home:T.Vector3, yaw:number
  phase:'approach'|'search'|'return', elapsed:number
}

export function hears(guard:Point,at:Point,radius:number) {
  return Math.hypot(at.x-guard.x,at.z-guard.z)<=radius
}

/**
 * Whether a target is inside a guard's cone (ignoring walls): within `range` (scaled down for
 * a crouching target) and within `angle` of the guard's facing. Yaw 0 faces +z, as friends do.
 */
export function inCone(guard:{x:number,z:number},yaw:number,target:{x:number,z:number},range:number,angle:number,crouching:boolean) {
  const dx=target.x-guard.x,dz=target.z-guard.z
  const distance=Math.hypot(dx,dz)
  const reach=range*(crouching?SIGHT.crouchRange:1)
  if(distance>reach) return false
  if(distance<.6) return true
  const off=Math.atan2(dx,dz)-yaw
  return Math.abs(Math.atan2(Math.sin(off),Math.cos(off)))<=angle
}

const marks=new Map<string,T.Texture>()
function mark(text:string,color:string) {
  let map=marks.get(text)
  if(!map) {
    map=texture('',(c,w,h)=>{
      c.font=`900 ${h*.8}px sans-serif`
      c.textAlign='center'
      c.textBaseline='middle'
      c.lineWidth=h*.12
      c.strokeStyle='#2a1d12'
      c.strokeText(text,w/2,h*.55)
      c.fillStyle=color
      c.fillText(text,w/2,h*.55)
    },64)
    marks.set(text,map)
  }
  return map
}

/** A patrolling lizard guard with a visible cone of lantern light that spots the leader. */
export class Guard {
  readonly p=new T.Vector3()
  yaw=0
  /** 0 … 1: how close the guard is to raising the alarm. */
  meter=0
  readonly sprite:T.Sprite
  private map:T.Texture
  private cone:T.Mesh
  private coneMat:T.MeshBasicMaterial
  private marker:T.Sprite
  private points:T.Vector3[]
  private target=1
  private dir=1
  private timer=0
  private base=0
  private walking=false
  private detour?:Investigation
  private range:number
  private angle:number
  private ray=new T.Vector3()
  private from=new T.Vector3()
  constructor(root:T.Object3D,private physics:Physics,private height:(x:number,z:number)=>number,readonly o:GuardOptions) {
    this.points=o.path.map(([x,z])=>new T.Vector3(x,height(x,z),z))
    this.p.copy(this.points[0])
    this.range=o.range??8
    this.angle=o.angle??.62
    this.yaw=this.base=o.yaw??(this.points.length>1?Math.atan2(this.points[1].x-this.p.x,this.points[1].z-this.p.z):0)
    if(this.points.length<2) this.target=0
    this.map=texture('lizard_guard',()=>{},864,192)
    this.map.repeat.set(1/6,1)
    this.sprite=new T.Sprite(new T.SpriteMaterial({map:this.map,alphaTest:.4}))
    this.sprite.scale.set(1.5,2,1)
    this.coneMat=new T.MeshBasicMaterial({color:0xffcf6a,transparent:true,opacity:.17,depthWrite:false,side:T.DoubleSide,
      polygonOffset:true,polygonOffsetFactor:-3})
    this.cone=new T.Mesh(new T.CircleGeometry(this.range,24,-this.angle,this.angle*2).rotateX(-Math.PI/2),this.coneMat)
    this.marker=new T.Sprite(new T.SpriteMaterial({map:mark('?','#ffe27a'),depthTest:false,transparent:true}))
    this.marker.visible=false
    root.add(this.sprite,this.cone,this.marker)
  }
  investigate(at:Point) {
    const previous=this.detour
    if(previous && Math.hypot(at.x-previous.at.x,at.z-previous.at.z)<2) return
    // New sounds can redirect the guard. Keep the original patrol point and facing.
    this.detour={at:{x:at.x,z:at.z},home:previous?.home??this.p.clone(),yaw:previous?.yaw??this.yaw,
      phase:'approach',elapsed:0}
  }
  /** Watch the leader even off patrol. Returns true the moment the alarm goes up. */
  update(dt:number,leader:Actor|undefined) {
    if(this.detour) this.followNoise(dt,this.detour)
    else this.patrol(dt)
    if(!leader || leader.doll) {this.meter=Math.max(0,this.meter-SIGHT.drain*dt);return false}
    const seen=this.sees(leader)
    this.meter=seen?Math.min(1,this.meter+SIGHT.fill*dt):Math.max(0,this.meter-SIGHT.drain*dt)
    if(this.meter>=1) {this.meter=0;return true}
    return false
  }
  private followNoise(dt:number,trip:Investigation) {
    if(trip.phase==='approach') {
      if(this.walk(trip.at,dt,1)) {
        trip.phase='search'
        this.walking=false
      }
    } else if(trip.phase==='search') {
      trip.elapsed+=dt
      const facing=Math.atan2(trip.at.x-this.p.x,trip.at.z-this.p.z)
      this.yaw=facing+Math.sin(trip.elapsed*Math.PI/2)*1.2
      if(trip.elapsed>=4) trip.phase='return'
    } else if(this.walk(trip.home,dt)) {
      this.p.copy(trip.home)
      this.yaw=trip.yaw
      this.walking=false
      this.detour=undefined
    }
  }
  private patrol(dt:number) {
    if(this.points.length<2 || this.timer>0) {
      this.timer-=dt
      this.walking=false
      const look=this.o.look??.7
      this.yaw=this.base+Math.sin(this.timer*1.3)*look
      return
    }
    const to=this.points[this.target]
    if(Math.hypot(to.x-this.p.x,to.z-this.p.z)<.1) {
      this.timer=this.o.wait??2.5
      if(this.target+this.dir<0 || this.target+this.dir>=this.points.length) this.dir=-this.dir
      this.target+=this.dir
      const next=this.points[this.target]
      this.base=Math.atan2(this.p.x-next.x,this.p.z-next.z)
      return
    }
    this.walk(to,dt)
    this.base=this.yaw
  }
  private walk(to:Point,dt:number,stop=0) {
    const dx=to.x-this.p.x,dz=to.z-this.p.z,d=Math.hypot(dx,dz)
    if(d>0) this.yaw=Math.atan2(dx,dz)
    if(d<=stop) return true
    const step=Math.min(d-stop,(this.o.speed??1.3)*dt)
    this.p.x+=dx/d*step
    this.p.z+=dz/d*step
    this.p.y=this.height(this.p.x,this.p.z)
    this.walking=true
    return step>=d-stop
  }
  private sees(leader:Actor) {
    const crouching=leader.input.crouch
    if(!inCone(this.p,this.yaw,leader.p,this.range,this.angle,crouching)) return false
    // Line of sight from the guard's eye to the friend's chest: crops, crates and rock hide you.
    const feet=leader.p.y-.57
    this.from.set(this.p.x,this.p.y+SIGHT.eye,this.p.z)
    this.ray.set(leader.p.x,feet+(crouching?SIGHT.crouchChest:SIGHT.chest),leader.p.z).sub(this.from)
    const distance=this.ray.length()
    const hit=this.physics.ray(this.from,this.ray.normalize(),distance,Group.world)
    return !hit || hit.timeOfImpact>distance-.35
  }
  draw(t:number,right:T.Vector3) {
    const facing=Math.sin(this.yaw)*right.x+Math.cos(this.yaw)*right.z
    const flip=facing<0
    const frame=this.walking?1+Math.floor(t*6)%4:0
    this.sprite.position.set(this.p.x,this.p.y+1+(this.walking?Math.abs(Math.sin(t*6))*.04:0),this.p.z)
    this.map.repeat.x=(flip?-1:1)/6
    this.map.offset.x=(frame+(flip?1:0))/6
    this.cone.position.set(this.p.x,this.p.y+.09,this.p.z)
    this.cone.rotation.y=this.yaw-Math.PI/2
    this.coneMat.color.setRGB(1,.81-.55*this.meter,.42-.3*this.meter)
    this.coneMat.opacity=.17+.2*this.meter
    this.marker.visible=this.meter>.05 || this.detour?.phase==='approach'
    if(this.marker.visible) {
      this.marker.material.map=this.meter>.6?mark('!','#ff6a4a'):mark('?','#ffe27a')
      this.marker.position.set(this.p.x,this.p.y+2.45,this.p.z)
      this.marker.scale.setScalar(.35+.4*this.meter)
    }
  }
}
