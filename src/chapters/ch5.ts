import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { STEP } from '../config'
import type { ScriptContext } from '../game/systems/Script'
import { Group } from '../physics/World'
import { texture } from '../render/Art'
import { Companion, type Waypoint } from '../world/Companion'
import type { Actor } from '../world/Guard'
import { Kit, Loose, type PathPoint } from '../world/Kit'
import { Town } from '../world/Town'
import { noise2 } from '../world/noise'

// Chapter 5 · Strangers in the streets. Out of the drain, across (or over) the market,
// then behind the warehouses with Sketch. North is +z.
const S=T.MathUtils.smoothstep
const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)

export function chapter5Height(_x:number,z:number) {
  return -4+4*S(-z,26,34)
}
const PASSAGE:PathPoint[]=[
  [0,4,-4,2.2,3],[0,-12,-4,2.2,3],[0,-26,-4,2.4,3.2],[0,-31,-2,3,4],[0,-35,0,6,7],
  [0,-40,0,40,30],[0,-100,0,42,30],[0,-150,0,40,28],[0,-178,0,20,16],[0,-186,0,8,8],
]
export type Stage='5a'|'5b'|'5c'
const starts:Record<Stage,number[][]>={
  '5a':[[1.15,1.8],[-1.15,1.8],[1.15,3],[-1.15,3]],
  '5b':[[0,-36],[-1,-35],[1,-35],[0,-34.4]],
  '5c':[[12,-92],[13,-91],[11,-91],[12,-90.5]],
}
const moods=[
  {fog:new T.Color(0x0c1214),density:.05,fill:1.1},
  {fog:new T.Color(0x2a2232),density:.012,fill:2.4},
]
const route:Waypoint[]=[
  {x:14,z:-101},{x:14,z:-105,wait:'leader',wave:true},{x:24,z:-105},
  {x:32,z:-108,wait:'leader',wave:true},{x:32,z:-122,wait:'leader',wave:true},
  {x:32,z:-137,wait:'leader',wave:true},{x:32,z:-137,wait:6,wave:true},
  {x:32,z:-146},{x:28,z:-150,wait:'leader',wave:true},{x:21,z:-155,wait:'leader',wave:true},
  {x:15,z:-160},
]

export class Chapter5 extends Kit {
  private fog=new T.FogExp2(0x0c1214,.05)
  private fill=new T.HemisphereLight(0xffe2b8,0x3a3550,1.1)
  private town=new Town(this)
  private right=new T.Vector3()
  private shadow=new T.Mesh(new T.PlaneGeometry(2.2,1.4).rotateX(-Math.PI/2),this.art.shade)
  private passing=0
  private deck!:T.InstancedMesh
  private sketch!:Companion
  private entrance?:{from:T.Vector3,to:T.Vector3,time:number,duration:number}
  private wave=false
  private following=false
  private basket=new T.Group()
  private carrying=false
  private offer=new T.Mesh(new T.SphereGeometry(.14,10,8),new T.MeshBasicMaterial({color:0x89ffd2}))
  private eating=0
  private leaderX=0

