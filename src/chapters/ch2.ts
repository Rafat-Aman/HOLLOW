import * as T from 'three'
import { Kit, type PathPoint } from '../world/Kit'
import { texture } from '../render/Art'
import { fbm, noise2, terrace } from '../world/noise'

// Chapter 2 · The descent. Tension 5–6: quiet traversal after the collapse, hazards, and more
// and more signs that someone lives down here. One continuous world, walked toward −z:
//   broken ledges (z > −46) → waterfall cavern (−46 … −91) → crystal galleries (z < −91).

const S=T.MathUtils.smoothstep
const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)

function ledges(x:number,z:number) {
  // Six 2.4 m terraces from 12 m down to 0, with ragged edges.
  const h=12+(z+5+1.5*noise2(x*.15,z*.05))*.3
  const steps=terrace(Math.max(h,0),2.4,.8)
  const sides=S(Math.abs(x),6,10)*3*(1-S(-z,40,45))
  const pool=-2.2*(1-S(Math.hypot(x-3,z+41.5),2.2,3.3))
  return steps+sides+pool
}
function falls(x:number,z:number) {
  // A river across the cavern: a steep near bank, a gentle far bank to climb out on.
  const d=z+62
  const bank=d>0?-3.2*(1-S(d,3.2,4.4)):-3.2*(1-S(-d,3.6,8))
  const bumps=.15*fbm(x*.25,z*.25,2)*S(Math.abs(d),5,7)*S(-z,47,50)*(1-S(-z,86,90))
  return bank+bumps
}
function gallery(x:number,z:number) {
  return -3*S(-z,92,135)+.15*fbm(x*.3,z*.3,3)*S(-z,93,96)
}
/** Ground height anywhere in Chapter 2 (world coordinates). */
export function chapter2Height(x:number,z:number) {
  if(z>-46) return ledges(x,z)
  if(z>-91) return falls(x,z)
  return gallery(x,z)
}
const PASSAGE:PathPoint[]=[
  [0,3,12,5,7],[0,-2,12,8,10],[1,-12,9.6,10,14],[-1,-24,6,10,16],[0,-34,2.5,10,16],[0,-40,0,8,12],
  [0,-46,0,9,10],[0,-50,0,16,14],[0,-62,0,17,15],[0,-78,0,16,13],[0,-88,0,8,8],
  [0,-93,-.3,4.5,6],[2,-100,-.8,5,7],[-2,-110,-1.5,6,8],[1,-120,-2.2,5,7],[0,-130,-2.8,6,8],[0,-137,-3,3,4],[0,-141,-3,1.6,2],
]
export type Stage='2a'|'2b'|'2c'
const starts:Record<Stage,number[][]>={
  '2a':[[0,-1],[-1.2,0],[1.2,0],[0,1]],
  '2b':[[0,-48],[-1,-47],[1,-47],[0,-46.6]],
  '2c':[[0,-93],[-.8,-92],[.8,-92],[0,-91.6]],
}
const moods=[
  {fog:new T.Color(0x0b1a22),density:.034,fill:1.7},
  {fog:new T.Color(0x18323d),density:.03,fill:2},
  {fog:new T.Color(0x0a1d22),density:.04,fill:1.6},
]

