import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import type { Kit, PathPoint } from '../world/Kit'
import { Trailhead, descent, height, tunnelShade } from '../world/Trailhead'
import { noise2, fbm } from '../world/noise'

// Chapter 1 · Just a weekend trip. Tension 1 → 7: a sunny trailhead, a pretty stream
// grotto, then the smooth wall, the collapse and the only way on: down.
//
// One continuous world, walked from south to north (−z) and gently downhill:
//   trailhead (z > −21) → tunnel (−21 … −47) → stream grotto (−47 … −116)
//   → a narrow lane and the smooth-wall chamber (z < −116).
// The grotto and the chamber are written in their own local coordinates (see `at`).

const S=T.MathUtils.smoothstep
const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)
// decals/glyphs.png: sun, mountains, river, lizard, human, temple, arrow up, eye
const GLYPH={sun:0,mountains:1,river:2,lizard:3,human:4,temple:5,up:6,eye:7}
/** Where the grotto's and the chamber's local origins sit in the world. */
const GROTTO=v(0,-4,-81), CHAMBER=v(0,-6,-141)
const inChamber=(x:number,y:number,z:number)=>({x:x+CHAMBER.x,y:y+CHAMBER.y,z:z+CHAMBER.z})

function grotto(x:number,z:number) {
  const sides=S(Math.abs(x),13,18)*4
  const channel=-1.75*(1-S(Math.abs(z),2.4,3.6))*(1-.8*S(x,7,12))
  const pool=-1.4*(1-S(Math.hypot(x+10,z+12),2.8,4.2))
  const flat=S(Math.hypot(x+8.5,z-20),5,7)*(1-S(Math.abs(z),28,32))
  const bumps=(.22*Math.sin(x*.55+1)*Math.cos(z*.47)+.12*fbm(x*.3,z*.3,1))*flat
  return sides+Math.min(channel,pool)+bumps
}
function chamber(x:number,z:number) {
  const sides=S(Math.abs(x),9.5,13.5)*4
  const back=S(-z,10.5,13)*6
  const pit=Math.abs(x-6)<1.6 && Math.abs(z+2)<1.6
  const bumps=pit?0:.15*Math.sin(x*.7)*Math.cos(z*.6)*(1-S(z,8,11))
  // The lane from the grotto slopes down two metres into the chamber.
  const ramp=2*S(z,10,23)
  return Math.max(sides,back)+(pit?-9:0)+bumps+ramp
}
/** Ground height anywhere in Chapter 1 (world coordinates). */
export function chapter1Height(x:number,z:number) {
  if(z>-30) return height(x,z)
  if(z>-47) return descent(0,z)+.12*noise2(x*.5,z*.5)*S(-z,31,34)*(1-S(-z,43,46))
  if(z>-116) return grotto(x-GROTTO.x,z-GROTTO.z)+GROTTO.y
  return chamber(x-CHAMBER.x,z-CHAMBER.z)+CHAMBER.y
}
/** The cave passage, mouth to dead end: [x, z, floor, half width, height]. */
const PASSAGE:PathPoint[]=[
  [0,-17,0,3.4,5],[0,-21,-.1,3.1,4.6],[1.6,-28,-1.1,2.9,4.3],[-1.2,-35,-2.7,2.9,4.3],[0,-41,-3.7,3.1,4.5],
  [0,-45,-4,5,5.5],[0,-49,-4,15.5,9],[-.5,-66,-4,16,10],[.5,-96,-4,16,10],[0,-112,-4,15.5,9],
  [0,-116,-4,4,4.8],[0,-121,-4.3,2.7,4],[0,-127,-5.3,2.7,4],[0,-131,-6,3.5,4.6],
  [0,-134,-6,12.5,9],[0,-150,-6,12.5,9],[0,-153.5,-6,11,8],
]
export type Stage='1a'|'1b'|'1c'
const starts:Record<Stage,number[][]>={
  '1a':[[0,16],[-1.35,14.7],[.22,14.29],[1.83,15]],
  '1b':[[0,-41],[-1,-40],[1,-40],[0,-39]],
  '1c':[[0,-118],[-.8,-117],[.8,-117],[0,-116]],
}