  constructor(stage:Stage) {
    super()
    this.id=stage
    this.chapter=5
    this.title='Strangers in the streets'
    this.music=''
    this.ambient=stage==='5a'?'cave':'town'
    this.killY=-30
    this.stages=['5a','5b','5c']
    this.zones=[
      {id:'drain',near:['streets'],music:'',ambient:'cave'},
      {id:'streets',near:['drain','stores'],music:'',ambient:'town',stage:'5b'},
      {id:'stores',near:['streets'],music:'',ambient:'town',stage:'5c'},
    ]
    this.scene.fog=this.fog
    this.scene.background=this.fog.color
    this.scene.add(this.fill)
    const paving={base:'town_stone',blend:'sand_wet',width:80,cols:80,
      paint:(x:number,z:number,_y:number,c:T.Color)=>{
        const dust=S(-z,88,94)*(1-S(-z,102,108))
        c.setRGB(.94-.32*dust,.86-.31*dust,.8-.26*dust)
        return .74+.24*noise2(x*.3,z*.3)-.34*dust
      }}
    this.zone('drain')
    this.terrain(chapter5Height,{z:-15,width:10,depth:38,cols:20,rows:76,base:'town_stone',blend:'sand_wet',
      paint:x=>S(Math.abs(x),.4,1)})
    this.drainZone()
    this.zone('streets')
    this.terrain(chapter5Height,{...paving,z:-62,depth:56,rows:56})
    this.streetsZone()
    this.zone('stores')
    this.terrain(chapter5Height,{...paving,z:-138,depth:96,rows:96})
    this.storesZone()
    this.everywhere()
    this.buildTown()
    this.tube(PASSAGE,{cap:true,rough:.08,strata:.035,step:1.2,arc:48,drips:.09,maxRough:1.5})
    this.bounds([[-36,4],[36,4],[36,-172],[-36,-172]])
    this.begin(stage)
    this.finish()
  }
  zoneAt(p:T.Vector3) {return p.z>-34?'drain':p.z>-90?'streets':'stores'}

  // ---- 5a: under the town ----------------------------------------------------------------
  private drainZone() {
    this.wall(0,-2.5,4.5,5,3.5,1)
    this.pool(0,-11,1.3,30,-3.58,v(0,0,.38),0x448583)
    const brick:number[][]=[]
    for(const side of [-1,1]) {
      brick.push([side*1.25,-4,-11,1.2,.3,30])
      for(let i=0;i<20;i++) {
        const z=3.25-i*1.5
        // A missing stretch of brickwork leaves a little niche in the tunnel wall.
        if(side===-1 && Math.abs(z+19)<1.8) continue
        brick.push([side*1.98,-3.45,z,.5,1.4,1.48])
      }
    }
    this.boxes(brick,this.art.toon(0x88756c,'town_stone'))
    this.spot('collectible','5a-channel',v(0,-3.65,-11))
    this.spot('collectible','5a-alcove',v(-1.84,-3.48,-19))
    const metal:T.BufferGeometry[]=[],light:T.Matrix4[]=[]
    for(const z of [-8,-16,-24]) {
      for(let i=-3;i<=3;i++) metal.push(new T.BoxGeometry(.065,.09,1.65).translate(i*.24,-1.58,z))
      for(const side of [-1,1]) metal.push(new T.BoxGeometry(1.6,.1,.09).translate(0,-1.58,z+side*.8))
      light.push(new T.Matrix4().makeTranslation(0,-1.52,z))
      this.glow(0,-1.85,z,0xffc376,4,5)
      this.volume('5a-grate'+z,v(0,-3.2,z),v(2.4,1.5,.95),async c=>{
        this.shadow.position.z=z
        this.passing=1.15
        for(let i=0;i<3;i++) {
          await c.sfx('step')
          await c.wait(320)
        }
        if(z===-8) await c.bubble(0,"Someone's right above us.")
      })
    }
    this.instances(new T.PlaneGeometry(1.55,1.55).rotateX(Math.PI/2),new T.MeshBasicMaterial({
      color:0xffd69d,transparent:true,opacity:.78,blending:T.AdditiveBlending,depthWrite:false}),light)
    this.shadow.visible=false
    this.add(this.shadow)
    // The last grate has fallen forward beside the ramp.
    for(let i=-4;i<=4;i++) metal.push(new T.BoxGeometry(.07,.08,2.5).translate(3+i*.27,.08,-35.6))
    for(const side of [-1,1]) metal.push(new T.BoxGeometry(2.35,.12,.12).translate(3,.08,-35.6+side*1.22))
    this.add(new T.Mesh(mergeGeometries(metal),this.art.toon(0x574b40,'bronze')))
  }

