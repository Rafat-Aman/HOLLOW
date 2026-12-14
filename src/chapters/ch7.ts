// Chapter 7 · The final ascent. Tension 10 → 1: an old mine chimney whose stairs collapse under
// the friends, a river followed upstream past a waterfall, geothermal chambers where steam throws
// them upward, dying lamps, then the first breeze, a narrowing passage of roots and birdsong, and
// a crack in a mountainside above an enormous forest at sunrise.
//   the chimney (z > −28.6, floor 0 → 32) → the river (−28.6 … −100, 32 → 38)
//   → the vents (−100 … −146, 38 → 50) → the passage (−146 … −190, 50 → 56) → outside (56).
import R from '@dimforge/rapier3d-compat'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Character } from '../characters/Character'
import { STEP } from '../config'
import type { ScriptContext } from '../game/systems/Script'
import { texture } from '../render/Art'
import type { Actor } from '../world/Guard'
import { Kit, type Crumble, type PathPoint } from '../world/Kit'

const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)
const {smoothstep:S,lerp}=T.MathUtils
const PI=Math.PI
export type Stage='7a'|'7b'|'7c'|'7d'

/** Water levels and the floors the climbs connect. */
export const RIVER=31.4, BASIN=37.4, TOP=32, RIM=38, EXIT=50, LEDGE=56
const CANOPY=0x18262b
/** The chimney stairway: nine flights of `RISE` between landings on the west and east walls. */
const RISE=TOP/9, LANES=[-17.4,-24.6]

export function chapter7Height(x:number,z:number) {
  if(z>=-28.6) return 0
  if(z>=-88) {
    // The river runs along x 1 … 9.4; a pebble beach on the west bank at z −41 … −50.
    const along=S(-z,40,40.8)*(1-S(-z,87.4,88))
    const beach=S(-z,41,42.5)*(1-S(-z,48,50))
    const west=lerp(S(x,1,1.8),S(x,-4,2.6),beach)
    return TOP-1.8*along*west*(1-S(x,8.6,9.4))
  }
  if(z>=-146) {
    // The calm upper basin above the waterfall, with a gentle beach on its west side.
    const along=S(-z,88.2,88.6)*(1-S(-z,99.4,99.8))
    return RIM-1.2*along*S(x,-4.5,-.4)*(1-S(x,9.2,10))
  }
  if(z>=-190) return EXIT+(LEDGE-EXIT)*S(-z,146,180)
  // Outside: a grassy ledge that falls away past z −210.
  const rolls=.25*Math.sin(x*.45)*Math.cos(z*.38)*S(-z,194,198)
  return LEDGE+rolls-40*S(-z,210.5,224)
}

/** Fog colour, density and fill light of each part, in order of the climb. */
const moods=[
  {fog:0x0f1114,density:.034,fill:1.35,sky:0xffe2c4},
  {fog:0x0e1a1e,density:.03,fill:1.5,sky:0xbfe6ff},
  {fog:0x2a140a,density:.025,fill:1.6,sky:0xffc597},
  {fog:0x0d0c0b,density:.045,fill:.8,sky:0xd9d2c8},
  {fog:0x4a3424,density:.03,fill:1.2,sky:0xffd9b0},
  {fog:0xf3c9a0,density:.006,fill:.7,sky:0xfff0dc},
].map(m=>({...m,fog:new T.Color(m.fog),sky:new T.Color(m.sky)}))
const starts:Record<Stage,[number,number,number,number]>={
  '7a':[0,0,2,PI],'7b':[0,TOP,-37,PI],'7c':[-4,RIM,-105,PI],'7d':[8.4,EXIT,-151,PI],
}
type Collapse='waiting'|'running'|'done'

export class Chapter7 extends Kit {
  private fog=new T.FogExp2(0x0c0e12,.05)
  private fill=new T.HemisphereLight(0xffe2c4,0x3a3430,.9)
  private daylight=new T.HemisphereLight(0xffe7cf,0x6d7a58,0)
  private sun=new T.DirectionalLight(0xffcf9c,0)
  private sky=new T.Group()
  private sunDisc=new T.Group()
  private glowSlit!:T.Mesh
  private stair:Crumble[]=[]
  private collapse:Collapse='waiting'
  private front=0
  private frontDelay=0
  private recovering=false
  private party7:readonly Actor[]=[]
  private below=[0,0,0,0]
  private ventOne!:{phase:(t:number)=>string}
  private ventHinted=false
  private leaves:{visible:boolean}[]=[]
  private dawn=0
  private rising=false
  private mood={fog:new T.Color(),sky:new T.Color()}

