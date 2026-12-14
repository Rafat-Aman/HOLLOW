import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Art, texture } from '../render/Art'
import { Physics, scenery, Group, type Motion } from '../physics/World'

export function height(x:number,z:number) {
  const r=Math.hypot((x+12)/7,(z-4)/7)
  const pond=-2.1*T.MathUtils.smoothstep(1.14-r,0,.52)
  const stream=-1.52*T.MathUtils.smoothstep(3.6-Math.abs(z),0,2.3)*T.MathUtils.smoothstep(18-Math.abs(x-2),0,4)
  const hill=7*Math.exp(-(((x-24)/7)**2+((z+6)/9)**2))
  const rolling=.42*Math.cos(x*.27)*Math.sin(z*.3)*T.MathUtils.smoothstep(Math.abs(x),6,20)
  return rolling+Math.min(pond,stream)+hill
}
export class Loose {
  held=false
  constructor(readonly motion:Motion,readonly mesh:T.Mesh,readonly shadow:(p:T.Vector3)=>void) {}
  get p() {return this.motion.p}
}
export interface Ledge { x:number, z:number, y:number, half:number }
export class Kit {
  readonly art=new Art()
  readonly physics=new Physics()
  readonly scene=new T.Scene()
  readonly loose:Loose[]=[]
  readonly ledges:Ledge[]=[]
  readonly planks:{motion:Motion,mesh:T.Mesh}[]=[]
  readonly water:R.Collider[]=[]
  readonly waves=new T.Group()
  readonly rocks:T.BufferGeometry[]=[]
  readonly rock=this.art.toon(0xb8afac,'rock_cave')
  private wood=this.art.toon(0xe5b478,'wood')
  private seed=241
  random() {
    this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0
    return this.seed/4294967296
  }
  terrain() {
    const cols=120,rows=90
    const geo=new T.PlaneGeometry(80,60,cols,rows).rotateX(-Math.PI/2)
    const p=geo.attributes.position, uv=geo.attributes.uv
    const heights=new Float32Array(p.count)
    const colors=new T.Float32BufferAttribute(new Float32Array(p.count*3),3)
    for(let i=0;i<p.count;i++) {
      const x=p.getX(i),z=p.getZ(i),y=height(x,z)
      heights[(i%(cols+1))*(rows+1)+Math.floor(i/(cols+1))]=y
      p.setY(i,y)
      uv.setXY(i,x/4,z/4)
      const trail=1-T.MathUtils.smoothstep(Math.abs(x-Math.sin(z*.32)*.65)+this.random()*.48,1.55,2.65)
      const color=new T.Color(0x90b45e).lerp(new T.Color(0xffdf9e),trail)
      colors.setXYZ(i,color.r,color.g,color.b)
    }
    geo.computeVertexNormals()
    geo.setAttribute('color',colors)
    const mat=this.art.toon(0xffffff,'forest_floor')
    const moss=this.art.tile('moss')
    mat.vertexColors=true
    mat.onBeforeCompile=s=>{
      s.uniforms.moss={value:moss}
      s.fragmentShader='uniform sampler2D moss;\n'+s.fragmentShader.replace('#include <map_fragment>',
        'diffuseColor *= mix(texture2D(moss, vMapUv), texture2D(map,vMapUv), smoothstep(.32,.94,vColor.r));')
    }
    mat.userData.moss=moss
    this.scene.add(new T.Mesh(geo,mat))
    this.physics.fixed(R.ColliderDesc.heightfield(rows,cols,heights,{x:80,y:1,z:60}))
  }
  wall(x:number,y:number,z:number,w:number,h:number,d:number,visible=true,angle=0) {
    const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),angle)
    this.physics.fixed(R.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(x,y,z).setRotation(q))
    if(visible) {
      const box=new T.BoxGeometry(w,h,d)
      const uv=box.attributes.uv
      for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*w/4,uv.getY(i)*h/4)
      this.rocks.push(box.rotateY(angle).translate(x,y,z))
    }
  }
  bounds(points:number[][]) {
    points.forEach(([x,z],i)=>{
      const [a,b]=points[(i+1)%points.length]
      this.wall((x+a)/2,6,(z+b)/2,Math.hypot(a-x,b-z)+.4,22,.45,false,Math.atan2(z-b,a-x))
    })
  }
  ledge(x:number,y:number,z:number,w:number,d:number) {
    this.wall(x,y/2-.5,z-d/2,w,y+1,d)
    this.ledges.push({x,y,z,half:w/2})
    const top=new T.Mesh(new T.BoxGeometry(w+.025,.096,d+.025),this.art.toon(0x98c573,'moss'))
    top.position.set(x,y-.045,z-d/2)
    this.scene.add(top)
  }
  pool(x:number,z:number,w:number,d:number,y:number) {
    const mat=new T.MeshBasicMaterial({color:0x47d7db,map:this.art.tile('caustics'),transparent:true,
      opacity:.71,side:T.DoubleSide,depthWrite:false})
    const geo=new T.PlaneGeometry(w,d).rotateX(-Math.PI/2)
    const uv=geo.attributes.uv
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*w/3,uv.getY(i)*d/3)
    const surface=new T.Mesh(geo,mat)
    surface.position.set(x,y,z)
    this.waves.add(surface)
    this.water.push(this.physics.sensor(new T.Vector3(x,y-2,z),new T.Vector3(w/2,2,d/2)))
  }
  prop(kind:'log'|'crate'|'stone',x:number,z:number) {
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
    const motion=this.physics.create(R.RigidBodyDesc.dynamic().setTranslation(x,height(x,z)+.53,z)
      .setCcdEnabled(true).setAngularDamping(.85),shape.setMass(3).setFriction(.85),Group.loose)
    this.scene.add(mesh)
    this.loose.push(new Loose(motion,mesh,this.art.blob(this.scene,this.physics,1.45)))
  }
  bridge() {
    const zero=new T.Vector3()
    const world=this.physics.world
    const pin=(z:number)=>world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(0,.12,z))
    let prev=pin(3.6)
    const geo=new T.BoxGeometry(2.38,.16,.57)
    for(let i=0;i<=12;i++) {
      const z=3.3-i*.6
      const plank=i===12?null:this.physics.create(R.RigidBodyDesc.dynamic().setTranslation(0,.12,z)
        .setLinearDamping(2).setAngularDamping(3).setAdditionalSolverIterations(6),
        R.ColliderDesc.cuboid(1.19,.08,.285).setMass(5),scenery)
      const next=plank?.body??pin(-3.6)
      for(const side of [-1,1]) {
        const joint=R.JointData.spherical({x:side*.95,y:0,z:i?-.305:0},{x:side*.95,y:0,z:plank ? .305 : 0})
        world.createImpulseJoint(joint,prev,next,true).setContactsEnabled(false)
      }
      if(plank) {
        const mesh=new T.Mesh(geo,this.wood)
        this.scene.add(mesh)
        this.planks.push({motion:plank,mesh})
        const anchor=world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(0,1.12,z))
        world.createImpulseJoint(R.JointData.spring(.82,470,24,zero,zero),anchor,next,true)
      }
      prev=next
    }
  }
  forest() {
    const posts:T.Matrix4[]=[],stones:T.Matrix4[]=[]
    const matrix=(x:number,z:number,s:number)=>new T.Matrix4().makeScale(s,s,s).setPosition(x,height(x,z)-.18,z)
    for(let i=0;i<320;i++) {
      const x=this.random()*78-39,z=this.random()*58-29
      if (Math.abs(x)<33 && Math.abs(z)<24 && (Math.abs(x)<20 || x>0&&z<9)) continue
      if (Math.abs(x)<6 && z<0) continue
      const s=.76+this.random()*.94
      posts.push(matrix(x,z,s))
      this.physics.fixed(R.ColliderDesc.cylinder(2*s,.285*s).setTranslation(x,height(x,z)+2*s,z))
    }
    for(let i=0;i<108;i++) {
      const x=i<60?this.random()*76-38:(i%2?38:-38)
      const z=i<60?(i%2?28:-28):this.random()*56-28
      if(Math.abs(x)<5 && z<0) continue
      const s=1.6+this.random()*2.1
      stones.push(matrix(x,z,s))
      this.physics.fixed(R.ColliderDesc.ball(s*.94).setTranslation(x,height(x,z),z))
    }
    // Faceted shoulders break up the cave silhouette, leaving its central lane open.
    for (const side of [-1,1]) {
      for(let i=0;i<12;i++) {
        const x=side*(6+this.random()*13),z=-18-this.random()*6
        const radius=Math.min(3+this.random()*3,Math.abs(x)-3.6)
        stones.push(matrix(x,z,radius).setPosition(x,2,z))
        this.physics.fixed(R.ColliderDesc.ball(radius*.93).setTranslation(x,2,z))
      }
    }
    const instances=(geometry:T.BufferGeometry,mat:T.Material,list:T.Matrix4[])=>{
      const mesh=new T.InstancedMesh(geometry,mat,list.length)
      list.forEach((m,i)=>mesh.setMatrixAt(i,m))
      this.scene.add(mesh)
      return mesh
    }
    instances(new T.CylinderGeometry(.17,.32,4,6).translate(0,2,0),this.art.toon(0x987554,'bark_root'),posts)
    const pine=instances(mergeGeometries([0,1,2].map(j=>new T.ConeGeometry(1.68-.31*j,3.2,8).translate(0,3.5+j*1.26,0))),
      this.art.toon(0x438765),posts)
    posts.forEach((_,i)=>pine.setColorAt(i,new T.Color().setScalar(.55+this.random()*.7)))
    const boulder=new T.IcosahedronGeometry(1,1),p=boulder.attributes.position
    for(let i=0;i<p.count;i++) {
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      const k=1+.114*Math.sin(x*7+y*13-z*17)
      p.setXYZ(i,x*k,y*k,z*k)
    }
    boulder.computeVertexNormals()
    instances(boulder,this.rock,stones)
    for(const key of ['fern','glow_grass']) {
      const plants:T.Matrix4[]=[]
      for(let i=0;i<560;i++) {
        const x=this.random()*72-36,z=this.random()*50-24
        if(Math.abs(x)<2 || height(x,z)<-.3 || z< -16 && Math.abs(x)<17) continue
        plants.push(matrix(x,z,.55+this.random()*.76))
      }
      const map=texture(key,(c,w,h)=>{
        for(let i=0;i<17;i++) {
          c.fillStyle=i%2?'#70a34a':'#4e884c'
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
      instances(new T.PlaneGeometry(1.16,1).translate(0,.52,0),mat,plants)
    }
  }
  finish() {
    this.scene.add(this.waves,new T.Mesh(mergeGeometries(this.rocks),this.rock))
    this.physics.step()
  }
  render(alpha:number,t:number) {
    for(const p of this.loose) {
      p.motion.interpolate(p.mesh,alpha)
      p.shadow(p.mesh.position)
    }
    for(const p of this.planks) p.motion.interpolate(p.mesh,alpha)
    this.art.tile('caustics').offset.set(t*.054,t*.1)
    this.waves.position.y=Math.sin(t*2)*.024
  }
}
