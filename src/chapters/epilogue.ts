// Epilogue · Nobody will believe us. Several days later, in Jonah's backyard.
import R from '@dimforge/rapier3d-compat'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { images } from '../assets/manifest'
import type { Character } from '../characters/Character'
import { photos } from '../game/PhotoAlbum'
import { rocksFound } from '../game/systems/Save'
import type { ScriptContext } from '../game/systems/Script'
import { texture } from '../render/Art'
import type { Actor } from '../world/Guard'
import { Kit } from '../world/Kit'

const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)
const {smoothstep:S,lerp,clamp}=T.MathUtils
const PI=Math.PI
const row=[-1.35,-.45,.45,1.35]
const W=1024,H=576
const carving={x:.235,y:.71,width:.34}

function outside(x:number,z:number) {return Math.max(Math.abs(x)-12.5,-10.5-z,z-10)}

export function epilogueHeight(x:number,z:number) {
  const rolls=Math.sin(x*.36)*Math.cos(z*.31)
  return .026*rolls*S(Math.abs(x),2,6)+S(outside(x,z),0,11)*(.95+.48*rolls)
}

/** Cover the sheet, or frame a detail specified in fractions of the original photograph. */
export function crop(imageW:number,imageH:number,aspect:number,focus?:{x:number,y:number,width:number}) {
  const sw=Math.min(imageW,imageH*aspect,imageW*(focus?.width??1)),sh=sw/aspect
  const sx=clamp((focus?.x??.5)*imageW-sw/2,0,imageW-sw)
  const sy=clamp((focus?.y??.5)*imageH-sh/2,0,imageH-sh)
  return {sx,sy,sw,sh}
}

// The plan uses sheet pixels. A damaged JPEG stays frozen until the next slide.
type Band=
  | {kind:'shift'|'channel',y:number,h:number,dx:number}
  | {kind:'block',x:number,y:number,w:number,h:number,color:string}
  | {kind:'freeze',y:number}

export function glitch(seed:number,severity:number) {
  const bands:Band[]=[]
  const s=clamp(severity,0,1)
  if(!s) return bands
  const random=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  const pick=(n:number)=>Math.floor(random()*n)
  for(let i=0;i<16*s;i++) {
    const h=5+pick(48*s),y=pick(H-h)
    const dx=(random()<.5?-1:1)*(3+pick(s*(i%2?35:200)))
    bands.push({kind:i%2?'channel':'shift',y,h,dx})
  }
  const y=H-Math.ceil(H*s*(.32+random()*.23))
  bands.push({kind:'freeze',y})
  const colors=['#718079','#a19da0','#6e9357','#379858','#444b47','#9bc381']
  for(let i=0;i<80*s*s;i++) {
    bands.push({kind:'block',x:16*pick(W/16),y:16*pick(H/16),w:16*(1+pick(6)),h:16*(1+pick(3)),
      color:colors[pick(colors.length)]})
  }
  return bands
}

function loadImage(src:string) {
  return new Promise<HTMLImageElement|undefined>(resolve=>{
    const image=new Image()
    image.onload=()=>resolve(image)
    image.onerror=()=>resolve(undefined)
    image.src=src
  })
}

async function slides() {
  // A blocked database or a bad JPEG must never keep the friends waiting.
  const album=photos().then(list=>Promise.all(list.slice(0,6).map(loadImage))).catch(()=>[])
  const timeout=new Promise<[]>(resolve=>setTimeout(()=>resolve([]),2000))
  const frames=await Promise.race([album,timeout])
  return Array.from({length:Math.max(4,frames.length)},(_,i)=>frames[i])
}

