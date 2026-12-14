import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { Kit } from '../world/Kit'
import { Trailhead } from '../world/Trailhead'

// Chapter 1 · Just a weekend trip. Tension 1 → 7: a sunny trailhead, a pretty stream
// grotto, then the smooth wall, the collapse and the only way on: down.

const S=T.MathUtils.smoothstep
const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)
// decals/glyphs.png: sun, mountains, river, lizard, human, temple, arrow up, eye
const GLYPH={sun:0,mountains:1,river:2,lizard:3,human:4,temple:5,up:6,eye:7}

/** 1a: the Trailhead with the story on top. */
export function caveMouth() {
  const a=new Trailhead()
  a.id='1a'
  a.chapter=1
  a.title='The cave mouth'
  const dark=a.deterrents.find(d=>d.id==='cave-dark')!
  dark.line=[1,'Group photo first! Nobody goes in without a "before" picture.']
  a.spot('collectible','1a-ledge',v(9,4.05,4.5))
  a.spot('collectible','1a-step',v(-6,2.45,12.5))
  a.spot('collectible','1a-pond',v(-12,-.12,4))
  a.spot('photo','1a-photo',v(-2.5,a.heightAt(-2.5,-13)+.05,-13),{label:'Before we went in',script:async c=>{
    await c.deactivate('cave-dark')
    await c.setObjective('Head into the cave')
    await c.bubble(1,'Perfect. Our "before" picture.')
    await c.bubble(3,'Headlamps on, everyone.')
  }})
  a.volume('1a-bridge',v(0,1,8.5),v(4,3,1.5),async c=>{
    await c.bubble(1,'Last one across gets the wet socks!')
  })
  a.volume('1a-mouth',v(0,1,-11),v(9,3,2.5),async c=>{
    await c.bubble(2,'The villagers say nobody has ever mapped the bottom.')
    await c.bubble(3,'Did they try turning the map over?')
    await c.bubble(0,'Group photo before we go in!')
    await c.setObjective('Take a group photo in the ◉ ring')
  })
  a.volume('1a-exit',v(0,1.5,-26),v(3.3,2.5,1.6),async c=>{await c.gotoArea('1b')},
    {when:f=>f.has('photo:1a-photo')})
  a.enter=async c=>{
    await c.setObjective('Explore the trailhead, then meet at the cave')
    await c.wait(1200)
    await c.bubble(1,'Last chance to pretend we just went hiking.')
    await c.hint('Three shiny rocks are hidden around here.',4500)
  }
  return a
}

function grotto(x:number,z:number) {
  const lane=1-S(Math.abs(x),2.4,3.6)
  const sides=S(Math.abs(x),13,18.5)*10
  const ends=S(Math.abs(z),29.5,34)*10*(1-lane)
  const channel=-1.75*(1-S(Math.abs(z),2.4,3.6))*(1-.8*S(x,7,12))
  const pool=-1.4*(1-S(Math.hypot(x+10,z+12),2.8,4.2))
  const flat=S(Math.hypot(x+8.5,z-20),5,7)
  const bumps=.22*Math.sin(x*.55+1)*Math.cos(z*.47)*flat
  return Math.max(sides,ends)+Math.min(channel,pool)+bumps
}

