import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { MOVE, STEP } from '../config'
import { Art, disposeScene, texture } from '../render/Art'
import { Physics, scenery, Group, groups, type Motion } from '../physics/World'
import { sound } from '../game/systems/Audio'
import type { Script } from '../game/systems/Script'
import { fbm, noise3 } from './noise'
import { Guard, hears, type Actor, type GuardOptions } from './Guard'

export type Height = (x:number,z:number) => number
export function impact(prevV:R.Vector,v:R.Vector) {
  return prevV.y < -2 && Math.hypot(prevV.x,prevV.y,prevV.z)-Math.hypot(v.x,v.y,v.z)>4
}
type PropKind='log'|'crate'|'stone'|'core'
export class Loose {
  releaseGrip?:()=>void
  get held() {return !!this.releaseGrip}
  readonly prevV=new T.Vector3()
  constructor(readonly motion:Motion,readonly mesh:T.Mesh,readonly shadow:(p:T.Vector3)=>void,readonly kind?:PropKind) {}
  get p() {return this.motion.p}
}
export interface Ledge { x:number, z:number, y:number, half:number }
export interface Water { collider:R.Collider, level:number, current?:T.Vector3 }
/** A soft push out of somewhere the friends should not go, with a friend's comment. */
export interface Deterrent { id:string, collider:R.Collider, push:T.Vector3, line?:[number,string], dark:boolean, active:boolean }
/** A trigger volume: runs its script when the leader walks in. */
export interface Volume {
  id:string, collider:R.Collider, script:Script, once:boolean, active:boolean, inside:boolean,
  when?:(flags:ReadonlySet<string>)=>boolean
}
export type SpotKind = 'examine' | 'collectible' | 'photo'
export interface Spot {
  kind:SpotKind, id:string, at:T.Vector3, radius:number, label:string, active:boolean,
  mesh:T.Object3D, script?:Script, repeat:boolean, running:boolean
}
/** The plate's centre is on its resting top face. */
export function onPlate(plate:R.Vector & {w:number,d:number},point:R.Vector) {
  return Math.abs(point.x-plate.x)<=plate.w/2 && Math.abs(point.z-plate.z)<=plate.d/2 &&
    point.y>=plate.y && point.y<=plate.y+1.3
}
export function captures(socket:R.Vector,core:R.Vector,held:boolean) {
  return Math.hypot(core.x-socket.x,core.y-socket.y,core.z-socket.z)<=(held?1:1.2)
}
export type VentPhase = 'idle' | 'warn' | 'blast'
/**
 * Where a steam vent is in its cycle at time `t`. Each cycle starts with `blast` seconds of
 * steam, idles, then shakes for the last `warn` seconds. `phase` is how far into its cycle the
 * vent is at t = 0 (stagger neighbours with it).
 */
export function ventPhase(t:number,period:number,blast:number,warn:number,phase=0):VentPhase {
  const c=T.MathUtils.euclideanModulo(t+phase,period)
  return c<blast?'blast':c>=period-warn?'warn':'idle'
}
export interface VentOptions {
  /** Floor level at the vent (default: the ground there). */
  y?:number, period?:number, blast?:number, warn?:number, phase?:number,
  /** Vertical speed given to whoever stands in the column (13 ≈ a 5 m rise). */
  power?:number, radius?:number,
  /** A side vent in a wall blowing along this horizontal direction (knocks friends over). */
  dir?:{x:number,z:number},
  /** How far a side vent's blast reaches. */
  reach?:number,
}
interface Vent {
  id:string, at:T.Vector3, period:number, blast:number, warn:number, phase:number, power:number,
  radius:number, dir?:T.Vector3, reach:number, state:VentPhase, root:T.Object3D, index:number, first:number,
}
export type CrumbleStage = 'solid' | 'shaking' | 'falling' | 'gone'
export interface CrumbleClock { stage:CrumbleStage, timer:number }
/** Seconds a crumbled piece tumbles before it disappears. */
export const CRUMBLE_FALL=1.6
/**
 * Advance a crumbling piece by `dt`. With `step` set, the first touch starts a shaking countdown
 * of that many seconds. Returns true on the tick the piece gives way (its collider goes).
 */
export function crumbleTick(c:CrumbleClock,dt:number,touched=false,step?:number) {
  if(c.stage==='solid' && touched && step!==undefined) {c.stage='shaking';c.timer=step}
  if(c.stage==='shaking') {
    c.timer-=dt
    if(c.timer<=1e-9) {
      c.stage='falling'
      c.timer=0
      return true
    }
  } else if(c.stage==='falling') {
    c.timer+=dt
    if(c.timer>=CRUMBLE_FALL) c.stage='gone'
  }
  return false
}
export interface CrumbleOptions {
  /** Turn around the vertical axis. */
  yaw?:number,
  /** Tilt about its own x axis: positive raises its +z end (ramps, stair flights). */
  pitch?:number,
  material?:T.Material,
  /** Falls this many seconds after a friend first stands on it. */
  step?:number,
}
/** A plank or slab that can give way: see `Kit.crumble`. */
export interface Crumble {
  readonly at:T.Vector3, readonly q:T.Quaternion, readonly size:T.Vector3, readonly collider:R.Collider,
  readonly clock:CrumbleClock, readonly step?:number,
  /** Shake for `delay` seconds, then drop (collider off) and tumble away. */
  fall(delay?:number):void
  /** Put it back, solid, exactly where it was built. */
  restore():void
  /** Gone at once: no shake, no tumble, no sound (a stairway that collapsed before this stage). */
  remove():void
  /** It has started to give way (shaking, falling or gone). */
  readonly fallen:boolean
}
interface CrumbleSlot { crumble:Crumble, mesh?:T.InstancedMesh, index:number, root:T.Object3D, material:T.Material, spin:T.Vector3, moved:boolean }
/** What a vent needs from a party member (a `Character` has all of it). */
type Blown = Actor & {
  body?:R.RigidBody, immunity?:number, heldBy?:unknown, hanging?:unknown, flop?:(velocity?:T.Vector3)=>void,
}
export interface BreezeOptions { count?:number, speed?:number, key?:string, spread?:number, size?:number }
interface Breeze { mesh:T.InstancedMesh, points:T.Vector3[], lengths:number[], total:number, speed:number, spread:number, size:number }
/** A throw spot: a bot lifts the leader here and throws them along `dir`. */
export interface Boost { at:T.Vector3, dir:T.Vector3 }
interface Named { colliders:R.Collider[], meshes:T.Object3D[] }
export interface TerrainOptions {
  /** Centre of this terrain patch (a chapter can have several patches of one height function). */
  x?:number, z?:number,
  width?:number, depth?:number, cols?:number, rows?:number, base?:string, blend?:string,
  /** Sets the vertex tint and returns how much of the base tile to show (0 = blend tile). */
  tint?:number, paint?:(x:number,z:number,y:number,c:T.Color)=>number,
}
/**
 * One part of a continuous chapter world. Only the current zone and its `near` neighbours are drawn.
 * Entering a zone can switch music and ambience and record the furthest `stage` reached.
 */
export interface Zone { id:string, near:string[], music?:string, ambient?:string, stage?:string }
/** A point on a cave passage: centre (x, z), floor level y, half width w and ceiling height h. */
export type PathPoint = [x:number,z:number,y:number,w:number,h:number]
export interface WellOptions {
  rough?:number
  openings?:{yaw:number,width:number,bottom:number,top:number}[]
}
export interface TubeOptions {
  /** Relative bumpiness of the walls (0.1 = walls wander by 10% of the width). */
  rough?:number, strata?:number, step?:number, arc?:number,
  /** Cap on how far walls wander, in metres (huge caverns: keep bumps rock-sized). */
  maxRough?:number,
  /** Close the far end with a rock wall. */
  cap?:boolean,
  /** Stalactites per metre of passage where the ceiling is higher than 6 m. */
  drips?:number,
  /** Baked brightness by distance along the passage (dark tunnels look dark even in sunlight). */
  shade?:(distance:number)=>number,
}
export interface RockOptions {
  rough?:number, round?:number, strata?:number, flatTop?:boolean,
  /** Tilt the mass around the vertical axis. */
  angle?:number,
}

const up=new T.Vector3(0,1,0)
const forward=new T.Vector3(0,0,1)
const xAxis=new T.Vector3(1,0,0)
const S=T.MathUtils.smoothstep
const clamp=T.MathUtils.clamp

/**
 * A rounded box pushed around by noise: the shape of crags, rock walls and ledges.
 * `at` is where it will stand, so neighbouring rocks get different bumps.
 */
