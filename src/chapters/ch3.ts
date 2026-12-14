import R from '@dimforge/rapier3d-compat'
import * as T from 'three'
import { Kit, type PathPoint } from '../world/Kit'
import { texture } from '../render/Art'
import { scenery, type Motion } from '../physics/World'
import { fbm, noise2 } from '../world/noise'

// Chapter 3 · The world beneath. Tension 3 → 6: after the squeeze, wonder replaces fear (a
// glowing mushroom forest under a ceiling like a night sky), then a new mystery (lizard
// monuments) and false hope (smoke beyond the lake). One continuous world, walked toward −z:
//   the squeeze (z > −12) → the overlook and the mushroom forest (−12 … −88) → the lake (z < −88).

const S=T.MathUtils.smoothstep
const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)
// decals/glyphs.png: sun, mountains, river, lizard, human, temple, arrow up, eye
const LIZARD=3

/** Water level of the lake, and the rectangle (x half-width, z from/to) of its deep bowl. */
const LEVEL=-12.4
const LAKE={x:24,z0:-94,z1:-126}
/** Distance from (x, z) to the lake's deep rectangle: 0 inside. */
function lakeDistance(x:number,z:number) {
  const dx=Math.max(Math.abs(x)-LAKE.x,0),dz=Math.max(z-LAKE.z0,LAKE.z1-z,0)
  return Math.hypot(dx,dz)
}
/** The overlook: a flat-topped rock block (collider exact) standing on the forest floor. */
const OVERLOOK={x:9.5,z0:-11.5,z1:-22.5}

/** Ground height anywhere in Chapter 3 (world coordinates). */
export function chapter3Height(x:number,z:number) {
  // The squeeze: flat under the crawl slab, a few bumps where you can stand.
  if(z>-11.5) return .08*noise2(x*.9,z*.9)*S(z,-1,1)
  // Under the overlook block (hidden): a little below its top.
  if(Math.abs(x)<OVERLOOK.x-1 && z>OVERLOOK.z1+1) return -.5
  const d=lakeDistance(x,z)
  const bumps=1.2*fbm(x*.06,z*.06,4)*S(d,5,12)
  // The far end rises toward the tunnel with the smoke.
  const rise=1.5*S(-z,136,150)
  return -12+bumps+rise-3.5*(1-S(d,0,5))
}
const PASSAGE:PathPoint[]=[
  [0,4,0,1.8,2.4],[0,-2,0,1.6,2.4],[0,-8,0,1.8,2.6],[0,-12,-1,6,6],[0,-16,-12,30,30],[0,-50,-12,32,30],
  [0,-90,-12,32,26],[0,-120,-12,30,24],[0,-136,-12,14,14],[0,-146,-11,6,7],[0,-152,-10.5,4,5],
]
/** Mushroom stairs from the overlook's east edge down to the forest floor: [x, z, top, radius]. */
const STAIRS:[number,number,number,number][]=[
  [11.4,-17,-2,2.4],[14.2,-19.8,-4,2.4],[15.4,-23.9,-6,2.4],[13.6,-27.8,-8,2.4],[10.6,-30.6,-10,2.4],
]
/** The raft: start (near edge flush with the shore), end (beached on the far shore), deck half size. */
const RAFT={z0:-92.1,z1:-128,half:1.8,speed:1.5}
export type Stage='3a'|'3b'|'3c'
const starts:Record<Stage,number[][]>={
  '3a':[[0,1],[-.7,2],[.7,2],[0,3]],
  '3b':[[3,-34],[2,-33],[4,-33],[3,-32.4]],
  '3c':[[0,-85],[-1,-84],[1,-84],[0,-83.4]],
}
const moods=[
  {fog:new T.Color(0x0b1418),density:.05,fill:1.35},
  {fog:new T.Color(0x18203a),density:.016,fill:2.3},
  {fog:new T.Color(0x0f2236),density:.02,fill:2.05},
]
interface Grazer {sprite:T.Sprite,map:T.Texture,home:T.Vector3,p:T.Vector3,to:T.Vector3,calm:boolean,pause:number,walking:boolean}