  constructor(stage:Stage) {
    super()
    this.id=stage
    this.chapter=7
    this.title='The final ascent'
    this.killY=-20
    this.stages=['7a','7b','7c','7d']
    this.zones=[
      {id:'chimney',near:['river'],music:'',ambient:'cave'},
      {id:'river',near:['chimney','vents'],music:'ascent',ambient:'water',stage:'7b'},
      {id:'vents',near:['river','passage'],music:'ascent',ambient:'cave',stage:'7c'},
      {id:'passage',near:['vents','outside'],music:'',ambient:'wind',stage:'7d'},
      {id:'outside',near:['passage'],ambient:'forest'},
    ]
    const start=this.zones[this.stages.indexOf(stage)]
    this.music=start.music!
    this.ambient=start.ambient!
    this.scene.fog=this.fog
    this.scene.background=this.fog.color
    this.sun.position.set(-20,26,-100)
    this.scene.add(this.fill,this.daylight,this.sun)
    const rock={base:'ascent_rock',blend:'rock_cave'}
    this.zone('chimney')
    this.terrain(chapter7Height,{...rock,z:-11.7,width:16,depth:33.4,cols:32,rows:67})
    this.chimney()
    this.zone('river')
    this.terrain(chapter7Height,{base:'ascent_rock',blend:'sand_wet',x:1.5,z:-58.3,width:35,depth:59,cols:70,rows:118,
      paint:(_x,_z,y)=>S(y,31.2,31.9)})
    this.terrain(chapter7Height,{base:'ascent_rock',blend:'sand_wet',x:.5,z:-94.1,width:33,depth:11.8,cols:66,rows:24,
      paint:(_x,_z,y)=>S(y,37.2,37.9)})
    this.river()
    this.zone('vents')
    this.terrain(chapter7Height,{...rock,x:0,z:-123,width:33,depth:46,cols:33,rows:46})
    this.chambers()
    // One shell from the top of the chimney to the end of the vent chamber.
    this.tube(this.path([
      [0,-28.3,TOP,2.2,3.6],[0,-35,TOP,2.3,3.8],[.5,-40.5,TOP,5,6],[1.5,-45,TOP,15.5,12],[1.5,-58,TOP,16,14],
      [6,-66,TOP,12,14],[9,-76,TOP,8.8,14],[9,-86,TOP,8.8,15],[5,-92,RIM,12.5,10],[4,-97.5,RIM,12,9.5],
      [-4,-101.5,RIM,2.4,3.6],[-4,-104,RIM,3,4.2],[0,-110,RIM,15,20],[0,-128,RIM,15,22],[0,-145.6,RIM,15,22],
    ]),{arc:44,maxRough:1.2,drips:.05})
    this.zone('passage')
    this.terrain(chapter7Height,{...rock,x:2,z:-169.8,width:20,depth:46.4,cols:40,rows:93})
    this.passage()
    this.zone('outside')
    this.terrain(chapter7Height,{base:'forest_floor',blend:'moss',z:-207,width:52,depth:30,cols:52,rows:60,
      paint:(x,z,_y,c)=>{
        c.setRGB(1,.97,.9)
        return S(Math.abs(x)+Math.sin(z*.7)*1.5,3,9)*.6+.4
      }})
    this.outside()
    this.begin(stage)
    this.finish()
  }

  zoneAt(p:T.Vector3) {
    if(p.z>-28.6) return 'chimney'
    if(p.z>-100) return 'river'
    if(p.z>-146) return 'vents'
    return p.z>-190?'passage':'outside'
  }

  /** Passage points with their floor heights from the height function unless given. */
  private path(points:[number,number,number|undefined,number,number][]):PathPoint[] {
    return points.map(([x,z,y,w,h])=>[x,z,y??chapter7Height(x,z),w,h])
  }

  private begin(stage:Stage) {
    const [x,y,z,yaw]=starts[stage]
    const n=this.stages.indexOf(stage)
    const at=(dx:number,dz:number)=>v(x+dx,y+.64,z+dz)
    this.spawn=[at(0,0),at(-1,.8),at(1,.8),at(0,1.5)]
    this.spawnYaw=yaw
    this.checkpoint.copy(this.spawn[0])
    this.lamps=[1,.8,1,1]
    this.flicker=.2
    if(n===0) {
      this.enter=c=>c.setObjective('Keep going up')
      return
    }
    // Later stages: the stairway has already gone and the chatter behind them is over.
    this.collapse='done'
    this.front=99
    for(const p of this.stair) p.remove()
    for(const id of ['7a-intro','7a-stairs','7a-collapse','7a-top']) this.deactivate(id)
    if(n===1) {
      this.enter=c=>c.setObjective('Follow the river upstream')
      return
    }
    for(const id of ['7b-river','7b-cold','7b-climb','7b-rim']) this.deactivate(id)
    this.dim()
    if(n===2) {
      this.enter=c=>c.setObjective('Climb out of the heat')
      return
    }
    for(const id of ['7c-enter','7c-breeze']) this.deactivate(id)
    for(const breeze of this.leaves) breeze.visible=true
    this.lamps=[.45,.45,.45,0]
    this.flicker=.45
    this.enter=c=>c.setObjective('Follow the breeze')
  }
  /** The lamps run down in the heat: Kai's goes out. */
  private dim() {
    this.lamps=[.6,.6,.6,0]
    this.flicker=.15
  }