  // ---- 5b: alleys, shrine and two ways across ----------------------------------------------
  private streetsZone() {
    this.volume('5b-enter',v(0,1,-36),v(36,3,1),async c=>{
      await c.checkpoint(v(0,.64,-36))
      await c.setObjective('Cross the town unseen')
      await c.bubble(2,"We're IN the town.")
      await c.bubble(1,'Inside the town is the opposite of hidden.')
    })
    const houses:[number,number,number,number][]=[[24,-54,1,0],[24,-70,1,Math.PI]]
    for(const x of [-30,-24,-18,-12,-6,6,12,18,30]) {
      houses.push([x,-42,1+this.random()*.4,Math.PI])
      if(x!==-18) houses.push([x,-54,1+this.random()*.4,0])
    }
    const [north,south]=this.town.houses(houses,{solid:true})
    const cloth=new T.MeshLambertMaterial({map:texture('hanging_cloth',()=>{}),alphaTest:.4,side:T.DoubleSide})
    this.instances(new T.PlaneGeometry(5,2),cloth,[-27,-15,9,15,27].map(x=>
      new T.Matrix4().makeTranslation(x,3.1,x===27?-54:-42)))
    this.glow(-8,2.5,-46,0xffc367,5,9)
    this.glow(21,2.5,-47,0xffc367,5,9)
    this.guard({path:[[-6,-49],[9,-49]],range:7.5,speed:1.35,wait:2,look:.55})
    this.volume('5b-hint',v(0,1,-50),v(36,4,1),async c=>{
      await c.hint('Throw something (grab F, click) to make the guard look away. Or find a way over.',6500)
    })
    this.wall(-10,1.3,-47,2.5,2.8,.7)
    this.decal('lore_tablet',-10,1.42,-46.62,2.2,2.2)
    this.spot('examine','5b-tablet',v(-10,1,-45.9),{label:'Read the tablet',radius:2,script:async c=>{
      await c.lock(true)
      await c.shot(v(-10,1.8,-43.9),v(-10,1.4,-47),700)
      await c.bubble(2,'The sun… and everything under it burning.')
      await c.bubble(0,"That's how they see the surface. The Burning World.")
      await c.bubble(3,'To be fair, I did get sunburnt on Friday.')
      await c.follow()
      await c.lock(false)
    }})
    this.spot('collectible','5b-shrine',v(-11.9,.38,-46.9))
    const crates=[
      [-2,.8,-44,2,1.6,2],[3,.66,-46,1.6,1.32,1.6],[0,.85,-52,2.6,1.7,1.6],
      [-15,.72,-51,2,1.44,1.5],[-28,.8,-56,1.6,1.6,1.7],[15,.7,-51,2,1.4,1.6],
      [-25,.8,-70,3,1.6,2],[-4,.75,-72,2.8,1.5,2],[8,.75,-76,2.8,1.5,2],
      [17,.85,-76,2,1.7,2],[10,.75,-88,2,1.5,1.7],[18,.85,-88,2.3,1.7,1.8],
    ]
    // Three 0.9 m rises each way. Top crate meets the outside of the cap at radius 2.1.
    for(const roof of [north,south]) for(let i=0;i<3;i++) {
      const h=.9*(3-i),dir=roof===north?1:-1
      crates.push([roof.x,h/2,roof.z+dir*(roof.radius+.95+1.9*i),2.5,h,1.9])
    }
    this.boxes(crates,this.wood)
    this.barrels([[-20,-49],[-21,-49],[4,-44],[14,-52],[-22,-70],[19,-76],[9,-89]])
    // Both summits are 3.395 m. Set the deck flush, with the pins over the gentle inner slopes.
    this.bridge(north.x,north.z-1.1,south.z+1.1,north.top-.08)
    // Keep the jointed bodies and interpolated transforms, draw all 23 planks together.
    this.deck=new T.InstancedMesh(this.planks[0].mesh.geometry,this.wood,this.planks.length)
    this.deck.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.add(this.deck)
    for(const plank of this.planks) plank.mesh.removeFromParent()
    this.spot('collectible','5b-roof',v(24,north.top+.35,-54))
    this.volume('5b-rooftop',v(24,4,-55),v(1.6,1.3,1.2),async c=>{
      await c.bubble(3,"I'm not looking down. I'm not looking down.")
    })
    this.volume('5b-wobble',v(24,4,-62),v(1.5,1.7,1),async c=>{await c.bubble(2,'Stop BOUNCING, Kai!')})
    this.market()
    this.volume('5b-across',v(0,2,-68.5),v(36,5,1.2),async c=>{
      await c.deactivate('5b-west')
      await c.deactivate('5b-east')
      await c.checkpoint(v(this.leaderX<0?-30:29,.65,-75))
      await c.setObjective('Find somewhere to hide')
      await c.bubble(0,'Somewhere quiet. Now.')
      await c.hint('Look for the lantern over the old storeroom door, east of the main warehouse.',5500)
    })
  }