function corrupted(ctx:CanvasRenderingContext2D,image:HTMLImageElement|undefined,seed:number,severity:number) {
  if(image) ctx.drawImage(image,0,0,W,H)
  else {
    // Nothing survived in this slot, even above the last decoded scanline.
    for(let y=0;y<H;y+=8) {
      const grey=Math.floor(84+50*Math.sin(y*seed*4.7))
      ctx.fillStyle='rgb('+grey+','+(grey+13)+','+grey+')'
      ctx.fillRect(0,y,W,8)
    }
  }
  for(const b of glitch(seed,severity)) {
    if(b.kind==='freeze') ctx.drawImage(ctx.canvas,0,b.y-2,W,2,0,b.y,W,H-b.y)
    else if(b.kind==='block') {
      ctx.fillStyle=b.color
      ctx.fillRect(b.x,b.y,b.w,b.h)
    } else if(b.kind==='shift') {
      ctx.drawImage(ctx.canvas,0,b.y,W,b.h,b.dx,b.y,W,b.h)
    } else {
      // Read only this strip. Offset red and blue in opposite directions, leaving green in place.
      const strip=ctx.getImageData(0,b.y,W,b.h),pixels=strip.data,source=pixels.slice()
      for(let y=0;y<b.h;y++) for(let x=0;x<W;x++) {
        const i=4*(y*W+x)
        pixels[i]=source[4*(y*W+(x+b.dx+W)%W)]
        pixels[i+2]=source[4*(y*W+(x-b.dx+W)%W)+2]
      }
      ctx.putImageData(strip,0,b.y)
    }
  }
}

export class Epilogue extends Kit {
  private sky=new T.Group()
  private flies=new T.BufferAttribute(new Float32Array(48*3),3)
  private drift:T.Vector3[]=[]
  private flames:T.Sprite[]=[]
  private beam=new T.Group()
  private sheet=texture('',(c,w,h)=>{
    c.fillStyle='#918f86'
    c.fillRect(0,0,w,h)
    for(let x=0;x<w;x+=8) {
      c.fillStyle='rgba(255,248,224,'+(.04+.04*Math.sin(x*.05))+')'
      c.fillRect(x,0,8,h)
    }
  },W,H)
  private friends:readonly Character[]=[]
  private seated=false
  private clock=0
  private project?:(time:number)=>void

  constructor() {
    super()
    this.id='8a'
    this.chapter=8
    this.title='Nobody will believe us'
    this.killY=-10
    this.startBlack=true
    this.stages=['8a']
    this.music='ending'
    this.ambient='forest'
    this.zones=[{id:'yard',near:[],stage:'8a',music:this.music,ambient:this.ambient}]
    this.zone('yard')
    this.terrain(epilogueHeight,{z:-5,width:60,depth:50,cols:90,rows:75,base:'forest_floor',blend:'moss',
      paint:(x,z,_y,c)=>{
        const wild=S(outside(x,z),-.5,2)
        c.setRGB(.68,.95,.72).multiplyScalar((.94+.06*Math.cos(x*2.35))*(1-.6*wild))
        return .12+.71*wild
      }})
    this.house()
    this.fence()
    this.camp()
    this.cinema()
    this.night()
    this.spawn=[[0,5.2],[-1.25,5.7],[1.25,5.7],[.4,4.25]].map(([x,z])=>v(x,.64,z))
    this.checkpoint.copy(this.spawn[0])
    this.enter=async c=>{
      await c.fade('in',900)
      await c.caption('Several days later.',3200)
      await c.bubble(1,"Projector's ready! Everybody grab a spot.")
      await c.bubble(3,"I brought snacks. So many snacks. I'm never being hungry again.")
      await c.bubble(2,'You know you can take the headlamps off now.')
      await c.bubble(3,'No.')
      await c.setObjective('Look at the photos')
    }
    this.finish()
  }

