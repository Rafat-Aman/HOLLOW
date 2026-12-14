import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Art, texture } from '../render/Art'
import { Face } from './Face'

// Bake accessories into the segment they move with. All dimensions are metres.
class Parts {
  private pieces: T.BufferGeometry[] = []
  add(g:T.BufferGeometry,color:number,x:number,y:number,z:number,angle=0) {
    g.rotateZ(angle).translate(x,y,z)
    const tint = new T.Color(color)
    const attr = new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*3),3)
    for (let i=0;i<attr.count;i++) attr.setXYZ(i,tint.r,tint.g,tint.b)
    g.setAttribute('color',attr)
    this.pieces.push(g)
  }
  oval(color:number,x:number,y:number,z:number,w:number,h:number,d:number,angle=0,segments=10) {
    this.add(new T.SphereGeometry(1,segments,segments*.7|0).scale(w,h,d),color,x,y,z,angle)
  }
  ring(color:number,x:number,y:number,z:number,r:number,t:number) {
    this.add(new T.TorusGeometry(r,t,5,16),color,x,y,z)
  }
  build(art: Art) { return art.outlined(mergeGeometries(this.pieces)) }
}

const boot=0x553431, leather=0x884833, rim=0x303142, gold=0xffbf50
export class Rig {
  readonly root = new T.Group()
  readonly pose = new T.Group()
  readonly parts: T.Mesh[] = []
  readonly face = new Face()
  readonly lamp = new T.SpotLight(0xffe4ac,12,12,.47,.54,1.25)
  private beam: T.Mesh
  private glint: T.Sprite
  private lens: T.Mesh
  constructor(readonly id: number, art: Art, scene: T.Scene) {
    const coat=[0xe83e39,0x367fd4,0xf39c1c,0x79934a][id]
    const skin=[0xd38b60,0xa76447,0xffc797,0xe7a373][id]
    const hair=[0x412835,0x352336,0xffc14e,0x3a2b31][id]
    const sleeve=id===3?0xa2a3a1:coat
    const width=[.205,.18,.205,.234][id]
    const torso=new Parts()
    torso.oval(coat,0,-.01,0,width,.265,.166)
    torso.oval(coat,0,.157,-.035,width*1.05,.107,.185)
    torso.oval(gold,0,.015,.16,.012,.152,.013)
    for(const side of [-1,1]) {
      torso.oval(id===1?rim:leather,.127*side,.091,.091,.029,.156,.049,-side*.22)
      torso.oval(gold,.116*side,.044,.136,.025,.023,.012)
    }
    if(id===1) {
      torso.add(new T.BoxGeometry(.227,.142,.098),rim,0,-.013,.212)
      torso.oval(0x67b9cb,0,-.019,.272,.061,.061,.043)
      torso.ring(0xdbdcd2,0,-.019,.292,.058,.011)
    } else if(id===2) {
      for(let j=0;j<4;j++) torso.ring(j%2?0xf8ce81:0xc76731,.167,.046,.134+j*.019,.102-j*.006,.016)
    } else {
      const k=id===3?1.34:1
      torso.oval(id===3?0x456352:0x266576,0,.01,-.18,.17*k,.185*k,.102*k)
      torso.oval(leather,0,.074,-.23*k,.16*k,.073,.047)
      torso.ring(gold,.129,-.026,-.263,.044,.01)
      if(id===3) torso.oval(0xa4bc7d,0,.22,-.227,.284,.083,.085)
    }
    this.parts.push(torso.build(art))
    const head=new Parts()
    head.oval(skin,0,0,.05,.31,.29,.262,0,20)
    head.oval(hair,0,.048,-.046,.331,.31,.274,0,16)
    for(const s of [-1,1]) {
      head.oval(skin,s*.301,-.045,.036,.052,.064,.05)
      head.oval(hair,s*.264,.08,.125,.059,.118,.064)
      if(id===2) head.oval(hair,s*.277,-.019,-.042,.09,.216,.2,-s*.14)
    }
    if(id===0) {
      for(let j=0;j<10;j++) {
        const a=j*Math.PI/5
        head.oval(hair,Math.cos(a)*.24,.198,Math.sin(a)*.197-.035,.109,.126,.104)
      }
      head.oval(gold,0,.304,-.18,.104,.047,.098)
      head.oval(hair,0,.386,-.208,.152,.135,.141)
    } else if(id===1) {
      head.oval(0x7c8495,0,.19,-.024,.339,.232,.317)
      head.oval(0xa9adbc,0,.185,0,.364,.115,.334)
      head.oval(0xbec7d5,0,.411,-.042,.078,.078,.078)
    } else if(id===3) {
      head.oval(0x30505a,0,.19,-.018,.344,.172,.309)
      head.oval(0x23394b,0,.117,-.333,.282,.032,.177)
      head.oval(gold,0,.355,-.027,.037,.021,.037)
    } else {
      head.oval(hair,.096,.211,.185,.185,.078,.09,-.37)
    }
    head.oval(rim,0,.128,.002,.357,.058,.329,0,16)
    head.oval(rim,0,.139,.332,.104,.082,.052)
    head.ring(gold,0,.139,.373,.063,.014)
    const skull=head.build(art)
    this.parts.push(skull)
    this.lens=new T.Mesh(new T.CircleGeometry(.058,16),new T.MeshBasicMaterial({color:0xfff6cb}))
    this.lens.position.set(0,.139,.389)
    this.glint=art.light(0xffdb8a,.38)
    this.glint.position.set(0,.139,.415)
    const beamMap=texture('',(c,w,h)=>{
      const g=c.createLinearGradient(0,0,0,h)
      g.addColorStop(0,'#fff9c2a0')
      g.addColorStop(1,'#fff0b400')
      c.fillStyle=g
      c.fillRect(0,0,w,h)
    },32,128)
    this.beam=new T.Mesh(new T.ConeGeometry(.76,2.8,12,1,true).translate(0,-1.4,0).rotateX(-Math.PI/2),
      new T.MeshBasicMaterial({map:beamMap,transparent:true,depthWrite:false,opacity:.15,blending:T.AdditiveBlending}))
    this.beam.position.copy(this.glint.position)
    this.beam.rotation.x=.18
    this.lamp.position.copy(this.glint.position)
    this.lamp.target.position.set(0,-.5,4)
    skull.add(this.lamp,this.lamp.target,this.face.mesh,this.beam,this.glint,this.lens)
    for (const side of [-1,1]) {
      const arm=new Parts()
      arm.oval(sleeve,0,-.092,0,.083,.176,.093)
      arm.oval(rim,0,-.217,.013,.081,.049,.085)
      arm.oval(leather,0,-.276,.03,.087,.097,.087)
      arm.oval(boot,-side*.054,-.263,.084,.046,.046,.045)
      this.parts.push(arm.build(art))
    }
    for(let i=0;i<2;i++) {
      const leg=new Parts()
      leg.oval(0x354054,0,-.114,0,.089,.144,.086)
      leg.oval(boot,0,-.274,.041,.106,.099,.156)
      leg.oval(rim,0,-.333,.044,.108,.046,.157)
      leg.oval(0xc78a56,0,-.234,.037,.11,.042,.134)
      this.parts.push(leg.build(art))
    }
    this.parts[1].position.y=.42+(id===1?.045:0)
    for(let j=0;j<2;j++) {
      this.parts[j+2].position.set((j?1:-1)*width,.112,0)
      this.parts[j+4].position.set((j?1:-1)*.102,-.181,0)
    }
    this.pose.add(...this.parts)
    this.root.add(this.pose)
    scene.add(this.root)
  }
  /** Headlamp brightness from 0 (off) to 1 (full). The light stays in the scene so shaders never change. */
  lighting(power: number) {
    const on=power>0
    this.glint.visible=this.lens.visible=this.beam.visible=on
    this.lamp.intensity=12*power
    ;(this.beam.material as T.MeshBasicMaterial).opacity=.15*power
    this.glint.material.opacity=Math.min(1,.25+power)
  }
}