  private market() {
    const counters:number[][]=[],awnings:T.Matrix4[]=[],colors=[0xe26858,0x64b1b0,0xffc765,0x9472be]
    for(const side of [-1,1]) for(let x=-14;x<=29;x+=6) {
      const z=-62+side*3.8
      counters.push([x,.48,z,3,.96,1])
      for(const sign of [-1,1]) counters.push([x+sign*1.4,1.15,z,.1,2.3,.1])
      awnings.push(new T.Matrix4().makeTranslation(x,2.3,z))
    }
    // An open stall at the west end. Leave the floor clear under the awning.
    for(const x of [-31,-28.2]) counters.push([x,1.15,-65.8,.12,2.3,.12])
    awnings.push(new T.Matrix4().makeTranslation(-29.6,2.3,-65.8))
    this.boxes(counters,this.wood)
    const canopy=this.instances(new T.ConeGeometry(1,.65,4).rotateY(Math.PI/4).scale(2.6,1,1.6),
      this.art.toon(0xffffff,'fabric'),awnings)
    awnings.forEach((_,i)=>canopy.setColorAt(i,new T.Color(colors[i%colors.length])))
    this.spot('collectible','5b-stall',v(-29.6,.35,-65.8))
    this.guard({path:[[-30,-62],[30,-62]],speed:1.6,range:7.5,wait:2,look:.65})
    this.guard({path:[[-26,-62]],yaw:0,range:12,look:1,angle:.72,speed:1.65})
    // A tumbling crate can spread its impact across several ticks and land silently.
    for(const [x,y] of [[-18,.53],[-19,.53],[-18,1.36]]) {
      const crate=this.prop('crate',x,-52,y)
      crate.motion.body.setAngularDamping(60)
      crate.motion.body.collider(0).setFriction(1.4)
    }
    this.crag(34.4,2,-62,8,6,10,{rough:.15})
    for(const side of [-1,1]) {
      this.deterrent('5b-market'+side,v(6,.9,-62+side*2.2),v(24,1.45,2.25),v(0,0,4*side),
        [1,'Too many of them. Find another way.'])
    }
    this.volume('5b-west',v(-19,1,-50),v(5,2,3),async c=>{await c.checkpoint(v(-19,.64,-46))})
    this.volume('5b-east',v(24,1,-46),v(3,2,1),async c=>{await c.checkpoint(v(24,.64,-44))})
  }