/** Shared cave dressing: hanging stalactites, wall boulders, glowing crystals. */
function dress(k:Kit,o:{width:number,depth:number,crystals:number[][],stalactites:number,boulders:number[][]}) {
  const hang:T.Matrix4[]=[]
  for(let i=0;i<o.stalactites;i++) {
    const x=(k.random()-.5)*o.width,z=(k.random()-.5)*o.depth,s=.5+k.random()*.9
    hang.push(new T.Matrix4().makeScale(s,s*(1+k.random()),s).setPosition(x,k.heightAt(x,z)+7.5+k.random()*2.5,z))
  }
  k.instances(new T.ConeGeometry(.5,3,7).rotateX(Math.PI).translate(0,-1.5,0),k.rock,hang)
  const stones=o.boulders.map(([x,z,s])=>{
    k.physics.fixed(R.ColliderDesc.ball(s*.92).setTranslation(x,k.heightAt(x,z),z))
    return new T.Matrix4().makeScale(s,s*.8,s).setPosition(x,k.heightAt(x,z),z)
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

/** 1b: a cold stream with stepping stones, a crawlspace, a calm pool. */
export class StreamGrotto extends Kit {
  constructor() {
    super()
    this.id='1b'
    this.chapter=1
    this.title='The stream grotto'
    this.music='explore'
    this.ambient='water'
    this.cave()
    this.terrain(grotto,{width:40,depth:70,cols:80,rows:140,base:'rock_cave',blend:'sand_wet',
      paint:(_x,_z,y,c)=>{c.setRGB(.9,.94,1);return S(y,.5,2.2)}})
    this.spawn=[[0,29],[-1.2,30.2],[1.2,30.2],[0,31.4]].map(([x,z])=>v(x,this.heightAt(x,z)+.64,z))
    this.bounds([[-19,-34.5],[19,-34.5],[19,34.5],[-19,34.5]])
    this.killY=-8
    // The stream: a current sweeps anyone who falls in down to the shallows in the east.
    this.pool(0,0,34,6.6,-.55,v(1.6,0,0),0x3fc6d8)
    for(const z of [3,1.5,0,-1.5,-3]) {
      this.physics.fixed(R.ColliderDesc.cylinder(1,.82).setTranslation(-4,-1,z))
      this.rocks.push(new T.CylinderGeometry(.82,.95,2,12).translate(-4,-1,z))
    }
    // A calm pool for the photo.
    this.pool(-10,-12,8.4,8.4,-.5,undefined,0x4fe0e8)
    // The nook behind a crawlspace: walls, then a low slab only a crouch fits under.
    this.wall(-10.5,1.4,16.5,9,3.2,1)
    this.wall(-10.5,1.4,23.5,9,3.2,1)
    this.wall(-6,1.4,17.75,2.6,3.2,2.5)
    this.wall(-6,1.4,22.25,2.6,3.2,2.5)
    this.wall(-6,2.015,20,2.6,1.97,2)
    this.glow(-11.5,1,21,0x7dffb0,4,7)
    // A ledge only a boost reaches, and a stone someone cut very precisely.
    this.ledge(10,3.3,-17,6,4)
    this.boost(10,-13.5)
    const cut=this.block(-2.9,1.3,-29.5,1.4,2.6,1.4,this.art.toon(0xe2dccd,'plaster'))
    cut.mesh.castShadow=false
    this.decal('glyphs',-2.9,1.6,-28.78,.9,.9,0,GLYPH.eye,8,1,0xffe3a0)
    dress(this,{width:26,depth:60,stalactites:40,crystals:[[12.5,-24],[-14,-4],[7,23]],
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
      await c.setObjective('Go through the tunnel')
    })
    this.volume('1b-exit',v(0,1.5,-32.6),v(3,2.5,1.2),async c=>{await c.gotoArea('1c')})
    this.enter=async c=>{
      await c.setObjective('Follow the stream deeper')
      await c.bubble(2,'Whoa. Our lights barely reach the ceiling.')
      await c.bubble(0,'Stick together, everyone.')
    }
    this.finish()
  }
}

function chamber(x:number,z:number) {
  const lane=1-S(Math.abs(x),1.8,3)
  const sides=S(Math.abs(x),10,14)*10
  const back=S(-z,10.5,13)*12
  const front=S(z,8,11)*10*(1-lane)
  const end=S(z,21,23.5)*10
  const pit=Math.abs(x-6)<1.6 && Math.abs(z+2)<1.6
  const bumps=pit?0:.15*Math.sin(x*.7)*Math.cos(z*.6)
  return Math.max(sides,back,front,end)+(pit?-9:0)+bumps
}

/** 1c: the smooth wall, the collapse and the floor that gives way. */
export class SmoothWall extends Kit {
  constructor() {
    super()
    this.id='1c'
    this.chapter=1
    this.title='The smooth wall'
    this.music=''
    this.ambient='cave'
    this.cave(0x0a1519,.045,1.25)
    this.terrain(chamber,{width:30,depth:50,cols:120,rows:200,base:'rock_cave',blend:'sand_wet',
      paint:(_x,_z,y,c)=>{c.setRGB(.86,.88,.92);return S(Math.abs(y),.4,1.8)}})
    this.spawn=[[0,19],[-1,20.3],[1,20.3],[0,21.5]].map(([x,z])=>v(x,this.heightAt(x,z)+.64,z))
    this.bounds([[-14,-14],[14,-14],[14,24],[-14,24]])
    this.killY=-14
    // The wall: far too smooth, with a tablet of carvings and glyphs all the way up.
    // No texture: it is unnervingly, perfectly smooth.
    this.block(0,4,-10.9,14,8,1.2,this.art.toon(0xcfc8b8))
    this.decal('carved_wall',0,3.6,-10.27,4.4,4.06)
    const glyphs:[number,number,number][]=[[-5.2,2,GLYPH.sun],[-4.1,5.6,GLYPH.river],[4.6,2.4,GLYPH.temple],
      [5.3,5.9,GLYPH.up],[-2.9,6.6,GLYPH.eye],[3,6.9,GLYPH.mountains],[-6,4,GLYPH.lizard],[6.2,4.2,GLYPH.lizard]]
    for(const [x,y,frame] of glyphs) this.decal('glyphs',x,y,-10.27,.9,.9,0,frame,8,1,0xfff0c8)
    // Four little people holding hands, at eye level.
    for(let i=0;i<4;i++) this.decal('glyphs',-1.05+i*.7,1.25,-10.26,.62,.62,0,GLYPH.human,8,1,0xfff0c8)
    // Rubble that will seal the tunnel back to the surface.
    const rubble:T.Object3D[]=[],blocks:R.Collider[]=[]
    for(const [x,y,z,s] of [[-1.4,1.1,9.6,1.5],[1.5,1.2,9.9,1.6],[0,2.7,9.8,1.4],[0,.9,11.2,1.3],[-.2,1,8.4,1.1],[2.6,2.2,9.2,1.2],[-2.6,2.3,9.4,1.2]]) {
      const m=new T.Mesh(this.boulder(),this.rock)
      m.position.set(x,y,z)
      m.scale.setScalar(s)
      this.scene.add(m)
      rubble.push(m)
      blocks.push(this.physics.fixed(R.ColliderDesc.ball(s*.95).setTranslation(x,y,z)))
    }
    this.name('rubble',blocks,rubble,true)
    // A plug of floor over a deep shaft: it drops away after the collapse.
    const plug=this.block(6,-.28,-2,3.8,.6,3.8)
    this.name('floor-plug',[plug.collider],[plug.mesh])
    dress(this,{width:20,depth:30,stalactites:26,crystals:[[-7,-8],[7.5,-8.5],[-8,12]],
      boulders:[[-9,2,1.8],[9.5,6,2],[8,-6,1.3]]})
    this.spot('collectible','1c-crystals',v(-8.5,this.heightAt(-8.5,-5)+.35,-5))
    this.spot('collectible','1c-boulder',v(9.5,this.heightAt(9.5,6)+2.05,6))
    this.volume('1c-near',v(0,1,-4.5),v(8,3,2),async c=>{await c.bubble(0,'These marks go all the way up.')})
    this.volume('1c-down',v(6,-5,-2),v(1.5,2.5,1.5),async c=>{await c.gotoArea()},{when:f=>f.has('collapsed')})
    this.spot('examine','1c-wall',v(0,1.1,-8.8),{label:'Trace the carvings',radius:2.6,script:async c=>{
      await c.lock(true)
      await c.gather({x:0,y:0,z:-7.2})
      await c.emote(0,'point')
      await c.caption('Perfectly smooth. Except for these tiny carvings…',3200)
      await c.bubble(3,'Four little people. Holding hands?')
      await c.sfx('rumble')
      await c.shake(1800,.12)
      await c.face(1,'surprised')
      await c.bubble(1,'Did the ground just…',1500)
      await c.sfx('collapse')
      await c.shake(3800,.5)
      await c.debris({x:0,y:0,z:-1,width:16,height:7,depth:12},true)
      for(let i=0;i<4;i++) await c.ragdoll(i)
      await c.spawn({id:'rubble',kind:'rubble',at:{x:0,y:0,z:10}})
      await c.wait(1500)
      await c.panel('collapse',2400)
      await c.setFlag('collapsed')
      await c.pan({x:0,y:2.8,z:2},{x:0,y:1.4,z:10},900)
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
    this.enter=async c=>{
      await c.setObjective('Check out the smooth wall')
      await c.bubble(1,'It got really quiet in here.')
    }
    this.finish()
  }
}
