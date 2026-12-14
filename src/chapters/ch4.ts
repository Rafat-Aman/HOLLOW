import * as T from 'three'
import { Kit, type PathPoint } from '../world/Kit'
import type { ScriptContext } from '../game/systems/Script'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { texture } from '../render/Art'
import { Town } from '../world/Town'
import { fbm, noise2 } from '../world/noise'

// Chapter 4 · The hidden civilization. Tension 6 → 7: awe, then apprehension. From hiding the
// friends watch a living town of lizard people, find the mural that shows a way home, see guards
// capture an animal, and decide to stay hidden. One huge cavern, walked toward −z along its west
// side (x −44 … −16): the ridge (z > −44) → the farm terraces (−44 … −100) → the yard (z < −100).
// The town fills the middle and east of the cavern floor (−12) and is scenery.

const S=T.MathUtils.smoothstep
const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)

/** Ground height anywhere in Chapter 4 (world coordinates). */
export function chapter4Height(x:number,z:number) {
  // The smoke tunnel out of Chapter 3.
  if(z>-12) return .08*noise2(x*.9,z*.9)*S(z,0,2)
  // Under the overlook block (its top is 0).
  if(x>-16 && x<10 && z>-22) return -.5
  const town=-12+.15*fbm(x*.08,z*.08,2)*S(x,-10,-6)
  if(x>=-14) return town
  // The west band: level with the overlook, then a long ramp down to the farms.
  const band=-12*S(-z,24,64)+.08*noise2(x*.3,z*.3)
  return band+(town-band)*S(x,-16,-14)
}
const PASSAGE:PathPoint[]=[
  [0,4,0,1.8,2.6],[0,-6,0,2,2.8],[0,-11,-1,6,6],[0,-16,-12,50,34],[0,-60,-12,52,34],
  [0,-110,-12,52,32],[0,-150,-12,50,30],[0,-175,-12,30,20],[0,-186,-12,10,10],
]
/** The friends' side of the cavern ends here: the town is on the other side. */
const EDGE=[[10,-10.5],[10,-22.3],[-15.6,-22.3],[-15.6,-64],[-13.4,-66],[-13.4,-138.5],[-52,-138.5]]
export type Stage='4a'|'4b'|'4c'
const starts:Record<Stage,number[][]>={
  '4a':[[0,1.5],[-.7,2.5],[.7,2.5],[0,3.4]],
  '4b':[[-30,-46],[-31,-45],[-29,-45],[-30,-44.4]],
  '4c':[[-30,-101],[-31,-100],[-29,-100],[-30,-99.4]],
}
const moods=[
  {fog:new T.Color(0x0e1014),density:.04,fill:1.3},
  {fog:new T.Color(0x2a2232),density:.0085,fill:2.6},
]
interface Actor {sprite:T.Sprite,map:T.Texture,cols:number,walk:number[],p:T.Vector3,from:T.Vector3,to:T.Vector3,flip:boolean}