  // ---- 5c: warehouses and the old storeroom ------------------------------------------------
  private storesZone() {
    const walls:number[][]=[]
    // A row of hollow warehouses backs onto the old watercourse. Doors face north.
    const warehouse=(x:number,z:number,w:number,d:number,h:number,back=false)=>{
      for(const side of [-1,1]) {
        walls.push([x+side*(w/2-.2),h/2,z,.4,h,d])
        const face=z+side*(d/2-.2)
        if(side<0 && !back) walls.push([x,h/2,face,w,h,.4])
        else {
          const panel=w/2-1.8
          for(const end of [-1,1]) walls.push([x+end*(1.8+panel/2),h/2,face,panel,h,.4])
          walls.push([x,(h+2.6)/2,face,3.6,h-2.6,.4])
        }
      }
      walls.push([x,h+.2,z,w+.4,.4,d+.4])
    }
    warehouse(-28,-91,16,22,6)
    warehouse(-12,-92,16,20,7)
    warehouse(2.5,-96,13,12,5)
    warehouse(27.5,-95,17,14,6)
    warehouse(14,-98,10,8,4,true)
    warehouse(-20,-115,18,13,6)
    warehouse(3,-116,14,14,5)
    warehouse(21,-116,14,14,6)
    // Raised sides of the disused aqueduct leave a dry, sheltered bed between them.
    for(const x of [30,34]) for(let z=-110;z>=-138;z-=4) walls.push([x,.68,z,.54,1.36,3.98])
    this.boxes(walls,this.art.toon(0xba9f83,'town_stone'))
    this.boxes([
      [-17,.8,-79,2,1.6,1.5],[-6,.85,-79,2.6,1.7,2],[-27,.7,-85,1.5,1.4,1.5],
      [4,.68,-81,1.8,1.36,1.6],[20,.82,-81,2,1.64,2],[25,.76,-91,1.5,1.52,1.5],
      [12,.7,-96.7,1.55,1.4,1.35],[17.4,.52,-100,1.6,1.04,1.6],
      [9.8,1,-99,.16,2,.16],[9.8,.78,-101,.16,1.56,.16],[9.8,.6,-100,.75,.1,2.25],
      [21,.7,-107,2,1.4,1.6],[28,.8,-129,1.8,1.6,2],
      // Parked handcart.
      [-1,.68,-82,1.5,.68,2.3],[-1.5,.5,-80.2,.1,.1,1.5],[-.5,.5,-80.2,.1,.1,1.5],
    ],this.wood)
    this.instances(new T.CylinderGeometry(.48,.48,.15,12).rotateZ(Math.PI/2),this.art.toon(0x594034,'wood'),
      [-1.8,-.2].map(x=>new T.Matrix4().makeTranslation(x,.48,-82)))
    this.barrels([[-25,-79],[-24,-79],[6,-93],[26,-87],[17,-95],[23,-107],[24,-107]])
    this.instances(new T.SphereGeometry(1,8,6),this.art.toon(0xa38663,'fabric'),
      [[10.2,-96],[10.7,-95],[17.8,-98],[17.9,-97]].map(([x,z])=>new T.Matrix4().makeScale(.46,.64,.46).setPosition(x,.5,z)))
    const shelf=new T.Mesh(new T.BoxGeometry(.75,.12,2.2).rotateX(-.32),this.wood)
    shelf.position.set(9.8,1.42,-100)
    this.add(shelf)
    this.glow(16.2,2.55,-93.5,0xffad52,7,10)
    const lantern=new T.Mesh(mergeGeometries([
      new T.CylinderGeometry(.035,.035,1.8,6).translate(0,1.1,0),
      new T.CylinderGeometry(.2,.13,.4,8),
    ]),this.art.toon(0x89532b,'bronze'))
    lantern.position.set(17,2,-97)
    this.add(lantern)
    this.glow(17,2,-97,0xffbf76,3,6)
    const dust:number[]=[]
    for(let i=0;i<110;i++) dust.push(10+this.random()*8,this.random()*3.7,-95-this.random()*6)
    const motes=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(dust,3))
    this.add(new T.Points(motes,new T.PointsMaterial({color:0xffd696,map:this.art.glow,size:.06,
      transparent:true,opacity:.55,depthWrite:false})))
    this.guard({path:[[-12,-80]],yaw:0,look:1,range:7.5})
    this.guard({path:[[2,-85],[22,-85]],range:6.2,speed:1.5,wait:2.2,look:.65})
    this.volume('5c-lane',v(12,1,-78),v(14,2,1.1),async c=>{
      await c.checkpoint(v(13,.64,-78))
    })
    const door=this.block(14,1.3,-101.8,3.6,2.6,.38,this.wood)
    this.name('back-door',[door.collider],[door.mesh])
    this.spot('collectible','5c-storeroom',v(17.4,1.4,-100))
    this.sketch=new Companion(this,this.root,route)
    this.sketch.sprite.visible=false
    this.makeBasket()
    this.volume('5c-inside',v(14,1.5,-98.4),v(4.3,1.5,2.9),async c=>{
      await c.lock(true)
      await c.checkpoint(v(14,.64,-98))
      await c.setObjective('Rest a moment')
      await c.bubble(1,'Okay. Okay. Nobody saw us.')
      await c.gather(v(14.7,.64,-99.3))
      await this.meetSketch(c)
    })
    this.forgottenRoute()
  }

  private barrels(list:number[][]) {
    const barrels=list.map(([x,z])=>{
      this.wall(x,.59,z,.86,1.18,.86,false)
      return new T.Matrix4().makeTranslation(x,.59,z)
    })
    const barrel=mergeGeometries([
      new T.CylinderGeometry(.42,.48,.6,10).translate(0,.3,0),
      new T.CylinderGeometry(.48,.42,.6,10).translate(0,-.3,0),
    ])
    this.instances(barrel,this.art.toon(0x96613f,'wood'),barrels)
  }

  private makeBasket() {
    const bowl=new T.Mesh(new T.CylinderGeometry(.39,.29,.32,12),this.art.toon(0xc2874a,'wood'))
    const fruit=this.instances(this.offer.geometry,this.offer.material,[-.22,0,.22].map((x,i)=>
      new T.Matrix4().makeTranslation(x,i===1?.31:.21,0)))
    this.basket.add(bowl,fruit)
    this.basket.visible=this.offer.visible=false
    this.offer.add(this.art.light(0x89ffd2,.7))
    this.add(this.basket,this.offer)
    this.effect('drop-basket',()=>{
      this.carrying=false
      fruit.visible=false
      this.basket.position.y=.17
      this.basket.rotation.z=.45
      for(const side of [-1,0,1]) {
        const mesh=new T.Mesh(this.offer.geometry,this.offer.material)
        const body=R.RigidBodyDesc.dynamic().setTranslation(14+side*.32,.84,-95.95)
          .setLinvel(side*1.3,.4,-1.3+side*.4).setLinearDamping(.8)
        const motion=this.physics.create(body,R.ColliderDesc.ball(.14).setMass(.2).setRestitution(.42),Group.loose)
        this.loose.push(new Loose(motion,mesh,this.art.blob(this.scene,this.physics,.45)))
        this.add(mesh)
      }
    })
  }

  /** Before the walk south, place Sketch for the short movements inside the room. */
  private async crossRoom(c:ScriptContext,x:number,z:number,ms:number) {
    this.entrance={from:this.sketch.p.clone(),to:v(x,0,z),time:0,duration:ms/1000}
    await c.wait(ms)
    this.sketch.place(x,z)
    this.entrance=undefined
  }
  private async meetSketch(c:ScriptContext) {
    await c.shot(v(14,1.9,-100.9),v(13.6,.95,-95.5),0)
    await c.wait(700)
    await c.sfx('lever')
    this.sketch.place(14,-92.9)
    this.sketch.sprite.visible=this.basket.visible=this.carrying=true
    await this.crossRoom(c,14,-95.45,1250)
    for(let i=0;i<4;i++) await c.face(i,'surprised')
    await c.wait(550)
    await c.bubble(3,'…Hi?')
    await c.remove('drop-basket')
    await c.sfx('land')
    await this.crossRoom(c,12,-95.45,480)
    await c.wait(700)
    await this.crossRoom(c,13.1,-95.65,650)
    this.wave=true
    await c.playMusic('wonder',2)
    await c.bubble(2,"It's a kid. It's just a kid.")
    await c.shot(v(18,2.1,-96.5),v(14,.8,-98),900)
    await c.emote(0,'sit')
    this.wave=false
    await this.crossRoom(c,13.7,-97.55,1400)
    this.offer.position.set(13.85,.74,-97.94)
    this.offer.visible=true
    await c.bubble(3,'Is it… for us?')
    await c.bubble(1,"Don't eat the glowing fruit.")
    this.eating=.65
    await c.wait(650)
    this.offer.visible=false
    await c.sfx('pickup')
    await c.face(3,'happy')
    await c.bubble(3,'It tastes like Tuesday.')
    await c.panel('sketch_drawings',6000)
    await c.bubble(2,"That's us. And the temple. And… up.")
    await c.bubble(0,'It knows a way. Into the temple.')
    await c.emote(0,'wave')
    this.wave=true
    await c.wait(1000)
    await c.remove('back-door')
    await c.follow()
    await c.playMusic('town',2)
    this.zones[2].music='town'
    await c.setObjective('Follow Sketch')
    this.wave=false
    this.following=true
    this.sketch.start()
    await c.lock(false)
  }

  private forgottenRoute() {
    this.spot('collectible','5c-aqueduct',v(33.12,.38,-125))
    this.volume('5c-channel',v(32,1,-130),v(2,2,1.5),async c=>{
      await c.checkpoint(v(32,.64,-130))
    },{when:()=>this.following})
    // A stone porch against the temple's east face. The roots cover the old door.
    const stone=[[13,1.55,-160,2.1,3.1,4],[13,3.2,-160,2.5,.35,4.4]]
    // The steep temple stair starts above street level. Extend it down to the sentries.
    for(let i=1;i<=12;i++) stone.push([0,.15*i,-135.25-i*.5,5,.3*i,.5])
    stone.push([0,1.8,-147.25,4.4,3.6,11.5])
    this.boxes(stone,this.art.toon(0x968776,'temple_stone'))
    const sentries=this.crowd('lizard_guard',6,1.5,2,4,[864,192])
    for(const [i,step] of [3,3,9,9].entries()) sentries.set(i,i%2?1.65:-1.65,.3*step,-135.25-step*.5,0,i%2===1)
    this.decal('temple_door',14.08,1.32,-160,2.55,2.65,Math.PI/2)
    const roots=this.decal('roots',14.14,1.55,-160,4,3.35,Math.PI/2)
    this.name('roots',[this.wall(14.24,1.4,-160,.32,2.8,3,false)],[roots])
    this.spot('collectible','5c-roots',v(15,.4,-157.2))
    this.volume('5c-door',v(15.5,1,-160),v(2.1,2,2.3),async c=>{
      await c.waitFor('sketch-done',Infinity)
      await c.lock(true)
      await c.shot(v(19,2.1,-157),v(14.4,1.2,-160),800)
      await c.wait(900)
      await c.remove('roots')
      await c.sfx('stone_slide')
      this.wave=true
      await c.bubble(2,'A door nobody remembers.')
      await c.bubble(3,"Sketch, you're the best.")
      await c.bubble(0,'Into the temple, then.')
      await c.caption('Sketch had always wanted to see the sun.',3600)
      await c.gotoArea()
    },{when:()=>this.sketch.done})
  }

  // ---- The rest of the town --------------------------------------------------------------
  private buildTown() {
    const town=this.town
    const houses:[number,number,number,number][]=[]
    for(const side of [-1,1]) {
      for(let z=-47;z>=-145;z-=7) houses.push([side*38,z,1.15+this.random()*.5,-side*Math.PI/2])
    }
    town.houses(houses)
    const lamps:[number,number][]=[[-8,-46],[21,-47],[-23,-55],[-31,-68],[16.2,-93.5],[29,-108],[29,-126],[16,-155]]
    for(let x=-14;x<=28;x+=6) lamps.push([x-2,-58],[x+2,-66])
    for(let z=-52;z>-147;z-=11) lamps.push([-36.5,z],[36.5,z])
    town.lanterns(lamps)
    town.people([
      [[-16,-60],[29,-60],[29,-64],[-16,-64]],
      [[-15,-61],[28,-61],[28,-63],[-15,-63]],
      [[-36.6,-76],[-36.6,-132]],
    ],30,[[-4,-62],[13,-62]])
    const top=town.temple(0,-165,1.1)
    town.shaft(0,-165,top-2,24,3)
    this.wall(0,1.43,-165,24.2,2.86,24.2,false)
    this.wall(0,3,-149,4.4,6,9,false)
    town.finish()
  }

  /** Only play the story beats still ahead of this start. */
  private begin(stage:Stage) {
    const n=this.stages.indexOf(stage)
    this.spawn=starts[stage].map(([x,z])=>v(x,this.heightAt(x,z)+(n===0?.8:.64),z))
    this.checkpoint.copy(this.spawn[0])
    if(n>=1) for(const id of ['5a-grate-8','5a-grate-16','5a-grate-24']) this.deactivate(id)
    if(n>=2) for(const id of ['5b-enter','5b-hint','5b-east','5b-west','5b-rooftop','5b-wobble','5b-across','5c-lane']) this.deactivate(id)
    if(n===0) this.enter=async c=>{
      await c.setObjective('Follow the drain')
      await c.bubble(1,"I've been in worse. No I haven't.")
      await c.bubble(2,'Shh. Listen.')
    }
    if(n===1) this.enter=async c=>{await c.setObjective('Cross the town unseen')}
    if(n===2) this.enter=async c=>{await c.setObjective('Find somewhere to hide')}
  }

  update(_time:number,party:readonly Actor[]) {
    if(this.passing>0) {
      this.passing-=STEP
      this.shadow.position.set(3.45-6*this.passing,-3.51,this.shadow.position.z)
      this.shadow.visible=this.passing>0
    }
    const leader=party[0]
    if(!leader) return
    this.leaderX=leader.p.x
    const s=this.sketch
    if(!s.sprite.visible) return
    const move=this.entrance
    if(move) {
      move.time+=STEP
      const k=S(move.time,0,move.duration)
      s.place(move.from.x+(move.to.x-move.from.x)*k,move.from.z+(move.to.z-move.from.z)*k)
      if(this.carrying) this.basket.position.set(s.p.x,.55,s.p.z-.3)
    }
    if(this.eating>0 && party[3]) {
      const kai=party[3].p,p=this.offer.position
      const k=Math.min(1,STEP/this.eating)
      p.lerp(kai,k)
      p.y+=.4*k
      this.eating-=STEP
    }
    if(!this.following) return
    s.update(STEP,leader)
    // Time the patrol's first pass to the six-second beckon, even if the party took a detour.
    if(s.p.z===-137 && !this.signals.has('patrol') && Math.hypot(leader.p.x-32,leader.p.z+137)<=4) {
      this.signals.add('patrol')
      this.zone('stores')
      this.guard({path:[[35,-143],[18,-143]],range:8,speed:1.75,wait:2.5,look:.65})
      this.everywhere()
      this.alerts.push(async c=>{await c.bubble(0,'Sketch says wait.')})
    }
    if(s.done) this.signals.add('sketch-done')
  }

  draw(alpha:number,t:number,eye:T.Vector3,player:T.Vector3) {
    super.draw(alpha,t,eye,player)
    const a=S(-player.z,26,38)
    const [drain,town]=moods
    this.fog.color.copy(drain.fog).lerp(town.fog,a)
    this.fog.density=drain.density+(town.density-drain.density)*a
    const inside=(1-S(Math.abs(player.x-14),4,5))*(1-S(Math.abs(player.z+98),3,4))
    this.fill.intensity=drain.fill+(town.fill-drain.fill)*a-.85*inside
    for(const spot of this.spots) spot.mesh.visible=spot.active && player.distanceToSquared(spot.at)<38*38
    for(let i=0;i<this.planks.length;i++) {
      const {mesh}=this.planks[i]
      mesh.updateMatrix()
      this.deck.setMatrixAt(i,mesh.matrix)
    }
    this.deck.instanceMatrix.needsUpdate=true
    this.town.draw(t,eye,player)
    if(this.sketch.sprite.visible) {
      const right=this.right.subVectors(player,eye).setY(0).normalize()
      right.set(-right.z,0,right.x)
      this.sketch.draw(t,right)
      if(this.entrance || this.wave) {
        const map=this.sketch.sprite.material.map!
        const frame=this.wave?3:1+Math.floor(t*6)%2
        map.offset.x=(frame+(map.repeat.x<0?1:0))/4
      }
    }
  }
}