  // ---- 7a · The chimney and the collapse -----------------------------------------------------
  private chimney() {
    this.tube([[0,5,0,2.3,3.6],[0,-6,0,2.3,3.6],[0,-13.8,0,2.2,3.5]],{rough:.1})
    this.wall(0,1.8,5.4,6,4,.8)
    this.well(0,-21,7.5,-.5,38,{rough:.06,openings:[
      {yaw:0,width:4,bottom:-.5,top:3.5},{yaw:PI,width:4,bottom:31.5,top:35.6},
    ]})
    this.crag(0,41.5,-21,19,6,19)
    const plank=this.art.toon(0xc8935e,'wood')
    for(let k=1;k<=9;k++) {
      const east=k%2===1,z=LANES[east?0:1]
      const x0=east?-3.9:3.9,y0=(k-1)*RISE,y1=k*RISE
      const pitch=Math.atan2(y1-y0,7.8),length=Math.hypot(7.8,y1-y0)/5
      for(let j=0;j<5;j++) {
        const f=(j+.5)/5
        this.stair.push(this.crumble(lerp(x0,-x0,f),lerp(y0,y1,f)-.06/Math.cos(pitch),z,1.6,.12,length-.03,
          {yaw:east?PI/2:-PI/2,pitch,material:plank}))
      }
      if(k===9) continue
      // A stone landing on the wall the flight arrives at.
      const side=east?1:-1,y=k*RISE
      this.wall(side*5.55,y-.35,-21,3.3,.7,10.8)
      this.volume('7a-landing'+k,v(side*5.55,y+.6,-21),v(1.6,.6,5.2),async c=>{
        this.spawnYaw=east?PI:0
        await c.checkpoint(v(side*5.55,y+.64,-21))
      },{once:false,when:()=>this.checkpoint.y<y})
      if(k%2===0 || k===5) this.glow(side*6.9,y+1.5,-21,0xffb45a,5,11)
    }
    // The top: the east landing and a walkway along the north wall to the way out.
    this.wall(5.55,TOP-.35,-21,3.3,.7,10.8)
    this.wall(2.4,TOP-.35,-27.1,9.6,.7,4.6)
    this.glow(0,TOP+1.8,-27,0xffb45a,4,9)
    this.glow(-5,1.6,-18,0xffb45a,3,8)
    this.wall(2.4,11.1,-27.6,1.8,.7,1.4)
    this.spot('collectible','7a-landing',v(2.4,11.85,-27.6))
    this.spot('collectible','7a-niche',v(-5.6,.35,-24.6))
    this.volume('7a-intro',v(0,1,.5),v(2.5,2,.65),async c=>{
      await c.bubble(2,"That's the last of the water.")
      await c.bubble(3,'My legs are noodles now too.')
      await c.bubble(0,'Then we keep going. Up.')
    })
    this.volume('7a-stairs',v(0,1,-14.5),v(3,2,1),async c=>{
      await c.bubble(1,'Who builds stairs in a chimney?')
      await c.bubble(2,'Miners. A long, long time ago.')
      await c.bubble(3,'Are they… safe?')
      await c.bubble(0,'Only one way to find out.')
    })
    this.volume('7a-collapse',v(-5.55,4*RISE+.9,-21),v(1.6,.9,5.2),c=>this.run(c))
    this.volume('7a-top',v(2.4,TOP+.9,-27),v(4.5,.9,2.2),async c=>{
      this.collapse='done'
      this.spawnYaw=PI
      await c.checkpoint(v(1,TOP+.64,-27.6))
      await c.shake(700,.15)
      await c.bubble(1,'There goes the way back.')
      await c.bubble(2,"We weren't going back anyway.")
      await c.playMusic('',2)
      await c.setObjective('Find the water')
      await c.bubble(2,'Listen. Water. Moving water.')
    })
  }
  /** The stairs give way from the bottom up: run! */
  private async run(c:ScriptContext) {
    this.collapse='running'
    this.front=0
    this.frontDelay=0
    await c.lock(true)
    await c.shake(900,.3)
    void c.sfx('collapse')
    await c.shot(v(-4.5,4*RISE+3.4,-16.5),v(2,3,-22),700)
    await c.wait(900)
    await c.bubble(0,'The stairs— RUN!',1300)
    await c.playMusic('chase',.6)
    this.spawnYaw=0
    await c.checkpoint(v(-5.55,4*RISE+.64,-21))
    await c.follow(PI)
    await c.lock(false)
    await c.setObjective('Run!')
  }
  respawned() {
    if(this.collapse!=='running') return
    for(const p of this.stair) if(p.at.y>this.checkpoint.y-.5) p.restore()
    this.front=this.checkpoint.y-6.5
    this.frontDelay=2
    this.alerts.push(c=>c.bubble(1,'Again. Go go go!'))
  }

