import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { texture } from '../render/Art'
import { Kit } from './Kit'

export function height(x:number,z:number) {
  const r=Math.hypot((x+12)/7,(z-4)/7)
  const pond=-2.1*T.MathUtils.smoothstep(1.14-r,0,.52)
  const stream=-1.52*T.MathUtils.smoothstep(3.6-Math.abs(z),0,2.3)*T.MathUtils.smoothstep(18-Math.abs(x-2),0,4)
  const hill=7*Math.exp(-(((x-24)/7)**2+((z+6)/9)**2))
  const rolling=.42*Math.cos(x*.27)*Math.sin(z*.3)*T.MathUtils.smoothstep(Math.abs(x),6,20)
  return rolling+Math.min(pond,stream)+hill
}
const grass=new T.Color(0x90b45e), sand=new T.Color(0xffdf9e)
const darkBlue=new T.Color(0x071527)

/** The forest trailhead at the cave mouth: Chapter 1's first area and the playground. */
export class Trailhead extends Kit {
  private sky=new T.Group()
  private sun=new T.DirectionalLight(0xffe4ad,2.05)
  private fill=new T.HemisphereLight(0xfff5ed,0xb0aea4,1.63)
  private fog=new T.FogExp2(0xc9e1cf,.026)
  private cap=new T.Group()
  constructor() {
    super()
    this.id='trailhead'
    this.title='The Trailhead'
    this.music='explore'
    this.ambient='forest'
    this.spawn=[[0,16],[-1.35,14.7],[.22,14.29],[1.83,15]].map(([x,z])=>new T.Vector3(x,.64,z))
    this.checkpoint.copy(this.spawn[0])
    this.scene.fog=this.fog
    this.scene.background=new T.Color(0x203047)
    this.sun.position.set(-15,26,17)
    this.scene.add(this.fill,this.sun,this.sky)
    const skyMap=texture('',(c,w,h)=>{
      const g=c.createLinearGradient(0,0,0,h)
      g.addColorStop(0,'#488ac4')
      g.addColorStop(.43,'#9cddeb')
      g.addColorStop(.52,'#fff5c8')
      g.addColorStop(1,'#7ab292')
      c.fillStyle=g
      c.fillRect(0,0,w,h)
    },8,256)
    this.sky.add(new T.Mesh(new T.SphereGeometry(104,32,16),new T.MeshBasicMaterial({map:skyMap,side:T.BackSide,fog:false})))
    const map=texture('forest_horizon',(c,w,h)=>{
      c.fillStyle='#709b99'
      for(let x=0;x<w;x+=5) c.fillRect(x,h*(.62+.14*Math.sin(x*.02)+Math.random()*.12),6,h)
    },1024,256)
    this.sky.add(new T.Mesh(new T.CylinderGeometry(86,86,58,64,1,true).translate(0,9,0),
      new T.MeshBasicMaterial({map,side:T.BackSide,transparent:true,depthWrite:false,fog:false,opacity:.76})))
    this.terrain(height,{paint:(x,z,_y,c)=>{
      const trail=1-T.MathUtils.smoothstep(Math.abs(x-Math.sin(z*.32)*.65)+this.random()*.48,1.55,2.65)
      c.copy(grass).lerp(sand,trail)
      return T.MathUtils.smoothstep(c.r,.32,.94)
    }})
    this.bounds([[-39,-29],[39,-29],[39,29],[-39,29]])
    // The cave mouth: two shoulders, a lintel and a dead-end tunnel behind the dark.
    this.wall(-10,3,-23,13,9,14)
    this.wall(10,3,-23,13,9,14)
    this.wall(0,6,-23,7,4,14)
    this.wall(0,2,-28,7,6,1)
    this.deterrent('cave-dark',new T.Vector3(0,2,-26),new T.Vector3(3.5,4,4),new T.Vector3(0,0,2),
      [1,'Nope. Not going in there yet.'],true)
    this.forest()
    this.pool(-12,4,16,16,-.42)
    this.pool(6,0,20,6.7,-.42)
    // The pond's far side pushes swimmers back toward the trail.
    this.deterrent('pond-current',new T.Vector3(-18,-1,4),new T.Vector3(2,2,8),new T.Vector3(1.7,0,0))
    this.bridge()
    this.ledge(9,3.65,7,6,5)
    this.ledge(-6,2.03,14,4,3)
    this.boost(9,10)
    this.prop('crate',3,12)
    this.prop('log',4.5,14)
    this.prop('log',5,11.8)
    this.prop('stone',-2.7,12.4)
    const stem=new T.Mesh(new T.CylinderGeometry(.43,.66,.64,12),this.art.toon(0xffebb5,'mushroom_stem'))
    stem.position.set(3,.32,-12)
    const top=new T.Mesh(new T.SphereGeometry(1,20,10).scale(1.45,.39,1.45),this.art.toon(0x52ffca,'mushroom_cap'))
    top.material.emissive.set(0x116355)
    this.cap.position.set(3,.64,-12)
    const glow=this.art.light(0x66ffdc,3.8)
    glow.position.y=.38
    this.cap.add(top,glow)
    this.scene.add(stem,this.cap)
    this.bouncy.add(this.physics.fixed(R.ColliderDesc.cylinder(.48,1.34).setTranslation(3,.48,-12)).handle)
    this.finish()
  }
  private forest() {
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
    this.instances(new T.CylinderGeometry(.17,.32,4,6).translate(0,2,0),this.art.toon(0x987554,'bark_root'),posts)
    const pine=this.instances(mergeGeometries([0,1,2].map(j=>new T.ConeGeometry(1.68-.31*j,3.2,8).translate(0,3.5+j*1.26,0))),
      this.art.toon(0x438765),posts)
    posts.forEach((_,i)=>pine.setColorAt(i,new T.Color().setScalar(.55+this.random()*.7)))
    this.instances(this.boulder(),this.rock,stones)
    for(const key of ['fern','glow_grass']) {
      const plants:T.Matrix4[]=[]
      for(let i=0;i<560;i++) {
        const x=this.random()*72-36,z=this.random()*50-24
        if(Math.abs(x)<2 || height(x,z)<-.3 || z< -16 && Math.abs(x)<17) continue
        plants.push(matrix(x,z,.55+this.random()*.76))
      }
      this.plants(key,plants)
    }
  }
  draw(alpha:number,t:number,eye:T.Vector3,player:T.Vector3) {
    super.draw(alpha,t,eye,player)
    this.sky.position.copy(eye)
    const depth=T.MathUtils.smoothstep(-player.z,14,23)*(1-T.MathUtils.smoothstep(Math.abs(player.x),3.5,6))
    this.fog.color.setRGB(.585,.755,.63).lerp(darkBlue,depth)
    this.fog.density=.026+depth*.128
    this.sun.intensity=2.05*(1-depth)
    this.fill.intensity=1.63-1.49*depth
    this.cap.scale.y=1-.5*this.boing*Math.cos(24*this.boing)
  }
}