/** Shared cave dressing: wall boulders and glowing crystals (builder coordinates). */
function dress(k:Kit,o:{crystals:number[][],boulders:number[][]}) {
  const stones=o.boulders.map(([x,z,s])=>{
    k.ball(x,k.heightAt(x,z),z,s*.92)
    return new T.Matrix4().makeRotationY(k.random()*6).scale(v(s,s*.8,s)).setPosition(x,k.heightAt(x,z),z)
  })
  k.instances(k.boulder(),k.rock,stones)
  const shards:T.Matrix4[]=[]
  const crystal=k.art.toon(0x7ff3ff,'crystal')
  crystal.emissive.set(0x157a80)
  for(const [x,z] of o.crystals) {
    const y=k.heightAt(x,z)
    for(let j=0;j<6;j++) {
      const q=new T.Quaternion().setFromEuler(new T.Euler((k.random()-.5)*.9,k.random()*6,(k.random()-.5)*.9))
      const s=.5+k.random()*.7
      shards.push(new T.Matrix4().compose(v(x+(k.random()-.5)*1.2,y+.2,z+(k.random()-.5)*1.2),q,v(s,s*(1.6+k.random()*1.4),s)))
    }
    k.glow(x,y+1.4,z,0x58f2df,7,11)
  }
  k.instances(new T.OctahedronGeometry(.32,0).translate(0,.5,0),crystal,shards)
}

/** Chapter 1, started at a stage: '1a' the trailhead, '1b' the grotto, '1c' the lane to the smooth wall. */
export class Chapter1 extends Trailhead {
  constructor(stage:Stage) {
    super(true)
    this.id=stage
    this.chapter=1
    this.title='Just a weekend trip'
    this.killY=-22
    this.stages=['1a','1b','1c']
    this.zones=[
      {id:'out',near:['tunnel'],music:'explore',ambient:'forest'},
      {id:'tunnel',near:['out','grotto'],ambient:'cave'},
      {id:'grotto',near:['tunnel','deep'],music:'explore',ambient:'water',stage:'1b'},
      {id:'deep',near:['grotto'],music:'',ambient:'cave',stage:'1c'},
    ]
    this.underground()
    this.zone('out')
    this.mouth()
    this.zone('tunnel')
    this.tunnel()
    this.zone('grotto')
    this.at(GROTTO.x,GROTTO.y,GROTTO.z)
    this.grotto()
    this.zone('deep')
    this.at(CHAMBER.x,CHAMBER.y,CHAMBER.z)
    this.chamber()
    this.at(0,0,0)
    this.tube(PASSAGE,{cap:true,rough:.11,strata:.05,drips:.55,shade:tunnelShade})
    this.begin(stage)
    this.finish()
  }
  zoneAt(p:T.Vector3) {
    return p.z>-21?'out':p.z>-47?'tunnel':p.z>-116?'grotto':'deep'
  }
  protected mood(p:T.Vector3):[number,number] {
    return [S(-p.z,16,30),S(-p.z,116,128)]
  }
  private underground() {
    const rock={base:'rock_cave',blend:'sand_wet'}
    this.zone('tunnel')
    this.terrain(chapter1Height,{...rock,x:0,z:-38.5,width:16,depth:17,cols:32,rows:34,
      paint:(_x,z,_y,c)=>{c.setRGB(.9,.92,.95).multiplyScalar(tunnelShade(-17-z));return .55}})
    this.zone('grotto')
    this.terrain(chapter1Height,{...rock,x:0,z:-81.5,width:40,depth:69,cols:80,rows:138,
      paint:(_x,_z,y,c)=>{c.setRGB(.9,.94,1);return S(y-GROTTO.y,.5,2.2)}})
    this.zone('deep')
    this.terrain(chapter1Height,{...rock,x:0,z:-136,width:30,depth:40,cols:100,rows:134,
      paint:(_x,_z,y,c)=>{c.setRGB(.86,.88,.92);return S(Math.abs(y-CHAMBER.y),.4,1.8)}})
  }