  // ---- 7b · The river and the waterfall ------------------------------------------------------
  private river() {
    this.pool(5.2,-64,8.4,47.6,RIVER,v(0,0,2.2),0x5fc9d6)
    // The river dives under the rock at the downstream end; the eddy pushes swimmers to the beach.
    this.wall(5.2,30.9,-39.9,9.2,2.6,.8)
    this.deterrent('7b-eddy',v(5.6,30.8,-42.2),v(4,1.6,2),v(-2.8,0,0))
    this.crag(-4,36,-72,10,9,16)
    const stones:[number,number,number,number][]=[
      [2.6,-63.8,32.1,.75],[5.1,-65.2,32.35,.7],[7.4,-64.2,32.2,.7],[8.5,-66.6,32.5,.7],[6.2,-68.6,32.6,.6],
    ]
    for(const [x,z,top,r] of stones) {
      const h=top-29.9
      const geo=new T.CylinderGeometry(r*.94,r*1.15,h,12,2).translate(x,29.9+h/2,z)
      const n=geo.attributes.position.count
      const colors=new Float32Array(n*3)
      for(let i=0;i<n;i++) {
        const k=geo.attributes.position.getY(i)>top-.05?.95:.62
        colors.set([k,k*.97,k*.93],i*3)
      }
      geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
      this.addRock(geo)
      this.physics.fixed(R.ColliderDesc.cylinder(h/2,r*.97).setTranslation(x,29.9+h/2,z))
    }
    this.spot('collectible','7b-stone',v(6.2,32.95,-68.6))
    this.glow(-6,35,-50,0x7fe3ff,6,14)
    this.glow(13,35,-72,0x7fe3ff,6,14)
    this.volume('7b-river',v(.5,TOP+1,-40),v(5,1,1),async c=>{
      this.spawnYaw=PI
      await c.checkpoint(v(0,TOP+.64,-41))
      await c.setObjective('Follow the river upstream')
      await c.bubble(0,'It comes from higher up. We follow it.')
    })
    this.volume('7b-cold',v(5.2,30.8,-64),v(4.2,.9,23.8),c=>c.bubble(3,'COLD! Cold cold cold!'))
    // The waterfall: a 6 m drop from the upper basin, with an alcove behind the sheet.
    this.waterfall(5.5,-87.5,7.2,RIM,RIVER)
    this.wall(-3.5,34.75,-88.2,13,6.5,1)
    this.wall(13.85,34.75,-88.2,7.3,6.5,1)
    this.wall(9.6,37.3,-88.2,1.4,1.4,1)
    this.wall(6.6,35.95,-89.15,7.2,1.3,2.9)
    this.wall(6.6,33.4,-91,7.2,3.8,.8)
    this.wall(2.7,33.4,-89.15,.6,3.8,2.9)
    this.wall(6.6,31.65,-89.1,7.4,.7,2.6)
    this.spot('collectible','7b-falls',v(6,32.4,-89.6))
    this.glow(6.5,33.6,-90,0x9cf0ff,3,5)
    // The climb beside it: a boost up to a ledge, two blocks, then the rim.
    this.boost(13.9,-82.85)
    this.ledge(13.9,35.6,-85.5,3.4,2.2)
    // Two blocks up to the rim, each a small hop (0.8 m): onto A, sideways onto B, then the rim.
    this.wall(13.3,36,-87.2,1.2,.8,1)
    this.wall(14.5,36.4,-87.2,1.2,1.6,1)
    this.volume('7b-climb',v(13,TOP+1.2,-80),v(4,1.2,3),async c=>{
      this.spawnYaw=PI
      await c.checkpoint(v(13.9,TOP+.64,-81))
      await c.bubble(1,"Of course it's a waterfall. Of course we're climbing it.")
    })
    // The calm basin above, crossed on a fallen log.
    this.pool(4,-94,12.4,11.6,BASIN,undefined,0x4fbfcc)
    const log=new T.Mesh(new T.CylinderGeometry(.45,.5,16.4,10).rotateZ(PI/2),this.art.toon(0x8a6446,'bark_root'))
    log.position.set(3.1,37.8,-95)
    this.add(log)
    this.physics.fixed(R.ColliderDesc.cuboid(8.2,.2,.42).setTranslation(3.1,38.05,-95))
    this.volume('7b-rim',v(13.5,RIM+.8,-91),v(3,.8,2.5),async c=>{
      this.spawnYaw=PI
      await c.checkpoint(v(13.5,RIM+.64,-91.5))
      await c.bubble(2,'We can at least refill the bottles.')
      await c.bubble(3,'Best water I ever had. Tastes like rocks.')
    })
  }

