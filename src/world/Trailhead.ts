import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { texture } from '../render/Art'
import { Kit } from './Kit'

export class Trailhead extends Kit {
  readonly boost=new T.Vector3(9,.57,10)
  readonly mushroom:R.Collider
  readonly dark:R.Collider
  private sky=new T.Group()
  private sun=new T.DirectionalLight(0xffe4ad,2.05)
  private fill=new T.HemisphereLight(0xfff5ed,0xb0aea4,1.63)
  private fog=new T.FogExp2(0xc9e1cf,.026)
  private cap=new T.Group()
  boing=0
  constructor() {
    super()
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
    this.terrain()
    this.bounds([[-39,-29],[39,-29],[39,29],[-39,29]])
    this.wall(-10,3,-23,13,9,14)
    this.wall(10,3,-23,13,9,14)
    this.wall(0,6,-23,7,4,14)
    this.wall(0,2,-28,7,6,1)
    this.dark=this.physics.sensor(new T.Vector3(0,2,-26),new T.Vector3(3.5,4,4))
    this.forest()
    this.pool(-12,4,16,16,-.42)
    this.pool(6,0,20,6.7,-.42)
    this.bridge()
    this.ledge(9,3.65,7,6,5)
    this.ledge(-6,2.03,14,4,3)
    this.prop('crate',3,12)
    this.prop('log',4.5,14)
    this.prop('log',5,11.8)
    this.prop('stone',-2.7,12.4)
    const mark=new T.Mesh(new T.RingGeometry(.83,1,40).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xffd877}))
    mark.position.set(9,.095,10)
    this.scene.add(mark)
    for (let i=0;i<2;i++) {
      const arrow=new T.Mesh(new T.ConeGeometry(.32,.4,4),this.art.toon(0xffcf54))
      arrow.position.set(9,.49+i*.36,10)
      this.scene.add(arrow)
    }
    const stem=new T.Mesh(new T.CylinderGeometry(.43,.66,.64,12),this.art.toon(0xffebb5,'mushroom_stem'))
    stem.position.set(3,.32,-12)
    const top=new T.Mesh(new T.SphereGeometry(1,20,10).scale(1.45,.39,1.45),this.art.toon(0x52ffca,'mushroom_cap'))
    top.material.emissive.set(0x116355)
    this.cap.position.set(3,.64,-12)
    const glow=this.art.light(0x66ffdc,3.8)
    glow.position.y=.38
    this.cap.add(top,glow)
    this.scene.add(stem,this.cap)
    this.mushroom=this.physics.fixed(R.ColliderDesc.cylinder(.48,1.34).setTranslation(3,.48,-12))
    this.finish()
  }
  draw(alpha:number,t:number,eye:T.Vector3,player:T.Vector3) {
    this.render(alpha,t)
    this.sky.position.copy(eye)
    const depth=T.MathUtils.smoothstep(-player.z,14,23)*(1-T.MathUtils.smoothstep(Math.abs(player.x),3.5,6))
    this.fog.color.setRGB(.585,.755,.63).lerp(darkBlue,depth)
    this.fog.density=.026+depth*.128
    this.sun.intensity=2.05*(1-depth)
    this.fill.intensity=1.63-1.49*depth
    this.boing=Math.max(0,this.boing-1/60)
    this.cap.scale.y=1-.5*this.boing*Math.cos(24*this.boing)
  }
}
const darkBlue=new T.Color(0x071527)
