import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { texture } from '../render/Art'
import type { Kit } from './Kit'

// The lizard town as scenery: instanced mushroom houses, lanterns, a market, the temple under the
// light from the passage home, mine carts and a crowd going about its day. Everything is built in
// world coordinates into the area's current root (call `kit.everywhere()` first to see it from
// every zone). About twenty draw calls for the whole town.

const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)
type Walker={crowd:number,index:number,path:T.Vector3[],length:number,speed:number,offset:number,scale:number}
type Crowd=ReturnType<Kit['crowd']>

/** Points along a closed polyline, by distance. */
function along(path:T.Vector3[],length:number,d:number,out:T.Vector3,dir:T.Vector3) {
  d=((d%length)+length)%length
  for(let i=0;i<path.length;i++) {
    const a=path[i],b=path[(i+1)%path.length],l=a.distanceTo(b)
    if(d<=l) {
      out.lerpVectors(a,b,l?d/l:0)
      dir.subVectors(b,a)
      return
    }
    d-=l
  }
}
function loopLength(path:T.Vector3[]) {
  let length=0
  for(let i=0;i<path.length;i++) length+=path[i].distanceTo(path[(i+1)%path.length])
  return length
}

export class Town {
  private lights:number[]=[]
  private lightColors:number[]=[]
  private lamps:number[]=[]
  private crowds:Crowd[]=[]
  private walkers:Walker[]=[]
  private kids:{crowd:number,index:number,center:T.Vector3,radius:number,phase:number}[]=[]
  private carts?:{mesh:T.InstancedMesh,gems:T.InstancedMesh,from:T.Vector3,to:T.Vector3,count:number}
  private smoke?:{points:T.Points,sources:T.Vector3[]}
  private pos=new T.Vector3()
  private dir=new T.Vector3()
  private m=new T.Matrix4()
  constructor(private kit:Kit) {}
  private h(x:number,z:number) {return this.kit.heightAt(x,z)}
  private light(x:number,y:number,z:number,color:number) {
    this.lights.push(x,y,z)
    const c=new T.Color(color)
    this.lightColors.push(c.r,c.g,c.b)
  }