/** Chapter 4, started at a stage: '4a' the ridge, '4b' the terraces, '4c' the yard. */
export class Chapter4 extends Kit {
  private fog=new T.FogExp2(0x0e1014,.04)
  private fill=new T.HemisphereLight(0xffe2b8,0x3a3550,1.3)
  private town=new Town(this)
  private capture?:{start:number,grazer:Actor,captors:Actor[],net:T.Mesh}
  private captureStart=-1
  private clock=0
  constructor(stage:Stage) {
    super()
    this.id=stage
    this.chapter=4
    this.title='The hidden civilization'
    this.music=''
    this.ambient='town'
    this.killY=-40
    this.stages=['4a','4b','4c']
    // One open cavern: every zone sees the others (zones only switch sound and saves).
    this.zones=[
      {id:'ridge',near:['terraces','yard'],music:'',ambient:'town'},
      {id:'terraces',near:['ridge','yard'],music:'town',ambient:'town',stage:'4b'},
      {id:'yard',near:['ridge','terraces'],music:'',ambient:'town',stage:'4c'},
    ]
    this.scene.fog=this.fog
    this.scene.background=new T.Color(0x0e1014)
    this.scene.add(this.fill)
    const band={base:'rock_cave',blend:'sand_wet',paint:(x:number,z:number,_y:number,c:T.Color)=>{c.setRGB(.9,.86,.84);return .55+.45*noise2(x*.2,z*.2)}}
    this.zone('ridge')
    this.terrain(chapter4Height,{base:'rock_cave',blend:'sand_wet',x:0,z:-4,width:14,depth:16,cols:28,rows:32,
      paint:(_x,_z,_y,c)=>{c.setRGB(.86,.86,.9);return .8}})
    this.terrain(chapter4Height,{...band,x:-30,z:-28,width:36,depth:32,cols:36,rows:32})
    this.ridgeZone()
    this.zone('terraces')
    this.terrain(chapter4Height,{...band,base:'forest_floor',blend:'moss',x:-30,z:-72,width:36,depth:56,cols:36,rows:56,
      paint:(x,z,_y,c)=>{c.setRGB(.78,.82,.78);return S(-z,60,70)*(.5+.5*noise2(x*.2,z*.2))}})
    this.terracesZone()
    this.zone('yard')
    this.terrain(chapter4Height,{...band,base:'town_stone',blend:'sand_wet',x:-30,z:-143,width:36,depth:86,cols:36,rows:86})
    this.yardZone()
    this.everywhere()
    this.terrain(chapter4Height,{base:'town_stone',blend:'sand_wet',x:19,z:-99,width:62,depth:174,cols:31,rows:87,
      paint:(x,z,_y,c)=>{c.setRGB(.95,.9,.84);return .45+.55*S(Math.abs(x-10),3,5)*S(Math.abs(z+118),3,5)*S(Math.hypot(x-10,z+60),11,13)}})
    this.buildTown()
    this.tube(PASSAGE,{cap:true,rough:.1,strata:.04,step:1.6,arc:52,drips:.12,maxRough:1.6})
    this.bounds(EDGE,true)
    this.begin(stage)
    this.finish()
  }
  zoneAt(p:T.Vector3) {return p.z>-44?'ridge':p.z>-100?'terraces':'yard'}

  // ---- 4a: the tunnel, the overlook, the ridge ----------------------------------------------
  private ridgeZone() {
    // The way back is closed: Chapter 3's lake is behind the friends.
    this.wall(0,1.4,4.6,5,3.2,1.2)
    this.spot('collectible','4a-tunnel',v(1.2,.3,-4))
    // The overlook: a flat-topped rock 12 m over the town, with a low lip of rocks.
    this.wall(-3,-6.05,-16.5,26,12.1,11)
    for(const [x,z,w,d] of [[-12,-22,6,1.6],[-4,-22.2,5,1.4],[5,-22,6,1.6],[10,-17,1.6,8]]) this.crag(x,.1,z,w,1,d,{rough:.35})
    // The cliff under the band's edge, its top a parapet; the ramp runs down beside it.
    for(let z=-22;z>-66;z-=8) {
      const top=chapter4Height(-20,z-4)+.7
      this.crag(-15,(top-12.5)/2,z-4,2.6,top+12.5,8.6,{rough:.3})
    }
    // A shelf high on the west wall: only a friend's throw gets you there.
    const shelf=chapter4Height(-40,-30)+3.6
    this.ledge(-41,shelf,-30,4,3)
    this.boost(-41,-27.4)
    this.spot('collectible','4a-ledge',v(-41,shelf+.35,-31.5))
    this.spy('4a-market','Watch the market',-18.5,-27,v(-17,4,-27),v(10,-11,-60),async c=>{
      await c.bubble(2,'They\'re selling… glowing fruit.')
      await c.bubble(1,'I would buy that.')
      await c.bubble(3,'With what? Our phones?')
    })
    this.spy('4a-kids','Watch the children',-18.5,-38,v(-17,2,-38),v(0,-11,-48),async c=>{
      await c.bubble(0,'Those are kids. Playing tag.')
      await c.bubble(3,'They cheat at tag exactly like we do.')
    })
    this.spy('4a-carts','Watch the carts',-18.5,-52,v(-17,-3,-54),v(10,-11,-118),async c=>{
      await c.bubble(1,'They\'re mining crystals. Like the ones in the gallery.')
      await c.bubble(2,'Those tools we found were THEIRS.')
    })
    this.volume('4a-reveal',v(-3,.9,-18.5),v(12,1.5,1.2),async c=>{
      await c.lock(true)
      await c.playMusic('town',2)
      await c.shot(v(-2,2.6,-21),v(8,-4,-150),2600)
      await c.caption('…',2600)
      await c.bubble(2,'They\'re… people.')
      await c.bubble(3,'LIZARD people.')
      await c.shot(v(-6,1.8,-21),v(10,-11,-60),2200)
      await c.bubble(1,'With a MARKET.')
      await c.bubble(0,'Nobody move. Nobody make a sound.')
      await c.follow()
      await c.lock(false)
      await c.setObjective('Stay out of sight')
      await c.hint('Follow the ridge (west), away from the edge.',4500)
    })
  }
  /** A place to crouch and watch: an `examine` spot whose script shows the view first. */
  private spy(id:string,label:string,x:number,z:number,eye:T.Vector3,target:T.Vector3,talk:(c:ScriptContext)=>Promise<void>) {
    this.spot('examine',id,v(x,this.heightAt(x,z)+.9,z),{label,radius:2.2,script:async c=>{
      await c.lock(true)
      await c.shot(eye,target,1800)
      await talk(c)
      await c.follow()
      await c.lock(false)
    }})
  }