  // ---- 7c · The geothermal chambers ----------------------------------------------------------
  private chambers() {
    // Tiers: the floor (38) → tier 1 (42, the north half) → tier 2 (46, the west block) → a
    // shelf along the north wall past three side vents → the vent platform → the exit (50).
    this.wall(0,39.9,-136.1,31,4.2,20.2)
    this.wall(-10,44,-138.6,10,4,15.2)
    this.wall(-.5,44,-145.4,9,4,1.6)
    this.wall(6.5,44,-142.2,9,4,4.8)
    this.wall(8.5,46,-147.3,7,8,5.4)
    this.wall(-5.5,49,-148.2,21,26,4)
    this.wall(14,49,-148.2,4,26,4)
    this.wall(8.5,58,-148.2,7,8,4)
    this.crag(10,40.2,-117.2,2.4,4.4,2.4,{flatTop:true})
    this.ventOne=this.vent('7c-v1',-2,-124.6,{y:RIM})
    this.vent('7c-v2',-9,-129.6,{y:42,phase:1.9})
    this.vent('7c-v3',8.5,-143.2,{y:46,phase:3.2})
    this.vent('7c-v4',10,-114.6,{y:RIM,phase:2.4,period:5})
    // The shelf vents puff in a wave rolling east (half a second apart), then rest for two
    // seconds: follow right behind the wave, or wait in the gaps between them.
    for(const [i,x] of [-3,0,3].entries()) {
      this.vent('7c-side'+i,x,-146.2,{y:46,dir:{x:0,z:1},period:4,blast:1,warn:.6,phase:-i*.5})
    }
    this.spot('collectible','7c-vent',v(10,42.75,-117.2))
    this.spot('collectible','7c-path',v(-1.5,46.4,-145.5))
    // Glowing cracks in the floor; two of them are too hot to stand on.
    const cracks:T.Matrix4[]=[]
    const crack=(x:number,z:number,length:number,yaw:number)=>cracks.push(new T.Matrix4()
      .makeRotationY(yaw).scale(v(.16,.05,length)).setPosition(x,RIM+.02,z))
    for(let i=0;i<26;i++) {
      const x=(this.random()-.5)*26,z=-106-this.random()*19
      crack(x,z,1.2+this.random()*2.4,this.random()*PI)
    }
    for(const [x,z] of [[9,-109],[-8,-119]]) {
      for(let j=0;j<5;j++) crack(x+(this.random()-.5)*2.4,z+(this.random()-.5)*2,1.6+this.random()*1.6,j*.7)
      const pool=new T.Mesh(new T.CircleGeometry(1.7,20).rotateX(-PI/2),
        new T.MeshBasicMaterial({color:0xff5a1a,transparent:true,opacity:.35,depthWrite:false}))
      pool.position.set(x,RIM+.03,z)
      this.add(pool)
      this.glow(x,RIM+.8,z,0xff6a22,7,9)
    }
    this.instances(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial({color:0xff7b2e}),cracks)
    this.deterrent('7c-hot1',v(9,RIM+.8,-109),v(1.6,1,1.4),v(-1.4,0,2),[3,'Ow ow ow! Hot floor!'])
    this.deterrent('7c-hot2',v(-8,RIM+.8,-119),v(1.6,1,1.4),v(1.6,0,1.6),[3,'Ow ow ow! Hot floor!'])
    this.glow(0,RIM+3,-126,0xff7a2a,8,16)
    this.glow(-10,46+2,-140,0xff7a2a,6,12)
    this.glow(8,46+2.4,-141,0xff9a4a,6,12)
    this.volume('7c-enter',v(-4,RIM+1,-103.5),v(3,1,1),async c=>{
      this.spawnYaw=PI
      await c.checkpoint(v(-4,RIM+.64,-105))
      await c.setObjective('Climb out of the heat')
      await c.bubble(1,"It's like a sauna made of danger.")
      this.dim()
      await c.wait(600)
      await c.bubble(3,"My lamp's dead.")
      await c.bubble(0,'Stay close to mine.')
    })
    const tiers:[string,T.Vector3,T.Vector3,number][]=[
      ['7c-tier1',v(0,42.7,-128),v(15,.7,2),42],['7c-tier2',v(-10,46.7,-133),v(5,.7,2),46],
      ['7c-v3',v(6.5,46.7,-141),v(4.5,.7,1.2),46.1],
    ]
    for(const [id,center,half,floor] of tiers) this.volume(id,center,half,async c=>{
      this.spawnYaw=PI
      await c.checkpoint(v(center.x,floor+.64,center.z))
    },{once:false,when:()=>this.checkpoint.y<floor})
    this.volume('7c-breeze',v(8.5,EXIT+.8,-146.5),v(3.5,.8,1.8),c=>this.breath(c))
  }
  /** The first breeze since the cave collapsed. */
  private async breath(c:ScriptContext) {
    await c.lock(true)
    for(const breeze of this.leaves) breeze.visible=true
    await c.playMusic('',2.5)
    await c.shot(v(8.5,EXIT+2.1,-151.5),v(8.5,EXIT+.6,-144.5),900)
    await c.bubble(0,'Wait. Do you feel that?')
    await c.bubble(2,'Air. Cold air.')
    await c.bubble(1,'From where?')
    await c.bubble(3,'It smells like… outside.')
    this.spawnYaw=PI
    await c.checkpoint(v(8.5,EXIT+.64,-147.5))
    await c.follow(0)
    await c.lock(false)
    await c.setObjective('Follow the breeze')
  }

