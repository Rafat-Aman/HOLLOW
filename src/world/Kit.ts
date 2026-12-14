import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Art, disposeScene, texture } from '../render/Art'
import { Physics, scenery, Group, type Motion } from '../physics/World'
import type { Script } from '../game/systems/Script'

export type Height = (x:number,z:number) => number
export class Loose {
  held=false
  constructor(readonly motion:Motion,readonly mesh:T.Mesh,readonly shadow:(p:T.Vector3)=>void) {}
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
  mesh:T.Object3D, script?:Script
}
/** A throw spot: a bot lifts the leader here and throws them along `dir`. */
export interface Boost { at:T.Vector3, dir:T.Vector3 }
interface Named { colliders:R.Collider[], meshes:T.Object3D[] }
export interface TerrainOptions {
  width?:number, depth?:number, cols?:number, rows?:number, base?:string, blend?:string,
  /** Sets the vertex tint and returns how much of the base tile to show (0 = blend tile). */
  tint?:number, paint?:(x:number,z:number,y:number,c:T.Color)=>number,
}

const up=new T.Vector3(0,1,0)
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
  readonly bouncy=new Set<number>()
  readonly named=new Map<string,Named>()
  readonly waves=new T.Group()
  readonly rocks:T.BufferGeometry[]=[]
  readonly rock=this.art.toon(0xb8afac,'rock_cave')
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
  enter?:Script
  boing=0
  private lights=0
  private ground:Height=()=>0
  private seed=241
  random() {
    this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0
    return this.seed/4294967296
  }
  heightAt(x:number,z:number) {return this.ground(x,z)}

  terrain(fn:Height,o:TerrainOptions={}) {
    const {width=80,depth=60,cols=120,rows=90,base='forest_floor',blend='moss',tint=0xffffff}=o
    this.ground=fn
    const geo=new T.PlaneGeometry(width,depth,cols,rows).rotateX(-Math.PI/2)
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
    this.scene.add(new T.Mesh(geo,mat))
    this.physics.fixed(R.ColliderDesc.heightfield(rows,cols,heights,{x:width,y:1,z:depth}))
  }
  wall(x:number,y:number,z:number,w:number,h:number,d:number,visible=true,angle=0) {
    const q=new T.Quaternion().setFromAxisAngle(up,angle)
    const collider=this.physics.fixed(R.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(x,y,z).setRotation(q))
    if(visible) {
      const box=new T.BoxGeometry(w,h,d)
      const uv=box.attributes.uv
      for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*w/4,uv.getY(i)*h/4)
      this.rocks.push(box.rotateY(angle).translate(x,y,z))
    }
    return collider
  }
  /** A separate rock block that can be named, hidden and removed later. */
  block(x:number,y:number,z:number,w:number,h:number,d:number,material:T.Material=this.rock) {
    const collider=this.physics.fixed(R.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(x,y,z))
    const box=new T.BoxGeometry(w,h,d)
    const uv=box.attributes.uv
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*Math.max(w,d)/4,uv.getY(i)*h/4)
    const mesh=new T.Mesh(box,material)
    mesh.position.set(x,y,z)
    this.scene.add(mesh)
    return {collider,mesh}
  }
  bounds(points:number[][]) {
    points.forEach(([x,z],i)=>{
      const [a,b]=points[(i+1)%points.length]
      this.wall((x+a)/2,6,(z+b)/2,Math.hypot(a-x,b-z)+.4,40,.45,false,Math.atan2(z-b,a-x))
    })
  }
  ledge(x:number,y:number,z:number,w:number,d:number) {
    this.wall(x,y/2-.5,z-d/2,w,y+1,d)
    this.ledges.push({x,y,z,half:w/2})
    const top=new T.Mesh(new T.BoxGeometry(w+.025,.096,d+.025),this.art.toon(0x98c573,'moss'))
    top.position.set(x,y-.045,z-d/2)
    this.scene.add(top)
  }
  boost(x:number,z:number,dir=new T.Vector3(0,0,-1)) {
    const at=new T.Vector3(x,this.heightAt(x,z)+.57,z)
    this.boosts.push({at,dir})
    const y=at.y-.47
    const mark=new T.Mesh(new T.RingGeometry(.83,1,40).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xffd877}))
    mark.position.set(x,y+.025,z)
    this.scene.add(mark)
    for (let i=0;i<2;i++) {
      const arrow=new T.Mesh(new T.ConeGeometry(.32,.4,4),this.art.toon(0xffcf54))
      arrow.position.set(x,y+.39+i*.36,z)
      this.scene.add(arrow)
    }
  }
  pool(x:number,z:number,w:number,d:number,level:number,current?:T.Vector3,color=0x47d7db) {
    const mat=new T.MeshBasicMaterial({color,map:this.art.tile('caustics'),transparent:true,
      opacity:.71,side:T.DoubleSide,depthWrite:false})
    const geo=new T.PlaneGeometry(w,d).rotateX(-Math.PI/2)
    const uv=geo.attributes.uv
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*w/3,uv.getY(i)*d/3)
    const surface=new T.Mesh(geo,mat)
    surface.position.set(x,level,z)
    this.waves.add(surface)
    const collider=this.physics.sensor(new T.Vector3(x,level-2,z),new T.Vector3(w/2,2,d/2))
    this.water.push({collider,level,current})
  }
  deterrent(id:string,center:T.Vector3,half:T.Vector3,push:T.Vector3,line?:[number,string],dark=false) {
    this.deterrents.push({id,collider:this.physics.sensor(center,half),push,line,dark,active:true})
  }
  volume(id:string,center:T.Vector3,half:T.Vector3,script:Script,o:{once?:boolean,when?:Volume['when']}={}) {
    this.volumes.push({id,collider:this.physics.sensor(center,half),script,once:o.once??true,when:o.when,active:true,inside:false})
  }
  spot(kind:SpotKind,id:string,at:T.Vector3,o:{label?:string,radius?:number,script?:Script}={}) {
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
    this.scene.add(mesh)
    const radius=o.radius??(kind==='collectible'?1.15:kind==='photo'?1.35:1.9)
    const label=o.label??(kind==='photo'?'Group photo spot':'Look')
    this.spots.push({kind,id,at:at.clone(),radius,label,active:true,mesh,script:o.script})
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
  hide(id:string) {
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
  prop(kind:'log'|'crate'|'stone',x:number,z:number,y=this.heightAt(x,z)+.53) {
    const log=kind==='log', stone=kind==='stone'
    const geo=log?new T.CylinderGeometry(.23,.24,1.54,10).rotateZ(Math.PI/2):
      stone?new T.IcosahedronGeometry(.32,1):new T.BoxGeometry(.8,.8,.8)
    const mesh=this.art.outlined(geo,stone?this.rock:this.wood)
    if(!log&&!stone) {
      const trim=new T.Mesh(mergeGeometries([-1,1].map(s=>new T.BoxGeometry(.087,.83,.83).translate(.29*s,0,0))),this.art.toon(0x73462c))
      mesh.add(trim)
    }
    const shape=log?R.ColliderDesc.cylinder(.77,.23).setRotation(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),Math.PI/2)):
      stone?R.ColliderDesc.ball(.31):R.ColliderDesc.cuboid(.4,.4,.4)
    const motion=this.physics.create(R.RigidBodyDesc.dynamic().setTranslation(x,y,z)
      .setCcdEnabled(true).setAngularDamping(.85),shape.setMass(3).setFriction(.85),Group.loose)
    this.scene.add(mesh)
    const loose=new Loose(motion,mesh,this.art.blob(this.scene,this.physics,1.45))
    this.loose.push(loose)
    return loose
  }
  /** Rocks rain down over a region (falling props stay grabbable afterwards). */
  debris(x:number,z:number,w:number,d:number,count:number,height=7) {
    for(let i=0;i<count;i++) {
      const px=x+(this.random()-.5)*w, pz=z+(this.random()-.5)*d
      const rock=this.prop('stone',px,pz,this.heightAt(px,pz)+height+this.random()*3)
      rock.motion.body.setLinvel({x:0,y:-4-this.random()*4,z:0},true)
    }
  }
  bridge(x=0,z0=3.6,z1=-3.6,y=.12) {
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
      for(const side of [-1,1]) {
        const joint=R.JointData.spherical({x:side*.95,y:0,z:i?half:0},{x:side*.95,y:0,z:plank ? -half : 0})
        world.createImpulseJoint(joint,prev,next,true).setContactsEnabled(false)
      }
      if(plank) {
        const mesh=new T.Mesh(geo,this.wood)
        this.scene.add(mesh)
        this.planks.push({motion:plank,mesh})
        const anchor=world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x,y+1,z))
        world.createImpulseJoint(R.JointData.spring(.82,470,24,zero,zero),anchor,next,true)
      }
      prev=next
    }
  }
  instances(geometry:T.BufferGeometry,mat:T.Material,list:T.Matrix4[]) {
    const mesh=new T.InstancedMesh(geometry,mat,list.length)
    list.forEach((m,i)=>mesh.setMatrixAt(i,m))
    this.scene.add(mesh)
    return mesh
  }
  boulder() {
    const boulder=new T.IcosahedronGeometry(1,1),p=boulder.attributes.position
    for(let i=0;i<p.count;i++) {
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      const k=1+.114*Math.sin(x*7+y*13-z*17)
      p.setXYZ(i,x*k,y*k,z*k)
    }
    boulder.computeVertexNormals()
    return boulder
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
    mesh.position.set(x,y,z)
    mesh.rotation.y=yaw
    this.scene.add(mesh)
    return mesh
  }
  /** A coloured point light with a glow sprite. Areas keep to four. */
  glow(x:number,y:number,z:number,color:number,intensity=6,distance=10) {
    if(this.lights++>=4) return
    const light=new T.PointLight(color,intensity,distance,1.6)
    light.position.set(x,y,z)
    const halo=this.art.light(color,1.4)
    halo.position.copy(light.position)
    this.scene.add(light,halo)
  }
  /** Underground mood: no sky, dark fog, dim fill light; headlamps do the rest. */
  cave(fog=0x0d1c21,density=.04,fill=1.5) {
    this.scene.background=new T.Color(fog)
    this.scene.fog=new T.FogExp2(fog,density)
    this.scene.add(new T.HemisphereLight(0xd3dcdc,0x3d362e,fill))
  }
  finish() {
    if(this.rocks.length) this.scene.add(new T.Mesh(mergeGeometries(this.rocks),this.rock))
    this.scene.add(this.waves)
    this.physics.step()
  }
  render(alpha:number,t:number) {
    for(const p of this.loose) {
      p.motion.interpolate(p.mesh,alpha)
      p.shadow(p.mesh.position)
    }
    for(const p of this.planks) p.motion.interpolate(p.mesh,alpha)
    for(const s of this.spots) {
      if(!s.active) continue
      if(s.kind==='collectible') {
        s.mesh.position.y=s.at.y+.12*Math.sin(t*2.4)
        s.mesh.rotation.y=t*1.6
      } else if(s.kind==='examine') s.mesh.scale.setScalar(.55*(1+.25*Math.sin(t*3)))
    }
    this.art.tile('caustics').offset.set(t*.054,t*.1)
    this.waves.position.y=Math.sin(t*2)*.024
  }
  /** Per-frame mood. Areas override for fog and sky effects. */
  draw(alpha:number,t:number,_eye:T.Vector3,_player:T.Vector3) {
    this.render(alpha,t)
    this.boing=Math.max(0,this.boing-1/60)
  }
  dispose() {
    disposeScene(this.scene)
    this.physics.world.free()
  }
}
