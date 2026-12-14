import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { texture } from '../render/Art'
import { Kit, type PathPoint } from './Kit'

const S=T.MathUtils.smoothstep
/** The trail sinks into the mountain past the cave mouth (z < -19). */
export function descent(x:number,z:number) {
  return -4*S(-z,19,44)*(1-S(Math.abs(x),6,10))
}
export function height(x:number,z:number) {
  const r=Math.hypot((x+12)/7,(z-4)/7)
  const pond=-2.1*S(1.14-r,0,.52)
  const stream=-1.52*S(3.6-Math.abs(z),0,2.3)*S(18-Math.abs(x-2),0,4)
  const hill=7*Math.exp(-(((x-24)/7)**2+((z+6)/9)**2))
  const rolling=.42*Math.cos(x*.27)*Math.sin(z*.3)*S(Math.abs(x),6,20)
  return rolling+Math.min(pond,stream)+hill+descent(x,z)
}
/** How dark the passage is at `distance` metres in from the cave mouth. */
export function tunnelShade(distance:number) {
  return 1-.55*S(distance,1,9)*(1-S(distance,24,32))
}
const grass=new T.Color(0x90b45e), sand=new T.Color(0xffdf9e)
const outside=new T.Color(.585,.755,.63), mouth=new T.Color(0x071527)
export const caveFog=new T.Color(0x0d1c21), deepFog=new T.Color(0x0a1519)