  // ---- 4b: the terraces and the mural ---------------------------------------------------------
  private terracesZone() {
    this.spot('collectible','4b-ramp',v(-43,this.heightAt(-43,-48)+.35,-48))
    // The old quarry face, with the mural carved into it.
    this.wall(-46.5,-6.5,-68,5,11,15)
    const mural=new T.Mesh(new T.PlaneGeometry(9.6,6.4),new T.MeshLambertMaterial({map:texture('mural',()=>{},1024,683),
      polygonOffset:true,polygonOffsetFactor:-2}))
    mural.position.set(-43.93,-12+4.6,-68)
    mural.rotation.y=Math.PI/2
    this.add(mural)
    this.glow(-41,-9,-68,0xffc98a,5,12)
    this.spot('examine','4b-mural-look',v(-42,-11,-68),{label:'Look at the carving',radius:2.6,script:async c=>{
      await c.lock(true)
      await c.panel('mural',6000)
      await c.bubble(2,'It\'s a map. That\'s the town… and that\'s the SURFACE.')
      await c.bubble(0,'A passage. Straight up.')
      await c.bubble(1,'There\'s a way home.')
      await c.bubble(3,'Beyond the town. Of course it\'s beyond the town.')
      await c.lock(false)
      await c.setFlag('mural')
      await c.setObjective('Get past the town unseen')
    }})
    this.spot('collectible','4b-mural',v(-43,this.heightAt(-43,-61.5)+.35,-61.5))
    this.fields()
    // A low town wall between the fields and the streets, with lanterns.
    const stones:number[][]=[]
    for(let z=-66;z>-138;z-=6) if(z>=-112 || z<=-124) stones.push([-13.2,-12+.75,z-3,.8,1.5,6.2])
    this.boxes(stones,this.art.toon(0xbcae98,'town_stone'))
    for(const z of [-70,-90,-112,-124]) this.glow(-12.4,-9.6,z,0xffc36a,5,11)
    this.guard({path:[[-41,-84],[-19,-84]],speed:1.25,range:8.5,wait:2.4,look:.55})
    this.volume('4b-enter',v(-30,-6,-46),v(15,4,1.2),async c=>{
      await c.checkpoint(v(-30,this.heightAt(-30,-47)+.7,-47))
      await c.setObjective('Get down unseen')
      await c.bubble(1,'If they see us… we don\'t know what happens.')
    })
    this.volume('4b-fields',v(-30,-11,-68),v(15,3,1.2),async c=>{
      await c.checkpoint(v(-30,this.heightAt(-30,-68)+.7,-68))
      await c.bubble(0,'A guard. Get down!',1500)
      await c.hint('Crouch (C) in the crop rows. Cross the middle lane when the guard looks away.',6000)
    })
  }
  /** Rows of glowing fruit bushes along z with a lane across the middle: cover from the guard. */
  private fields() {
    const bushes:T.Matrix4[]=[],fruit:number[]=[],colors:number[]=[]
    const color=new T.Color()
    for(const x of [-40,-36,-32,-28,-24,-20]) {
      for(const [z0,z1] of [[-72,-82.6],[-85.4,-96]]) {
        this.wall(x,-12+.55,(z0+z1)/2,1.2,1.1,z0-z1,false)
        for(let z=z0-.4;z>z1;z-=.85) {
          const s=.55+this.random()*.25,y=this.heightAt(x,z)
          bushes.push(new T.Matrix4().compose(v(x+(this.random()-.5)*.25,y+.45,z),
            new T.Quaternion().setFromEuler(new T.Euler(0,this.random()*6,0)),v(s*1.15,s*1.25,s)))
          if(this.random()<.6) {
            fruit.push(x+(this.random()-.5)*1.2,y+.5+this.random()*.6,z+(this.random()-.5)*.6)
            color.set(this.random()<.5?0x7dffc8:0xffb35a)
            colors.push(color.r,color.g,color.b)
          }
        }
      }
    }
    const leaf=this.art.toon(0x2f6e5e,'moss')
    this.instances(new T.IcosahedronGeometry(1,1),leaf,bushes)
    const geo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(fruit,3))
      .setAttribute('color',new T.Float32BufferAttribute(colors,3))
    this.add(new T.Points(geo,new T.PointsMaterial({map:this.art.glow,size:.32,vertexColors:true,transparent:true,
      depthWrite:false,blending:T.AdditiveBlending})))
    this.glow(-30,-10.5,-80,0x7dffc8,4,10)
    this.spot('collectible','4b-rows',v(-38,this.heightAt(-38,-94)+.35,-94))
  }

  // ---- 4c: the yard -----------------------------------------------------------------------------
  private yardZone() {
    const wood=this.art.toon(0xc79562,'wood')
    // Crate stacks and barrels: cover along the way to the drain.
    // Stacks north and south of the lane the yard guard walks (z −117), none on it; a parked cart.
    const crates:number[][]=[]
    for(const [x,z,w,h,d] of [[-38.5,-106,2.2,1.3,1.6],[-34,-112,1.6,1.9,1.6],[-41,-112.5,1.6,1.3,1.6],[-28,-108,1.4,1.3,1.4],
      [-37.5,-122,2.4,1.3,1.4],[-33,-127,1.4,2.2,1.4],[-40.5,-127,1.6,1.3,1.6],[-24,-123,2,1.3,1.4]] as number[][]) {
      crates.push([x,this.heightAt(x,z)+h/2,z,w,h,d,this.random()*.3-.15])
    }
    crates.push([-30.5,this.heightAt(-30.5,-131)+.5,-131,1.1,.8,1.5,.2])
    this.boxes(crates,wood)
    for(const [x,z] of [[-26,-127],[-26,-104],[-43,-108]]) this.prop('crate',x,z)
    this.spot('collectible','4c-cart',v(-30.5,this.heightAt(-30.5,-131)+1.3,-131))
    this.spot('collectible','4c-crates',v(-36,this.heightAt(-36,-119.5)+.35,-119.5))
    // Guards: one at the gate post sweeping the yard, one walking the lane across it.
    this.guard({path:[[-15.8,-118]],yaw:-Math.PI/2,look:.95,range:9})
    this.guard({path:[[-43,-117],[-21,-117]],speed:1.15,range:8,wait:2.6,look:.55})
    this.deterrent('4c-gate',v(-15,-11,-118),v(2,3,5),v(-3,0,0),[1,'Not through the gate. Too many of them.'])
    for(const z of [-115.4,-120.6]) this.glow(-13.4,-9.4,z,0xffc36a,6,12)
    // The drain: a round grate low in the west wall.
    this.wall(-47,-8,-132,5,9,7)
    const grate=new T.Group()
    grate.add(new T.Mesh(new T.CircleGeometry(1.15,24),new T.MeshBasicMaterial({color:0x07090a})))
    const metal:T.BufferGeometry[]=[new T.TorusGeometry(1.15,.1,6,24).toNonIndexed()]
    for(let i=-2;i<=2;i++) metal.push(new T.CylinderGeometry(.05,.05,2.2*Math.sqrt(1-(i/2.6)**2),6).translate(i*.42,0,.04).toNonIndexed())
    grate.add(new T.Mesh(mergeGeometries(metal),this.art.toon(0x5d554c,'bronze')))
    grate.position.set(-44.42,this.heightAt(-44,-132)+1,-132)
    grate.rotation.y=Math.PI/2
    this.add(grate)
    this.spot('collectible','4c-drain',v(-42.6,this.heightAt(-42.6,-135.5)+.35,-135.5))
    this.makeCapture()
    this.effect('capture',()=>{this.captureStart=this.clock})
    this.volume('4c-enter',v(-30,-11,-101),v(15,3,1.2),async c=>{
      await c.checkpoint(v(-30,this.heightAt(-30,-101)+.7,-101))
      await c.lock(true)
      await c.shot(v(-32,-7.5,-104),v(-17,-11.5,-115),2000)
      await c.remove('capture')
      await c.wait(3200)
      await c.bubble(2,'Something wandered in. Look.')
      await c.wait(1500)
      await c.bubble(2,'They\'re catching it.')
      await c.bubble(3,'Poor thing…')
      await c.wait(1200)
      await c.bubble(0,'What would they do to us?')
      await c.bubble(1,'Let\'s not find out.')
      await c.follow()
      await c.lock(false)
      await c.setObjective('Find a way in. Stay hidden.')
      await c.hint('Keep to the wall. The guards\' light shows where they look.',5000)
    })
    this.spot('examine','4c-drain-look',v(-43.2,this.heightAt(-43.2,-132)+1,-132),{label:'Look at the grate',radius:2.2,script:async c=>{
      await c.lock(true)
      await c.bubble(0,'An old drain. It goes under the town.')
      await c.bubble(3,'It smells like… everything.')
      await c.bubble(2,'Under the town is still past the town.')
      await c.caption('They decided to stay hidden. For now.',3400)
      await c.lock(false)
      await c.gotoArea()
    }})
  }
  /** The wandering grazer and its captors (two guards and a net), played by `update`. */
  private makeCapture() {
    const actor=(key:string,cols:number,walk:number[],w:number,h:number,sheet:[number,number],from:T.Vector3):Actor=>{
      const map=texture(key,()=>{},sheet[0],sheet[1])
      map.repeat.set(1/cols,1)
      const sprite=new T.Sprite(new T.SpriteMaterial({map,alphaTest:.4}))
      sprite.scale.set(w,h,1)
      sprite.visible=false
      this.add(sprite)
      return {sprite,map,cols,walk,p:from.clone(),from:from.clone(),to:from.clone(),flip:false}
    }
    const y=-12
    const grazer=actor('grazer',3,[1,2],2.2,1.65,[576,144],v(-4,y,-118))
    const captors=[actor('lizard_guard',6,[1,2,3,4],1.5,2,[864,192],v(-4,y,-120.5)),
      actor('lizard_guard',6,[1,2,3,4],1.5,2,[864,192],v(-4,y,-115.5))]
    const net=new T.Mesh(new T.SphereGeometry(1.25,10,6,0,Math.PI*2,0,Math.PI/2),
      new T.MeshBasicMaterial({color:0xd8c49a,wireframe:true,transparent:true,opacity:.9}))
    net.visible=false
    this.add(net)
    this.capture={start:0,grazer,captors,net}
  }
  update() {
    this.clock+=1/60
    const c=this.capture
    if(!c || this.captureStart<0) return
    const t=this.clock-this.captureStart
    const y=-12
    // Waypoints by time: wander in, get cornered and netted, be led out through the gate.
    const legs:[Actor,number,number,T.Vector3,T.Vector3][]=[
      [c.grazer,0,5,v(-4,y,-118),v(-20,y,-113.5)],
      [c.captors[0],2.5,7,v(-4,y,-120.5),v(-18.2,y,-115.6)],
      [c.captors[1],3,7,v(-4,y,-115.5),v(-21.5,y,-111.4)],
      [c.grazer,9,15,v(-20,y,-113.5),v(-3,y,-117.5)],
      [c.captors[0],9,15,v(-18.2,y,-115.6),v(-2,y,-119.5)],
      [c.captors[1],9.3,15.3,v(-21.5,y,-111.4),v(-4,y,-116)],
    ]
    for(const a of [c.grazer,...c.captors]) {
      a.sprite.visible=t<15.5
      // The latest leg that has begun (or the first one, waiting at its start).
      const mine=legs.filter(l=>l[0]===a)
      const leg=mine.filter(l=>l[1]<=t).pop()??mine[0]
      const [,t0,t1,from,to]=leg
      a.p.lerpVectors(from,to,S(t,t0,t1))
      a.from.copy(from)
      a.to.copy(to)
    }
    c.net.visible=t>7 && t<15.5
    if(c.net.visible) {
      c.net.position.copy(c.grazer.p).add(v(0,.02,0))
      c.net.scale.setScalar(Math.min(1,(t-7)*3))
    }
  }
  draw(alpha:number,t:number,eye:T.Vector3,player:T.Vector3) {
    super.draw(alpha,t,eye,player)
    const a=S(-player.z,8,16)
    const [tunnel,cavern]=moods
    this.fog.color.copy(tunnel.fog).lerp(cavern.fog,a)
    this.fog.density=tunnel.density+(cavern.density-tunnel.density)*a
    ;(this.scene.background as T.Color).copy(this.fog.color)
    this.fill.intensity=tunnel.fill+(cavern.fill-tunnel.fill)*a
    this.town.draw(t,eye,player)
    const c=this.capture
    if(c && this.captureStart>=0) {
      const right=new T.Vector3().subVectors(player,eye).setY(0).normalize()
      right.set(-right.z,0,right.x)
      for(const actor of [c.grazer,...c.captors]) {
        const dir=new T.Vector3().subVectors(actor.to,actor.from)
        const moving=actor.p.distanceTo(actor.to)>.05 && actor.p.distanceTo(actor.from)>.05
        const height=actor.sprite.scale.y
        actor.sprite.position.set(actor.p.x,actor.p.y+height/2-.05,actor.p.z)
        const flip=dir.dot(right)<0
        const frame=moving?actor.walk[Math.floor(t*6)%actor.walk.length]:0
        actor.map.repeat.x=(flip?-1:1)/actor.cols
        actor.map.offset.x=(frame+(flip?1:0))/actor.cols
      }
    }
  }

  // ---- the town (scenery) -------------------------------------------------------------------------
  private buildTown() {
    const town=this.town
    // Houses along an avenue to the temple and a main street with the rail, kept clear of both,
    // the market square and the temple grounds.
    const houses:[number,number,number,number][]=[]
    let tries=0
    while(houses.length<64 && tries++<1500) {
      const x=-7+this.random()*55,z=-26-this.random()*130,s=.9+this.random()*.8
      const r=2.2*s+1.2
      if(Math.abs(x-10)<4+r || Math.abs(z+118)<4+r) continue
      if(Math.hypot(x-10,z+60)<12+r || (Math.abs(x-8)<17+r && z<-133+r)) continue
      if(x<-8+r*.5 || x>48-r) continue
      if(houses.some(([a,b,t])=>Math.hypot(x-a,z-b)<2.2*t+r+.6)) continue
      // Face the nearest street.
      const yaw=Math.abs(x-10)<Math.abs(z+118)?(x<10?Math.PI/2:-Math.PI/2):(z>-118?Math.PI:0)
      houses.push([x,z,s,yaw+(this.random()-.5)*.5])
    }
    town.houses(houses)
    const lamps:[number,number][]=[]
    for(let z=-30;z>-136;z-=9) lamps.push([6.5,z],[13.5,z-4.5])
    for(let x=-6;x<46;x+=9) lamps.push([x,-114.5],[x+4.5,-121.5])
    for(let i=0;i<8;i++) lamps.push([10+Math.sin(i*.785)*11.5,-60+Math.cos(i*.785)*11.5])
    town.lanterns(lamps)
    town.market(10,-60)
    const top=town.temple(8,-156,1)
    town.shaft(8,-156,top-2,17,3)
    town.rail([-12,-118],[46,-118])
    town.chimneys([[24,-40,7],[34,-96,8],[-2,-132,6]])
    town.people([
      [[8,-28],[12,-28],[12,-138],[8,-138]],
      [[-8,-116.5],[46,-116.5],[46,-119.5],[-8,-119.5]],
      [[4,-54],[16,-54],[16,-66],[4,-66]],
      [[2,-60],[10,-52],[18,-60],[10,-68]],
      [[20,-80],[36,-80],[36,-100],[20,-100]],
    ],24,[[-2,-46],[26,-70],[30,-108]],[[[6,-30],[6,-140]],[[-6,-114],[44,-114]]])
    town.finish()
  }

  /** Start at a stage: later stages skip the chatter already behind them. */
  private begin(stage:Stage) {
    const n=this.stages.indexOf(stage)
    this.spawn=starts[stage].map(([x,z])=>v(x,this.heightAt(x,z)+.64,z))
    this.checkpoint.copy(this.spawn[0])
    if(n>=1) for(const id of ['4a-reveal']) this.deactivate(id)
    if(n>=2) for(const id of ['4b-enter','4b-fields']) this.deactivate(id)
    if(n===0) this.enter=async c=>{
      await c.setObjective('Find the fire')
      await c.bubble(2,'Smoke, then fire, then people. Right?')
      await c.bubble(3,'…Right?')
    }
    if(n===1) this.enter=async c=>{await c.setObjective('Get down unseen')}
    if(n===2) this.enter=async c=>{await c.setObjective('Find a way in. Stay hidden.')}
  }
}