  // ---- 1a: the trailhead and the cave mouth -----------------------------------------------
  private mouth() {
    const dark=this.deterrents.find(d=>d.id==='cave-dark')!
    dark.line=[1,'Group photo first! Nobody goes in without a "before" picture.']
    this.spot('collectible','1a-ledge',v(9,4.05,4.5))
    this.spot('collectible','1a-step',v(-6,2.45,12.5))
    this.spot('collectible','1a-pond',v(-12,-.12,4))
    this.spot('photo','1a-photo',v(-2.5,this.heightAt(-2.5,-13)+.05,-13),{label:'Before we went in',script:async c=>{
      await c.deactivate('cave-dark')
      await c.deactivate('1a-mouth')
      await c.setObjective('Head into the cave')
      await c.bubble(1,'Perfect. Our "before" picture.')
      await c.bubble(3,'Headlamps on, everyone.')
    }})
    this.volume('1a-bridge',v(0,1,8.5),v(4,3,1.5),async c=>{
      await c.bubble(1,'Last one across gets the wet socks!')
    })
    this.volume('1a-mouth',v(0,1,-11),v(9,3,2.5),async c=>{
      await c.bubble(2,'The villagers say nobody has ever mapped the bottom.')
      await c.bubble(3,'Did they try turning the map over?')
      await c.bubble(0,'Group photo before we go in!')
      await c.setObjective('Take a group photo in the ◉ ring')
    },{when:f=>!f.has('photo:1a-photo')})
    this.volume('1a-inside',v(0,0,-27),v(4,3,2),async c=>{
      await c.bubble(0,'It slopes down. Watch your step.')
      await c.bubble(3,'If it gets scary we just walk back out. Right?')
    },{when:f=>f.has('photo:1a-photo')})
  }
  private tunnel() {
    // A trail of glowing fungus so the dark passage reads as a way on, not a dead end.
    const caps=this.art.toon(0x63f5c8,'mushroom_cap')
    caps.emissive.set(0x1b8a6d)
    const list:T.Matrix4[]=[]
    for(const [x,z] of [[-2.3,-25],[2.4,-29],[3.6,-31.5],[-3.4,-34],[-2.8,-37.5],[2,-40],[-2.6,-43]]) {
      for(let j=0;j<3;j++) {
        const px=x+(this.random()-.5),pz=z+(this.random()-.5)*1.4,s=.12+this.random()*.12
        list.push(new T.Matrix4().makeScale(s*2,s,s*2).setPosition(px,this.heightAt(px,pz)+s*.6,pz))
      }
    }
    this.instances(new T.SphereGeometry(1,10,6,0,Math.PI*2,0,Math.PI/2),caps,list)
    this.glow(-3,-2.2,-37,0x66ffdc,3,7)
  }