  // ---- 7d · The breeze passage and the crack -------------------------------------------------
  private passage() {
    this.tube(this.path([
      [8.5,-148.3,EXIT,2.3,3.7],[8,-151,undefined,2.3,3.7],[4,-154,undefined,4.6,4.4],[3.5,-159,undefined,4.6,4.6],
      [4.8,-163,undefined,2.3,3.8],[3,-166.5,undefined,4.6,4.4],[2,-171,undefined,4.6,4.6],[0,-175.5,undefined,2.3,3.8],
      [0,-179.5,undefined,2,3.3],[0,-182,undefined,1.6,2.6],[0,-186.5,undefined,1.6,2.6],[0,-189,undefined,1.3,3.2],
      [0,-193.2,undefined,1.05,3.6],
    ]),{rough:.1,maxRough:.6})
    const floor=(x:number,z:number)=>chapter7Height(x,z)
    // Two forks: a rock spine splits the passage; one side is a dead end with no air.
    this.crag(4,floor(4,-156.8)+2.4,-156.8,1.4,5.2,7.5)
    this.crag(1.3,floor(1.3,-161.8)+2.4,-161.8,3.6,5.2,2.6)
    this.crag(2.5,floor(2.5,-169.8)+2.4,-169.8,1.4,5.2,7.5)
    this.crag(5.2,floor(5.2,-174.8)+2.4,-174.8,4.2,5.2,2.6)
    for(const [id,x,z] of [['7d-dead1',1.3,-159.6],['7d-dead2',5.2,-172.7]] as const) {
      this.deterrent(id,v(x,floor(x,z)+1,z),v(1.7,1.2,.9),v(0,0,1.8),[2,'No air this way.'])
    }
    this.spot('collectible','7d-fork',v(-.4,floor(-.4,-158.6)+.35,-158.6))
    // Leaves on the breeze show the way: from the crack back toward the friends.
    const drift=(points:[number,number][],count:number)=>this.leaves.push(this.breeze(
      points.map(([x,z])=>[x,floor(x,z)+1.25,z] as [number,number,number]),{count,speed:1.5,spread:.45}))
    drift([[8.5,-153],[8.5,-148.5],[8.4,-145],[6.5,-141.5]],14)
    drift([[6.6,-162.5],[6.6,-158],[6.3,-154],[8,-150.5]],18)
    drift([[0,-176.5],[.2,-172],[.4,-168],[3,-165],[4.8,-163]],18)
    drift([[0,-192.5],[0,-188],[0,-184],[0,-180],[0,-176]],20)
    for(const breeze of this.leaves) breeze.visible=false
    // Roots reach down from z −172 on, the light warms and birds start singing.
    const roots:T.Matrix4[]=[]
    for(let z=-172;z>-191;z-=1.3) for(const side of [-1,1]) {
      const length=.6+this.random()*1.1
      const x=side*(.3+this.random()*.9),y=floor(x,z)+(z<-181?2.55:3.2)
      roots.push(new T.Matrix4().compose(v(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(
        (this.random()-.5)*.6,0,(this.random()-.5)*.6)),v(1,length,1)))
    }
    this.instances(new T.CylinderGeometry(.03,.07,1,5).translate(0,-.5,0),this.art.toon(0x8a6446,'bark_root'),roots)
    for(const [i,z] of [-176,-186,-190.5].entries()) this.volume('7d-birds'+i,v(0,floor(0,z)+1,z),v(2,1.2,.8),async c=>{
      void c.sfx('birds')
      if(!i) await c.bubble(1,'Are those… birds?')
    })
    this.volume('7d-lamps',v(8.2,EXIT+1,-150),v(2.5,1.2,1),async()=>{
      this.lamps=[.45,.45,.45,0]
      this.flicker=.45
    })
    // The last squeeze: a root tangle 1.06 m above the floor.
    this.wall(0,LEDGE+1.66,-184.2,3.6,1.2,5.2)
    this.decal('roots',0,LEDGE+1.3,-181.55,3.2,1.6,0)
    this.volume('7d-squeeze',v(0,LEDGE+1,-179.8),v(2,1,.8),async c=>{
      await c.hint('Crouch (C, or the crouch button) to crawl.',5000)
      await c.bubble(1,'Promise me this is the last squeeze.')
      await c.bubble(3,'I promise nothing.')
    })
    // The crack: a slit of golden light in the mountainside.
    this.wall(-1.6,LEDGE+4,-191.8,1,8,3.4)
    this.wall(1.6,LEDGE+4,-191.8,1,8,3.4)
    // Deep enough to close the dark above the passage ceiling behind the slit.
    this.wall(0,LEDGE+5.2,-189.75,4.2,4,7.5)
    this.glowSlit=new T.Mesh(new T.PlaneGeometry(2.4,4),new T.MeshBasicMaterial({color:0xffd59a,transparent:true,
      opacity:.85,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}))
    this.glowSlit.position.set(0,LEDGE+2,-191.4)
    this.add(this.glowSlit)
    this.glow(0,LEDGE+1.8,-188.5,0xffc77a,6,10)
  }

