import R from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3, type Object3D } from 'three'
import { MOVE, STEP } from '../config'

export const Group = { world: 1, character: 2, doll: 4, loose: 8, sensor: 16, camera: 32 }
export const solid = Group.world | Group.loose
export const scenery = Group.world | Group.camera
export const down = new Vector3(0,-1,0)
export function groups(member: number, filter = 0xffff) {
  return (member << 16) | filter
}
const identity = new Quaternion()

// Pose snapshots belong to the body, independent of any render hierarchy.
export class Motion {
  readonly p = new Vector3()
  readonly q = new Quaternion()
  readonly v = new Vector3()
  private prev = new Vector3()
  private rot = new Quaternion()
  constructor(readonly body: R.RigidBody) { this.reset() }
  reset() {
    this.read()
    this.snapshot()
  }
  snapshot() {
    this.prev.copy(this.p)
    this.rot.copy(this.q)
  }
  read() {
    this.body.translation(this.p)
    this.body.rotation(this.q)
    this.body.linvel(this.v)
  }
  interpolate(obj: Object3D, t: number) {
    obj.position.lerpVectors(this.prev,this.p,t)
    obj.quaternion.slerpQuaternions(this.rot,this.q,t)
  }
}

export class Physics {
  readonly world = new R.World({x:0,y:-MOVE.gravity,z:0})
  private query = new R.Ray(new Vector3(),down)
  private motions = new Set<Motion>()
  constructor() {
    this.world.timestep = STEP
    this.world.numSolverIterations = 6
  }
  create(desc: R.RigidBodyDesc, shape: R.ColliderDesc, member: number, filter?: number) {
    const body = this.world.createRigidBody(desc)
    this.world.createCollider(shape.setCollisionGroups(groups(member,filter)),body)
    const motion = new Motion(body)
    this.motions.add(motion)
    return motion
  }
  remove(m: Motion) {
    this.motions.delete(m)
    this.world.removeRigidBody(m.body)
  }
  fixed(shape: R.ColliderDesc, member = scenery) {
    return this.world.createCollider(shape.setCollisionGroups(groups(member)))
  }
  sensor(center: Vector3, half: Vector3) {
    return this.fixed(R.ColliderDesc.cuboid(half.x,half.y,half.z)
      .setTranslation(center.x,center.y,center.z).setSensor(true),Group.sensor)
  }
  ray(p: R.Vector, dir: R.Vector, length: number, mask = solid, exclude?: R.RigidBody) {
    this.query.origin = p
    this.query.dir = dir
    return this.world.castRayAndGetNormal(this.query,length,true,undefined,groups(0x7fff,mask),undefined,exclude)
  }
  cast(p: R.Vector, dir: R.Vector, shape: R.Shape, length: number, mask = solid, exclude?: R.RigidBody) {
    return this.world.castShape(p,identity,dir,shape,0,length,true,undefined,groups(0x7fff,mask),undefined,exclude)
  }
  step() {
    for (const m of this.motions) m.snapshot()
    this.world.step()
    for (const m of this.motions) m.read()
  }
}