  // ---- 1b: a cold stream with stepping stones, a crawlspace, a calm pool --------------------
  private grotto() {
    // The stream: a current sweeps anyone who falls in down to the shallows in the east.
    this.pool(0,0,34,6.6,-.55,v(1.6,0,0),0x3fc6d8)
    for(const z of [3,1.5,0,-1.5,-3]) {
      const at=this.world(-4,-1,z)
      this.physics.fixed(R.ColliderDesc.cylinder(1,.82).setTranslation(at.x,at.y,at.z))
      const stone=new T.CylinderGeometry(.8,.95,2,11,2)
      const p=stone.attributes.position
      for(let i=0;i<p.count;i++) {
        const k=1+.08*fbm(p.getX(i)*2+z,p.getY(i)*2,p.getZ(i)*2)
        p.setXYZ(i,p.getX(i)*k,p.getY(i),p.getZ(i)*k)
      }
      stone.computeVertexNormals()
      this.addRock(stone.translate(at.x,at.y,at.z))
    }
    // A calm pool for the photo.
    this.pool(-10,-12,8.4,8.4,-.5,undefined,0x4fe0e8)
    // The nook behind a crawlspace: walls, then a low slab only a crouch fits under.
    this.wall(-10.5,1.4,16.5,9,3.2,1)
    this.wall(-10.5,1.4,23.5,9,3.2,1)
    this.wall(-6,1.4,17.75,2.6,3.2,2.5)
    this.wall(-6,1.4,22.25,2.6,3.2,2.5)
    this.wall(-6,2.015,20,2.6,1.97,2)
    this.crag(-10.5,3.9,20,10,2.2,8.5,{rough:.25})
    this.glow(-11.5,1,21,0x7dffb0,4,7)
    // A ledge only a boost reaches, and a stone someone cut very precisely.
    this.ledge(10,3.3,-17,6,4)
    this.boost(10,-13.5)
    const cut=this.block(-2.9,1.3,-29.5,1.4,2.6,1.4,this.art.toon(0xe2dccd,'plaster'))
    cut.mesh.castShadow=false
    this.decal('glyphs',-2.9,1.6,-28.78,.9,.9,0,GLYPH.eye,8,1,0xffe3a0)
    // Columns where stalactites met the floor, and the odd boulder.
    this.pillar(-12.5,-25,1.1,8.5)
    this.pillar(12.8,15,1.3,9)
    this.pillar(-13.5,6.5,.9,8.8)
    dress(this,{crystals:[[12.5,-24],[-14,-4],[7,23]],
      boulders:[[-12,8,2.2],[12,10,2.6],[-11,-22,2.4],[13,-6,1.8],[4,-26,1.6],[-5,26,1.5]]})
    const grass:T.Matrix4[]=[]
    for(let i=0;i<220;i++) {
      const x=(this.random()-.5)*24,z=(this.random()-.5)*56
      const y=this.heightAt(x,z)
      if(y<-.3 || y>.6 || Math.abs(z)>4.6 && Math.hypot(x+10,z+12)>6.5 && this.random()<.7) continue
      grass.push(new T.Matrix4().makeScale(.6,.6,.6).setPosition(x,y-.1,z))
    }
    this.plants('glow_grass',grass,'#47c9b5')
    this.spot('collectible','1b-nook',v(-10.5,.35,19.8))
    this.spot('collectible','1b-ledge',v(10,3.7,-19.5))
    this.spot('collectible','1b-shallows',v(13.2,this.heightAt(13.2,0)+.35,0))
    this.spot('photo','1b-pool',v(-10,this.heightAt(-10,-6.6)+.05,-6.6),{label:'Four lights in the water',script:async c=>{
      await c.bubble(2,'That one is going on the fridge.')
    }})
    const grottoStart=this.world(0,this.heightAt(0,31)+.7,31)
    this.volume('1b-enter',v(0,1,32),v(8,3,1.5),async c=>{
      await c.checkpoint(grottoStart)
      await c.setObjective('Follow the stream deeper')
      await c.bubble(2,'Whoa. Our lights barely reach the ceiling.')
      await c.bubble(0,'Stick together, everyone.')
    })
    this.volume('1b-stream',v(0,1,6),v(12,2.5,1.8),async c=>{
      await c.bubble(3,'Cold. Very, very cold.')
      await c.hint('Hop across the stepping stones',3500)
    })
    this.volume('1b-wet',v(0,-1.3,0),v(13,.7,3.2),async c=>{await c.bubble(1,'My socks have given up.')})
    this.volume('1b-crawl',v(-3.4,1,20),v(1.4,2,2.2),async c=>{
      await c.hint('Too low to walk. Crouch to squeeze through (C, or the crouch button).',5000)
      await c.bubble(3,'I am not sure my backpack fits in there.')
    })
    this.volume('1b-lights',v(-10,1,-6),v(3.5,2.5,2.2),async c=>{await c.bubble(2,'Look at our lights in the water!')})
    this.volume('1b-east',v(12.5,1,0),v(2,2.5,3.6),async c=>{await c.bubble(0,'The stream just disappears under the rock.')})
    this.volume('1b-cut',v(0,1,-26),v(5,2.5,2),async c=>{
      await c.bubble(2,'Hey. Who cut that stone?')
      await c.setObjective('Go through the narrow passage')
    })
  }