/** Chapter 2, started at a stage: '2a' the ledges, '2b' the waterfall, '2c' the galleries. */
export class Chapter2 extends Kit {
  private fog=new T.FogExp2(0x0b1a22,.034)
  private fill=new T.HemisphereLight(0xd3dcdc,0x3d362e,1.7)
  private stream?:T.Texture
  constructor(stage:Stage) {
    super()
    this.id=stage
    this.chapter=2
    this.title='The descent'
    this.music='descent'
    this.ambient='cave'
    this.killY=-20
    this.stages=['2a','2b','2c']
    this.zones=[
      {id:'ledges',near:['falls'],music:'descent',ambient:'cave'},
      {id:'falls',near:['ledges','gallery'],music:'wonder',ambient:'water',stage:'2b'},
      {id:'gallery',near:['falls'],music:'',ambient:'cave',stage:'2c'},
    ]
    this.scene.fog=this.fog
    this.scene.background=new T.Color(0x0b1a22)
    this.scene.add(this.fill)
    const rock={base:'rock_cave',blend:'sand_wet'}
    this.zone('ledges')
    this.terrain(chapter2Height,{...rock,x:0,z:-21.5,width:24,depth:49,cols:48,rows:98,
      paint:(_x,_z,y,c)=>{c.setRGB(.88,.9,.94);return .45+.55*S(y,1,4)}})
    this.ledgesZone()
    this.zone('falls')
    this.terrain(chapter2Height,{...rock,x:0,z:-68.5,width:36,depth:45,cols:72,rows:90,
      paint:(_x,_z,y,c)=>{c.setRGB(.9,.94,1);return S(y,-1.5,.3)}})
    this.fallsZone()
    this.zone('gallery')
    this.terrain(chapter2Height,{base:'rock_crystal',blend:'sand_wet',x:0,z:-116,width:24,depth:50,cols:48,rows:100,
      paint:(x,z,_y,c)=>{c.setRGB(.86,.95,1);return .6+.4*noise2(x*.3,z*.3)}})
    this.galleryZone()
    this.tube(PASSAGE,{cap:true,rough:.12,strata:.06,drips:.5})
    this.begin(stage)
    this.finish()
  }
  zoneAt(p:T.Vector3) {return p.z>-46?'ledges':p.z>-91?'falls':'gallery'}

  // ---- 2a: broken ledges going down -------------------------------------------------------
  private ledgesZone() {
    // Lumps and fallen blocks break up the terraces.
    this.crag(-7.5,12.5,-3,4,5,5,{rough:.5})
    this.crag(7,7,-18,4,6,6,{rough:.5})
    this.crag(-7,3,-31,4,5,5,{rough:.5})
    for(const [x,z,s] of [[4.5,-9,1],[-3,-20,1.3],[5,-27,.9],[-4.5,-36,1.2]]) this.stone(x,this.heightAt(x,z)+s*.3,z,s)
    this.pillar(6.5,-34,1,13)
    // A shelf only a friend's throw reaches.
    this.ledge(-7,12.8,-10.5,4,3)
    this.boost(-7,-8.2)
    this.spot('collectible','2a-shelf',v(-7,13.2,-12))
    this.spot('collectible','2a-pool',v(3,this.heightAt(3,-41.5)+.4,-41.5))
    this.spot('collectible','2a-crack',v(-8.6,this.heightAt(-8.6,-31)+.35,-28.2))
    this.pool(3,-41.5,6.6,6.6,-.45,undefined,0x47c8d8)
    this.glow(-3,this.heightAt(-3,-22)+1.2,-22,0x66ffdc,4,9)
    this.glow(4,this.heightAt(4,-38)+1,-38,0x58f2df,5,10)
    this.floorDecal('footprints',-.6,-40.5,1.6,2.4,.2)
    this.floorDecal('footprints',-1.2,-43.8,1.6,2.4,.1)
    this.spot('examine','2a-tracks',v(-.8,this.heightAt(-.8,-41.5)+.6,-41.5),{label:'Strange tracks',radius:2.6,script:async c=>{
      await c.emote(2,'point')
      await c.bubble(2,'Those are not animal tracks.')
      await c.bubble(3,'Bare feet? Down here?')
      await c.bubble(1,'Big bare feet.')
      await c.setObjective('Follow the tracks')
    }})
    this.volume('2a-signal',v(0,10,-9),v(8,3,2),async c=>{
      await c.bubble(1,'No signal. Obviously.')
      await c.bubble(0,'We go down until we find another way up. Together.')
    })
    this.volume('2a-compass',v(0,6,-24),v(8,3,2),async c=>{
      await c.bubble(2,'My compass is spinning. That is… not a thing compasses do.')
    })
  }