/** The forest trailhead at the cave mouth: the start of Chapter 1, and the playground. */
export class Trailhead extends Kit {
  private sky=new T.Group()
  private sun=new T.DirectionalLight(0xffe4ad,2.05)
  private fill=new T.HemisphereLight(0xfff5ed,0xb0aea4,1.63)
  private under=new T.HemisphereLight(0xd3dcdc,0x3d362e,0)
  private fog=new T.FogExp2(0xc9e1cf,.026)
  private cap=new T.Group()
  /** `deep`: a chapter carries on into the mountain, so leave the cave open and unfinished. */
  constructor(deep=false) {
    super()
    this.id='trailhead'
    this.title='The Trailhead'
    this.music='explore'
    this.ambient='forest'
    this.zones=[{id:'out',near:[]}]
    this.zone('out')
    this.spawn=[[0,16],[-1.35,14.7],[.22,14.29],[1.83,15]].map(([x,z])=>new T.Vector3(x,.64,z))
    this.checkpoint.copy(this.spawn[0])
    this.scene.fog=this.fog
    this.scene.background=new T.Color(0x203047)
    this.sun.position.set(-15,26,17)
    this.scene.add(this.fill,this.under,this.sun,this.sky)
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
      const trail=1-S(Math.abs(x-Math.sin(z*.32)*.65)+this.random()*.48,1.55,2.65)
      c.copy(grass).lerp(sand,trail)
      const weight=S(c.r,.32,.94)
      // Under the mountain the floor is in shadow.
      c.multiplyScalar(1-.55*S(-z,18,26)*(1-S(Math.abs(x),5,8)))
      return weight
    }})
    // The north edge is the mountain itself; the gap is the way in.
    this.bounds([[-5,-31],[-39,-31],[-39,29],[39,29],[39,-31],[6,-31]],true)
    this.cliff()
    this.deterrent('cave-dark',new T.Vector3(0,1.5,-22.5),new T.Vector3(3.6,3,2.5),new T.Vector3(0,0,2.2),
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
    this.root.add(stem,this.cap)
    this.bouncy.add(this.physics.fixed(R.ColliderDesc.cylinder(.48,1.34).setTranslation(3,.48,-12)).handle)
    if(deep) return
    // The playground's cave is a short dead end behind the dark.
    const stub:PathPoint[]=[[0,-17,0,3.4,5],[0,-21,-.1,3.1,4.6],[.8,-26,-.6,2.9,4.3]]
    this.tube(stub,{cap:true,rough:.12,shade:tunnelShade})
    this.finish()
  }
  /** The mountainside: weathered crags around an arched cave mouth. */
  private cliff() {
    const crags:[number,number,number,number,number,number][]=[
      [-9.7,3.5,-25.5,11,12,13],[9.7,3.5,-25.5,11,12,13],
      [0,9.7,-26,10,7,14],
      [-19.5,3,-26,10,10,12],[19.5,3.2,-26.5,10,10.5,12],
      [-27,1.5,-27,8,7,9],[27,1.6,-27,8,7.4,9],
      [-11,12,-30.5,14,8,10],[11,12.5,-30.5,14,8,10],
      [0,16.5,-32,36,10,12],
    ]
    crags.forEach(([x,y,z,w,h,d],i)=>this.crag(x,y,z,w,h,d,{angle:(i%3-1)*.06}))
    // A few fallen blocks at the foot of the cliff.
    for(const [x,z,s] of [[-7.5,-17.4,1.1],[-12,-18,1.5],[8,-17.6,.9],[14,-18.5,1.6],[-22,-19.5,1.4],[22,-19,1.2]]) {
      this.stone(x,this.heightAt(x,z)+s*.35,z,s)
    }
  }
  private forest() {
    const posts:T.Matrix4[]=[],stones:T.Matrix4[]=[]
    const matrix=(x:number,z:number,s:number)=>new T.Matrix4().makeScale(s,s,s).setPosition(x,height(x,z)-.18,z)
    const mountain=(x:number,z:number)=>Math.abs(x)<31 && z< -15
    for(let i=0;i<320;i++) {
      const x=this.random()*78-39,z=this.random()*58-29
      if (Math.abs(x)<33 && Math.abs(z)<24 && (Math.abs(x)<20 || x>0&&z<9)) continue
      if (Math.abs(x)<6 && z<0 || mountain(x,z)) continue
      const s=.76+this.random()*.94
      posts.push(matrix(x,z,s))
      this.physics.fixed(R.ColliderDesc.cylinder(2*s,.285*s).setTranslation(x,height(x,z)+2*s,z))
    }
    for(let i=0;i<108;i++) {
      const x=i<60?this.random()*76-38:(i%2?38:-38)
      const z=i<60?(i%2?28:-28):this.random()*56-28
      if(Math.abs(x)<5 && z<0 || mountain(x,z)) continue
      const s=1.6+this.random()*2.1
      stones.push(matrix(x,z,s))
      this.physics.fixed(R.ColliderDesc.ball(s*.94).setTranslation(x,height(x,z),z))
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
        if(Math.abs(x)<2 || height(x,z)<-.3 || z< -16 && Math.abs(x)<30) continue
        plants.push(matrix(x,z,.55+this.random()*.76))
      }
      this.plants(key,plants)
    }
  }
  /** How far into the dark the player is: [0 outside … 1 in the caves, 0 … 1 in the deep]. */
  protected mood(p:T.Vector3):[number,number] {
    return [S(-p.z,16,24)*(1-S(Math.abs(p.x),3.5,6)),0]
  }
  draw(alpha:number,t:number,eye:T.Vector3,player:T.Vector3) {
    super.draw(alpha,t,eye,player)
    this.sky.position.copy(eye)
    const [cave,deep]=this.mood(player)
    // Outside → the dark of the cave mouth → the cave's own (lit) gloom.
    const inMouth=S(cave,0,.5)*(1-S(cave,.5,1))
    this.fog.color.copy(outside).lerp(caveFog,cave).lerp(mouth,inMouth*.6).lerp(deepFog,deep)
    this.fog.density=.026+(.014+.005*deep)*cave+.05*inMouth
    ;(this.scene.background as T.Color).copy(this.fog.color)
    this.sky.visible=cave<.98
    this.sun.intensity=2.05*(1-cave)
    this.fill.intensity=1.63*(1-cave)
    this.under.intensity=(1.85-.3*deep)*cave
    this.cap.scale.y=1-.5*this.boing*Math.cos(24*this.boing)
  }
}