  // ---- Outside · The mountainside at sunrise -------------------------------------------------
  private outside() {
    // The mountain face around the crack, and its flank below the ledge.
    this.crag(-22,LEDGE+8,-192.2,40,22,4,{angle:.04})
    this.crag(22,LEDGE+8,-192.2,40,22,4,{angle:-.04})
    this.crag(0,LEDGE+16,-192.2,8,18,4)
    this.crag(0,0,-228,80,40,12)
    this.at(0,LEDGE-6,0)
    this.bounds([[-1.2,-193.7],[-10.5,-193.7],[-10.5,-210.8],[10.5,-210.8],[10.5,-193.7],[1.2,-193.7]],true)
    this.at(0,0,0)
    this.deterrent('7d-edge',v(0,LEDGE+1,-210),v(10.5,2,1.1),v(0,0,2.2),[0,"Careful! It's a long way down."])
    // Grass, ferns, a few small pines and a flat rock to sit by.
    const pines:T.Matrix4[]=[],ferns:T.Matrix4[]=[]
    for(const [x,z,s] of [[-8.6,-196,.8],[-9.2,-201,1],[-8,-206.5,.7],[8.8,-197,.9],[9.4,-202.5,.75],[8.2,-207,1]]) {
      pines.push(new T.Matrix4().makeScale(s,s,s).setPosition(x,chapter7Height(x,z)-.1,z))
      this.physics.fixed(R.ColliderDesc.cylinder(1.2,.25*s).setTranslation(x,chapter7Height(x,z)+1.2,z))
    }
    for(let i=0;i<70;i++) {
      const x=(this.random()-.5)*20,z=-194-this.random()*15
      if(Math.abs(x)<2.6 && z<-200) continue
      ferns.push(new T.Matrix4().makeScale(.6,.6,.6).setPosition(x,chapter7Height(x,z)-.05,z))
    }
    const pine=mergeGeometries([0,1,2].map(j=>new T.ConeGeometry(1.5-.3*j,2.8,8).translate(0,2.6+j*1.1,0)))
    this.instances(new T.CylinderGeometry(.14,.24,2.6,6).translate(0,1.3,0),this.art.toon(0x987554,'bark_root'),pines)
    this.instances(pine,this.art.toon(0x3f7a56),pines)
    this.plants('fern',ferns)
    this.crag(-4.4,LEDGE+.25,-205.2,2.8,1.1,2,{flatTop:true,rough:.12})
    this.spot('collectible','7d-ledge',v(-6.4,LEDGE+.4,-203.6))
    // The forest far below and the sky.
    // The floor under the canopy is in shadow, the same colour as the canopy band in the sky.
    const ground=new T.Mesh(new T.PlaneGeometry(280,160).rotateX(-PI/2),new T.MeshBasicMaterial({color:CANOPY,fog:false}))
    ground.position.set(0,LEDGE-48,-300)
    const trees:T.Matrix4[]=[]
    for(let i=0;i<520;i++) {
      const x=(this.random()-.5)*270,z=-225-this.random()*150,s=2.2+this.random()*2.6
      trees.push(new T.Matrix4().makeScale(s,s*(.9+this.random()*.5),s).setPosition(x,LEDGE-48,z))
    }
    this.add(ground)
    const forest=this.instances(pine,this.art.toon(0x2f6a48),trees)
    trees.forEach((_,i)=>forest.setColorAt(i,new T.Color().setScalar(.55+this.random()*.6)))
    this.everywhere()
    const skyMap=texture('',(c,w,h)=>{
      const g=c.createLinearGradient(0,0,0,h)
      g.addColorStop(0,'#2e3c6e')
      g.addColorStop(.32,'#8794c4')
      g.addColorStop(.46,'#f4b48c')
      g.addColorStop(.52,'#ffd9a2')
      g.addColorStop(.6,'#eea47c')
      g.addColorStop(1,'#5b5157')
      c.fillStyle=g
      c.fillRect(0,0,w,h)
    },8,256)
    this.sky.add(new T.Mesh(new T.SphereGeometry(104,32,16),new T.MeshBasicMaterial({map:skyMap,side:T.BackSide,fog:false})))
    const mountains=texture('mountains_sunrise',(c,w,h)=>{
      c.fillStyle='#7a6b8a'
      for(let x=0;x<w;x+=6) c.fillRect(x,h*(.55+.2*Math.sin(x*.013)+.08*Math.sin(x*.05)),7,h)
    },1024,256)
    mountains.wrapS=T.RepeatWrapping
    this.sky.add(new T.Mesh(new T.CylinderGeometry(92,92,40,64,1,true).translate(0,4,0),
      new T.MeshBasicMaterial({map:mountains,side:T.BackSide,transparent:true,depthWrite:false,fog:false})))
    const horizon=texture('forest_horizon',(c,w,h)=>{
      c.fillStyle='#4f6e5c'
      for(let x=0;x<w;x+=5) c.fillRect(x,h*(.5+.1*Math.sin(x*.02)+Math.random()*.08),6,h)
    },1024,256)
    // Its treeline overlaps the forest band at the foot of the mountains.
    this.sky.add(new T.Mesh(new T.CylinderGeometry(86,86,20,64,1,true).translate(0,-1,0),
      new T.MeshBasicMaterial({map:horizon,side:T.BackSide,transparent:true,depthWrite:false,fog:false})))
    // Canopy in shadow from just under the horizon down past where the forest floor takes over.
    this.sky.add(new T.Mesh(new T.CylinderGeometry(87,87,62,48,1,true).translate(0,-41,0),
      new T.MeshBasicMaterial({color:CANOPY,side:T.BackSide,fog:false})))
    const halo=this.art.light(0xffc27a,46)
    const core=this.art.light(0xfff2d2,12)
    for(const s of [halo,core]) (s.material as T.SpriteMaterial).fog=false
    this.sunDisc.add(halo,core)
    this.sunDisc.position.set(-6,1,-96)
    this.sky.add(this.sunDisc)
    this.sky.visible=false
    this.scene.add(this.sky)
    this.zone('outside')
    this.volume('7d-out',v(0,LEDGE+1.4,-195.2),v(3,1.4,.8),c=>this.sunrise(c))
    this.spot('photo','7d-sunrise',v(0,LEDGE+.05,-203),{label:'Sunrise',script:c=>this.ending(c)})
  }
  private async sunrise(c:ScriptContext) {
    await c.lock(true)
    this.rising=true
    this.lamps=[0,0,0,0]
    await c.playMusic('ending',2.5)
    // The others come out of the crack behind the leader.
    const behind=[[-.5,-189.6],[.5,-189.6],[0,-188.4]]
    for(let i=1;i<4;i++) (this.party7[i] as Character|undefined)?.place(v(behind[i-1][0],LEDGE+.64,behind[i-1][1]),PI)
    await c.shot(v(3.4,LEDGE+2.2,-201),v(0,LEDGE+1.3,-193),0)
    const spots=[[0,-198.6],[-1.6,-197.4],[1.6,-197.6],[.2,-196.4]]
    await Promise.all(spots.map(([x,z],i)=>c.walkTo(i,{x,y:LEDGE,z})))
    await c.pan(v(0,LEDGE+2.4,-196.5),v(-2,LEDGE-8,-290),4200)
    await c.bubble(3,"We're… outside.")
    await c.bubble(1,"There's the SUN.")
    await c.bubble(2,"It's not burning.")
    await c.bubble(0,'We made it. We actually made it.')
    for(let i=0;i<4;i++) await c.face(i,'laugh')
    await c.wait(1600)
    this.spawnYaw=PI
    await c.checkpoint(v(0,LEDGE+.64,-198))
    await c.follow(0)
    await c.lock(false)
    await c.setObjective('One last photo')
  }
  private async ending(c:ScriptContext) {
    await c.lock(true)
    const row=[-2.4,-.8,.8,2.4]
    await Promise.all(row.map((x,i)=>c.walkTo(i,{x,y:LEDGE,z:-202.6})))
    await Promise.all(row.map((x,i)=>c.walkTo(i,{x,y:LEDGE,z:-205.4})))
    for(let i=0;i<4;i++) await c.emote(i,'sit')
    await c.shot(v(0,LEDGE+2.6,-199.4),v(0,LEDGE-2,-262),1600)
    await c.bubble(1,'Nobody is going to believe us.')
    await c.bubble(3,"I'll believe us.")
    for(let i=0;i<4;i++) await c.face(i,'laugh')
    await c.wait(1800)
    await c.panel('friends_sunrise',6500)
    await c.caption('They sat on the mountainside for a long time, laughing about everything that happened.',4800)
    await c.caption('They had made it home.',3600)
    await c.gotoArea()
  }

