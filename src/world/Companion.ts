import * as T from 'three'
import { texture } from '../render/Art'
import type { Kit } from './Kit'

type Point={x:number,z:number}
export interface Waypoint extends Point { wait?:'leader'|number, wave?:boolean }
interface RouteState extends Point { index:number, waited:number }

/** Spend the tick walking to the current point, then waiting there before moving on. */
export function stepCompanion(route:readonly Waypoint[],state:RouteState,dt:number,leader:Point) {
  let {x,z,index,waited}=state
  while(index<route.length) {
    const point=route[index]
    const dx=point.x-x,dz=point.z-z,d=Math.hypot(dx,dz)
    const lx=leader.x-x,lz=leader.z-z
    const speed=lx*dx+lz*dz<0 && Math.hypot(lx,lz)>9?1.6:2.6
    if(d>speed*dt) {
      const f=speed*dt/d
      return {x:x+dx*f,z:z+dz*f,index,waited,walking:true,waving:false}
    }
    x=point.x
    z=point.z
    dt-=d/speed
    const wait=typeof point.wait==='number'?point.wait:0
    const apart=point.wait==='leader' && Math.hypot(leader.x-x,leader.z-z)>4
    if(apart || waited+dt<wait) {
      return {x,z,index,waited:waited+dt,walking:false,waving:!!point.wave}
    }
    dt-=Math.max(0,wait-waited)
    waited=0
    index++
  }
  return {x,z,index,waited,walking:false,waving:false}
}

/** A guide outside the party. Only the leader is a target for guards. */
export class Companion {
  readonly p=new T.Vector3()
  private map=texture('sketch',()=>{},448,128)
  readonly sprite=new T.Sprite(new T.SpriteMaterial({map:this.map,alphaTest:.4}))
  private dir=new T.Vector3()
  private started=false
  private state={x:0,z:0,index:0,waited:0,walking:false,waving:false}
  constructor(private kit:Kit,root:T.Object3D,private route:readonly Waypoint[],o:{height?:number}={}) {
    const height=o.height??1.3
    this.map.repeat.set(1/4,1)
    this.sprite.scale.set(height*112/128,height,1)
    root.add(this.sprite)
    if(route.length) this.place(route[0].x,route[0].z)
  }
  place(x:number,z:number) {
    this.state.x=x
    this.state.z=z
    this.p.set(x,this.kit.heightAt(x,z),z)
  }
  start() {this.started=true}
  get done() {
    const last=this.route.length-1
    return this.state.index>=last && !this.state.walking
  }
  update(dt:number,leader:{p:T.Vector3}) {
    if(!this.started || this.state.index>=this.route.length) return
    this.state=stepCompanion(this.route,this.state,dt,leader.p)
    const {x,z}=this.state
    if(x!==this.p.x || z!==this.p.z) this.dir.set(x-this.p.x,0,z-this.p.z)
    this.place(x,z)
  }
  draw(t:number,right:T.Vector3) {
    const {walking,waving}=this.state
    const frame=walking?1+Math.floor(t*6)%2:waving?3:0
    const flip=this.dir.dot(right)<0
    const height=this.sprite.scale.y
    this.sprite.position.set(this.p.x,this.p.y+height/2,this.p.z)
    this.sprite.scale.x=height*112/128*(flip?-1:1)
    // Three's sprite shader takes absolute scale, so mirror the frame UVs too.
    this.map.repeat.x=flip?-.25:.25
    this.map.offset.x=(frame+(flip?1:0))/4
  }
}
