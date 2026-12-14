import R from '@dimforge/rapier3d-compat'
import * as T from 'three'
import { Group, type Motion, type Physics, solid } from './World'
import type { Rig } from '../characters/Rig'
import { STEP } from '../config'

export class Recovery {
  age=0
  quiet=0
  tick(speed:number,dt=STEP) {
    this.age+=dt
    this.quiet=speed<.68 ? this.quiet+dt : 0
    return this.age>=2.5 || (this.age>.72 && this.quiet>.26)
  }
}
const zero=new T.Vector3()
export class Ragdoll {
  readonly parts:Motion[]=[]
  private rest:T.Vector3[]=[]
  private timer=new Recovery()
  constructor(private physics:Physics,private rig:Rig,p:T.Vector3,v:T.Vector3,yaw:number) {
    rig.root.position.copy(p)
    rig.root.rotation.set(0,yaw,0)
    rig.root.updateMatrixWorld(true)
    const world=physics.world
    for(const [i,node] of rig.parts.entries()) {
      this.rest.push(node.position.clone())
      const pos=node.getWorldPosition(new T.Vector3())
      const rot=node.getWorldQuaternion(new T.Quaternion())
      const shape=i===0?R.ColliderDesc.capsule(.09,.168):i===1?R.ColliderDesc.ball(.265):
        R.ColliderDesc.capsule(.105,.088).setTranslation(0,-.176,0)
      const part=physics.create(R.RigidBodyDesc.dynamic().setTranslation(pos.x,pos.y,pos.z)
        .setRotation(rot).setLinvel(v.x,v.y,v.z).setCcdEnabled(true).setLinearDamping(.13)
        .setAngularDamping(1.7).setAdditionalSolverIterations(4),
        shape.setMass(i===0?5:i===1?2.4:1).setFriction(.52),Group.doll,solid)
      this.parts.push(part)
      if(!i) {
        part.body.setAngvel({x:3.5*Math.cos(yaw),y:1.3,z:-3.5*Math.sin(yaw)},true)
        continue
      }
      const chest=this.parts[0].body
      const anchor=this.rest[i].clone()
      const pivot=i===1?new T.Vector3(0,-.192,0):zero
      anchor.add(pivot)
      const ball=world.createImpulseJoint(R.JointData.spherical(anchor,pivot),chest,part.body,true)
      // Spherical motors soften twist. A second distance constraint bounds swing
      // around the neck/shoulder/hip even when the motor is overpowered.
      // Rapier hands spherical joints back as a plain ImpulseJoint at runtime, so
      // borrow the motor method from the class its typings promise.
      for(const axis of [R.JointAxis.AngX,R.JointAxis.AngY,R.JointAxis.AngZ]) {
        R.SphericalImpulseJoint.prototype.configureMotorPosition.call(ball,axis,0,i===1?21:6,2)
      }
      const end=new T.Vector3(0,i===1?.075:-.31,0)
      const restEnd=this.rest[i].clone().add(end)
      const max=i===1?.245:i<4?.605:.49
      world.createImpulseJoint(R.JointData.rope(max,restEnd,end),chest,part.body,true)
    }
    rig.root.position.setScalar(0)
    rig.root.rotation.set(0,0,0)
    rig.pose.position.setScalar(0)
    rig.pose.rotation.set(0,0,0)
    rig.pose.scale.setScalar(1)
    rig.face.set('dizzy')
  }
  tick() {
    let speed=0
    for(const m of this.parts) speed=Math.max(speed,m.v.length())
    return this.timer.tick(speed)
  }
  render(alpha:number) {
    for(let i=0;i<6;i++) this.parts[i].interpolate(this.rig.parts[i],alpha)
  }
  dispose() {
    this.parts.forEach((m,i)=>{
      this.physics.remove(m)
      this.rig.parts[i].position.copy(this.rest[i])
      this.rig.parts[i].rotation.set(0,0,0)
    })
  }
}