/** Chapter 3, started at a stage: '3a' the squeeze, '3b' the mushroom forest, '3c' the lake. */
export class Chapter3 extends Kit {
  private fog=new T.FogExp2(0x0b1418,.05)
  private fill=new T.HemisphereLight(0xc4ecff,0x4b3a70,1.35)
  private moths?:{points:T.Points,centers:T.Vector3[],phase:number[]}
  private grazers:Grazer[]=[]
  private smoke:T.Sprite[]=[]
  private raft?:{body:R.RigidBody,mesh:T.Group,motion:Motion}
  private riding=false
  private ridden=false
  constructor(stage:Stage) {
    super()
    this.id=stage
    this.chapter=3
    this.title='The world beneath'
    this.music=''
    this.ambient='cave'
    this.killY=-40
    this.stages=['3a','3b','3c']
    this.zones=[
      {id:'squeeze',near:['forest'],music:'',ambient:'cave'},
      {id:'forest',near:['squeeze','lake'],music:'wonder',ambient:'forest',stage:'3b'},
      {id:'lake',near:['forest'],music:'wonder',ambient:'water',stage:'3c'},
    ]
    this.scene.fog=this.fog
    this.scene.background=new T.Color(0x0b1418)
    this.scene.add(this.fill)
    this.zone('squeeze')
    this.terrain(chapter3Height,{base:'rock_cave',blend:'sand_wet',x:0,z:-4.25,width:12,depth:15.5,cols:24,rows:31,
      paint:(_x,_z,_y,c)=>{c.setRGB(.86,.88,.92);return .8}})
    this.squeezeZone()
    this.zone('forest')
    this.terrain(chapter3Height,{base:'forest_floor',blend:'moss',x:0,z:-50,width:64,depth:76,cols:64,rows:76,
      paint:(x,z,_y,c)=>{c.setRGB(.6,.76,.92);return .35+.65*S(noise2(x*.08,z*.08),-.3,.5)}})
    this.forestZone()
    this.zone('lake')
    this.terrain(chapter3Height,{base:'sand_wet',blend:'rock_cave',x:0,z:-120,width:64,depth:64,cols:64,rows:64,
      paint:(x,z,y,c)=>{c.setRGB(.86,.93,1);return S(y,-14,-11.8)*(.6+.4*noise2(x*.1,z*.1))}})
    this.lakeZone()
    this.tube(PASSAGE,{cap:true,rough:.12,strata:.05,step:1.4,arc:44,drips:.22})
    this.zone('forest')
    this.stars()
    this.begin(stage)
    this.finish()
  }
  zoneAt(p:T.Vector3) {return p.z>-12?'squeeze':p.z>-88?'forest':'lake'}

  // ---- 3a: the squeeze and the reveal -------------------------------------------------------
  private squeezeZone() {
    // The passage behind the friends is closed by the collapse.
    this.wall(0,1.4,4.6,5,3.2,1.2)
    // A slab ceiling at exactly 1.06 m for six metres: only crouching friends fit under it.
    this.wall(0,1.76,-5,4.4,1.4,6)
    this.spot('collectible','3a-crawl',v(1.05,.3,-6.2))
    this.glow(.8,.6,-10.5,0x66ffd8,3,7)
    // The overlook: a flat-topped rock standing 12 m over the forest floor.
    const {x,z0,z1}=OVERLOOK
    this.wall(0,-6.05,(z0+z1)/2,x*2,12.1,z0-z1)
    this.volume('3a-reveal',v(0,.9,-14.5),v(8,1.5,1),async c=>{
      await c.lock(true)
      await c.playMusic('wonder',2)
      await c.shot(v(0,1.6,-21),v(0,-9,-95),2400)
      await c.caption('…',2600)
      await c.bubble(2,'Is that a FOREST?')
      await c.bubble(3,'Mushrooms. Giant. Mushrooms.')
      await c.shot(v(-4,2.2,-20),v(0,16,-70),2200)
      await c.bubble(1,'And the ceiling… it looks like stars.')
      await c.follow()
      await c.lock(false)
      await c.setObjective('Find a way down')
      await c.hint('The mushroom caps make a staircase (east edge)',4500)
    })
  }