  // ---- 2b: the waterfall cavern ------------------------------------------------------------
  private fallsZone() {
    this.pool(0,-62,34,8,-.4,v(2.2,0,0),0x3fb8d0)
    // Downstream the river dives under the rock: guide swimmers to the far bank instead.
    this.deterrent('east-current',v(13,-1,-62),v(3,2,4),v(0,0,-2.6),[3,'Swim for the bank!'])
    this.cascade(-15,-62)
    // A rope bridge someone built. It will not hold four friends.
    const joints=this.bridge(0,-57.4,-69.4,.08)
    this.effect('bridge-snap',()=>this.snap(joints,8,13))
    this.volume('2b-bridge',v(0,1,-62.5),v(1.4,2,1),async c=>{
      await c.remove('bridge-snap')
      await c.sfx('crumble')
      await c.shake(700,.25)
      await c.bubble(1,'Who builds a bridge out of STRING?!',2200)
      await c.wait(2500)
      await c.bubble(3,'I said I\'d get the wet socks. I didn\'t mean ALL of me.')
      await c.hint('Swim to the far bank (the current helps)',4000)
    })
    this.volume('2b-bridge-seen',v(0,1,-55),v(6,3,1.5),async c=>{
      await c.bubble(2,'A bridge. Somebody BUILT this.')
      await c.bubble(0,'One at a time…?')
    })
    this.spot('photo','2b-photo',v(-8,this.heightAt(-8,-53.5)+.05,-53.5),{label:'The waterfall',script:async c=>{
      await c.bubble(3,'Okay. That is actually beautiful.')
    }})
    for(const [x,z,lean] of [[-5,-74,.15],[5,-75,-.2],[-1,-84,.1]]) this.torch(x,z,lean)
    this.spot('examine','2b-torch-look',v(-5,this.heightAt(-5,-74)+.9,-74),{label:'Look at the torch',script:async c=>{
      await c.bubble(0,'These torches are still warm.')
      await c.bubble(1,'Warm like "a while ago", or warm like "just now"?')
      await c.setObjective('Follow the torches')
    }})
    this.floorDecal('footprints',1,-72.5,1.6,2.4,0)
    this.floorDecal('footprints',-.5,-80,1.6,2.4,-.15)
    this.spot('collectible','2b-spray',v(-12.5,this.heightAt(-12.5,-56.5)+.35,-56.5))
    this.spot('collectible','2b-shallows',v(11,this.heightAt(11,-69.8)+.35,-69.8))
    this.spot('collectible','2b-torch',v(6.5,this.heightAt(6.5,-79)+.35,-79))
    this.pillar(-12,-80,1.2,12)
    this.pillar(12.5,-52,1,13)
    for(const [x,z,s] of [[9,-50,1.4],[-11,-72,1.6],[10,-84,1.2]]) this.stone(x,this.heightAt(x,z)+s*.3,z,s)
    this.glow(-13,1.5,-60,0xbff6ff,6,14)
    this.volume('2b-enter',v(0,1,-49),v(9,3,1.5),async c=>{
      await c.checkpoint(v(0,this.heightAt(0,-50)+.7,-50))
      await c.setObjective('Cross the river')
      await c.bubble(2,'Is that… a waterfall? Underground?')
    })
  }
  /** A tall sheet of falling water with foam and mist. */
  private cascade(x:number,z:number) {
    const streaks=this.stream=texture('',(c,w,h)=>{
      c.fillStyle='#9fdff0'
      c.fillRect(0,0,w,h)
      for(let i=0;i<90;i++) {
        c.fillStyle=i%3?'rgba(255,255,255,.55)':'rgba(40,120,150,.35)'
        c.fillRect(Math.random()*w,Math.random()*h,2+Math.random()*4,20+Math.random()*70)
      }
    },128,256)
    streaks.wrapS=streaks.wrapT=T.RepeatWrapping
    streaks.repeat.set(2,3)
    const sheet=new T.Mesh(new T.PlaneGeometry(5,17).rotateY(Math.PI/2),
      new T.MeshBasicMaterial({map:streaks,transparent:true,opacity:.82,depthWrite:false,side:T.DoubleSide}))
    sheet.position.set(x,6.8,z)
    const foam=new T.Mesh(new T.CircleGeometry(3.3,24).rotateX(-Math.PI/2),
      new T.MeshBasicMaterial({color:0xf2fdff,transparent:true,opacity:.55,depthWrite:false}))
    foam.position.set(x+1.4,-.32,z)
    this.root.add(sheet,foam)
    for(let i=0;i<5;i++) {
      const mist=this.art.light(0x6f97a3,1.2+i*.25)
      mist.position.set(x+1+i*.6,.4+i*.5,z+(i%2?1.5:-1.5))
      this.root.add(mist)
    }
  }
  /** An extinguished torch stuck in the ground, its tip still glowing a little. */
  private torch(x:number,z:number,lean:number) {
    const torch=new T.Group()
    const stick=new T.Mesh(new T.CylinderGeometry(.035,.045,1.15,6).translate(0,.57,0),this.wood)
    const head=new T.Mesh(new T.CylinderGeometry(.09,.06,.24,7).translate(0,1.2,0),this.art.toon(0x2b2420))
    const ember=this.art.light(0xff7a3a,.3)
    ember.position.y=1.3
    torch.add(stick,head,ember)
    torch.position.copy(this.world(x,this.heightAt(x,z)-.1,z))
    torch.rotation.set(lean,0,lean*.5)
    this.root.add(torch)
  }