  private house() {
    this.block(0,3,10.2,26,6,.4,this.art.toon(0xffdda8,'plaster'))
    const frame:number[][]=[[0,6,9.8,26.6,.32,1],[0,3.24,9.89,13,.16,.27],[-3,1.67,9.94,1.45,2.44,.14]]
    const panes:T.Matrix4[]=[]
    for(const x of [-7,3.8]) {
      frame.push([x,2,9.93,2.88,1.95,.18],[x,1.02,9.78,3.12,.14,.43],
        [x,2,9.8,.09,1.8,.08],[x,2.2,9.8,2.7,.08,.08])
      panes.push(new T.Matrix4().makeTranslation(x,2,9.83))
      this.glow(x,2,9.53,0xffb968,6,8)
    }
    this.instances(new T.PlaneGeometry(2.64,1.7).rotateY(PI),new T.MeshBasicMaterial({color:0xffda87}),panes)
    const lamp=new T.Mesh(new T.SphereGeometry(.14,10,8),new T.MeshBasicMaterial({color:0xffefbb}))
    lamp.position.set(-3,2.99,9.64)
    this.add(lamp)
    this.glow(-3,2.87,9.48,0xffbd6b,11,9)
    const knob=new T.Mesh(new T.SphereGeometry(.064,8,6),this.art.toon(0xffc366))
    knob.position.set(-2.48,1.48,9.82)
    this.add(knob)
    this.boxes(frame,this.art.toon(0x82492e,'wood'))

    // The second riser meets the deck. Leave the middle of the rail open to the steps.
    const deck=[[0,.225,8.5,12,.45,3],[0,.11,6.7,4.2,.22,.2],[0,.22,6.9,4.2,.44,.2],
      [2,1.18,9.14,1.55,.1,.8]]
    for(const side of [-1,1]) {
      for(const y of [.69,1.36]) deck.push([side*4,y,7.1,3.65,.1,.19])
      for(let j=0;j<=6;j++) deck.push([side*(2.2+j*.6),.9,7.1,.11,.94,.12])
      for(const end of [-1,1]) deck.push([2+side*.63,.79,9.14+end*.31,.09,.68,.09])
    }
    this.boxes(deck,this.wood)
    const paper=texture('',(c,w,h)=>{
      c.fillStyle='#efdfbd'
      c.fillRect(0,0,w,h)
      c.fillStyle='#292429'
      c.font='bold 31px serif'
      c.fillText('HILLSIDE NEWS',8,36)
      c.fillRect(12,48,108,104)
      for(const x of [12,134]) for(let y=x===12?162:48;y<h-10;y+=9) c.fillRect(x,y,108,4)
    },256,320)
    const news=new T.Mesh(new T.PlaneGeometry(.49,.61).rotateX(-PI/2),new T.MeshLambertMaterial({map:paper}))
    news.rotation.y=PI+.12
    news.position.set(2,1.236,9.12)
    this.add(news)
    const boot=mergeGeometries([new T.CylinderGeometry(.12,.1,.36,8),new T.SphereGeometry(.15,8,6)
      .scale(.83,.72,1.42).translate(0,-.09,-.085)])
    this.instances(boot,this.art.toon(0x754027),[-4.27,-3.96].map(x=>new T.Matrix4().makeTranslation(x,.64,9.41)))
    const jar=new T.Mesh(new T.CylinderGeometry(.128,.15,.37,12),new T.MeshBasicMaterial({
      color:0xb9f2ff,transparent:true,opacity:.32,depthWrite:false}))
    jar.position.set(-3.52,1.6,7.1)
    this.add(jar)
    const gems=Array.from({length:Math.min(rocksFound(),12)},(_,i)=>new T.Matrix4()
      .makeTranslation(-3.52+.071*Math.sin(i*2.1),1.47+.07*Math.floor(i/3),7.1+.061*Math.cos(i*2.1)))
    if(gems.length) this.instances(new T.IcosahedronGeometry(.06),this.art.toon(0x8ff7ff,'crystal'),gems)
    this.spot('examine','e-paper',v(2,1.32,9.12),{script:async c=>{
      await c.bubble(3,"'Four hikers found safe after four days lost in the hills.'")
      await c.bubble(2,'Lost. We were NOT lost.')
      await c.bubble(1,'We were a little bit lost.')
    }})
    this.spot('examine','e-boots',v(-4.1,.9,9.4),{script:c=>c.bubble(2,'I washed these three times. Still cave mud.')})
    this.spot('examine','e-rocks',v(-3.52,1.81,7.1),{script:async c=>{
      const n=rocksFound()
      await c.bubble(0,n?n+' pretty rocks. Not bad.':'Not one pretty rock. Next time.')
      await c.bubble(3,"My mum says they're just rocks.")
      await c.bubble(0,'They ARE just rocks.')
      await c.bubble(3,'PRETTY rocks.')
    }})
    this.prop('crate',6.9,7.4)
    this.prop('crate',7.86,7.1)
    this.prop('crate',6.94,8.4)
  }