  update(time:number,party:readonly Actor[]) {
    const leader=party[0] as Character|undefined
    if(!leader) return
    this.party7=party
    const zone=this.zoneAt(leader.p)
    // The collapse front climbs the stairway on a rubber band: fast when far behind, slow right at
    // the friends' heels so a steady runner pulls away. It never passes the leader's feet, so the
    // flight ahead always stands and a landing is a safe place to catch a breath.
    if(this.collapse!=='waiting') {
      if(this.frontDelay>0) this.frontDelay-=STEP
      else if(this.front<40) {
        const feet=leader.p.y-.57,gap=feet-this.front
        this.front+=STEP*(this.collapse==='done' || gap>6?3.2:gap>2?.95:.5)
        if(this.collapse==='running') this.front=Math.min(this.front,feet+.2)
        for(const p of this.stair) if(!p.fallen && p.at.y<this.front) p.fall(.3)
      }
    }
    // A missed step in the chimney: back to the last landing (each landing is a checkpoint).
    if(zone==='chimney' && !this.recovering && leader.p.y<this.checkpoint.y-4) {
      this.recovering=true
      this.alerts.push(async c=>{
        await c.lock(true)
        await c.respawn()
        await c.lock(false)
        this.recovering=false
      })
    }
    // Friends who fell behind on a climb rejoin at the last checkpoint.
    const climbing=zone==='chimney' || zone==='vents' || (zone==='river' && leader.p.z<-84)
    for(let i=1;i<party.length;i++) {
      const bot=party[i] as Character
      const fell=climbing && !bot.heldBy && !bot.held && bot.p.y<leader.p.y-(zone==='chimney'?6:3) &&
        this.checkpoint.y>bot.p.y+1
      this.below[i]=fell && (zone==='chimney' || leader.grounded)?this.below[i]+STEP:0
      if(this.below[i]>(zone==='chimney'?.5:3)) {
        this.below[i]=0
        bot.place(v(this.checkpoint.x+Math.sin(i*2.1)*1.1,this.checkpoint.y+.1,this.checkpoint.z+Math.cos(i*2.1)*1.1),this.spawnYaw)
      }
    }
    if(!this.ventHinted && zone==='vents' && this.ventOne.phase(time)==='blast' &&
      leader.p.distanceToSquared(v(-2,RIM,-124.6))<49) {
      this.ventHinted=true
      this.alerts.push(c=>c.bubble(2,"It's pushing UP. Stand on it!"))
    }
    if(this.rising) this.dawn=Math.min(1,this.dawn+STEP/40)
  }

  draw(alpha:number,t:number,eye:T.Vector3,player:T.Vector3) {
    super.draw(alpha,t,eye,player)
    const z=-player.z
    const weights=[S(z,28,36),S(z,99,106),S(z,146,151),S(z,176,191),S(z,191,197)]
    let density=moods[0].density,fill=moods[0].fill
    this.mood.fog.copy(moods[0].fog)
    this.mood.sky.copy(moods[0].sky)
    weights.forEach((w,i)=>{
      const m=moods[i+1]
      this.mood.fog.lerp(m.fog,w)
      this.mood.sky.lerp(m.sky,w)
      density=lerp(density,m.density,w)
      fill=lerp(fill,m.fill,w)
    })
    const out=weights[4]
    this.fog.color.copy(this.mood.fog)
    this.fog.density=density
    this.fill.color.copy(this.mood.sky)
    this.fill.intensity=fill
    this.daylight.intensity=1.7*out
    this.sun.intensity=2.3*out
    this.sky.visible=z>185 || -eye.z>185
    this.sky.position.copy(eye)
    this.sunDisc.position.y=1+this.dawn*7
    ;(this.glowSlit.material as T.MeshBasicMaterial).opacity=.85*(1-S(z,190.5,193))*(.9+.1*Math.sin(t*2))
  }
}