  /** Mushroom houses: [x, z, size, yaw]. Stone stems with a door, domed caps, glowing round windows. */
  houses(list:[number,number,number,number][],o:{solid?:boolean}={}) {
    const stems:T.Matrix4[]=[],caps:T.Matrix4[]=[],doors:T.Matrix4[]=[],capColors:T.Color[]=[]
    const roofs:{x:number,z:number,top:number,radius:number}[]=[]
    const cap=new T.SphereGeometry(1,16,8,0,Math.PI*2,0,Math.PI/2)
    const tones=[0xc0784a,0xd39258,0xa86a48,0xe0a868,0x9a5e4c]
    for(const [x,z,s,yaw] of list) {
      const y=this.h(x,z)-.2,height=2.8*s,r=1.05*s
      const base=y+height-.15*s,radius=2.1*s,rise=o.solid?.45*radius:1.5*s
      const q=new T.Quaternion().setFromAxisAngle(v(0,1,0),yaw)
      stems.push(new T.Matrix4().compose(v(x,y,z),q,v(r,height,r)))
      caps.push(new T.Matrix4().compose(v(x,base,z),q,v(radius,rise,radius)))
      const at=this.kit.world(x,base,z)
      roofs.push({x:at.x,z:at.z,top:at.y+rise,radius})
      if(o.solid) {
        const stem=this.kit.world(x,y+height/2,z)
        this.kit.physics.fixed(R.ColliderDesc.cylinder(height/2,r).setTranslation(stem.x,stem.y,stem.z))
        const points=Float32Array.from(cap.attributes.position.array,(n,i)=>n*(i%3===1?rise:radius))
        this.kit.physics.fixed(R.ColliderDesc.convexHull(points)!.setRotation(q).setTranslation(at.x,at.y,at.z))
      }
      capColors.push(new T.Color(tones[Math.floor(this.kit.random()*tones.length)]))
      const front=v(Math.sin(yaw),0,Math.cos(yaw))
      doors.push(new T.Matrix4().compose(v(x+front.x*r*.98,y+.2,z+front.z*r*.98),q,v(s,s,s)))
      // Round windows: on the stem beside the door and up in the cap.
      for(const side of [-1,1]) {
        const a=yaw+side*(.9+this.kit.random()*.5)
        this.light(x+Math.sin(a)*r*1.02,y+height*.62,z+Math.cos(a)*r*1.02,0xffc066)
      }
      if(this.kit.random()<.7) {
        const a=yaw+(this.kit.random()-.5)*1.2
        this.light(x+Math.sin(a)*1.55*s,y+height+.35*s,z+Math.cos(a)*1.55*s,0xffd27a)
      }
    }
    const stem=new T.CylinderGeometry(.85,1,1,12,1).translate(0,.5,0)
    const doorShape=new T.BoxGeometry(.8,1.3,.14).translate(0,.65,0)
    this.kit.instances(stem,this.kit.art.toon(0xe8dcc4,'plaster'),stems)
    const capMesh=this.kit.instances(cap,this.kit.art.toon(0xffffff,'plaster'),caps)
    capColors.forEach((c,i)=>capMesh.setColorAt(i,c))
    this.kit.instances(doorShape,this.kit.art.toon(0x4a2f22,'wood'),doors)
    return roofs
  }
  /** Lantern posts with warm lights: [x, z]. */
  lanterns(list:[number,number][]) {
    const posts:T.Matrix4[]=[]
    for(const [x,z] of list) {
      const y=this.h(x,z)
      posts.push(new T.Matrix4().makeTranslation(x,y,z))
      this.lamps.push(x,y+2.55,z)
    }
    const post=mergeGeometries([
      new T.CylinderGeometry(.06,.08,2.4,6).translate(0,1.2,0).toNonIndexed(),
      new T.CylinderGeometry(.2,.14,.36,6).translate(0,2.55,0).toNonIndexed(),
    ])
    this.kit.instances(post,this.kit.art.toon(0x5b4636,'bronze'),posts)
  }
  /** A market square of stalls around (x, z) with glowing fruit for sale. */
  market(x:number,z:number,count=8,radius=7) {
    const stalls:T.Matrix4[]=[],roofs:T.Matrix4[]=[],colors:T.Color[]=[]
    const cloth=[0xd9544a,0xe8b04a,0x4aa3a8,0x8a5fc2,0x6fb35a]
    for(let i=0;i<count;i++) {
      const a=i/count*Math.PI*2+.2
      const sx=x+Math.sin(a)*radius,sz=z+Math.cos(a)*radius,y=this.h(sx,sz)
      const q=new T.Quaternion().setFromAxisAngle(v(0,1,0),a+Math.PI)
      stalls.push(new T.Matrix4().compose(v(sx,y,sz),q,v(1,1,1)))
      roofs.push(new T.Matrix4().compose(v(sx,y+2.1,sz),q,v(1,1,1)))
      colors.push(new T.Color(cloth[i%cloth.length]))
      for(let k=0;k<4;k++) {
        const t=(k-1.5)*.38
        this.light(sx+Math.cos(a)*t+Math.sin(a)*-.2,y+.98,sz-Math.sin(a)*t+Math.cos(a)*-.2,k%2?0x7dffc8:0x9fe8ff)
      }
    }
    const counter=mergeGeometries([
      new T.BoxGeometry(1.9,.9,.8).translate(0,.45,0).toNonIndexed(),
      new T.BoxGeometry(.08,2.1,.08).translate(-.9,1.05,.36).toNonIndexed(),
      new T.BoxGeometry(.08,2.1,.08).translate(.9,1.05,.36).toNonIndexed(),
    ])
    this.kit.instances(counter,this.kit.art.toon(0xc79562,'wood'),stalls)
    const roof=new T.ConeGeometry(1.6,.7,4,1).rotateY(Math.PI/4).translate(0,.35,0)
    const roofMesh=this.kit.instances(roof,this.kit.art.toon(0xffffff,'fabric'),roofs)
    colors.forEach((c,i)=>roofMesh.setColorAt(i,c))
  }
  /** The temple: a stepped pyramid with a sun disc, steps up the front (+z). */
  temple(x:number,z:number,size=1) {
    const y=this.h(x,z)
    const parts:T.BufferGeometry[]=[]
    const tiers=5
    for(let i=0;i<tiers;i++) {
      const w=(22-i*3.6)*size,hh=2.6*size
      parts.push(new T.BoxGeometry(w,hh,w).translate(x,y+hh*(i+.5),z).toNonIndexed())
    }
    parts.push(new T.BoxGeometry(5*size,4*size,5*size).translate(x,y+2.6*size*tiers+2*size,z).toNonIndexed())
    // Steps up the front.
    const run=11*size
    parts.push(new T.BoxGeometry(4*size,2.6*size*tiers,run).rotateX(-Math.atan2(2.6*size*tiers,run)*.62)
      .translate(x,y+2.6*size*tiers*.45,z+11*size+run*.25).toNonIndexed())
    const geo=mergeGeometries(parts)
    const uv=geo.attributes.uv
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*4,uv.getY(i)*2)
    geo.computeVertexNormals()
    const stone=new T.Mesh(geo,this.kit.art.toon(0xd8c8a8,'temple_stone'))
    const gold=this.kit.art.toon(0xffd166,'bronze')
    gold.emissive.set(0x8a5a10)
    const disc=new T.Mesh(new T.CircleGeometry(2.6*size,28),gold)
    disc.position.set(x,y+2.6*size*tiers+2*size,z+2.5*size+.05)
    this.kit.add(stone,disc)
    for(let i=0;i<6;i++) {
      const a=i/6*Math.PI*2
      this.light(x+Math.sin(a)*9*size,y+2.6*size+1.4,z+Math.cos(a)*9*size,0xffb14a)
    }
    return y+2.6*size*tiers+4*size
  }
  /** A faint column of light falling from a crack in the ceiling: the passage to the surface. */
  shaft(x:number,z:number,bottom:number,top:number,radius=2.6) {
    const map=texture('',(c,w,h)=>{
      const g=c.createLinearGradient(0,0,0,h)
      g.addColorStop(0,'rgba(255,250,220,.9)')
      g.addColorStop(.6,'rgba(255,240,190,.35)')
      g.addColorStop(1,'rgba(255,240,190,0)')
      c.fillStyle=g
      c.fillRect(0,0,w,h)
    },8,128)
    const beam=new T.Mesh(new T.CylinderGeometry(radius*.7,radius,top-bottom,20,1,true).translate(0,(top-bottom)/2,0),
      new T.MeshBasicMaterial({map,transparent:true,opacity:.26,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,fog:false}))
    beam.position.set(x,bottom,z)
    this.kit.add(beam)
  }
  /** A rail line from `from` to `to` with carts of crystals gliding back and forth. */
  rail(from:[number,number],to:[number,number],count=3) {
    const a=v(from[0],this.h(...from),from[1]),b=v(to[0],this.h(...to),to[1])
    const length=a.distanceTo(b),yaw=Math.atan2(b.x-a.x,b.z-a.z)
    const rails:T.BufferGeometry[]=[]
    for(const side of [-.45,.45]) rails.push(new T.BoxGeometry(.08,.08,length).translate(side,.06,length/2).toNonIndexed())
    for(let d=0;d<length;d+=1.4) rails.push(new T.BoxGeometry(1.3,.06,.22).translate(0,.02,d).toNonIndexed())
    const track=new T.Mesh(mergeGeometries(rails),this.kit.art.toon(0x6b5440,'wood'))
    track.position.copy(a)
    track.rotation.y=yaw
    this.kit.add(track)
    const cart=new T.BoxGeometry(1.1,.7,1.5).translate(0,.55,0)
    const mesh=new T.InstancedMesh(cart,this.kit.art.toon(0x8a6a48,'wood'),count)
    const crystal=this.kit.art.toon(0x7ff3ff,'crystal')
    crystal.emissive.set(0x157a80)
    const gems=new T.InstancedMesh(new T.OctahedronGeometry(.32,0).scale(1,1.6,1),crystal,count*3)
    mesh.frustumCulled=gems.frustumCulled=false
    this.kit.add(mesh,gems)
    this.carts={mesh,gems,from:a,to:b,count}
  }
  /** Chimney smoke columns: [x, z, height]. */
  chimneys(list:[number,number,number][]) {
    const stacks:T.Matrix4[]=[],sources:T.Vector3[]=[]
    for(const [x,z,height] of list) {
      const y=this.h(x,z)
      stacks.push(new T.Matrix4().compose(v(x,y,z),new T.Quaternion(),v(1,height,1)))
      sources.push(v(x,y+height,z))
    }
    this.kit.instances(new T.CylinderGeometry(.7,1,1,8).translate(0,.5,0),this.kit.art.toon(0x9a8f86,'town_stone'),stacks)
    const per=10,n=sources.length*per
    const geo=new T.BufferGeometry()
      .setAttribute('position',new T.BufferAttribute(new Float32Array(n*3),3))
      .setAttribute('color',new T.BufferAttribute(new Float32Array(n*4),4))
    const map=texture('smoke',(c,w,h)=>{
      const g=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2)
      g.addColorStop(0,'#cfcac4cc')
      g.addColorStop(1,'#cfcac400')
      c.fillStyle=g
      c.fillRect(0,0,w,h)
    },256,230)
    const points=new T.Points(geo,new T.PointsMaterial({map,size:6,vertexColors:true,transparent:true,depthWrite:false}))
    points.frustumCulled=false
    this.kit.add(points)
    this.smoke={points,sources}
  }
  /**
   * Townsfolk: `loops` are closed walking routes (each walker gets one), `kids` play tag around
   * points. Villagers come from two sprite sheets (3 frames: stand, walk, walk), guards from one
   * (6 frames: stand, 4 walk, halt).
   */
  people(loops:[number,number][][],walkers:number,kids:[number,number][],guards:[number,number][][]=[]) {
    const a=this.kit.crowd('lizard_villager_a',3,1.25,1.7,Math.ceil(walkers/2)+kids.length*2,[384,176])
    const b=this.kit.crowd('lizard_villager_b',3,1.25,1.7,Math.ceil(walkers/2)+kids.length*2,[384,176])
    const g=this.kit.crowd('lizard_guard',6,1.5,2,Math.max(1,guards.length),[864,192])
    this.crowds=[a,b,g]
    const paths=loops.map(loop=>loop.map(([x,z])=>v(x,this.h(x,z),z)))
    let ia=0,ib=0
    for(let i=0;i<walkers;i++) {
      const path=paths[i%paths.length],length=loopLength(path)
      const useA=i%2===0
      this.walkers.push({crowd:useA?0:1,index:useA?ia++:ib++,path,length,speed:(.6+this.kit.random()*.7)*(this.kit.random()<.5?1:-1),
        offset:this.kit.random()*length,scale:.92+this.kit.random()*.18})
    }
    kids.forEach(([x,z],k)=>{
      for(let j=0;j<2;j++) this.kids.push({crowd:j,index:j?ib++:ia++,center:v(x,this.h(x,z),z),radius:1.6+j*.5,phase:k*2+j*Math.PI})
    })
    guards.forEach((loop,i)=>{
      const path=loop.map(([x,z])=>v(x,this.h(x,z),z))
      this.walkers.push({crowd:2,index:i,path,length:loopLength(path),speed:1,offset:0,scale:1})
    })
    // Hide unused slots.
    for(const crowd of [a,b,g]) for(let i=0;i<crowd.mesh.count;i++) crowd.set(i,0,-999,0)
  }
  /** Build the shared light points; call once after placing everything. */
  finish() {
    const add=(list:number[],colors:number[]|undefined,size:number,color:number)=>{
      if(!list.length) return
      const geo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(list,3))
      if(colors) geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
      const points=new T.Points(geo,new T.PointsMaterial({map:this.kit.art.glow,size,color,vertexColors:!!colors,
        transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
      this.kit.add(points)
    }
    add(this.lights,this.lightColors,1.25,0xffffff)
    add(this.lamps,undefined,2.2,0xffc36a)
  }
  draw(t:number,eye:T.Vector3,player:T.Vector3) {
    const right=new T.Vector3().subVectors(player,eye).setY(0).normalize()
    right.set(-right.z,0,right.x)
    for(const w of this.walkers) {
      along(w.path,w.length,w.offset+t*w.speed,this.pos,this.dir)
      if(w.speed<0) this.dir.negate()
      const crowd=this.crowds[w.crowd]
      const frames=w.crowd===2?[1,2,3,4]:[1,2]
      const frame=frames[Math.floor(t*(w.crowd===2?6:5)+w.offset)%frames.length]
      crowd.set(w.index,this.pos.x,this.pos.y,this.pos.z,frame,this.dir.dot(right)<0,w.scale)
    }
    for(const k of this.kids) {
      const a=t*1.6+k.phase,crowd=this.crowds[k.crowd],i=k.index
      const x=k.center.x+Math.sin(a)*k.radius,z=k.center.z+Math.cos(a)*k.radius
      const hop=Math.abs(Math.sin(t*9+k.phase))*.12
      this.dir.set(Math.cos(a),0,-Math.sin(a))
      crowd.set(i,x,k.center.y+hop,z,1+Math.floor(t*8+k.phase)%2,this.dir.dot(right)<0,.58)
    }
    const c=this.carts
    if(c) {
      const yaw=Math.atan2(c.to.x-c.from.x,c.to.z-c.from.z)
      const q=new T.Quaternion().setFromAxisAngle(v(0,1,0),yaw)
      for(let i=0;i<c.count;i++) {
        const f=.5-.5*Math.cos(t*.09+i*2.1)
        this.pos.lerpVectors(c.from,c.to,f)
        c.mesh.setMatrixAt(i,this.m.compose(this.pos,q,v(1,1,1)))
        for(let k=0;k<3;k++) {
          const off=v((k-1)*.3,1.05,(k%2)*.3-.15).applyQuaternion(q)
          c.gems.setMatrixAt(i*3+k,this.m.makeTranslation(this.pos.x+off.x,this.pos.y+off.y,this.pos.z+off.z))
        }
      }
      c.mesh.instanceMatrix.needsUpdate=true
      c.gems.instanceMatrix.needsUpdate=true
    }
    const s=this.smoke
    if(s) {
      const p=s.points.geometry.attributes.position as T.BufferAttribute
      const col=s.points.geometry.attributes.color as T.BufferAttribute
      const per=p.count/s.sources.length
      for(let i=0;i<p.count;i++) {
        const src=s.sources[Math.floor(i/per)],f=(t*.08+(i%per)/per)%1
        p.setXYZ(i,src.x+Math.sin(i*1.7+t*.3)*f*1.5,src.y+f*14,src.z+f*f*4)
        col.setXYZW(i,.75,.72,.7,.5*T.MathUtils.smoothstep(f,0,.12)*(1-T.MathUtils.smoothstep(f,.6,1)))
      }
      p.needsUpdate=col.needsUpdate=true
    }
  }
}