export function rockGeometry(w:number,h:number,d:number,at:T.Vector3,o:RockOptions={}) {
  const seg=(n:number)=>clamp(Math.round(n/1.05),2,22)
  const geo=new T.BoxGeometry(w,h,d,seg(w),seg(h),seg(d))
  const p=geo.attributes.position,uv=geo.attributes.uv
  const hw=w/2,hh=h/2,hd=d/2
  const r=Math.max(.05,Math.min(o.round??Math.min(w,h,d)*.28,hw*.95,hh*.95,hd*.95))
  const rough=o.rough??Math.min(.9,Math.min(w,h,d)*.11),strata=o.strata??Math.min(.35,rough*.5)
  const q=new T.Vector3(),c=new T.Vector3(),n=new T.Vector3()
  const colors=new Float32Array(p.count*3)
  for(let i=0;i<p.count;i++) {
    q.fromBufferAttribute(p,i)
    c.set(clamp(q.x,-hw+r,hw-r),clamp(q.y,-hh+r,hh-r),clamp(q.z,-hd+r,hd-r))
    n.subVectors(q,c)
    if(n.lengthSq()<1e-10) n.set(0,1,0)
    n.normalize()
    q.copy(c).addScaledVector(n,r)
    const wx=q.x+at.x,wy=q.y+at.y,wz=q.z+at.z
    let push=rough*fbm(wx*.3,wy*.3,wz*.3)
    // Strata: thin layers of harder rock stand out every metre or so.
    const band=wy*.9+.8*noise3(wx*.13,wy*.13,wz*.13)
    push+=strata*(band-Math.floor(band)-.5)
    if(o.flatTop && n.y>.35) push*=.15
    q.addScaledVector(n,push)
    if(o.flatTop) q.y=Math.min(q.y,hh)
    p.setXYZ(i,q.x,q.y,q.z)
    const shade=clamp(.86+push/(rough+strata+1e-3)*.22,.6,1.04)*(.8+.2*S(q.y+hh,0,2))
    colors.set([shade,shade*.985,shade*.97],i*3)
    uv.setXY(i,uv.getX(i)*Math.max(w,d)/4,uv.getY(i)*h/4)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  if(o.angle) geo.rotateY(o.angle)
  geo.computeVertexNormals()
  return geo
}
/** A static triangle-mesh collider matching a (world-space) geometry. */
function trimesh(physics:Physics,geo:T.BufferGeometry) {
  const plain=new T.BufferGeometry().setAttribute('position',geo.attributes.position.clone())
  if(geo.index) plain.setIndex(geo.index.clone())
  const welded=mergeVertices(plain,1e-4)
  const index=welded.index!
  const collider=physics.fixed(R.ColliderDesc.trimesh(new Float32Array(welded.attributes.position.array),
    new Uint32Array(index.array)))
  plain.dispose()
  welded.dispose()
  return collider
}

export class Kit {
  readonly art=new Art()
  readonly physics=new Physics()
  readonly scene=new T.Scene()
  readonly loose:Loose[]=[]
  readonly ledges:Ledge[]=[]
  readonly planks:{motion:Motion,mesh:T.Mesh}[]=[]
  readonly water:Water[]=[]
  readonly deterrents:Deterrent[]=[]
  readonly volumes:Volume[]=[]
  readonly spots:Spot[]=[]
  readonly boosts:Boost[]=[]
  private sensors:((party:readonly Actor[])=>void)[]=[]
  private animateLevers:(()=>void)[]=[]
  private gates:{motion:Motion,mesh:T.Mesh,step:(party:readonly Actor[])=>void}[]=[]
  /** Things the area itself announces (a ride ended…): scripts can `waitFor` these like flags. */
  readonly signals=new Set<string>()
  /** Scripts the area wants run (a guard spotted the leader…); `Game` runs and clears them. */
  readonly alerts:Script[]=[]
  readonly guards:Guard[]=[]
  /** Set by `Game` while a script holds `lock`: guards stop watching. */
  held=false
  private alarm=0
  private age=0
  /** What happens when a guard spots the leader. */
  caught:Script=async c=>{
    await c.lock(true)
    await c.sfx('spotted')
    await c.caption('!',800)
    await c.bubble(0,'Hide!',900)
    await c.respawn()
    await c.lock(false)
    await c.hint('Stay out of the lantern light. Crouch behind cover.',4500)
  }
  readonly bouncy=new Set<number>()
  /** Headlamp battery per friend (0 = dead … 1 = full): see `headlamp` in Character. */
  lamps=[1,1,1,1]
  /** 0 … 1: how often weak headlamps blink off. */
  flicker=0
  /** Pieces made by `crumble`, in build order. */
  readonly crumbles:Crumble[]=[]
  private slots:CrumbleSlot[]=[]
  private vents:Vent[]=[]
  private ventMeshes=new Map<T.Object3D,{mouths:T.InstancedMesh,steam:T.InstancedMesh,fade:T.InstancedBufferAttribute,vents:Vent[]}>()
  private breezes:Breeze[]=[]
  private fallsMap?:T.Texture
  private fallsMaterial?:T.Material
  private m4=new T.Matrix4()
  private v3=new T.Vector3()
  private q4=new T.Quaternion()
  private s3=new T.Vector3()
  private e3=new T.Euler()
  private c3=new T.Color()
  private local=new T.Vector3()
  private spout=new T.Vector3()
  readonly named=new Map<string,Named>()
  readonly waves=new T.Group()
  /** Props and boulders: faceted, flat-shaded rock. */
  readonly rock=this.art.toon(0xb8afac,'rock_cave')
  /** Crags, walls and cave shells: faceted rock with baked crevice shading. */
  readonly shell=this.art.toon(0xd2cac2,'rock_cave')
  protected wood=this.art.toon(0xe5b478,'wood')
  id=''
  title=''
  chapter=0
  music=''
  ambient=''
  /** Friends start here (leader first) facing `spawnYaw`. */
  spawn=[new T.Vector3(0,1,0)]
  spawnYaw=Math.PI
  checkpoint=new T.Vector3()
  killY=-25
  /** Keep the world dark under the opening card until the enter script fades in. */
  startBlack=false
  enter?:Script
  boing=0
  /** The parts of a continuous world, and the stage names that saves may hold, in story order. */
  zones:Zone[]=[]
  stages:string[]=[]
  private ground:Height=()=>0
  private seed=241
  /** Builder origin: area code can be written in local coordinates (see `at`). */
  private o=new T.Vector3()
  protected root:T.Object3D=this.scene
  private groups=new Map<string,T.Group>()
  private merged=new Map<T.Object3D,T.BufferGeometry[]>()
  private glows:{at:T.Vector3,color:number,intensity:number,distance:number}[]=[]
  private shared:T.PointLight[]=[]
  private boulderShape?:[T.BufferGeometry,T.BufferGeometry]
  private effects=new Map<string,()=>void>()
  constructor() {
    this.shell.vertexColors=true
    this.shell.side=T.DoubleSide
  }
  random() {
    this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0
    return this.seed/4294967296
  }
  /** Ground height in builder coordinates. */
  heightAt(x:number,z:number) {return this.ground(x+this.o.x,z+this.o.z)-this.o.y}
  /** Build the following parts around a new origin, in local coordinates. */
  at(x:number,y:number,z:number) {this.o.set(x,y,z)}
  /** A local point in world coordinates. */
  world(x:number,y:number,z:number) {return new T.Vector3(x,y,z).add(this.o)}
  private place(v:T.Vector3) {return v.clone().add(this.o)}

  // ---- zones ----------------------------------------------------------------------------
  /** Build the following meshes into the scene itself: visible from every zone (a town on the horizon). */
  everywhere() {this.root=this.scene}
  /** Add ready-made objects to the current zone (or the scene, after `everywhere`). */
  add(...objects:T.Object3D[]) {this.root.add(...objects)}
  /** Build the following meshes into zone `id`. */
  zone(id:string) {
    let group=this.groups.get(id)
    if(!group) {
      group=new T.Group()
      group.name=id
      this.groups.set(id,group)
      this.scene.add(group)
    }
    this.root=group
  }
  /** The zone a point is in. Areas with zones override this. */
  zoneAt(_p:T.Vector3) {return this.zones[0]?.id??''}
  /** Show a zone and its neighbours, hide the rest. Returns the zone's settings. */
  enterZone(id:string) {
    const zone=this.zones.find(z=>z.id===id)
    if(zone) for(const [key,group] of this.groups) group.visible=key===id||zone.near.includes(key)
    return zone
  }
  /** Add a rock mesh (indexed, with uv) to the zone's single merged rock mesh. */
  protected addRock(geo:T.BufferGeometry) {
    if(!geo.attributes.color) {
      geo.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(geo.attributes.position.count*3).fill(.92),3))
    }
    let list=this.merged.get(this.root)
    if(!list) this.merged.set(this.root,list=[])
    list.push(geo)
  }

  // ---- ground and rock --------------------------------------------------------------------
  /** A terrain patch sampling `fn` (world coordinates), with a matching heightfield collider. */
  terrain(fn:Height,o:TerrainOptions={}) {
    const {x:cx=0,z:cz=0,width=80,depth=60,cols=120,rows=90,base='forest_floor',blend='moss',tint=0xffffff}=o
    this.ground=fn
    const geo=new T.PlaneGeometry(width,depth,cols,rows).rotateX(-Math.PI/2).translate(cx,0,cz)
    const p=geo.attributes.position, uv=geo.attributes.uv
    const heights=new Float32Array(p.count)
    const colors=new T.Float32BufferAttribute(new Float32Array(p.count*4),4)
    const color=new T.Color()
    for(let i=0;i<p.count;i++) {
      const x=p.getX(i),z=p.getZ(i),y=fn(x,z)
      heights[(i%(cols+1))*(rows+1)+Math.floor(i/(cols+1))]=y
      p.setY(i,y)
      // Slide UVs up steep slopes so cliffs are not smeared into streaks.
      const gx=(fn(x+.1,z)-fn(x-.1,z))*5, gz=(fn(x,z+.1)-fn(x,z-.1))*5
      const k=y/(1+Math.hypot(gx,gz))
      uv.setXY(i,(x+gx*k)/4,(z+gz*k)/4)
      color.setRGB(1,1,1)
      const weight=o.paint?.(x,z,y,color)??1
      colors.setXYZW(i,color.r,color.g,color.b,weight)
    }
    geo.computeVertexNormals()
    geo.setAttribute('color',colors)
    const mat=this.art.toon(tint,base)
    const second=this.art.tile(blend)
    mat.vertexColors=true
    // Vertex alpha picks the base tile, low alpha the blend tile (moss, wet sand…).
    mat.onBeforeCompile=s=>{
      s.uniforms.blendMap={value:second}
      s.fragmentShader='uniform sampler2D blendMap;\n'+s.fragmentShader.replace('#include <map_fragment>',
        'diffuseColor.rgb *= mix(texture2D(blendMap, vMapUv), texture2D(map,vMapUv), vColor.a).rgb;')
    }
    mat.customProgramCacheKey=()=>'terrain'
    this.root.add(new T.Mesh(geo,mat))
    this.physics.fixed(R.ColliderDesc.heightfield(rows,cols,heights,{x:width,y:1,z:depth}).setTranslation(cx,0,cz))
  }
  /**
   * A crag: a big lump of weathered rock filling roughly the box at (x, y, z) of size w × h × d.
   * Its collider follows the bumps, so it is good for cliffs and cave shoulders.
   */
  crag(x:number,y:number,z:number,w:number,h:number,d:number,o:RockOptions={}) {
    const at=this.world(x,y,z)
    const geo=rockGeometry(w,h,d,at,o).translate(at.x,at.y,at.z)
    this.addRock(geo)
    return trimesh(this.physics,geo)
  }
  /** A rock wall with an exact box collider (gameplay-precise: crawl gaps, ledges). */
  wall(x:number,y:number,z:number,w:number,h:number,d:number,visible=true,angle=0) {
    const at=this.world(x,y,z)
    const q=new T.Quaternion().setFromAxisAngle(up,angle)
    const collider=this.physics.fixed(R.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(at.x,at.y,at.z).setRotation(q))
    if(visible) {
      const small=Math.min(w,h,d)
      const rough=Math.min(.32,small*.1)
      this.addRock(rockGeometry(w,h,d,at,{rough,round:Math.min(.55,small*.25),strata:rough*.7,angle})
        .translate(at.x,at.y,at.z))
    }
    return collider
  }
  /** A separate block that can be named, hidden and removed later. Rough rock unless given a material. */
  block(x:number,y:number,z:number,w:number,h:number,d:number,material?:T.Material) {
    const at=this.world(x,y,z)
    const collider=this.physics.fixed(R.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(at.x,at.y,at.z))
    let geo:T.BufferGeometry
    if(material) {
      geo=new T.BoxGeometry(w,h,d)
      const uv=geo.attributes.uv
      for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*Math.max(w,d)/4,uv.getY(i)*h/4)
    } else {
      geo=rockGeometry(w,h,d,at,{rough:Math.min(.14,Math.min(w,h,d)*.08),round:.12}).toNonIndexed()
      geo.computeVertexNormals()
    }
    const mesh=new T.Mesh(geo,material??this.shell)
    mesh.position.copy(at)
    this.root.add(mesh)
    return {collider,mesh}
  }
  /** Invisible walls along a polyline (closed unless `open`). */
  bounds(points:number[][],open=false) {
    const n=open?points.length-1:points.length
    for(let i=0;i<n;i++) {
      const [x,z]=points[i],[a,b]=points[(i+1)%points.length]
      this.wall((x+a)/2,6,(z+b)/2,Math.hypot(a-x,b-z)+.4,40,.45,false,Math.atan2(z-b,a-x))
    }
  }
  /** A climbable rock shelf: its top at height `y`, front edge at z. */
  ledge(x:number,y:number,z:number,w:number,d:number,foot=this.heightAt(x,z-d/2)) {
    const base=Math.min(foot,y)-1
    this.wall(x,(y+base)/2,z-d/2,w,y-base,d)
    const at=this.world(x,y,z)
    this.ledges.push({x:at.x,y:at.y,z:at.z,half:w/2})
    const top=new T.Mesh(rockGeometry(w+.05,.12,d+.05,at,{rough:.04,round:.05,strata:0}),this.art.toon(0x98c573,'moss'))
    top.position.copy(at).add(new T.Vector3(0,-.05,-d/2))
    this.root.add(top)
  }
  /** Many made boxes (crates, wall stones) in one draw call, each with an exact collider: [x, y, z, w, h, d, yaw?]. */
  boxes(list:number[][],material:T.Material) {
    const geo=new T.BoxGeometry(1,1,1)
    const uv=geo.attributes.uv
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*.6,uv.getY(i)*.6)
    const matrices=list.map(([x,y,z,w,h,d,yaw=0])=>{
      const q=new T.Quaternion().setFromAxisAngle(up,yaw)
      const at=this.world(x,y,z)
      this.physics.fixed(R.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(at.x,at.y,at.z).setRotation(q))
      return new T.Matrix4().compose(new T.Vector3(x,y,z),q,new T.Vector3(w,h,d))
    })
    return this.instances(geo,material,matrices)
  }
  /** A rock column from the floor up to `height`, with a collider. */
  pillar(x:number,z:number,radius:number,height:number) {
    const at=this.world(x,this.heightAt(x,z)-.5,z)
    const geo=new T.CylinderGeometry(radius*.75,radius*1.25,height+1,12,Math.max(3,Math.round(height/.9)),true)
      .translate(0,(height+1)/2,0)
    const p=geo.attributes.position,colors=new Float32Array(p.count*3)
    for(let i=0;i<p.count;i++) {
      const px=p.getX(i),py=p.getY(i),pz=p.getZ(i)
      // Waisted like a stalactite that met its stalagmite.
      const waist=1-.35*Math.sin(Math.PI*py/(height+1))
      const k=waist*(1+.22*fbm((px+at.x)*.6,(py+at.y)*.6,(pz+at.z)*.6))
      p.setXYZ(i,px*k,py,pz*k)
      const shade=.8+.2*k
      colors.set([shade,shade,shade],i*3)
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geo.computeVertexNormals()
    this.addRock(geo.translate(at.x,at.y,at.z))
    this.physics.fixed(R.ColliderDesc.cylinder((height+1)/2,radius*.8).setTranslation(at.x,at.y+(height+1)/2,at.z))
  }
  /**
   * A cave passage along `path` (world coordinates): rough walls and a ceiling arching over the floor,
   * flaring wide and tall where the path says so (rooms). Each zone it passes gets its own piece.
   */
  tube(path:PathPoint[],o:TubeOptions={}) {
    const {rough=.1,strata=.05,step=.9,arc=34,cap=false,drips=0,shade,maxRough=Infinity}=o
    const curve=new T.CatmullRomCurve3(path.map(([x,z,y])=>new T.Vector3(x,y,z)))
    const from=-.2*Math.PI,to=1.2*Math.PI
    type Ring={points:T.Vector3[],center:T.Vector3,distance:number,zone:string,h:number}
    const rings:Ring[]=[]
    const tangent=new T.Vector3(),side=new T.Vector3(),q=new T.Vector3()
    let distance=0
    const last=path.length-1
    for(let i=0;i<last;i++) {
      const a=path[i],b=path[i+1]
      const steps=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/step))
      for(let s=0;s<(i===last-1?steps+1:steps);s++) {
        const f=s/steps,u=(i+f)/last
        const center=curve.getPoint(u)
        if(rings.length) distance+=center.distanceTo(rings[rings.length-1].center)
        curve.getTangent(u,tangent)
        tangent.y=0
        side.crossVectors(tangent.normalize(),up).normalize()
        const k=S(f,0,1)
        const w=a[3]+(b[3]-a[3])*k,h=a[4]+(b[4]-a[4])*k
        const points:T.Vector3[]=[]
        for(let j=0;j<=arc;j++) {
          const theta=from+(to-from)*j/arc
          const cos=Math.cos(theta),sin=Math.sin(theta)
          q.copy(center).addScaledVector(side,cos*w).addScaledVector(up,sin*h)
          const band=q.y*.85+.7*noise3(q.x*.12,q.y*.12,q.z*.12)
          const k=Math.min(1,maxRough/(rough*Math.max(w,h)))
          const r=1+k*(rough*fbm(q.x*.22,q.y*.22,q.z*.22)*1.6+strata*(band-Math.floor(band)-.5)*(1-Math.abs(sin)*.7))
          q.copy(center).addScaledVector(side,cos*w*r).addScaledVector(up,sin*h*r)
          // Walls always meet the floor below its surface, even where the floor dips.
          if(sin<=0) q.y=Math.min(q.y,this.ground(q.x,q.z)-.4)
          points.push(q.clone())
        }
        rings.push({points,center,distance,zone:this.zoneAt(center),h})
      }
    }
    // Split into one piece per zone; neighbouring pieces share their boundary ring.
    const pieces:[number,number][]=[]
    let start=0
    for(let i=1;i<rings.length;i++) {
      if(rings[i].zone!==rings[start].zone) {pieces.push([start,i]);start=i}
    }
    pieces.push([start,rings.length-1])
    const before=this.root
    const width=arc+1
    for(const [first,end] of pieces) {
      this.zone(rings[first].zone)
      const positions:number[]=[],uvs:number[]=[],colors:number[]=[],index:number[]=[]
      for(let i=first;i<=end;i++) {
        const ring=rings[i]
        let along=0
        ring.points.forEach((p,j)=>{
          if(j) along+=p.distanceTo(ring.points[j-1])
          positions.push(p.x,p.y,p.z)
          uvs.push(along/4,ring.distance/4)
          // Darker low down and in hollows, lighter on bulges.
          const out=p.distanceTo(ring.center)
          const tone=clamp(.7+.3*S(p.y-ring.center.y,-.5,2.5),.55,1)*(.9+.1*Math.tanh(out-ring.h*.5))*(shade?.(ring.distance)??1)
          colors.push(tone,tone*.98,tone*.96)
        })
      }
      const count=end-first
      for(let i=0;i<count;i++) for(let j=0;j<arc;j++) {
        const a=i*width+j,b=a+width
        index.push(a,b,a+1,a+1,b,b+1)
      }
      if(cap && end===rings.length-1) {
        // A concave rock wall closing the passage.
        const ring=rings[end],middle=positions.length/3
        const back=new T.Vector3().subVectors(ring.center,rings[end-1].center).normalize()
        const c=ring.center.clone().addScaledVector(up,ring.h*.35).addScaledVector(back,1.4)
        positions.push(c.x,c.y,c.z)
        uvs.push(0,0)
        const tone=.7*(shade?.(ring.distance)??1)
        colors.push(tone,tone*.99,tone*.98)
        const base=count*width
        for(let j=0;j<arc;j++) index.push(base+j,middle,base+j+1)
      }
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
      geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
      geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
      geo.setIndex(index)
      geo.computeVertexNormals()
      this.addRock(geo)
      trimesh(this.physics,geo)
      if(drips) this.drips(rings.slice(first,end+1),drips)
    }
    this.root=before
  }
  /** An uncapped shaft. Align the grid with each jamb and bend the lintel into an arch. */
  well(x:number,z:number,radius:number,bottom:number,top:number,o:WellOptions={}) {
    const at=this.world(x,0,z),rough=o.rough??.08,tau=2*Math.PI
    const angles=[0,tau],heights=[bottom,top]
    const holes=(o.openings??[]).map(h=>{
      const half=Math.asin(Math.min(1,h.width/(2*radius)))
      const rise=Math.min(h.width/2,(h.top-h.bottom)/2),spring=h.top-rise
      for(let i=-4;i<=4;i++) angles.push(T.MathUtils.euclideanModulo(h.yaw+half*i/4,tau))
      heights.push(clamp(h.bottom,bottom,top),clamp(spring,bottom,top))
      return {...h,half,rise,spring}
    })
    // Subdivide between exact boundaries, keeping the seam at yaw zero.
    function grid(stops:number[],step:number) {
      stops.sort((a,b)=>a-b)
      const values=[stops[0]]
      for(let i=1;i<stops.length;i++) {
        const lo=values[values.length-1],span=stops[i]-lo
        if(span<1e-6) continue
        const n=Math.ceil(span/step)
        for(let j=1;j<=n;j++) values.push(lo+span*j/n)
      }
      return values
    }
    const yaw=grid(angles,.85/radius),levels=grid(heights,.85)
    const distance=(a:number,b:number)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))
    const positions:number[]=[],uvs:number[]=[],colors:number[]=[],index:number[]=[]
    for(let i=0;i<levels.length;i++) for(let j=0;j<yaw.length;j++) {
      const a=yaw[j],sin=Math.sin(a),cos=Math.cos(a)
      let y=levels[i]
      for(const h of holes) {
        const u=distance(a,h.yaw)/h.half
        if(u<1 && y>=h.spring-1e-6 && y<h.top) {
          y=Math.min(top,Math.max(y,h.spring+h.rise*Math.sqrt(1-u*u)))
        }
      }
      const wx=at.x+sin*radius,wy=at.y+y,wz=at.z+cos*radius
      const band=wy*.85+.7*noise3(wx*.12,wy*.12,wz*.12)
      const bump=rough*(1.6*fbm(wx*.22,wy*.22,wz*.22)+.5*(band-Math.floor(band)-.5))
      const r=radius*(1+bump),tone=clamp(.88-bump,.65,1)
      positions.push(at.x+sin*r,wy,at.z+cos*r)
      uvs.push(a*radius/4,wy/4)
      colors.push(tone,tone*.98,tone*.96)
      if(!i || !j) continue
      const mid=(a+yaw[j-1])/2,level=(levels[i]+levels[i-1])/2
      if(holes.some(h=>level>h.bottom && level<h.spring && distance(mid,h.yaw)<h.half)) continue
      // Rows lifted onto the arch can coincide. Omit collapsed triangles from both meshes.
      const b=i*yaw.length+j-1,c=b-yaw.length
      if(positions[3*b+1]>positions[3*c+1]) index.push(c,b,c+1)
      if(positions[3*b+4]>positions[3*c+4]) index.push(c+1,b,b+1)
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geo.setIndex(index)
    geo.computeVertexNormals()
    this.addRock(geo)
    return trimesh(this.physics,geo)
  }
  /** Stalactites hanging from the high parts of a passage ceiling. */
  private drips(rings:{points:T.Vector3[],h:number}[],density:number) {
    const list:T.Matrix4[]=[]
    for(const ring of rings) {
      if(ring.h<6 || this.random()>density) continue
      const n=ring.points.length
      for(let k=0;k<2;k++) {
        const p=ring.points[Math.floor(n*(.3+this.random()*.4))]
        const s=.45+this.random()*.8
        list.push(new T.Matrix4().makeScale(s,s*(.8+this.random()*1.3),s).setPosition(p.x,p.y+.3,p.z))
      }
    }
    if(!list.length) return
    const cone=new T.ConeGeometry(.5,3,7,3).rotateX(Math.PI).translate(0,-1.5,0)
    const p=cone.attributes.position
    for(let i=0;i<p.count;i++) {
      const k=1+.25*Math.sin(p.getY(i)*3+i)
      p.setXYZ(i,p.getX(i)*k,p.getY(i),p.getZ(i)*k)
    }
    cone.computeVertexNormals()
    const mesh=new T.InstancedMesh(cone,this.rock,list.length)
    list.forEach((m,i)=>mesh.setMatrixAt(i,m))
    this.root.add(mesh)
  }

  // ---- features ---------------------------------------------------------------------------
  boost(x:number,z:number,dir=new T.Vector3(0,0,-1),floor=this.heightAt(x,z)) {
    const at=this.world(x,floor+.57,z)
    this.boosts.push({at,dir})
    const y=at.y-.47
    const mark=new T.Mesh(new T.RingGeometry(.83,1,40).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xffd877}))
    mark.position.set(at.x,y+.025,at.z)
    this.root.add(mark)
    for (let i=0;i<2;i++) {
      const arrow=new T.Mesh(new T.ConeGeometry(.32,.4,4),this.art.toon(0xffcf54))
      arrow.position.set(at.x,y+.39+i*.36,at.z)
      this.root.add(arrow)
    }
  }
  pool(x:number,z:number,w:number,d:number,level:number,current?:T.Vector3,color=0x47d7db) {
    const at=this.world(x,level,z)
    const mat=new T.MeshBasicMaterial({color,map:this.art.tile('caustics'),transparent:true,
      opacity:.71,side:T.DoubleSide,depthWrite:false})
    const geo=new T.PlaneGeometry(w,d).rotateX(-Math.PI/2)
    const uv=geo.attributes.uv
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*w/3,uv.getY(i)*d/3)
    const surface=new T.Mesh(geo,mat)
    surface.position.copy(at)
    this.waves.add(surface)
    const originY=this.o.y
    const center=new T.Vector3(at.x,at.y-2,at.z)
    const collider=this.physics.sensor(center,new T.Vector3(w/2,2,d/2))
    const water={collider,level:at.y,current}
    this.water.push(water)
    return {
      setLevel:(y:number)=>{
        if(!surface.parent) return
        surface.position.y=water.level=y+originY
        center.y=water.level-2
        collider.setTranslation(center)
      },
      remove:()=>{
        if(!surface.parent) return
        this.water.splice(this.water.indexOf(water),1)
        this.physics.world.removeCollider(collider,true)
        surface.removeFromParent()
        geo.dispose()
        mat.dispose()
      },
    }
  }
  deterrent(id:string,center:T.Vector3,half:T.Vector3,push:T.Vector3,line?:[number,string],dark=false) {
    this.deterrents.push({id,collider:this.physics.sensor(this.place(center),half),push,line,dark,active:true})
  }
  volume(id:string,center:T.Vector3,half:T.Vector3,script:Script,o:{once?:boolean,when?:Volume['when']}={}) {
    this.volumes.push({id,collider:this.physics.sensor(this.place(center),half),script,once:o.once??true,when:o.when,active:true,inside:false})
  }
  spot(kind:SpotKind,id:string,local:T.Vector3,o:{label?:string,radius?:number,script?:Script,repeat?:boolean}={}) {
    const at=this.place(local)
    let mesh:T.Object3D
    if(kind==='collectible') {
      const gem=this.art.outlined(new T.IcosahedronGeometry(.17,0),this.art.toon(0x8ff7ff,'crystal'))
      ;(gem.material as T.MeshToonMaterial).emissive.set(0x1d7f88)
      const glint=this.art.light(0x9ffcff,.9)
      gem.add(glint)
      mesh=gem
    } else if(kind==='photo') {
      const ring=new T.Group()
      ring.add(new T.Mesh(new T.RingGeometry(1.12,1.3,48).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xfff1c6,transparent:true,opacity:.85})))
      ring.add(new T.Mesh(new T.CircleGeometry(.2,20).rotateX(-Math.PI/2).translate(0,.01,0),new T.MeshBasicMaterial({color:0xfff1c6})))
      mesh=ring
    } else mesh=this.art.light(0xffe9a8,.55)
    mesh.position.copy(at)
    this.root.add(mesh)
    const radius=o.radius??(kind==='collectible'?1.15:kind==='photo'?1.35:1.9)
    const label=o.label??(kind==='photo'?'Group photo spot':'Look')
    const spot:Spot={kind,id,at,radius,label,active:true,mesh,script:o.script,repeat:o.repeat??false,running:false}
    this.spots.push(spot)
    return spot
  }
  /** Yaw zero puts the handle and its prompt on the +z side of the pedestal. */
  lever(id:string,x:number,z:number,yaw:number,onPull:()=>void,o:{label?:string,kind?:'lever'|'crank'}={}) {
    const y=this.heightAt(x,z),crank=o.kind==='crank'
    const base=new T.CylinderGeometry(.28,.43,.78,8).translate(0,.39,0)
    const mesh=this.art.outlined(base,this.art.toon(0xb9a88e,'temple_stone'))
    mesh.position.copy(this.world(x,y,z))
    mesh.rotation.y=yaw
    this.add(mesh)
    const grip=crank?mergeGeometries([
      new T.TorusGeometry(.34,.044,6,20),
      new T.BoxGeometry(.075,.68,.075),
      new T.CylinderGeometry(.056,.056,.22,8).rotateX(Math.PI/2).translate(0,.32,.11),
    ]):mergeGeometries([
      new T.CylinderGeometry(.054,.069,.55,8).translate(0,.275,0),
      new T.CylinderGeometry(.078,.078,.43,8).rotateZ(Math.PI/2).translate(0,.55,0),
    ])
    const arm=this.art.outlined(grip,this.art.toon(0xffc276,'bronze'))
    arm.position.set(0,.77,crank?.35:0)
    mesh.add(arm)
    let t=.7
    this.animateLevers.push(()=>{
      if(t>=.7) return
      t=Math.min(.7,t+STEP)
      const f=t/.7
      if(crank) arm.rotation.z=-2*Math.PI*S(f,0,1)
      else arm.rotation.x=1.65*Math.sin(Math.PI*f)
    })
    const front=new T.Vector3(x+.65*Math.sin(yaw),y+.95,z+.65*Math.cos(yaw))
    const spot=this.spot('examine',id,front,{label:o.label??'Pull',repeat:true,script:async c=>{
      t=0
      void c.sfx('lever')
      onPull()
      await c.wait(700)
    }})
    return {spot,mesh}
  }
  plate(id:string,x:number,z:number,w=1.6,d=1.6) {
    const at=this.world(x,this.heightAt(x,z),z)
    const rim=new T.Mesh(new T.BoxGeometry(w,.11,d),this.art.toon(0xfbc47d,'bronze'))
    rim.position.copy(at)
    const slab=new T.Mesh(new T.BoxGeometry(w*.86,.1,d*.86),this.art.toon(0xc3b499,'temple_stone'))
    slab.position.y=.012
    rim.add(slab)
    this.add(rim)
    const plate={x:at.x,y:at.y,z:at.z,w,d,pressed:false,locked:false,mesh:rim}
    const signal='plate:'+id
    this.sensors.push(party=>{
      let pressed=plate.locked
      for(const friend of party) if(!friend.doll && onPlate(plate,friend.p)) {pressed=true;break}
      if(!pressed) for(const prop of this.loose) if(!prop.held && onPlate(plate,prop.p)) {pressed=true;break}
      if(pressed===plate.pressed) return
      plate.pressed=pressed
      rim.position.y=at.y-(pressed?.05:0)
      if(pressed) {
        this.signals.add(signal)
        void sound.sfx('plate')
      } else this.signals.delete(signal)
    })
    return plate
  }
  /** The supplied position is the slab centre when shut. */
  gate(id:string,x:number,y:number,z:number,w:number,h:number,d:number) {
    const at=this.world(x,y,z)
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),this.art.toon(0xb8a692,'temple_stone'))
    mesh.name=id
    mesh.position.copy(at)
    this.add(mesh)
    const motion=this.physics.create(R.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x,at.y,at.z),
      R.ColliderDesc.cuboid(w/2,h/2,d/2),scenery)
    const doorway=new R.Cuboid(w/2,h/2,d/2)
    const mask=groups(Group.world,Group.character|Group.doll|Group.loose)
    const blocked=(party:readonly Actor[])=>{
      // Warps and fresh spawns reach the scene query index only after the next physics step.
      for(const {p} of party) if(Math.abs(p.x-at.x)<=w/2+MOVE.radius &&
        Math.abs(p.z-at.z)<=d/2+MOVE.radius && Math.abs(p.y-at.y)<=h/2+MOVE.half) return true
      for(const {p} of this.loose) if(Math.abs(p.x-at.x)<=w/2 &&
        Math.abs(p.z-at.z)<=d/2 && Math.abs(p.y-at.y)<=h/2) return true
      // Include protruding corners of crates and individual ragdoll limbs.
      return this.physics.world.intersectionWithShape(at,motion.q,doorway,undefined,mask)!==null
    }
    const next=at.clone()
    let target=0,rise=0,moving=0
    this.gates.push({motion,mesh,step:party=>{
      const dir=Math.sign(target-rise)
      if(!dir || (dir<0 && blocked(party))) {
        moving=0
        return
      }
      if(moving!==dir) void sound.sfx('stone_slide')
      moving=dir
      rise=Math.abs(target-rise)<=3*STEP+1e-8?target:rise+dir*3*STEP
      next.y=at.y+rise
      motion.body.setNextKinematicTranslation(next)
    }})
    return {mesh,motion,open(on:boolean){target=on?h:0},get isOpen(){return rise===h}}
  }
  /** Register colliders and meshes under a name for `show`/`hide` from scripts. */
  name(id:string,colliders:R.Collider[],meshes:T.Object3D[],hidden=false) {
    this.named.set(id,{colliders,meshes})
    if(hidden) this.hide(id)
  }
  show(id:string) {
    const n=this.named.get(id)
    n?.colliders.forEach(c=>c.setEnabled(true))
    n?.meshes.forEach(m=>m.visible=true)
  }
  /** Something a script's `remove(id)` does besides hiding: break a bridge, drop a rock… */
  effect(id:string,run:()=>void) {this.effects.set(id,run)}
  hide(id:string) {
    const run=this.effects.get(id)
    if(run) {this.effects.delete(id);run()}
    const n=this.named.get(id)
    n?.colliders.forEach(c=>c.setEnabled(false))
    n?.meshes.forEach(m=>m.visible=false)
  }
  deactivate(id:string) {
    for(const list of [this.spots,this.volumes,this.deterrents] as {id:string,active:boolean}[][]) {
      for(const item of list) if(item.id===id) item.active=false
    }
    for(const s of this.spots) if(s.id===id) s.mesh.visible=false
  }
  prop(kind:PropKind,x:number,z:number,y=this.heightAt(x,z)+.53) {
    const at=this.world(x,y,z)
    let mesh:T.Mesh,shape:R.ColliderDesc
    if(kind==='core') {
      const amber=this.art.toon(0xffba42,'crystal')
      amber.emissive.set(0xe97b13)
      amber.transparent=true
      amber.opacity=.58
      mesh=this.art.outlined(new T.IcosahedronGeometry(.32),amber)
      const heart=this.art.toon(0x59ffdc)
      heart.emissive.set(0x19e7c9)
      mesh.add(new T.Mesh(new T.OctahedronGeometry(.21),heart),this.art.light(0xffb446,1.4))
      mesh.position.copy(at)
      // The shared lamp follows the interpolated mesh, even after it snaps into a socket.
      this.glows.push({at:mesh.position,color:0xffb446,intensity:5,distance:7})
      shape=R.ColliderDesc.ball(.3)
    } else if(kind==='log') {
      mesh=this.art.outlined(new T.CylinderGeometry(.23,.24,1.54,10).rotateZ(Math.PI/2),this.wood)
      shape=R.ColliderDesc.cylinder(.77,.23).setRotation(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),Math.PI/2))
    } else if(kind==='stone') {
      mesh=this.art.outlined(this.boulder(true).clone().scale(.33,.3,.33),this.rock)
      shape=R.ColliderDesc.ball(.31)
    } else {
      mesh=this.art.outlined(new T.BoxGeometry(.8,.8,.8),this.wood)
      const trim=new T.Mesh(mergeGeometries([-1,1].map(s=>new T.BoxGeometry(.087,.83,.83).translate(.29*s,0,0))),this.art.toon(0x73462c))
      mesh.add(trim)
      shape=R.ColliderDesc.cuboid(.4,.4,.4)
    }
    const motion=this.physics.create(R.RigidBodyDesc.dynamic().setTranslation(at.x,at.y,at.z)
      .setCcdEnabled(true).setAngularDamping(.85),shape.setMass(3).setFriction(.85),Group.loose)
    this.scene.add(mesh)
    const loose=new Loose(motion,mesh,kind==='core'?()=>{}:this.art.blob(this.scene,this.physics,1.45),kind)
    this.loose.push(loose)
    return loose
  }
  socket(id:string,x:number,y:number,z:number) {
    const at=this.world(x,y,z)
    const cup=new T.Mesh(new T.CylinderGeometry(.4,.23,.27,12).translate(0,-.34,0),
      this.art.toon(0xb6a990,'temple_stone'))
    const rim=new T.TorusGeometry(.35,.06,6,16).rotateX(Math.PI/2).translate(0,-.18,0)
    const bronze=this.art.toon(0xffc276,'bronze')
    bronze.emissive.set(0xffa12c)
    bronze.emissiveIntensity=0
    cup.add(new T.Mesh(rim,bronze))
    cup.position.copy(at)
    this.add(cup)
    const socket={at,mesh:cup,filled:false}
    this.sensors.push(()=>{
      if(socket.filled) return
      let near=false
      for(let i=0;i<this.loose.length;i++) {
        const core=this.loose[i]
        if(core.kind!=='core' || at.distanceToSquared(core.p)>9) continue
        near=true
        if(!captures(at,core.p,core.held)) continue
        core.releaseGrip?.()
        const body=core.motion.body
        body.setBodyType(R.RigidBodyType.Fixed,true)
        body.setTranslation(at,true)
        body.collider(0).setCollisionGroups(groups(Group.world))
        core.motion.reset()
        core.motion.interpolate(core.mesh,1)
        this.loose.splice(i,1)
        socket.filled=true
        this.signals.add('socket:'+id)
        void sound.sfx('plate')
        break
      }
      bronze.emissiveIntensity=near && !socket.filled?1.6:0
    })
    return socket
  }

  // ---- steam vents, crumbling pieces, the breeze, waterfalls -----------------------------------
  /**
   * A steam vent at (x, z) (builder coordinates). Each `period` it blasts for `blast` seconds after
   * shaking for `warn`. A floor vent (a low crusted mound you can walk onto) throws whoever stands in
   * its column upward at `power`; a side vent (`dir`: its mouth is in a wall at (x, z), y + 0.9)
   * shoves friends along `dir` and knocks them over. Loose props ride the steam too. Build before `finish`.
   */
  vent(id:string,x:number,z:number,o:VentOptions={}) {
    const at=this.world(x,o.y??this.heightAt(x,z),z)
    const radius=o.radius??.9
    const dir=o.dir?new T.Vector3(o.dir.x,0,o.dir.z).normalize():undefined
    if(!dir) {
      const sides=new T.CylinderGeometry(radius*1.08,radius*1.75,.24,16,1,true).translate(0,.12,0)
      const crust=new T.RingGeometry(radius*.78,radius*1.08,16,1).rotateX(-Math.PI/2).translate(0,.24,0)
      const tone=(geo:T.BufferGeometry,r:number,g:number,b:number)=>{
        const n=geo.attributes.position.count
        const colors=new Float32Array(n*3)
        for(let i=0;i<n;i++) colors.set([r,g,b],i*3)
        geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
        return geo
      }
      this.addRock(mergeGeometries([tone(sides,.56,.5,.45),tone(crust,1,.9,.58)]).translate(at.x,at.y,at.z))
      this.physics.fixed(R.ColliderDesc.cylinder(.12,radius*1.4).setTranslation(at.x,at.y+.12,at.z))
    }
    const vent:Vent={id,at,period:o.period??4.5,blast:o.blast??1.2,warn:o.warn??.8,phase:o.phase??0,
      power:o.power??13,radius,dir,reach:o.reach??3.2,state:'idle',root:this.root,index:0,first:0}
    this.vents.push(vent)
    return {id,at,phase:(t:number)=>ventPhase(t,vent.period,vent.blast,vent.warn,vent.phase)}
  }
  /** Is a point inside a vent's blast? */
  private inJet(v:Vent,p:T.Vector3) {
    const dx=p.x-v.at.x,dz=p.z-v.at.z,dy=p.y-v.at.y
    if(!v.dir) return dx*dx+dz*dz<=v.radius*v.radius && dy>=-.3 && dy<=2.2
    const along=dx*v.dir.x+dz*v.dir.z,across=Math.abs(dx*v.dir.z-dz*v.dir.x)
    return along>=-.3 && along<=v.reach && across<=v.radius && dy>=-.4 && dy<=2.3
  }
  private blow(time:number,party:readonly Actor[]) {
    const leader=party[0]
    for(const v of this.vents) {
      const state=ventPhase(time,v.period,v.blast,v.warn,v.phase)
      if(state!==v.state) {
        v.state=state
        if(state==='blast' && leader && leader.p.distanceToSquared(v.at)<900) sound.sfxAt('steam',v.at)
      }
      if(state!=='blast') continue
      for(const f of party as readonly Blown[]) {
        if(f.doll || f.heldBy || f.hanging || !f.body || !this.inJet(v,f.p)) continue
        const lv=f.body.linvel()
        if(v.dir) {
          const shove=this.v3.set(v.dir.x*7,3.2,v.dir.z*7)
          f.body.setLinvel(shove,true)
          f.flop?.(shove.clone())
        } else if(lv.y<v.power*.7) {
          f.body.setLinvel({x:lv.x*.6,y:v.power,z:lv.z*.6},true)
          // Landing back on the vent after a missed ledge is a bump, not a flop.
          f.immunity=Math.max(f.immunity??0,2.4)
        }
      }
      for(const prop of this.loose) {
        if(prop.held || !this.inJet(v,prop.p)) continue
        const body=prop.motion.body,lv=body.linvel()
        if(v.dir) body.setLinvel({x:v.dir.x*7,y:3,z:v.dir.z*7},true)
        else if(lv.y<v.power*.6) body.setLinvel({x:lv.x,y:v.power*.85,z:lv.z},true)
      }
    }
  }
  /**
   * A plank or slab (box of w × h × d centred at x, y, z, builder coordinates) that can give way:
   * `fall()` shakes it, then drops its collider and tumbles it out of sight; `restore()` puts it
   * back. With `step`, it falls that long after any friend first stands on it. All pieces of one
   * material in one zone are a single draw call. Build before `finish`.
   */
  crumble(x:number,y:number,z:number,w:number,h:number,d:number,o:CrumbleOptions={}):Crumble {
    const at=this.world(x,y,z)
    const q=new T.Quaternion().setFromEuler(new T.Euler(-(o.pitch??0),o.yaw??0,0,'YXZ'))
    const size=new T.Vector3(w,h,d)
    const collider=this.physics.fixed(R.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(at.x,at.y,at.z).setRotation(q))
    const clock:CrumbleClock={stage:'solid',timer:0}
    const a=this.random()*Math.PI*2
    const slot:CrumbleSlot={index:0,root:this.root,material:o.material??this.wood,moved:false,
      spin:new T.Vector3(Math.cos(a),0,Math.sin(a)),crumble:undefined!}
    const crumble:Crumble={at,q,size,collider,clock,step:o.step,
      fall(delay=.3) {
        if(clock.stage!=='solid') return
        clock.stage='shaking'
        clock.timer=delay
        slot.moved=true
      },
      restore() {
        clock.stage='solid'
        clock.timer=0
        collider.setEnabled(true)
        slot.moved=true
      },
      remove() {
        clock.stage='gone'
        clock.timer=0
        collider.setEnabled(false)
        slot.moved=true
      },
      get fallen() {return clock.stage!=='solid'},
    }
    slot.crumble=crumble
    this.slots.push(slot)
    this.crumbles.push(crumble)
    return crumble
  }
  /** Put every crumbled piece back (a chapter's `respawned` usually wants this). */
  restoreCrumbles() {for(const c of this.crumbles) c.restore()}
  /** Is a body standing on (or lying on) a crumbling piece? */
  private onCrumble(c:Crumble,p:T.Vector3) {
    const local=this.local.copy(p).sub(c.at).applyQuaternion(this.q4.copy(c.q).invert())
    const lift=local.y-c.size.y/2
    return Math.abs(local.x)<=c.size.x/2+.12 && Math.abs(local.z)<=c.size.z/2+.12 && lift>=-.15 && lift<=1.05
  }
  private crumbleStep(party:readonly Actor[]) {
    const leader=party[0]
    for(const s of this.slots) {
      const c=s.crumble,stage=c.clock.stage
      if(stage==='gone') continue
      let touched=false
      if(stage==='solid' && c.step!==undefined) for(const f of party) if(this.onCrumble(c,f.p)) {touched=true;break}
      if(crumbleTick(c.clock,STEP,touched,c.step)) {
        c.collider.setEnabled(false)
        if(leader && leader.p.distanceToSquared(c.at)<1600) sound.sfxAt('crumble',c.at)
      }
      if(c.clock.stage!=='solid') s.moved=true
    }
  }
  /**
   * Leaves (or dust: `key`) drifting along a polyline of points (builder coordinates), looping,
   * tumbling and shrinking away at both ends. One draw call. Hide it with `visible = false`.
   */
  breeze(points:[number,number,number][],o:BreezeOptions={}) {
    const {count=36,speed=1.6,key='leaf',spread=.6,size=.26}=o
    const list=points.map(([x,y,z])=>this.world(x,y,z))
    const lengths=[0]
    for(let i=1;i<list.length;i++) lengths.push(lengths[i-1]+list[i].distanceTo(list[i-1]))
    const map=texture(key,(c,w,h)=>{
      c.fillStyle='#86a845'
      c.beginPath()
      c.ellipse(w/2,h/2,w*.42,h*.22,-.6,0,Math.PI*2)
      c.fill()
    },128)
    const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshLambertMaterial({map,alphaTest:.45,side:T.DoubleSide}),count)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled=false
    this.root.add(mesh)
    this.breezes.push({mesh,points:list,lengths,total:lengths[lengths.length-1],speed,spread,size})
    return {mesh,get visible() {return mesh.visible},set visible(on:boolean) {mesh.visible=on}}
  }
  private drawBreezes(t:number) {
    const m=this.m4
    for(const b of this.breezes) {
      if(!b.mesh.visible || b.mesh.parent?.visible===false || b.total<=0) continue
      const n=b.mesh.count
      for(let i=0;i<n;i++) {
        const seed=i*7.31,pace=.8+.4*Math.abs(Math.sin(seed*3.1))
        const s=T.MathUtils.euclideanModulo(i/n*b.total+t*b.speed*pace,b.total)
        let j=1
        while(j<b.lengths.length-1 && b.lengths[j]<s) j++
        const a=b.points[j-1],z=b.points[j],span=b.lengths[j]-b.lengths[j-1]
        this.v3.lerpVectors(a,z,span>0?(s-b.lengths[j-1])/span:0)
        this.v3.x+=Math.sin(t*1.3+seed)*b.spread
        this.v3.y+=Math.sin(t*1.9+seed*1.7)*b.spread*.6
        this.v3.z+=Math.cos(t*1.1+seed*2.3)*b.spread
        this.q4.setFromEuler(this.e3.set(t*2.1+seed,t*1.7+seed*2,t*1.3+seed))
        this.s3.setScalar(b.size*S(s,0,1.5)*S(b.total-s,0,1.5))
        b.mesh.setMatrixAt(i,m.compose(this.v3,this.q4,this.s3))
      }
      b.mesh.instanceMatrix.needsUpdate=true
    }
  }
  /**
   * A sheet of falling water `width` wide from `top` down to `bottom` (world heights) at (x, z),
   * facing +z turned by `yaw`, with foam at its foot and mist. The water scrolls in `render`.
   */
  waterfall(x:number,z:number,width:number,top:number,bottom:number,o:{yaw?:number}={}) {
    const yaw=o.yaw??0,height=top-bottom
    if(!this.fallsMaterial) {
      const map=this.fallsMap=texture('',(c,w,h)=>{
        c.fillStyle='#9fdff0'
        c.fillRect(0,0,w,h)
        for(let i=0;i<90;i++) {
          c.fillStyle=i%3?'rgba(255,255,255,.55)':'rgba(40,120,150,.35)'
          c.fillRect(Math.random()*w,Math.random()*h,2+Math.random()*4,20+Math.random()*70)
        }
      },128,256)
      map.wrapS=map.wrapT=T.RepeatWrapping
      this.fallsMaterial=new T.MeshBasicMaterial({map,transparent:true,opacity:.82,depthWrite:false,side:T.DoubleSide})
    }
    const geo=new T.PlaneGeometry(width,height)
    const uv=geo.attributes.uv
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*width/2.5,uv.getY(i)*height/5.6)
    const sheet=new T.Mesh(geo,this.fallsMaterial)
    sheet.position.copy(this.world(x,(top+bottom)/2,z))
    sheet.rotation.y=yaw
    const sin=Math.sin(yaw),cos=Math.cos(yaw)
    const foam=new T.Mesh(new T.CircleGeometry(Math.max(1.2,width*.6),24).rotateX(-Math.PI/2),
      new T.MeshBasicMaterial({color:0xf2fdff,transparent:true,opacity:.55,depthWrite:false}))
    foam.position.copy(this.world(x+sin*.9,bottom+.06,z+cos*.9))
    this.root.add(sheet,foam)
    for(let i=0;i<3;i++) {
      const across=(i-1)*width*.35
      const mist=this.art.light(0x6f97a3,1.4+i*.3)
      mist.position.copy(this.world(x+cos*across+sin*(1.2+i*.4),bottom+.5+i*.6,z-sin*across+cos*(1.2+i*.4)))
      this.root.add(mist)
    }
    return {sheet,foam}
  }
  /** Called by `Game` after every respawn, once the party is placed: reset the attempt here. */
  respawned() {}
  /** Turn the vents and crumbling pieces into a few instanced meshes (from `finish`). */
  private buildMachines() {
    const box=new T.BoxGeometry(1,1,1)
    const uv=box.attributes.uv
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*.6,uv.getY(i)*.6)
    const sets=new Map<T.Object3D,Map<T.Material,CrumbleSlot[]>>()
    for(const s of this.slots) {
      let byMaterial=sets.get(s.root)
      if(!byMaterial) sets.set(s.root,byMaterial=new Map())
      const list=byMaterial.get(s.material)??[]
      list.push(s)
      byMaterial.set(s.material,list)
    }
    for(const [root,byMaterial] of sets) for(const [material,list] of byMaterial) {
      const mesh=new T.InstancedMesh(box,material,list.length)
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      list.forEach((s,i)=>{
        s.mesh=mesh
        s.index=i
        mesh.setMatrixAt(i,this.m4.compose(s.crumble.at,s.crumble.q,s.crumble.size))
      })
      root.add(mesh)
    }
    const byRoot=new Map<T.Object3D,Vent[]>()
    for(const v of this.vents) {
      const list=byRoot.get(v.root)??[]
      list.push(v)
      byRoot.set(v.root,list)
    }
    if(!byRoot.size) return
    const smoke=texture('smoke',(c,w,h)=>{
      const g=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2)
      g.addColorStop(0,'#f2eeeacc')
      g.addColorStop(1,'#f2eeea00')
      c.fillStyle=g
      c.fillRect(0,0,w,h)
    },256,230)
    const steamMaterial=new T.MeshBasicMaterial({map:smoke,color:0xf6f1ea,transparent:true,depthWrite:false})
    steamMaterial.onBeforeCompile=s=>{
      s.vertexShader='attribute float fade;\nvarying float vFade;\n'+s.vertexShader.replace('#include <project_vertex>',`
        vFade = fade;
        vec4 mvPosition = modelViewMatrix * instanceMatrix[3];
        mvPosition.xy += position.xy * instanceMatrix[0].x;
        gl_Position = projectionMatrix * mvPosition;`)
      s.fragmentShader='varying float vFade;\n'+s.fragmentShader.replace('#include <alphamap_fragment>',
        'diffuseColor.a *= vFade;\n#include <alphamap_fragment>')
    }
    steamMaterial.customProgramCacheKey=()=>'steam'
    const mouthMaterial=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide})
    for(const [root,vents] of byRoot) {
      let total=0
      vents.forEach((v,i)=>{
        v.index=i
        v.first=total
        total+=v.dir?12:16
      })
      const geo=new T.PlaneGeometry(1,1)
      const fade=new T.InstancedBufferAttribute(new Float32Array(total),1)
      fade.setUsage(T.DynamicDrawUsage)
      geo.setAttribute('fade',fade)
      const steam=new T.InstancedMesh(geo,steamMaterial,total)
      steam.instanceMatrix.setUsage(T.DynamicDrawUsage)
      steam.frustumCulled=false
      const mouths=new T.InstancedMesh(new T.CircleGeometry(1,18),mouthMaterial,vents.length)
      mouths.instanceMatrix.setUsage(T.DynamicDrawUsage)
      for(let i=0;i<vents.length;i++) mouths.setColorAt(i,this.c3.setHex(0xff7a1e))
      root.add(mouths,steam)
      this.ventMeshes.set(root,{mouths,steam,fade,vents})
    }
  }
  private drawVents(t:number) {
    const m=this.m4
    for(const set of this.ventMeshes.values()) {
      if(set.steam.parent?.visible===false) continue
      for(const v of set.vents) {
        const c=T.MathUtils.euclideanModulo(t+v.phase,v.period)
        const blasting=c<v.blast,warning=c>=v.period-v.warn
        const tail=blasting?1:Math.max(0,1-(c-v.blast)/.7)
        const full=v.dir?v.reach+1:6.5
        const strength=blasting?.9:Math.max(warning?.5:.22,.9*tail)
        const height=blasting?full*Math.min(1,c/.25):Math.max(warning?1.8:1.1,full*tail)
        const rate=blasting||tail>0?1.7:warning?.8:.35
        // The mouth: a glowing disc that shakes before a blast.
        const mouth=this.spout.copy(v.at)
        if(v.dir) {
          mouth.y+=.9
          this.q4.setFromUnitVectors(forward,v.dir)
        } else {
          mouth.y+=.25
          this.q4.setFromAxisAngle(xAxis,-Math.PI/2)
        }
        if(warning) mouth.add(this.local.set(Math.sin(t*61)*.03,Math.sin(t*47)*.02,Math.cos(t*53)*.03))
        this.s3.setScalar((v.dir?.7:.8)*v.radius*(blasting?1.12:1))
        set.mouths.setMatrixAt(v.index,m.compose(mouth,this.q4,this.s3))
        set.mouths.setColorAt(v.index,this.c3.setHex(blasting?0xfff0c4:warning?0xffb04a:0xff7a1e))
        const n=v.dir?12:16
        for(let j=0;j<n;j++) {
          const seed=j*12.9898
          const f=T.MathUtils.euclideanModulo(t*rate+j/n+Math.abs(Math.sin(seed))*.13,1)
          const p=this.v3.copy(mouth)
          const wobble=(.35+.25*f)*v.radius*f
          if(v.dir) {
            p.addScaledVector(v.dir,f*height)
            p.x+=v.dir.z*Math.sin(seed+t*1.7)*wobble
            p.z-=v.dir.x*Math.sin(seed+t*1.7)*wobble
            p.y+=f*height*.18+Math.cos(seed*1.3+t*1.4)*wobble*.6
          } else {
            p.y+=f*height
            p.x+=Math.sin(seed+t*1.7)*wobble
            p.z+=Math.cos(seed*1.7+t*1.3)*wobble
          }
          const size=v.radius*(blasting||tail>0?.9+1.9*f:.35+.9*f)
          set.steam.setMatrixAt(v.first+j,m.makeScale(size,size,size).setPosition(p))
          set.fade.setX(v.first+j,strength*Math.sin(Math.PI*f))
        }
      }
      set.mouths.instanceMatrix.needsUpdate=true
      if(set.mouths.instanceColor) set.mouths.instanceColor.needsUpdate=true
      set.steam.instanceMatrix.needsUpdate=true
      set.fade.needsUpdate=true
    }
  }
  private drawCrumbles() {
    const m=this.m4
    for(const s of this.slots) {
      if(!s.moved || !s.mesh) continue
      const c=s.crumble,{stage,timer}=c.clock
      if(stage==='solid') {
        m.compose(c.at,c.q,c.size)
        s.moved=false
      } else if(stage==='gone') {
        m.makeScale(0,0,0)
        s.moved=false
      } else if(stage==='shaking') {
        this.v3.set(Math.sin(timer*97)*.035,Math.sin(timer*71)*.02,Math.cos(timer*83)*.035).add(c.at)
        m.compose(this.v3,c.q,c.size)
      } else {
        this.v3.copy(c.at).addScaledVector(s.spin,timer*.7)
        this.v3.y-=.5*MOVE.gravity*timer*timer
        this.local.set(-s.spin.z,0,s.spin.x)
        this.q4.setFromAxisAngle(this.local,timer*2.6).multiply(c.q)
        m.compose(this.v3,this.q4,c.size)
      }
      s.mesh.setMatrixAt(s.index,m)
      s.mesh.instanceMatrix.needsUpdate=true
    }
  }
  /** Rocks rain down over a region (falling props stay grabbable afterwards). */
  debris(x:number,z:number,w:number,d:number,count:number,height=7) {
    for(let i=0;i<count;i++) {
      const px=x+(this.random()-.5)*w, pz=z+(this.random()-.5)*d
      const rock=this.prop('stone',px,pz,this.heightAt(px,pz)+height+this.random()*3)
      rock.motion.body.setLinvel({x:0,y:-4-this.random()*4,z:0},true)
    }
  }
  /** A wobbly plank bridge along z. Returns its joints (index i joins plank i−1 to plank i) to break it later. */
  bridge(x=0,z0=3.6,z1=-3.6,y=.12) {
    const joints:R.ImpulseJoint[][]=[]
    x+=this.o.x;z0+=this.o.z;z1+=this.o.z;y+=this.o.y
    const zero=new T.Vector3()
    const world=this.physics.world
    const pin=(z:number)=>world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x,y,z))
    const count=Math.round(Math.abs(z1-z0)/.6), step=Math.sign(z1-z0)*.6
    let prev=pin(z0)
    const geo=new T.BoxGeometry(2.38,.16,.57)
    for(let i=0;i<=count;i++) {
      const z=z0+step/2+i*step
      const plank=i===count?null:this.physics.create(R.RigidBodyDesc.dynamic().setTranslation(x,y,z)
        .setLinearDamping(2).setAngularDamping(3).setAdditionalSolverIterations(6),
        R.ColliderDesc.cuboid(1.19,.08,.285).setMass(5),scenery)
      const next=plank?.body??pin(z1)
      const half=Math.sign(step)*.305
      const pair:R.ImpulseJoint[]=[]
      for(const side of [-1,1]) {
        const joint=R.JointData.spherical({x:side*.95,y:0,z:i?half:0},{x:side*.95,y:0,z:plank ? -half : 0})
        const made=world.createImpulseJoint(joint,prev,next,true)
        made.setContactsEnabled(false)
        pair.push(made)
      }
      joints.push(pair)
      if(plank) {
        const mesh=new T.Mesh(geo,this.wood)
        this.scene.add(mesh)
        this.planks.push({motion:plank,mesh})
        const anchor=world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x,y+1,z))
        pair.push(world.createImpulseJoint(R.JointData.spring(.82,470,24,zero,zero),anchor,next,true))
      }
      prev=next
    }
    return joints
  }
  /** Break joints made by `bridge` (e.g. the middle few), letting planks fall. */
  snap(joints:R.ImpulseJoint[][],from:number,to:number) {
    for(let i=from;i<=to;i++) for(const j of joints[i]??[]) {
      if(this.physics.world.impulseJoints.contains(j.handle)) this.physics.world.removeImpulseJoint(j,true)
    }
  }
  /** Many copies of one mesh (matrices in builder coordinates). */
  instances(geometry:T.BufferGeometry,mat:T.Material,list:T.Matrix4[]) {
    const mesh=new T.InstancedMesh(geometry,mat,list.length)
    const shift=new T.Matrix4().makeTranslation(this.o.x,this.o.y,this.o.z)
    list.forEach((m,i)=>mesh.setMatrixAt(i,m.clone().premultiply(shift)))
    this.root.add(mesh)
    return mesh
  }
  /** A faceted boulder of radius ~1 with a flatter bottom (shared). `smooth` keeps shared vertices (for outlines). */
  boulder(smooth=false) {
    if(this.boulderShape) return smooth?this.boulderShape[0]:this.boulderShape[1]
    const g=new T.IcosahedronGeometry(1,2),p=g.attributes.position
    for(let i=0;i<p.count;i++) {
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      const k=1+.2*fbm(x*1.3+7,y*1.3,z*1.3)+.06*Math.sign(Math.sin(y*5+x*2))
      p.setXYZ(i,x*k,y<-.35?-.35+(y+.35)*.3:y*k,z*k)
    }
    // Icosahedrons are unindexed: per-triangle normals make the faceted look.
    g.computeVertexNormals()
    const welded=mergeVertices(g.clone().deleteAttribute('normal'))
    welded.computeVertexNormals()
    this.boulderShape=[welded,g]
    return smooth?welded:g
  }
  /** One boulder with a ball collider: rubble, scenery. Returns both so scripts can hide it. */
  stone(x:number,y:number,z:number,size:number) {
    const at=this.world(x,y,z)
    const mesh=new T.Mesh(this.boulder(),this.rock)
    mesh.position.copy(at)
    mesh.scale.setScalar(size)
    mesh.rotation.y=this.random()*6
    this.root.add(mesh)
    return {mesh,collider:this.ball(x,y,z,size*.95)}
  }
  /** A static ball collider. */
  ball(x:number,y:number,z:number,radius:number) {
    const at=this.world(x,y,z)
    return this.physics.fixed(R.ColliderDesc.ball(radius).setTranslation(at.x,at.y,at.z))
  }
  /** Camera-facing plant cards, one draw call per sprite sheet. */
  plants(key:string,list:T.Matrix4[],fallback='#70a34a') {
    const map=texture(key,(c,w,h)=>{
      for(let i=0;i<17;i++) {
        c.fillStyle=i%2?fallback:'#4e884c'
        c.beginPath()
        c.ellipse(w/2+Math.sin(i)*69,h*.69,8,52+i*3,Math.sin(i),0,Math.PI*2)
        c.fill()
      }
    })
    const mat=new T.MeshBasicMaterial({map,alphaTest:.4,side:T.DoubleSide})
    mat.onBeforeCompile=s=>{
      s.vertexShader=s.vertexShader.replace('#include <project_vertex>',`
        vec4 mvPosition = modelViewMatrix * instanceMatrix[3];
        mvPosition.xy += position.xy * instanceMatrix[0].x;
        gl_Position = projectionMatrix * mvPosition;`)
    }
    mat.customProgramCacheKey=()=>'plants'
    return this.instances(new T.PlaneGeometry(1.16,1).translate(0,.52,0),mat,list)
  }
  /** A flat picture on a wall: `frame` picks a cell of a `cols`×`rows` sheet. */
  decal(key:string,x:number,y:number,z:number,w:number,h:number,yaw=0,frame=0,cols=1,rows=1,tint=0xffffff) {
    // Own texture per decal: a clone would upload the blank canvas and never refresh.
    const map=texture(key,()=>{},512,512*rows/cols)
    map.repeat.set(1/cols,1/rows)
    map.offset.set((frame%cols)/cols,1-(Math.floor(frame/cols)+1)/rows)
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshLambertMaterial({map,color:tint,transparent:true,depthWrite:false,
      polygonOffset:true,polygonOffsetFactor:-2}))
    mesh.position.copy(this.world(x,y,z))
    mesh.rotation.y=yaw
    this.root.add(mesh)
    return mesh
  }
  /** A picture lying on the ground (tracks, stains), following the slope roughly. */
  floorDecal(key:string,x:number,z:number,w:number,h:number,yaw=0) {
    const mesh=this.decal(key,x,this.heightAt(x,z)+.04,z,w,h)
    mesh.geometry.rotateX(-Math.PI/2)
    mesh.rotation.y=yaw
    return mesh
  }
  /**
   * A coloured glow (crystals, fungus). Any number can be placed: the four nearest the
   * player share four real lights, so shaders never change while walking.
   */
  glow(x:number,y:number,z:number,color:number,intensity=6,distance=10) {
    const at=this.world(x,y,z)
    this.glows.push({at,color,intensity,distance})
    const halo=this.art.light(color,1.4)
    halo.position.copy(at)
    this.root.add(halo)
  }
  /** Underground mood for a single-zone cave area: no sky, dark fog, dim fill light. */
  cave(fog=0x0d1c21,density=.04,fill=1.5) {
    this.scene.background=new T.Color(fog)
    this.scene.fog=new T.FogExp2(fog,density)
    this.scene.add(new T.HemisphereLight(0xd3dcdc,0x3d362e,fill))
  }
  finish() {
    this.o.set(0,0,0)
    for(const [root,list] of this.merged) {
      // Unshared vertices give every triangle its own normal: chiselled, faceted rock.
      const geo=mergeGeometries(list).toNonIndexed()
      geo.computeVertexNormals()
      root.add(new T.Mesh(geo,this.shell))
      list.forEach(g=>g.dispose())
    }
    this.merged.clear()
    if(this.glows.length) for(let i=0;i<Math.min(4,this.glows.length);i++) {
      const light=new T.PointLight(0xffffff,0,10,1.6)
      this.shared.push(light)
      this.scene.add(light)
    }
    this.buildMachines()
    this.scene.add(this.waves)
    this.physics.step()
  }
  render(alpha:number,t:number) {
    for(const p of this.loose) {
      p.motion.interpolate(p.mesh,alpha)
      p.shadow(p.mesh.position)
    }
    for(const p of this.planks) p.motion.interpolate(p.mesh,alpha)
    for(const g of this.gates) g.motion.interpolate(g.mesh,alpha)
    for(const s of this.spots) {
      if(!s.active) continue
      if(s.kind==='collectible') {
        s.mesh.position.y=s.at.y+.12*Math.sin(t*2.4)
        s.mesh.rotation.y=t*1.6
      } else if(s.kind==='examine') s.mesh.scale.setScalar(.55*(1+.25*Math.sin(t*3)))
    }
    if(this.fallsMap) this.fallsMap.offset.y=t*1.6
    this.drawCrumbles()
    this.drawVents(t)
    this.drawBreezes(t)
    this.art.tile('caustics').offset.set(t*.054,t*.1)
    this.waves.position.y=Math.sin(t*2)*.024
  }
  /** Give the shared lights to the glows nearest the player. */
  private light(player:T.Vector3) {
    if(!this.shared.length) return
    const near=this.glows.map(g=>({g,d:g.at.distanceToSquared(player)})).sort((a,b)=>a.d-b.d)
    this.shared.forEach((lamp,i)=>{
      const g=near[i]?.g
      lamp.intensity=g?g.intensity:0
      if(!g) return
      lamp.position.copy(g.at)
      lamp.color.setHex(g.color)
      lamp.distance=g.distance
    })
  }
  /** A sound at a world position draws nearby guards off patrol. */
  noise(at:R.Vector,radius=12) {
    for(const g of this.guards) if(hears(g.p,at,radius)) g.investigate(at)
  }
  /** Called by `Game` every fixed tick before physics: guards, then the area's own `update`. */
  step(time:number,party:readonly Actor[]) {
    // Let props settle on load. Earlier chapters keep their original quiet props.
    if(!this.chapter || this.chapter>=5) for(const prop of this.loose) {
      if(this.age>=1 && impact(prop.prevV,prop.motion.v)) {
        this.noise(prop.p)
        sound.sfxAt('pebble',prop.p)
      }
      prop.prevV.copy(prop.motion.v)
    }
    this.age+=STEP
    this.alarm=Math.max(0,this.alarm-STEP)
    for(const g of this.guards) {
      const alarm=g.update(STEP,this.held||this.alarm>0?undefined:party[0])
      if(alarm && !this.alarm) {
        this.alarm=4
        for(const other of this.guards) other.meter=0
        this.alerts.push(this.caught)
      }
    }
    for(const sense of this.sensors) sense(party)
    if(this.vents.length) this.blow(time,party)
    if(this.slots.length) this.crumbleStep(party)
    for(const animate of this.animateLevers) animate()
    this.update(time,party)
    for(const gate of this.gates) gate.step(party)
  }
  /** Per-tick hook (fixed 60 Hz, before physics): moving platforms and other machines. */
  update(_time:number,_party:readonly Actor[]) {}
  /** A patrolling guard (path in builder coordinates) who spots the leader: see `Guard`. */
  guard(o:GuardOptions) {
    const shifted={...o,path:o.path.map(([x,z])=>[x+this.o.x,z+this.o.z] as [number,number])}
    const g=new Guard(this.root,this.physics,(x,z)=>this.ground(x,z),shifted)
    this.guards.push(g)
    return g
  }
  /**
   * Many animated sprite-sheet characters in one draw call: camera-facing quads with a frame
   * (column of a `cols`-wide sheet) and a horizontal flip per instance. `set` places one
   * (world coordinates, feet at y); call it from `draw` to animate.
   */
  crowd(key:string,cols:number,width:number,height:number,count:number,sheet:[number,number]=[512,512]) {
    const map=texture(key,()=>{},sheet[0],sheet[1])
    const mat=new T.MeshBasicMaterial({map,alphaTest:.45,side:T.DoubleSide})
    mat.onBeforeCompile=s=>{
      s.vertexShader='attribute vec2 sheet;\n'+s.vertexShader
        .replace('#include <uv_vertex>',`#include <uv_vertex>
          vMapUv = vec2(((sheet.y > .5 ? 1. - uv.x : uv.x) + sheet.x) / ${cols}.0, uv.y);`)
        .replace('#include <project_vertex>',`
          vec4 mvPosition = modelViewMatrix * instanceMatrix[3];
          mvPosition.xy += position.xy * instanceMatrix[0].x;
          gl_Position = projectionMatrix * mvPosition;`)
    }
    mat.customProgramCacheKey=()=>'crowd'+cols
    const geo=new T.PlaneGeometry(width,height).translate(0,height/2,0)
    const frames=new T.InstancedBufferAttribute(new Float32Array(count*2),2)
    frames.setUsage(T.DynamicDrawUsage)
    geo.setAttribute('sheet',frames)
    const mesh=new T.InstancedMesh(geo,mat,count)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled=false
    this.root.add(mesh)
    const m=new T.Matrix4()
    return {
      mesh,
      set(i:number,x:number,y:number,z:number,frame=0,flip=false,scale=1) {
        mesh.setMatrixAt(i,m.makeScale(scale,scale,scale).setPosition(x,y,z))
        frames.setXY(i,frame,flip?1:0)
        mesh.instanceMatrix.needsUpdate=true
        frames.needsUpdate=true
      },
    }
  }
  /**
   * Giant mushrooms: [x, z, top height (world y), cap radius, bouncy?]. Stems, caps and gills are
   * instanced (one draw call each); caps get convex colliders you can stand on; bouncy caps glow
   * and launch whoever lands on them.
   */
  mushrooms(list:[number,number,number,number,boolean?][]) {
    const dome=new T.SphereGeometry(1,18,7,0,Math.PI*2,0,Math.PI/2).scale(1,.34,1)
    const hull=new Float32Array(dome.attributes.position.array)
    const stems:T.Matrix4[]=[],caps:T.Matrix4[]=[],glows:T.Matrix4[]=[],gills:T.Matrix4[]=[]
    for(const [x,z,top,r,bouncy] of list) {
      const floor=this.heightAt(x,z),height=top-floor-r*.34
      const at=this.world(x,floor,z)
      const turn=this.random()*6
      stems.push(new T.Matrix4().compose(at,new T.Quaternion().setFromAxisAngle(up,turn),new T.Vector3(r*.2,height,r*.2)))
      const cap=new T.Matrix4().makeRotationY(turn).scale(new T.Vector3(r,r,r)).setPosition(at.x,at.y+height,at.z)
      ;(bouncy?glows:caps).push(cap)
      gills.push(cap.clone())
      const points=new Float32Array(hull.length)
      for(let i=0;i<hull.length;i+=3) {points[i]=hull[i]*r;points[i+1]=hull[i+1]*r;points[i+2]=hull[i+2]*r}
      const collider=this.physics.fixed(R.ColliderDesc.convexHull(points)!.setTranslation(at.x,at.y+height,at.z))
      if(bouncy) this.bouncy.add(collider.handle)
      this.physics.fixed(R.ColliderDesc.cylinder(height/2,r*.18).setTranslation(at.x,at.y+height/2,at.z))
    }
    const shift=new T.Matrix4().makeTranslation(-this.o.x,-this.o.y,-this.o.z)
    const local=(m:T.Matrix4[])=>m.map(x=>x.clone().premultiply(shift))
    this.instances(new T.CylinderGeometry(.75,1.15,1,10,1,true).translate(0,.5,0),this.art.toon(0xf3e6c8,'mushroom_stem'),local(stems))
    const plain=this.art.toon(0xc7a6ff,'mushroom_cap')
    plain.emissive.set(0x2a1946)
    if(caps.length) this.instances(dome,plain,local(caps))
    const bright=this.art.toon(0x52ffca,'mushroom_cap')
    bright.emissive.set(0x116355)
    if(glows.length) this.instances(dome,bright,local(glows))
    this.instances(new T.CircleGeometry(.96,18).rotateX(Math.PI/2),this.art.toon(0x8a6f9c),local(gills))
  }
  /** Per-frame mood. Areas override for fog and sky effects. */
  draw(alpha:number,t:number,eye:T.Vector3,player:T.Vector3) {
    this.render(alpha,t)
    if(this.guards.length) {
      const right=new T.Vector3().subVectors(player,eye).setY(0).normalize()
      right.set(-right.z,0,right.x)
      for(const g of this.guards) g.draw(t,right)
    }
    this.light(player)
    this.boing=Math.max(0,this.boing-1/60)
  }
  dispose() {
    disposeScene(this.scene)
    this.physics.world.free()
  }
}