  private fence() {
    // Only the continuous bounds need colliders. The pickets and posts share one draw.
    const boards:T.Matrix4[]=[]
    const run=(x:number,z:number,dx:number,dz:number,length:number)=>{
      const count=Math.round(length/.25)
      const plank=(at:number,y:number,w:number,h:number,d:number,inset=0)=>{
        boards.push(new T.Matrix4().makeScale(dx?w:d,h,dx?d:w)
          .setPosition(x+dx*at+dz*inset,y,z+dz*at+dx*inset))
      }
      for(let i=0;i<count;i++) plank((i+.5)*.25,.63,.236,1.31+.05*this.random(),.08)
      for(let i=0;i<=length;i+=2) plank(i,.71,.15,1.5,.17)
      for(const y of [.33,1.03]) plank(length/2,y,length,.11,.06,-.066)
    }
    run(-12.5,-10.5,1,0,25)
    for(const x of [-12.5,12.5]) run(x,-10.5,0,1,20.5)
    const fence=this.instances(new T.BoxGeometry(1,1,1),this.art.toon(0xb38a62,'wood'),boards)
    boards.forEach((_,i)=>fence.setColorAt(i,new T.Color().setScalar(.76+.36*this.random())))
    this.bounds([[-12.43,10],[-12.43,-10.43],[12.43,-10.43],[12.43,10]])
    this.spot('examine','e-mountain',v(-8,1.39,-10.19),{script:async c=>{
      await c.bubble(0,"That's the mountain. We came out right up there.")
      await c.bubble(1,'It looks so normal from here.')
    }})
  }

  private camp() {
    const stones:T.Matrix4[]=[],seats:T.Matrix4[]=[]
    for(let i=0;i<14;i++) {
      const a=i*PI/7
      stones.push(new T.Matrix4().makeRotationY(a).scale(v(.2,.21,.18))
        .setPosition(-6.5+.83*Math.sin(a),.12,1+.83*Math.cos(a)))
    }
    this.instances(this.boulder(),this.rock,stones)
    this.physics.fixed(R.ColliderDesc.cylinder(.14,.94).setTranslation(-6.5,.14,1))
    for(const yaw of [0,2*PI/3,4*PI/3]) {
      const x=-6.5+2*Math.sin(yaw),z=1+2*Math.cos(yaw)
      seats.push(new T.Matrix4().makeRotationY(yaw).setPosition(x,.26,z))
      this.wall(x,.25,z,2.1,.53,.54,false,yaw)
    }
    this.instances(new T.CylinderGeometry(.27,.28,2.1,10).rotateZ(PI/2),this.art.toon(0xbb8256,'bark_root'),seats)
    this.glow(-6.5,.59,1,0xff8528,14,11)
    for(let i=0;i<5;i++) {
      const flame=this.art.light(i%2?0xffc733:0xff5b13,1)
      flame.position.set(-6.5+.28*Math.sin(i*2),.46,1+.25*Math.cos(i*2))
      this.flames.push(flame)
      this.add(flame)
    }
    this.prop('log',-8.5,3.6)
    this.prop('log',-8.4,4.2)
    this.prop('stone',-9,1.9)
    this.prop('stone',-4.5,-1.5)
    this.spot('photo','e-yard',v(-4.2,.06,3.1),{label:'Back home'})

    const end=new T.Shape()
    end.moveTo(-1.55,0)
    end.lineTo(0,1.95)
    end.lineTo(1.55,0)
    end.closePath()
    const cloth=new T.ExtrudeGeometry(end,{depth:3,bevelEnabled:false}).translate(7,0,-7)
    const tent=this.art.toon(0xff842c)
    tent.emissive.setHex(0x702408)
    this.add(new T.Mesh(cloth,tent))
    const flap=new T.ShapeGeometry(end).scale(.55,.83,1).translate(7,.01,-3.99)
    this.add(new T.Mesh(flap,this.art.toon(0x552f28)))
    this.physics.fixed(R.ColliderDesc.convexHull(new Float32Array(cloth.attributes.position.array))!)
    this.spot('examine','e-tent',v(7,.94,-3.96),{script:c=>c.bubble(3,"I'm never sleeping under a rock again. Tent only.")})
  }