  // ---- 3b: the mushroom forest ----------------------------------------------------------------
  private forestZone() {
    const caps:[number,number,number,number,boolean?][]=STAIRS.map(([x,z,top,r])=>
      [x,z,Math.max(top,this.heightAt(x,z)+r*.34+1.4),r])
    // Bouncy, glowing caps: one launches you onto the high shelf.
    const bouncy:[number,number,number][]=[[-13.5,-44,2],[6,-52,1.8],[-7,-70,1.9],[13,-74,1.7]]
    for(const [x,z,r] of bouncy) {
      const top=this.heightAt(x,z)+r*.34+1.1
      caps.push([x,z,top,r,true])
      this.glow(x,top+1,z,0x52ffca,5,11)
    }
    // Giants, kept clear of the stairs, the path and each other.
    const clear:[number,number,number][]=[...STAIRS.map(([x,z,,r])=>[x,z,r+1] as [number,number,number]),
      ...bouncy.map(([x,z,r])=>[x,z,r+1.5] as [number,number,number]),[-18,-44,5],[0,-60,4],[-2,-76,3],[4,-40,3]]
    let tries=0
    while(caps.length<STAIRS.length+bouncy.length+24 && tries++<400) {
      const r=2.4+this.random()*3
      const x=(this.random()<.5?-1:1)*(5+this.random()*21),z=-26-this.random()*58
      if(clear.some(([a,b,s])=>Math.hypot(x-a,z-b)<s+r+.5)) continue
      if(Math.abs(x)+r>28) continue
      clear.push([x,z,r])
      caps.push([x,z,this.heightAt(x,z)+4+r*1.3+this.random()*4,r])
    }
    this.mushrooms(caps)
    // The high shelf, reached from the first bouncy cap.
    const [bx,bz]=bouncy[0]
    const shelf=this.heightAt(bx,bz)+2*.34+1.1+3.2
    this.ledge(-17.6,shelf,-42,4,4)
    this.spot('collectible','3b-high',v(-17.8,shelf+.35,-44))
    this.spot('collectible','3b-stairs',v(STAIRS[2][0],STAIRS[2][2]+.4,STAIRS[2][1]))
    this.spot('collectible','3b-roots',v(-21,this.heightAt(-21,-62)+.35,-62))
    this.spot('collectible','3b-grazer',v(17,this.heightAt(17,-58)+.35,-58))
    this.glowPlants()
    this.monuments()
    this.makeMoths()
    for(const [x,z,calm] of [[16,-56,true],[-10,-36,false],[-15,-60,false],[10,-78,false]] as [number,number,boolean][]) this.grazer(x,z,calm)
    this.spot('examine','3b-watch',v(16,this.heightAt(16,-56)+1,-56),{label:'Watch the creature',radius:3,script:async c=>{
      await c.bubble(2,'It\'s eating the glowing moss.')
      await c.bubble(3,'Can we keep it?')
      await c.bubble(1,'Where would it even sleep, Kai.')
    }})
    for(const [x,z,s] of [[-24,-30,2.2],[22,-40,1.8],[-25,-80,2.4],[24,-84,2]]) this.stone(x,this.heightAt(x,z)+s*.3,z,s)
    this.volume('3b-enter',v(0,-11,-36),v(30,3,1.5),async c=>{
      await c.checkpoint(v(3,this.heightAt(3,-36)+.7,-36))
      await c.setObjective('Explore the forest')
      await c.bubble(0,'Everyone okay? Nobody fell?')
      await c.bubble(1,'Kai bounced. Twice.')
    })
    this.volume('3b-glow',v(0,-11,-48),v(30,3,1.2),async c=>{
      await c.bubble(3,'Everything here glows. Even the GRASS.')
      await c.bubble(2,'Bioluminescence. No sun, so they make their own light.')
    })
  }
  /** Glowing grass and flowers, in clusters around the giants and along the way. */
  private glowPlants() {
    const grass:T.Matrix4[]=[],flowers:T.Matrix4[]=[]
    for(let i=0;i<34;i++) {
      const cx=(this.random()-.5)*48,cz=-30-this.random()*54
      for(let k=0;k<5;k++) {
        const x=cx+(this.random()-.5)*4,z=cz+(this.random()-.5)*4
        const s=.6+this.random()*.7
        grass.push(new T.Matrix4().makeScale(s,s,s).setPosition(x,this.heightAt(x,z)-.05,z))
      }
      if(i%2) {
        const x=cx+(this.random()-.5)*2,z=cz+(this.random()-.5)*2
        const s=.8+this.random()*.6
        flowers.push(new T.Matrix4().makeScale(s,s,s).setPosition(x,this.heightAt(x,z)-.05,z))
      }
      if(i%6===0) this.glow(cx,this.heightAt(cx,cz)+.8,cz,0x7dffc0,3,7)
    }
    this.plants('glow_grass',grass,'#57e6b5')
    this.plants('glow_flower',flowers,'#9be8ff')
  }
  /** Four carved stones with a lizard glyph: someone walked this way. */
  private monuments() {
    const list:[number,number,number][]=[[-4,-40,.2],[-6,-58,-.3],[4.5,-66,.4],[1.5,-80,-.1]]
    for(const [x,z,yaw] of list) {
      const y=this.heightAt(x,z)
      const stone=this.block(x,y+.7,z,.9,1.6,.5)
      stone.mesh.rotation.y=yaw
      const glyph=this.decal('glyphs',x+Math.sin(yaw)*.28,y+.95,z+Math.cos(yaw)*.28,.62,.62,yaw,LIZARD,8,1,0xbfffe8)
      glyph.renderOrder=1
    }
    const [x,z]=list[0]
    this.spot('examine','3b-monument',v(x,this.heightAt(x,z)+1,z+.8),{label:'Look at the carving',script:async c=>{
      await c.emote(0,'point')
      await c.bubble(0,'Someone carved this. A lizard… standing like a person.')
      await c.bubble(3,'Wearing a hat?')
      await c.bubble(2,'That is a crown, Kai.')
      await c.setObjective('Keep exploring')
    }})
  }
  private makeMoths() {
    const centers:T.Vector3[]=[],phase:number[]=[]
    for(let i=0;i<7;i++) {
      const x=(this.random()-.5)*40,z=-28-this.random()*56
      centers.push(v(x,this.heightAt(x,z)+2.2+this.random()*2,z))
    }
    const count=42
    const positions=new Float32Array(count*3)
    for(let i=0;i<count;i++) phase.push(this.random()*100)
    const geo=new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(positions,3))
    const points=new T.Points(geo,new T.PointsMaterial({map:this.art.glow,color:0xc8ffe6,size:.42,transparent:true,
      depthWrite:false,blending:T.AdditiveBlending}))
    points.frustumCulled=false
    this.root.add(points)
    this.moths={points,centers,phase}
  }
  /** A gentle grazing animal (a camera-facing sprite): wanders near home, shies away from friends. */
  private grazer(x:number,z:number,calm:boolean) {
    const map=texture('grazer',()=>{},576,144)
    map.repeat.set(1/3,1)
    const sprite=new T.Sprite(new T.SpriteMaterial({map,alphaTest:.4}))
    sprite.scale.set(2.2,1.65,1)
    const home=v(x,this.heightAt(x,z),z)
    sprite.position.copy(home)
    this.root.add(sprite)
    this.grazers.push({sprite,map,home,p:home.clone(),to:home.clone(),calm,pause:1+this.random()*3,walking:false})
  }
  /** A few hundred faint lights on the cavern ceiling. */
  private stars() {
    const count=520
    const positions=new Float32Array(count*3),colors=new Float32Array(count*3)
    const shape=(z:number)=>{
      for(let i=4;i<PASSAGE.length-1;i++) {
        const a=PASSAGE[i],b=PASSAGE[i+1]
        if(z<=a[1] && z>=b[1]) {const f=(a[1]-z)/(a[1]-b[1]);return [a[3]+(b[3]-a[3])*f,a[4]+(b[4]-a[4])*f]}
      }
      return [30,30]
    }
    for(let i=0;i<count;i++) {
      const z=-20-this.random()*112
      const [w,h]=shape(z)
      const theta=Math.PI*(.18+this.random()*.64)
      positions.set([Math.cos(theta)*w*.84,-12+Math.sin(theta)*h*.84,z],i*3)
      const cyan=this.random()<.4
      const b=.55+this.random()*.45
      colors.set(cyan?[.55*b,b,b]:[b,b,.95*b],i*3)
    }
    const geo=new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(positions,3))
      .setAttribute('color',new T.BufferAttribute(colors,3))
    const points=new T.Points(geo,new T.PointsMaterial({map:this.art.glow,size:5,sizeAttenuation:false,vertexColors:true,
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:false}))
    this.scene.add(points)
  }

  // ---- 3c: the lake ---------------------------------------------------------------------------
  private lakeZone() {
    this.pool(0,-110,56,40,LEVEL,undefined,0x3fa6c8)
    this.deterrent('lake-deep',v(0,LEVEL,-112.5),v(34,3,14.5),v(0,0,3),[1,'Too far to swim. We need a boat.'])
    this.makeRaft()
    this.effect('raft-go',()=>{
      this.deactivate('lake-deep')
      this.riding=true
    })
    // An islet in the middle, and mushrooms along the shores.
    this.crag(6,LEVEL-1,-112,4,3.2,3.4,{rough:.4})
    this.spot('collectible','3c-islet',v(6,LEVEL+1.05,-112))
    this.mushrooms([[-18,-87,-5,3.4],[19,-89,-6.5,2.8],[-22,-133,-4,3.6],[20,-136,-5,3],[-9,-140,-6.5,2.2,true]])
    this.glow(-9,-7,-140,0x52ffca,4,9)
    this.spot('collectible','3c-shore',v(-14,this.heightAt(-14,-90)+.35,-90))
    this.spot('collectible','3c-cove',v(17,this.heightAt(17,-131.5)+.35,-131.5))
    this.makeSmoke(0,-149)
    this.glow(0,-9.6,-148.5,0xff9a4a,6,12)
    this.volume('3c-enter',v(0,-11,-87.5),v(30,3,1.2),async c=>{
      await c.checkpoint(v(0,this.heightAt(0,-86)+.7,-86))
      await c.setObjective('Cross the lake')
      await c.bubble(2,'A lake. A whole underground LAKE.')
      await c.bubble(0,'And someone left a raft.')
      await c.hint('Step onto the raft',4000)
    })
    this.volume('3c-board',v(0,LEVEL+.6,RAFT.z0),v(1.4,.7,1.4),async c=>{
      await c.lock(true)
      await c.setObjective('All aboard!')
      await c.gather(v(0,LEVEL,RAFT.z0))
      await c.remove('raft-go')
      await c.bubble(0,'Paddle, everyone!')
      await c.bubble(3,'With WHAT? Our hands?')
      await c.bubble(1,'Yes, Kai. With our hands.')
      await c.wait(2500)
      await c.bubble(3,'This is the best day of my life and also the worst.')
      await c.wait(3000)
      await c.bubble(2,'Look, over there. Is that… smoke?')
      await c.waitFor('landed',26000)
      await c.lock(false)
      await c.checkpoint(v(0,this.heightAt(0,-131)+.7,-131))
      await c.setObjective('Head for the smoke')
    })
    this.volume('3c-end',v(0,-10,-138),v(8,3,1),async c=>{
      await c.lock(true)
      await c.shot(v(3,-7.5,-133),v(0,-5,-152),2000)
      await c.bubble(2,'Smoke! That means fire. That means PEOPLE.')
      await c.bubble(0,'We\'re saved!')
      await c.caption('They were wrong.',3200)
      await c.lock(false)
      await c.gotoArea()
    })
  }
  /** A log raft on the lake: a kinematic body that `update` glides across when boarded. */
  private makeRaft() {
    const {half,z0}=RAFT
    const motion=this.physics.create(R.RigidBodyDesc.kinematicVelocityBased().setTranslation(0,LEVEL-.12,z0),
      R.ColliderDesc.cuboid(half,.12,half),scenery)
    const mesh=new T.Group()
    for(let i=0;i<6;i++) {
      const log=new T.Mesh(new T.CylinderGeometry(.3,.3,half*2+.2,9).rotateZ(Math.PI/2),this.wood)
      log.position.set(0,-.12,-half+.3+i*.6)
      mesh.add(log)
    }
    for(const x of [-1.1,1.1]) {
      const bar=new T.Mesh(new T.BoxGeometry(.18,.12,half*2),this.wood)
      bar.position.set(x,.2,0)
      mesh.add(bar)
    }
    const rope=new T.Mesh(new T.TorusGeometry(.35,.05,5,12).rotateX(Math.PI/2),this.art.toon(0xd9c08a))
    rope.position.set(1.3,.25,1.2)
    mesh.add(rope)
    this.root.add(mesh)
    motion.interpolate(mesh,1)
    this.raft={body:motion.body,mesh,motion}
  }
  /** Grey smoke rising out of the far tunnel and creeping along the ceiling. */
  private makeSmoke(x:number,z:number) {
    const map=texture('smoke',(c,w,h)=>{
      const g=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2)
      g.addColorStop(0,'#cfcac4cc')
      g.addColorStop(1,'#cfcac400')
      c.fillStyle=g
      c.fillRect(0,0,w,h)
    },256,230)
    for(let i=0;i<9;i++) {
      const puff=new T.Sprite(new T.SpriteMaterial({map,color:0xb9b3ad,transparent:true,depthWrite:false,opacity:0}))
      puff.position.set(x,-10,z)
      this.root.add(puff)
      this.smoke.push(puff)
    }
  }

  /** Start at a stage: later stages skip the chatter already behind them. */
  private begin(stage:Stage) {
    const n=this.stages.indexOf(stage)
    this.spawn=starts[stage].map(([x,z])=>v(x,this.heightAt(x,z)+.64,z))
    this.checkpoint.copy(this.spawn[0])
    if(n>=1) this.deactivate('3a-reveal')
    if(n>=2) for(const id of ['3b-enter','3b-glow']) this.deactivate(id)
    if(n===1) this.enter=async c=>{await c.setObjective('Explore the forest')}
    if(n===2) this.enter=async c=>{await c.setObjective('Cross the lake')}
    if(n===0) this.enter=async c=>{
      await c.setObjective('Squeeze through')
      await c.hint('Crouch (C, or the crouch button) to crawl.',5000)
      await c.bubble(0,'I can\'t feel my elbows.')
      await c.bubble(1,'I can feel Kai\'s boots.')
      await c.bubble(3,'You\'re welcome.')
    }
  }
  update(_time:number) {
    const raft=this.raft
    if(!raft) return
    if(this.riding && !this.ridden) {
      const z=raft.body.translation().z
      if(z<=RAFT.z1) {
        this.ridden=true
        raft.body.setLinvel({x:0,y:0,z:0},true)
        this.signals.add('landed')
      } else {
        // Ease in over two seconds, ease out over the last three metres.
        this.rideTime+=1/60
        const speed=RAFT.speed*S(this.rideTime,0,2)*(.25+.75*S(z-RAFT.z1,0,3))
        raft.body.setLinvel({x:0,y:0,z:-speed},true)
      }
    }
  }
  private rideTime=0
  draw(alpha:number,t:number,eye:T.Vector3,player:T.Vector3) {
    super.draw(alpha,t,eye,player)
    const a=S(-player.z,10,16),b=S(-player.z,84,94)
    const [s,f,l]=moods
    this.fog.color.copy(s.fog).lerp(f.fog,a).lerp(l.fog,b)
    this.fog.density=s.density+(f.density-s.density)*a+(l.density-f.density)*b
    ;(this.scene.background as T.Color).copy(this.fog.color)
    this.fill.intensity=s.fill+(f.fill-s.fill)*a+(l.fill-f.fill)*b
    if(this.raft) this.raft.motion.interpolate(this.raft.mesh,alpha)
    this.animateMoths(t)
    this.animateGrazers(t,eye,player)
    this.animateSmoke(t)
  }
  private animateMoths(t:number) {
    const m=this.moths
    if(!m) return
    const p=m.points.geometry.attributes.position as T.BufferAttribute
    for(let i=0;i<p.count;i++) {
      const c=m.centers[i%m.centers.length],k=m.phase[i]
      const r=1.2+Math.sin(k)*.8
      p.setXYZ(i,c.x+Math.sin(t*.6+k)*r+Math.sin(t*1.7+k*3)*.3,c.y+Math.sin(t*.9+k*2)*.7,c.z+Math.cos(t*.5+k)*r)
    }
    p.needsUpdate=true
  }
  private grazeTime=0
  private animateGrazers(t:number,eye:T.Vector3,player:T.Vector3) {
    const dt=Math.min(.1,Math.max(0,t-this.grazeTime))
    this.grazeTime=t
    const right=new T.Vector3().subVectors(player,eye).setY(0).normalize()
    right.set(-right.z,0,right.x)
    const step=new T.Vector3()
    for(const g of this.grazers) {
      const away=g.p.distanceTo(player)
      if(!g.calm && away<3.2) {
        // Shy: trot away from the friend.
        g.to.copy(g.p).addScaledVector(step.subVectors(g.p,player).setY(0).normalize(),3)
        g.pause=0
      } else if(g.pause>0) {
        g.pause-=dt
        if(g.pause<=0 && !g.calm) g.to.set(g.home.x+(Math.random()-.5)*10,0,g.home.z+(Math.random()-.5)*10)
      }
      step.subVectors(g.to,g.p).setY(0)
      const distance=step.length()
      g.walking=distance>.2 && g.pause<=0
      if(g.walking) {
        const speed=away<3.2&&!g.calm?2.6:.9
        step.multiplyScalar(Math.min(1,speed*dt/distance))
        g.p.add(step)
        g.map.repeat.x=(step.dot(right)<0?-1:1)/3
      } else if(g.pause<=0) g.pause=2+Math.random()*4
      g.p.y=this.heightAt(g.p.x,g.p.z)
      g.sprite.position.set(g.p.x,g.p.y+.8+(g.walking?Math.abs(Math.sin(t*7))*.05:0),g.p.z)
      const frame=g.walking?1+Math.floor(t*5)%2:0
      g.map.offset.x=(frame+(g.map.repeat.x<0?1:0))/3
      // The calm one dips its head to graze now and then.
      if(g.calm) g.sprite.position.y-=Math.max(0,Math.sin(t*.8))*.06
    }
  }
  private animateSmoke(t:number) {
    this.smoke.forEach((puff,i)=>{
      const f=(t*.07+i/this.smoke.length)%1
      puff.position.set(Math.sin(i*2.3+t*.2)*.8*f,-10+f*9,-149+f*f*10)
      puff.scale.setScalar(1.2+f*4.5)
      ;(puff.material as T.SpriteMaterial).opacity=.55*S(f,0,.15)*(1-S(f,.7,1))
    })
  }
}
