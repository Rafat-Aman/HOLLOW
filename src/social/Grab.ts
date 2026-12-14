import R from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { Character } from '../characters/Character'
import { Loose } from '../world/Kit'
import { sound } from '../game/systems/Audio'
import { MOVE } from '../config'

const temp=new Vector3()
const zero=new Vector3()
const hand=new Vector3()
export function release(c:Character) {
  const target=c.held
  if(target instanceof Character) {
    target.heldBy=undefined
    target.immunity=.65
  } else if(target) target.releaseGrip=undefined
  if(c.joint) c.area.physics.world.removeImpulseJoint(c.joint,true)
  c.joint=c.held=c.hanging=undefined
  c.lifting=false
}
export function tumble(c:Character,velocity=c.v) {
  if(c.heldBy) release(c.heldBy)
  release(c)
  c.flop(velocity)
}

function anchor(c:Character) {
  const reach=c.lifting?.09:c.held instanceof Loose?.92:.82
  return hand.set(Math.sin(c.yaw)*reach,c.lifting?1.32:c.held instanceof Loose?.32:0,Math.cos(c.yaw)*reach)
}
export function take(c:Character,target:Character|Loose,boost=false) {
  const friend=target instanceof Character
  const body=target.motion.body
  c.held=target
  if(friend) {
    c.lifting=boost || (!target.hanging && (target.input.crouch || Math.hypot(target.v.x,target.v.z)<.58))
    target.heldBy=c
    target.anim.react('laugh',1.25)
    sound.giggle(target.p)
  } else target.releaseGrip=()=>release(c)
  const grip=anchor(c)
  if(c.lifting && friend) target.warp(temp.copy(c.p).add(grip))
  const link=friend&&!c.lifting?
    R.JointData.spring(.19,740,58,grip,{x:0,y:.04,z:-.1}):
    R.JointData.spherical(grip,zero)
  c.joint=c.area.physics.world.createImpulseJoint(link,c.body,body,true)
  c.joint.setContactsEnabled(false)
}

export function toss(c:Character,dir:Vector3,boost=false) {
  const target=c.held
  if(!target) return
  release(c)
  const high=boost || c.area.boosts.some(b=>c.p.distanceTo(b.at)<1.6 && dir.dot(b.dir)>.7)
  const velocity=temp.set(dir.x,0,dir.z).normalize()
  velocity.multiplyScalar(high?5:7.28)
  velocity.y=high?10.15:Math.max(3,5.14+dir.y*4.6)
  sound.sfxAt('throw',c.p)
  if(target instanceof Character) {
    sound.giggle(target.p)
    target.flop(velocity)
  } else {
    target.motion.body.setLinvel(velocity,true)
    target.motion.body.setAngvel({x:3,y:1,z:2},true)
  }
}
function tryGrab(c:Character,party:Character[]) {
  const {p,yaw,area}=c
  const dx=Math.sin(yaw),dz=Math.cos(yaw)
  let best:Character|Loose|undefined,score=Infinity
  for(const list of [party,area.loose]) for(const target of list) {
    if(target===c || target.held || (target instanceof Character && (target.doll || target.heldBy))) continue
    const d=temp.subVectors(target.p,p)
    const dist=d.length()
    const dot=(d.x*dx+d.z*dz)/Math.max(.01,Math.hypot(d.x,d.z))
    if(dist>1.78 || dot<.23 || dist-.65*dot>=score) continue
    if(area.physics.ray(p,d.normalize(),dist-.36,1) && !(target instanceof Character && target.hanging)) continue
    score=dist-.65*dot
    best=target
  }
  if(best) return take(c,best)
  for(const edge of area.ledges) {
    if(Math.abs(p.x-edge.x)>edge.half || dz>-.3 || p.z<edge.z || p.z>edge.z+.87 ||
      edge.y-p.y>.79 || edge.y-p.y<-.08) continue
    c.hanging=edge
    c.warp(temp.set(p.x,edge.y-.41,edge.z+.324))
    c.yaw=Math.PI
    break
  }
}
function mantle(c:Character) {
  const edge=c.hanging!
  c.hanging=undefined
  c.warp(temp.set(c.p.x,edge.y+MOVE.half+.055,edge.z-.46))
  c.anim.squash.v=4
  c.input.pressed=false
}
export function grab(c:Character,party:Character[],aim:Vector3) {
  const i=c.input
  if(c.doll) return
  if(c.heldBy) {
    if(i.pressed) {
      release(c.heldBy)
      c.body.setLinvel(temp.set(0,3.4,0),true)
    }
    return
  }
  if(i.flop) return tumble(c)
  if(c.hanging && i.pressed) return mantle(c)
  if(c.held && i.toss) return toss(c,aim)
  if(!i.grab) {
    if(c.held||c.hanging) release(c)
    return
  }
  if(!c.held && !c.hanging) tryGrab(c,party)
  if(c.joint) c.joint.setAnchor1(anchor(c))
  if(c.held instanceof Character && c.held.hanging && c.p.z<c.held.hanging.z-.65 && i.z<0) {
    mantle(c.held)
    release(c)
  }
}

export function bumps(party:Character[]) {
  for(const a of party) {
    if(a.doll||a.heldBy||a.immunity>0) continue
    for(const prop of a.area.loose) {
      if(prop.held||prop.motion.v.lengthSq()<30) continue
      temp.subVectors(a.p,prop.p)
      if(temp.lengthSq()<.85 && temp.dot(prop.motion.v)>1) {
        tumble(a,temp.copy(prop.motion.v).multiplyScalar(.61))
        break
      }
    }
    if(a.doll||Math.hypot(a.v.x,a.v.z)<=4) continue
    for(const b of party) {
      if(b===a || b.doll||b.heldBy||b.immunity>0||a.p.distanceToSquared(b.p)>.49) continue
      temp.subVectors(b.p,a.p).normalize()
      if(temp.dot(a.v)<3.3 || temp.dot(b.v)>2.5) continue
      temp.copy(a.v).multiplyScalar(.85)
      temp.y=2.2
      tumble(b,temp)
      tumble(a)
      break
    }
  }
}