  // ---- 1c: the smooth wall, the collapse and the floor that gives way ----------------------
  private chamber() {
    // The wall: far too smooth, with a tablet of carvings and glyphs all the way up.
    // No texture: it is unnervingly, perfectly smooth.
    this.block(0,4,-10.9,14,8,1.2,this.art.toon(0xcfc8b8))
    this.decal('carved_wall',0,3.6,-10.27,4.4,4.06)
    const glyphs:[number,number,number][]=[[-5.2,2,GLYPH.sun],[-4.1,5.6,GLYPH.river],[4.6,2.4,GLYPH.temple],
      [5.3,5.9,GLYPH.up],[-2.9,6.6,GLYPH.eye],[3,6.9,GLYPH.mountains],[-6,4,GLYPH.lizard],[6.2,4.2,GLYPH.lizard]]
    for(const [x,y,frame] of glyphs) this.decal('glyphs',x,y,-10.27,.9,.9,0,frame,8,1,0xfff0c8)
    // Four little people holding hands, at eye level.
    for(let i=0;i<4;i++) this.decal('glyphs',-1.05+i*.7,1.25,-10.26,.62,.62,0,GLYPH.human,8,1,0xfff0c8)
    // Rubble that will seal the lane back to the surface.
    const rubble:T.Object3D[]=[],blocks:R.Collider[]=[]
    for(const [x,y,z,s] of [[-1.4,1.1,9.6,1.5],[1.5,1.2,9.9,1.6],[0,2.7,9.8,1.4],[0,.9,11.2,1.3],[-.2,1,8.4,1.1],[2.6,2.2,9.2,1.2],[-2.6,2.3,9.4,1.2]]) {
      const rock=this.stone(x,y,z,s)
      rubble.push(rock.mesh)
      blocks.push(rock.collider)
    }
    this.name('rubble',blocks,rubble,true)
    // A plug of floor over a deep shaft: it drops away after the collapse.
    const plug=this.block(6,-.28,-2,3.8,.6,3.8)
    this.name('floor-plug',[plug.collider],[plug.mesh])
    dress(this,{crystals:[[-7,-8],[7.5,-8.5],[-8,4]],boulders:[[-9,2,1.8],[9.5,5,2],[8,-6,1.3]]})
    this.spot('collectible','1c-crystals',v(-8.5,this.heightAt(-8.5,-5)+.35,-5))
    this.spot('collectible','1c-boulder',v(9.5,this.heightAt(9.5,5)+2.05,5))
    const laneStart=this.world(0,this.heightAt(0,14)+.7,14)
    this.volume('1c-enter',v(0,1,13),v(3,3,1.5),async c=>{
      await c.checkpoint(laneStart)
      await c.setObjective('Check out the smooth wall')
      await c.bubble(1,'It got really quiet in here.')
    })
    this.volume('1c-near',v(0,1,-4.5),v(8,3,2),async c=>{await c.bubble(0,'These marks go all the way up.')})
    this.volume('1c-down',v(6,-5,-2),v(1.5,2.5,1.5),async c=>{await c.gotoArea()},{when:f=>f.has('collapsed')})
    this.spot('examine','1c-wall',v(0,1.1,-8.8),{label:'Trace the carvings',radius:2.6,script:async c=>{
      await c.lock(true)
      await c.gather(inChamber(0,0,-7.2))
      await c.emote(0,'point')
      await c.caption('Perfectly smooth. Except for these tiny carvings…',3200)
      await c.bubble(3,'Four little people. Holding hands?')
      await c.sfx('rumble')
      await c.shake(1800,.12)
      await c.face(1,'surprised')
      await c.bubble(1,'Did the ground just…',1500)
      await c.sfx('collapse')
      await c.shake(3800,.5)
      await c.debris({...inChamber(0,0,-1),width:16,height:7,depth:12},true)
      for(let i=0;i<4;i++) await c.ragdoll(i)
      await c.spawn({id:'rubble',kind:'rubble',at:inChamber(0,0,10)})
      await c.wait(1500)
      await c.panel('collapse',2400)
      await c.setFlag('collapsed')
      await c.checkpoint(inChamber(0,.7,-5))
      await c.pan(inChamber(0,2.8,2),inChamber(0,1.4,10),900)
      await c.bubble(0,'Everyone okay?',1800)
      await c.bubble(3,'Yeah. But the way back…',2200)
      await c.follow()
      await c.remove('floor-plug')
      await c.sfx('crumble')
      await c.shake(900,.2)
      await c.bubble(2,'There\'s a gap in the floor. It goes down.')
      await c.playMusic('descent',3)
      await c.setObjective('Find another way out')
      await c.lock(false)
      await c.hint('The only way is down: drop through the gap in the floor.',5000)
    }})
  }

  /** Start at a stage: later stages open the cave and skip the chatter already behind them. */
  private begin(stage:Stage) {
    const n=this.stages.indexOf(stage)
    this.spawn=starts[stage].map(([x,z])=>v(x,this.heightAt(x,z)+.64,z))
    this.checkpoint.copy(this.spawn[0])
    if(n>=1) for(const id of ['cave-dark','1a-photo','1a-mouth','1a-bridge','1a-inside']) this.deactivate(id)
    if(n>=2) this.deactivate('1b-enter')
    if(n===0) this.enter=async c=>{
      await c.setObjective('Explore the trailhead, then meet at the cave')
      await c.wait(1200)
      await c.bubble(1,'Last chance to pretend we just went hiking.')
      await c.hint('Three shiny rocks are hidden around here.',4500)
    }
  }
}