  private cinema() {
    this.sheet.generateMipmaps=false
    this.sheet.minFilter=T.LinearFilter
    const screen=new T.Mesh(new T.PlaneGeometry(3.2,1.8),new T.MeshBasicMaterial({
      map:this.sheet,side:T.DoubleSide,toneMapped:false,fog:false}))
    screen.name='sheet'
    screen.position.set(0,1.9,-4.5)
    this.add(screen)
    this.wall(0,1.9,-4.5,3.2,1.8,.04,false)
    const metal=[[0,.76,2.2,1.94,.08,.88],[0,.93,2.2,.62,.26,.48],
      [.61,.83,2.23,.5,.06,.33],[.61,1.02,2.07,.5,.38,.04]]
    const bulbs:T.Matrix4[]=[],cords=[v(-1.75,2.83,-4.5),v(1.75,2.83,-4.5)]
    for(const side of [-1,1]) {
      metal.push([side*1.75,1.5,-4.5,.08,3,.08])
      for(const z of [1.86,2.54]) metal.push([side*.87,.36,z,.05,.72,.05])
      let last=v(side*5.65,3.2,9.8)
      for(let i=1;i<=24;i++) {
        const t=i/24
        const at=v(side*lerp(5.65,1.75,t),3.2-.2*t-.67*Math.sin(PI*t),lerp(9.8,-4.5,t))
        cords.push(last,at)
        bulbs.push(new T.Matrix4().makeTranslation(at.x,at.y-.05,at.z))
        if(i===12) this.glow(at.x,at.y-.06,at.z,0xffc474,6,8)
        last=at
      }
    }
    this.boxes(metal,this.art.toon(0x556074))
    this.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(cords),new T.LineBasicMaterial({color:0x382d29})))
    this.instances(new T.SphereGeometry(.063,8,6).scale(1,1.3,1),new T.MeshBasicMaterial({color:0xffda88}),bulbs)
    const lens=new T.Mesh(new T.CylinderGeometry(.098,.098,.11,16).rotateX(PI/2),this.art.toon(0x171824))
    lens.position.set(0,.94,1.94)
    const laptop=new T.Mesh(new T.PlaneGeometry(.45,.31),new T.MeshBasicMaterial({color:0x93c5d2}))
    laptop.position.set(.61,1.02,2.092)
    this.add(lens,laptop)

    const cone=new T.BufferGeometry().setFromPoints([v(0,.94,1.88),v(-1.6,1,-4.5),v(1.6,1,-4.5),
      v(1.6,2.8,-4.5),v(-1.6,2.8,-4.5)])
    cone.setIndex([0,1,2,0,2,3,0,3,4,0,4,1])
    const haze=new T.MeshBasicMaterial({color:0xc7dcff,blending:T.AdditiveBlending,transparent:true,
      opacity:.045,side:T.DoubleSide,depthWrite:false})
    haze.forceSinglePass=true
    const gleam=this.art.light(0xddeaff,.58)
    gleam.position.set(0,.94,1.86)
    this.beam.add(new T.Mesh(cone,haze),gleam)
    this.beam.visible=false
    this.add(this.beam)

    const plaid=texture('',(c,w,h)=>{
      c.fillStyle='#c84739'
      c.fillRect(0,0,w,h)
      for(let i=0;i<w;i+=32) {
        c.fillStyle='#30264188'
        c.fillRect(i,0,12,h)
        c.fillRect(0,i,w,12)
        c.fillStyle='#ffd389'
        c.fillRect(i+20,0,2,h)
        c.fillRect(0,i+20,w,2)
      }
    })
    const blanket=new T.Mesh(new T.PlaneGeometry(3,2.4).rotateX(-PI/2),new T.MeshLambertMaterial({map:plaid}))
    blanket.position.set(0,.015,-1)
    this.add(blanket)
    this.spot('examine','e-projector',v(0,1.12,2.2),{label:'Start the projector',script:c=>this.showPhotos(c)})
  }

  private night() {
    this.scene.fog=new T.FogExp2(0x0e1a2c,.018)
    this.scene.background=this.scene.fog.color
    const moonlight=new T.DirectionalLight(0x9ebfff,.78)
    moonlight.position.set(-28,39,-67)
    this.add(new T.HemisphereLight(0x6f86b8,0x1c1a16,1.75),moonlight,this.sky)

    // Keep a sightline to the mountains over the back fence. No trunks inside the bounds.
    const trees:T.Matrix4[]=[]
    for(let i=0;i<310;i++) {
      const x=this.random()*58-29,z=this.random()*46-29
      if(outside(x,z)<2 || (z<-10 && x>-14 && x<-1)) continue
      const s=.7+this.random()*.93
      trees.push(new T.Matrix4().makeScale(s,s,s).setPosition(x,epilogueHeight(x,z)-.15,z))
    }
    const pine=mergeGeometries([0,1,2].map(j=>new T.ConeGeometry(1.6-.32*j,3,8).translate(0,2.8+j*1.14,0)))
    this.instances(new T.CylinderGeometry(.15,.28,3,7).translate(0,1.5,0),this.art.toon(0x705039,'bark_root'),trees)
    this.instances(pine,this.art.toon(0x356251),trees)
    for(let i=0;i<this.flies.count;i++) {
      const x=i%3?(i%3===1?-1:1)*(13.5+this.random()*3):this.random()*24-12
      const z=i%3?this.random()*20-10:-12-this.random()*4
      this.drift.push(v(x,1.25+this.random()*1.65,z))
    }
    const swarm=new T.BufferGeometry().setAttribute('position',this.flies.setUsage(T.DynamicDrawUsage))
    this.add(new T.Points(swarm,new T.PointsMaterial({color:0xe2ff7a,map:this.art.glow,size:.16,
      blending:T.AdditiveBlending,transparent:true,depthWrite:false})))

    const skyMap=texture('',(c,w,h)=>{
      const g=c.createLinearGradient(0,0,0,h)
      g.addColorStop(0,'#05081b')
      g.addColorStop(.34,'#132342')
      g.addColorStop(.51,'#485579')
      g.addColorStop(.59,'#0e1a2c')
      c.fillStyle=g
      c.fillRect(0,0,w,h)
    },8,256)
    this.sky.add(new T.Mesh(new T.SphereGeometry(106,32,16),new T.MeshBasicMaterial({map:skyMap,side:T.BackSide,fog:false})))
    const stars:T.Vector3[]=[]
    for(let i=0;i<600;i++) stars.push(new T.Vector3().setFromSphericalCoords(100,Math.acos(this.random()),this.random()*2*PI))
    this.sky.add(new T.Points(new T.BufferGeometry().setFromPoints(stars),
      new T.PointsMaterial({color:0xdde7ff,size:1.6,sizeAttenuation:false,fog:false})))
    const moon=new T.Sprite(new T.SpriteMaterial({map:texture('',(c,w,h)=>{
      c.fillStyle='#fff4dc'
      c.beginPath()
      c.arc(w/2,h/2,w*.48,0,2*PI)
      c.fill()
    },128),fog:false}))
    moon.position.copy(moonlight.position)
    moon.scale.setScalar(7)
    const halo=this.art.light(0x88baff,23)
    halo.position.copy(moon.position)
    halo.material.fog=false
    this.sky.add(moon,halo)
    const panorama=(key:string,r:number,h:number,y:number,color:number)=>{
      const map=texture(key,()=>{},1024,256)
      this.sky.add(new T.Mesh(new T.CylinderGeometry(r,r,h,64,1,true).translate(0,y,0),
        new T.MeshBasicMaterial({map,color,side:T.BackSide,alphaTest:.4,fog:false})))
    }
    panorama('mountains_sunrise',92,48,5,0x2b3a5c)
    panorama('forest_horizon',86,22,-1,0x223251)
  }

  // ---- The last photo -------------------------------------------------------------------
  private async showPhotos(c:ScriptContext) {
    await c.lock(true)
    await c.playMusic('',2)
    const album=slides()
    const town=loadImage('assets/'+images.find(a=>a.key==='photo_town')!.path).catch(()=>undefined)
    await c.setObjective('')
    // Cut past the table so friends arriving from anywhere in the yard can walk in side by side.
    await c.shot(v(0,1.72,1.68),v(0,1.25,-4.5),0)
    this.friends.forEach((friend,i)=>{
      friend.place(v(row[i],.58,1.35),PI)
      friend.rig.root.visible=true
      friend.lamp=true
    })
    await Promise.all(row.map((x,i)=>c.walkTo(i,v(x,0,-1.3))))
    // walkTo stops within .45 m. Settle everyone on the blanket, facing straight ahead.
    this.friends.forEach((friend,i)=>friend.place(v(row[i],.57,-.9),PI))
    this.seated=true
    for(let i=0;i<4;i++) await c.emote(i,'sit')
    const frames=await album
    const ctx=this.sheet.image.getContext('2d')!
    await c.sfx('ui_click')
    this.beam.visible=true
    // The reflected light comes from behind the opaque sheet so its halo never washes out the photo.
    this.glow(0,1.85,-4.75,0xb9ddff,12,8)
    for(let i=0;i<frames.length;i++) {
      corrupted(ctx,frames[i],i+1,lerp(.45,1,i/(frames.length-1)))
      this.sheet.needsUpdate=true
      await c.wait(i<2?1600:i<4?1000:500)
      if(i===0) await c.bubble(1,"Huh. That one's broken.")
      if(i===1) await c.bubble(2,'So is that one.')
      if(i===3) await c.bubble(3,'And that one. And that one. And THAT one.')
    }
    await c.bubble(1,"They're all corrupted. Every single one.")
    await c.bubble(0,'Something down there messed with the camera.')
    await c.bubble(3,'The cave ate our photos.')
    await c.bubble(1,"Wait. There's one more…")

    const image=await town
    await c.playMusic('wonder',2)
    ctx.fillStyle='#161621'
    ctx.fillRect(0,0,W,H)
    this.sheet.needsUpdate=true
    if(image) {
      const {sx,sy,sw,sh}=crop(image.width,image.height,W/H)
      let line=0
      await this.animateSheet(c,2000,t=>{
        const end=Math.floor(H*t)
        if(end<=line) return
        ctx.drawImage(image,sx,sy+line*sh/H,sw,(end-line)*sh/H,0,line,W,end-line)
        line=end
        this.sheet.needsUpdate=true
      })
    }
    for(let i=0;i<4;i++) await c.face(i,'happy')
    await c.bubble(3,"It's the TOWN!")
    await c.bubble(2,'It worked. That one actually worked.')
    await c.bubble(0,'Nobody is ever going to believe us.')
    await c.bubble(1,'Now they have to.')
    await c.bubble(2,'Wait. Zoom in. Bottom left, on that wall.')
    await c.pan(v(0,1.9,-2.03),v(0,1.64,-4.5),3000)
    await c.playMusic('town',3)
    if(image) {
      const a=crop(image.width,image.height,W/H),b=crop(image.width,image.height,W/H,carving)
      await this.animateSheet(c,3000,t=>{
        const f=S(t,0,1)
        ctx.drawImage(image,lerp(a.sx,b.sx,f),lerp(a.sy,b.sy,f),lerp(a.sw,b.sw,f),lerp(a.sh,b.sh,f),0,0,W,H)
        this.sheet.needsUpdate=true
      })
    } else await c.wait(3000)
    await c.bubble(3,'Is that… people?')
    await c.bubble(1,'Four people. With lamps on their heads.')
    await c.panel('carving_four',6000)
    await c.shot(v(0,1.03,-3.65),v(0,.65,-.9),0)
    for(let i=0;i<4;i++) await c.face(i,'surprised')
    await c.bubble(0,'That carving is old. Hundreds of years old.')
    await c.bubble(2,'Then how is it us?')
    await c.wait(1600)
    await c.fade('out',2500)
    await c.panel('',4200,'Some places are waiting to be discovered.')
    await c.panel('',5200,'Others are waiting for someone to return.')
    await c.gotoArea()
  }

  /** Advance in game time, uploading at most one frame per draw, even when several ticks run. */
  private async animateSheet(c:ScriptContext,ms:number,paint:(fraction:number)=>void) {
    const start=this.clock
    let last=start
    this.project=time=>{
      if(time<=last || time>=start+ms/1000) return
      paint((time-start)*1000/ms)
      last=time
    }
    await c.wait(ms)
    this.project=undefined
    paint(1)
  }

  update(time:number,party:readonly Actor[]) {
    this.clock=time
    this.friends=party as readonly Character[]
    if(this.seated) for(const friend of this.friends) {
      // Bots normally turn to the leader when idle, and sitting defaults to a sleepy face.
      friend.yaw=PI
      if(friend.anim.reaction==='happy'||friend.anim.reaction==='surprised') friend.anim.reactTime=2
    }
  }

  draw(alpha:number,t:number,eye:T.Vector3,player:T.Vector3) {
    super.draw(alpha,t,eye,player)
    this.sky.position.copy(eye)
    for(let i=0;i<this.flies.count;i++) {
      const p=this.drift[i]
      this.flies.setXYZ(i,p.x+.63*Math.cos(t*.61+i),p.y+.34*Math.sin(t*1.4+i*7),p.z+.48*Math.sin(t*.8+i))
    }
    this.flies.needsUpdate=true
    for(let i=0;i<this.flames.length;i++) {
      const f=this.flames[i],h=.94+.31*Math.sin(t*9+i)+.23*Math.sin(t*17+i*4)
      f.scale.set(.53,h,1)
      f.position.y=.24+h*.29
    }
    this.project?.(t)
  }
}