  // ---- 2c: crystal galleries -----------------------------------------------------------------
  private galleryZone() {
    const crystal=this.art.toon(0x7ff3ff,'crystal')
    crystal.emissive.set(0x157a80)
    const shards:T.Matrix4[]=[]
    for(const [x,z] of [[-3.5,-97],[4,-104],[-4.5,-113],[4.5,-118],[-4,-126],[4.2,-132]]) {
      const y=this.heightAt(x,z)
      for(let j=0;j<8;j++) {
        const q=new T.Quaternion().setFromEuler(new T.Euler((this.random()-.5)*1.1,this.random()*6,(this.random()-.5)*1.1))
        const s=.5+this.random()*.9
        shards.push(new T.Matrix4().compose(v(x+(this.random()-.5)*1.6,y+.1,z+(this.random()-.5)*1.6),q,v(s,s*(1.6+this.random()*1.6),s)))
      }
      this.glow(x,y+1.4,z,0x58f2df,7,11)
    }
    this.instances(new T.OctahedronGeometry(.32,0).translate(0,.5,0),crystal,shards)
    // Somebody's work place: tools and a crystal cut clean in half.
    const at=v(-2.6,this.heightAt(-2.6,-107),-107)
    const cut=this.block(at.x-.9,at.y+.45,at.z-.6,1,.9,.9,crystal)
    cut.mesh.rotation.y=.3
    const pick=new T.Group()
    pick.add(new T.Mesh(new T.CylinderGeometry(.035,.04,1,6),this.wood))
    const blade=new T.Mesh(new T.BoxGeometry(.7,.08,.08),this.art.toon(0xc58a4a,'bronze'))
    blade.position.y=.48
    pick.add(blade)
    pick.position.set(at.x+.4,at.y+.45,at.z)
    pick.rotation.set(0,.6,.5)
    const chisel=new T.Mesh(new T.CylinderGeometry(.025,.015,.3,5).rotateZ(Math.PI/2),this.art.toon(0xc58a4a,'bronze'))
    chisel.position.set(at.x-.1,at.y+.05,at.z+.5)
    this.root.add(pick,chisel)
    this.spot('examine','2c-tools-look',v(at.x,at.y+.7,at.z+.2),{label:'Look at the tools',script:async c=>{
      await c.bubble(1,'Someone was cutting crystals here.')
      await c.bubble(2,'The chips are still sharp. This was today.')
      await c.bubble(3,'So… where are they?')
    }})
    this.spot('collectible','2c-tools',v(-3.6,this.heightAt(-3.6,-109.5)+.35,-109.5))
    this.spot('collectible','2c-nook',v(4.6,this.heightAt(4.6,-129)+.35,-129))
    this.pillar(3.5,-110,.8,7)
    this.volume('2c-enter',v(0,1,-95),v(5,3,1.5),async c=>{
      await c.checkpoint(v(0,this.heightAt(0,-96)+.7,-96))
      await c.setObjective('Follow the crystals')
      await c.bubble(3,'It\'s like walking inside a chandelier.')
    })
    this.volume('2c-falling',v(0,0,-114),v(5,3,1.2),async c=>{
      await c.sfx('rumble')
      await c.shake(900,.18)
      await c.debris({x:0,y:0,z:-117.5,width:4,height:6,depth:3},true)
      await c.bubble(0,'Run!',900)
      await c.wait(1800)
      await c.bubble(1,'The ceiling is literally falling on us. Great chapter so far.')
    })
    this.volume('2c-voices',v(0,-1,-124),v(5,3,1.2),async c=>{
      await c.clearFlag('shout')
      await c.playMusic('',2)
      await c.sfx('voices')
      await c.bubble(2,'Shh. Do you hear that?',2000)
      await c.sfx('voices')
      await c.bubble(0,'Voices! People!')
      await c.hint('Shout back! (H, or HEY on the emote wheel)',6000)
      await c.waitFor('shout',20000)
      await c.wait(1200)
      await c.sfx('voices')
      await c.wait(1500)
      await c.caption('…',2200)
      await c.bubble(1,'They stopped.')
      await c.bubble(3,'Like they heard us.')
      await c.setFlag('silence')
      await c.setObjective('Keep going. Quietly.')
    })
    this.volume('2c-squeeze',v(0,-2,-137.5),v(2.5,2.5,1),async c=>{
      await c.bubble(0,'It gets really narrow. Crawl.',1600)
      await c.gotoArea()
    },{when:f=>f.has('silence')})
  }

  /** Start at a stage: later stages skip the chatter already behind them. */
  private begin(stage:Stage) {
    const n=this.stages.indexOf(stage)
    this.spawn=starts[stage].map(([x,z])=>v(x,this.heightAt(x,z)+.64,z))
    this.checkpoint.copy(this.spawn[0])
    if(n>=1) for(const id of ['2a-signal','2a-compass']) this.deactivate(id)
    if(n>=2) for(const id of ['2b-enter','2b-bridge','2b-bridge-seen']) this.deactivate(id)
    if(n===0) this.enter=async c=>{
      for(let i=0;i<4;i++) await c.ragdoll(i)
      await c.wait(2600)
      await c.bubble(3,'Ow.')
      await c.bubble(0,'Everyone in one piece?')
      await c.bubble(2,'I landed on Kai.')
      await c.bubble(3,'She landed on me.')
      await c.setObjective('Find a way down')
      await c.hint('Drop down the ledges. Friends can throw you up to the high ones.',4500)
    }
  }
  draw(alpha:number,t:number,eye:T.Vector3,player:T.Vector3) {
    super.draw(alpha,t,eye,player)
    const a=S(-player.z,42,52),b=S(-player.z,86,96)
    const [l,f,g]=moods
    this.fog.color.copy(l.fog).lerp(f.fog,a).lerp(g.fog,b)
    this.fog.density=l.density+(f.density-l.density)*a+(g.density-f.density)*b
    ;(this.scene.background as T.Color).copy(this.fog.color)
    this.fill.intensity=l.fill+(f.fill-l.fill)*a+(g.fill-f.fill)*b
    if(this.stream) this.stream.offset.y=t*1.6
  }
}
