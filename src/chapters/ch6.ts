import R from '@dimforge/rapier3d-compat'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Character } from '../characters/Character'
import { STEP } from '../config'
import type { ScriptContext } from '../game/systems/Script'
import { scenery, type Motion } from '../physics/World'
import { texture } from '../render/Art'
import { Companion } from '../world/Companion'
import type { Actor } from '../world/Guard'
import { Kit, onPlate, type Loose, type PathPoint, type Spot } from '../world/Kit'
import { CRANKS, solved, turn } from '../world/Rings'

const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)
const {smoothstep:S,clamp,lerp}=T.MathUtils
const PI=Math.PI
const floor=-8,stuck=21
export type Stage='6a'|'6b'|'6c'

export function chapter6Height(x:number,z:number) {
  if(z>=-22) return 0
  if(z>-34) return -3*S(-z,22,28)
  // Constant grade on the steep flights keeps even the middle walkable.
  if(z>-40) return -3+(z+34)*5/6
  const rim=Math.min(x-10,20-x,z+84)
  if(rim>0) return floor-2.5*S(rim,0,.6)*clamp((-z-74)/3,0,1)
  return Math.hypot(x,z+98)<3.4?-8.5:floor
}

// Widen behind the arches so the tube collider clears both side rooms. A pierced
// masonry wall closes the far end in place of a solid rock cap across the lift.
const passage:PathPoint[]=[
  [0,5,0,2.6,3.8],[0,-20,0,2.6,3.8],[0,-28,-3,4,5.5],[0,-34,-3,10,10],
  [0,-40,-8,22,15],[0,-46,-8,28,16],[0,-54,-8,37,17],[0,-62,-8,37,17],
  [0,-68,-8,37,17],[0,-76,-8,26,16],[0,-84,-8,22,15],[0,-89,-8,9,11],
]
const moods=[0x0d0f12,0x0b0d10,0x2a2016,0x141a22].map(c=>new T.Color(c))
type Phase='cores'|'power'|'seal'|'alarm'|'escape'|'caught'|'boarding'|'rising'|'jolt'|'climb'

export class Chapter6 extends Kit {
  private fog=new T.FogExp2(0x0d0f12,.05)
  private fill=new T.HemisphereLight(0xffe5c5,0x433955,.9)
  private masonry=this.art.toon(0xc8bba6,'temple_stone')
  private bronze=this.art.toon(0xffcf88,'bronze')
  private phase:Phase='cores'
  private warmth=0
  private sketch!:Companion
  private revealed=false
  private wave=false
  private right=new T.Vector3()
  private machines:((leader:Actor)=>void)[]=[]
  private lift!:Motion
  private deck=new T.Group()
  private rideEye=v(1,floor+3,-103.5)
  private rideTarget=v(-1,floor+1,-97)
  private handle!:Spot
  private crankSpots:Spot[]=[]
  private powerTime=0
  private chaseTime=0
  private departing=0
  private sparks=0
  private friends:readonly Actor[]=[]
  private details:{mesh:T.Object3D,at:T.Vector3,range:number}[]=[]

  constructor(stage:Stage) {
    super()
    this.id=stage
    this.chapter=6
    this.title='The forbidden temple'
    this.killY=-30
    this.stages=['6a','6b','6c']
    this.zones=[
      {id:'undercroft',near:['hall'],music:'',ambient:'cave'},
      {id:'hall',near:['undercroft','shaft'],music:'temple',ambient:'cave',stage:'6b'},
      {id:'shaft',near:[],music:stage==='6c'?'ascent':'chase',ambient:'wind',stage:'6c'},
    ]
    const start=this.zones[this.stages.indexOf(stage)]
    this.music=start.music!
    this.ambient=start.ambient!
    this.scene.fog=this.fog
    this.scene.background=this.fog.color
    this.scene.add(this.fill)
    const tile={base:'temple_stone',blend:'sand_wet'}
    this.zone('undercroft')
    this.terrain(chapter6Height,{...tile,z:-15,width:22,depth:38,cols:44,rows:76})
    this.undercroft()
    this.zone('hall')
    this.terrain(chapter6Height,{...tile,z:-61.5,width:72,depth:55,cols:144,rows:110})
    this.terrain(chapter6Height,{...tile,z:-98.5,width:22,depth:19,cols:110,rows:95})
    this.tube(passage,{arc:44,maxRough:1.2})
    this.at(0,-10,0) // Keep the hall perimeter below the first flight of stairs.
    this.bounds([[-2.6,4],[2.6,4],[2.6,-22],[4,-28],[10,-34],[22,-40],[26,-46],[26,-53],
      [35,-54],[35,-68],[24,-69],[21,-84],[9,-89],[4,-89],[4,-90],[10,-94],[10,-108],
      [-10,-108],[-10,-94],[-4,-90],[-4,-89],[-9,-89],[-21,-84],[-24,-69],[-35,-68],
      [-35,-54],[-26,-53],[-26,-46],[-22,-40],[-10,-34],[-4,-28],[-2.6,-22]])
    this.at(0,0,0)
    this.hall()
    this.dynamo()
    this.chambers()
    this.nearby(0,-80,27,()=>this.seal())
    this.escape()
    this.everywhere()
    this.platform(stage)
    this.zone('shaft')
    this.shaft()
    this.begin(stage)
    this.finish()
  }

  zoneAt(p:T.Vector3) {
    const tunnel=p.z<-106 && Math.abs(p.x)<3
    const nook=p.x< -8 && p.x> -13 && Math.abs(p.z+98)<2.5
    if(p.y>4 && (Math.hypot(p.x,p.z+98)<9.5 || tunnel || nook)) return 'shaft'
    return p.z>-34?'undercroft':'hall'
  }

  /** Keep small multi-part mechanisms out of distant views and cutscenes. */
  private nearby(x:number,z:number,range:number,build:()=>void) {
    const parent=this.root,mesh=new T.Group()
    this.add(mesh)
    this.root=mesh
    build()
    this.root=parent
    this.details.push({mesh,at:v(x,-7,z),range})
  }

  private begin(stage:Stage) {
    const z=stage==='6a'?2:stage==='6b'?-42:-98
    const y=(stage==='6c'?stuck:this.heightAt(0,z))+.64
    const behind=stage==='6c'?-1:1
    this.spawn=[v(0,y,z),v(-1,y,z+.8*behind),v(1,y,z+.8*behind),v(0,y,z+1.5*behind)]
    this.checkpoint.copy(this.spawn[0])
    if(stage==='6a') {
      this.sketch.start()
      this.enter=c=>c.setObjective('Follow Sketch')
      this.volume('6a-intro',v(0,1,.5),v(2.5,2,.65),async c=>{
        await c.bubble(3,"We're in a forbidden temple. Cool cool cool.")
        await c.bubble(2,'Touch nothing.')
        await c.bubble(3,'Define touch.')
      })
      return
    }
    for(const id of ['6a-voices','6a-carving','6a-reveal']) this.deactivate(id)
    this.sketch.place(-5.65,-87.7)
    if(stage==='6b') {
      this.enter=c=>this.wake(c)
      return
    }
    this.phase='climb'
    this.spawnYaw=0
    this.sketch.sprite.visible=false
    this.enter=c=>this.climb(c)
  }
  private async wake(c:ScriptContext) {
    await c.setObjective('Wake the machine')
    await c.hint('Three sockets on the machine are empty. Look in the side rooms.',6000)
  }

  private steps(start:number,width:number,count:number) {
    const steps:T.Matrix4[]=[]
    for(let i=0;i<count;i++) {
      const z=start-i*6/count
      steps.push(new T.Matrix4().makeScale(width,.36,6/count).setPosition(0,this.heightAt(0,z)-.16,z-3/count))
    }
    this.instances(new T.BoxGeometry(),this.masonry,steps)
  }

  // ---- 6a · The door and the balcony --------------------------------------------------------
  private undercroft() {
    const stones=[[0,1.6,4.25,5,3.6,.5]]
    const roots:T.Matrix4[]=[]
    for(let i=0;i<13;i++) {
      const z=3-i*2
      for(const side of [-1,1]) {
        if(side>0 && z===-17) continue
        stones.push([side*2.2,1.5,z,.42,3.3,1.99])
      }
      stones.push([0,3.1,z,4.5,.32,1.99])
      if(i%3!==0) roots.push(new T.Matrix4().makeScale(1.55,1.55,1.55).setPosition(i%2?1.35:-1.35,1.4,z))
    }
    for(const side of [-1,1]) {
      for(let j=0;j<6;j++) stones.push([side*(3+.73*j),-2.52,-28.8-j,.36,1,.98,-side*.64])
      stones.push([side*4.25,-.55,-32.1,.9,5,.9],[side*4.25,-2.78,-32.1,1.3,.45,1.3])
    }
    this.boxes(stones,this.masonry)
    this.boxes([[-.7,.045,-4,2.6,.11,.2,.24],[.65,.06,-9,2.7,.14,.24,-.2],
      [-.84,.05,-19,2.45,.12,.23,.38]],this.art.toon(0x956848,'bark_root'))
    roots.push(new T.Matrix4().makeScale(2.3,2.3,2.3).setPosition(1.35,.47,-17))
    this.nearby(0,-10,32,()=>{
      this.decal('temple_door',0,1.4,3.98,3,2.9,PI)
      this.decal('roots',0,1.6,3.9,4.2,3,PI)
      this.plants('roots',roots)
      this.decal('carved_wall',-1.96,1.45,-12,2.8,2.7,PI/2)
      for(const [i,frame] of [3,6,0].entries()) this.decal('glyphs',-1.93,1.58,-11.25-i*.75,.67,.67,PI/2,frame,8)
      this.glow(-1.55,2.2,-12,0xffb358,5,5)
    })
    this.steps(-22,4.3,15)
    this.spot('collectible','6a-roots',v(2.15,.36,-17))
    this.spot('collectible','6a-balcony',v(5.45,-2.64,-32.7))
    this.spot('photo','6a-hall',v(-2.4,-2.95,-32),{label:'The sleeping machine'})
    this.volume('6a-voices',v(0,1,-6),v(2.5,2,.65),async c=>{
      void c.sfx('voices')
      await c.bubble(1,'There are people right behind this wall.')
      await c.bubble(0,"Then let's be quiet people.")
    })
    this.spot('examine','6a-carving',v(-1.7,1,-12),{label:'Examine the carving',radius:2.4,script:async c=>{
      await c.lock(true)
      await c.panel('temple_lift',6000)
      await c.bubble(2,'People on a platform… going up through the rock.')
      await c.bubble(0,'A lift. Between the layers. All the way to the surface.')
      await c.bubble(1,'And then everybody decided the surface was on fire.')
      await c.bubble(3,'And lost the instructions.')
      await c.lock(false)
    }})
    this.sketch=new Companion(this,this.scene,[
      {x:-1,z:2},{x:-1.2,z:-11,wait:'leader',wave:true},{x:-1.2,z:-11,wait:2,wave:true},
      {x:1,z:-30,wait:1,wave:true},{x:0,z:-40},{x:-5,z:-53},{x:-5,z:-68},{x:-4,z:-80},{x:-5.65,z:-87.7},
    ])
    this.volume('6a-reveal',v(0,-2,-30),v(10,3,1),async c=>{
      await c.lock(true)
      await c.shot(v(0,-.6,-33),v(0,-5,-60),1400)
      await c.wait(1500)
      await c.pan(v(4,1,-38),v(-3,-4,-65),7200)
      await c.bubble(2,'Whoa.')
      await c.bubble(1,'They built THIS?')
      await c.bubble(0,'And then they forgot it was here.')
      await c.bubble(3,"It's dead. Like, extra dead.")
      await c.follow()
      this.revealed=true
      await c.lock(false)
      await this.wake(c)
    })
  }

  // ---- 6b · The machine hall ---------------------------------------------------------------
  private hall() {
    this.steps(-34,8,24)
    const walls:number[][]=[[0,0,-89,18,6,.5]]
    const trim:T.BufferGeometry[]=[]
    const lamps:T.Vector3[]=[]
    for(const side of [-1,1]) {
      walls.push([side*6.6,-5.5,-89,5.2,5,.6])
      for(let j=0;j<9;j++) {
        const angle=(j+.5)*PI/9
        trim.push(new T.BoxGeometry(.96,.44,.96).translate(0,2.68,0)
          .rotateX(angle-PI/2).translate(side*24,-5.95,-61))
        if(side===1) trim.push(new T.BoxGeometry(1.48,.5,.88).translate(0,4.2,0)
          .rotateZ(angle-PI/2).translate(0,-6,-88.77))
      }
      // Two vaulted rooms, each with a clear five-metre arch into the hall.
      for(const end of [-1,1]) {
        walls.push([side*29,-5,-61+7*end,10,6,.5],[side*24,-5,-61+4.75*end,.7,6,4.5])
        trim.push(new T.BoxGeometry(.95,.35,.85).translate(side*24,-5,-61+end*2.8))
      }
      walls.push([side*34,-5,-61,.6,6,14],[side*29,-1.8,-61,10,.4,14],[side*24,-2.8,-61,.7,1.6,5])
      for(const [a,z] of [[7,-45],[15,-50],[21,-57],[20,-70],[9,-82]]) {
        const x=side*a
        walls.push([x,-1,z,1.32,14,1.32],[x,-7.56,z,2,.88,2],[x,3,z,2,.8,2])
        for(const y of [-6.9,-4.3,2.45]) trim.push(new T.BoxGeometry(1.56,.24,1.56).translate(x,y,z))
        lamps.push(v(x-side*.84,-4.8,z))
      }
    }
    this.boxes(walls,this.masonry)
    this.add(new T.Mesh(mergeGeometries(trim),this.bronze))
    lamps.sort((a,b)=>b.z-a.z)
    const lanterns=this.instances(new T.OctahedronGeometry(.4).scale(.72,1.65,.72),
      new T.MeshBasicMaterial({color:0xffd878}),lamps.map(p=>new T.Matrix4().setPosition(p)))
    lanterns.computeBoundingSphere()
    lanterns.count=0
    this.machines.push(()=>{
      while(lanterns.count<lamps.length && this.powerTime>(lanterns.count+1)*.32) {
        const p=lamps[lanterns.count++]
        this.zone('hall')
        this.nearby(p.x,p.z,22,()=>this.glow(p.x,p.y,p.z,0xffb04b,13,14))
        this.everywhere()
      }
    })
    this.volume('6b-stair',v(0,-7,-42),v(24,3,1),c=>c.checkpoint(v(0,-7.36,-42)))
  }

  private gear(radius:number,h:number,teeth:number) {
    const parts:T.BufferGeometry[]=[new T.CylinderGeometry(radius,radius,h,32)]
    for(let i=0;i<teeth;i++) parts.push(new T.BoxGeometry(radius*3/teeth,h*.96,.36)
      .translate(0,0,radius).rotateY(i*2*PI/teeth))
    return new T.Mesh(mergeGeometries(parts),this.bronze)
  }

  private dynamo() {
    const drum=new T.Mesh(new T.CylinderGeometry(3,3,1.4,36),this.masonry)
    drum.position.set(0,-7.3,-60)
    this.physics.fixed(R.ColliderDesc.cylinder(.7,3).setTranslation(0,-7.3,-60))
    const axle=new T.Mesh(new T.CylinderGeometry(.88,1.15,16,12),this.bronze)
    axle.position.set(0,1.4,-60)
    this.physics.fixed(R.ColliderDesc.cylinder(8,1.1).setTranslation(0,1.4,-60))
    const fallen=this.gear(1.24,.54,12)
    fallen.position.set(0,-7.64,-56.3)
    fallen.rotation.x=.09
    this.physics.fixed(R.ColliderDesc.cylinder(.35,1.33).setTranslation(0,-7.65,-56.3))
    this.add(drum,axle,fallen)
    const gears=[3.4,2.25,3.85,2.7].map((r,i)=>{
      const gear=this.gear(r,.62,24)
      gear.position.set(0,-3.6+i*2.45,-60)
      this.add(gear)
      return gear
    })
    this.spot('collectible','6b-drum',v(1.65,-6.21,-58.6))
    this.volume('6b-empty',v(0,-7,-60),v(6,3,6),c=>c.bubble(2,'Three empty sockets. Something round goes in there.'),
      {when:()=>this.phase==='cores'})
    const sockets=[[-3.3,-60],[3.3,-60],[0,-63.3]].map(([x,z],i)=>{
      const cup=this.socket('6b-'+i,x,-6.9,z)
      const segments=i===2?[[0,-68,.25,9],[8,-72,16,.25],[0,-75,.25,6],[0,-87,.25,8]]:
        [[Math.sign(x)*13.5,-60,21,.25]]
      const conduit=this.art.toon(0xd6a170,'bronze')
      const run:T.BufferGeometry[]=segments.map(([cx,cz,w,d])=>new T.BoxGeometry(w,.08,d).translate(cx,-7.98,cz))
      run.push(new T.CylinderGeometry(.22,.36,.72,10).translate(x,-7.64,z))
      this.add(new T.Mesh(mergeGeometries(run),conduit))
      this.details.push({mesh:cup.mesh,at:cup.at,range:26})
      return {cup,conduit,lit:false}
    })
    let count=0,warm=false
    this.machines.push(()=>{
      if(!warm && this.loose.some(p=>p.kind==='core' && p.held)) {
        warm=true
        this.alerts.push(c=>c.bubble(3,"It's warm! Like a sleepy cat."))
      }
      for(const socket of sockets) {
        const {cup,conduit}=socket
        if(!cup.filled || socket.lit) continue
        socket.lit=true
        conduit.emissive.set(0xff911d)
        conduit.emissiveIntensity=1.1
        count++
        if(count===1) this.alerts.push(c=>c.bubble(2,'One!'))
        if(count===2) this.alerts.push(c=>c.bubble(3,'Two!'))
        if(count===3) this.alerts.push(c=>this.power(c))
      }
      if(this.phase==='cores') return
      this.powerTime+=STEP
      this.warmth=S(this.powerTime,0,3.6)
      if(this.phase==='power') for(let i=0;i<sockets.length;i++) {
        sockets[i].conduit.emissiveIntensity=1.1+.65*S(this.powerTime,i*.5,i*.5+.7)
      }
      const speed=this.phase==='power'||this.phase==='seal'?.24:1.7
      for(let i=0;i<gears.length;i++) gears[i].rotation.y+=STEP*speed*(i%2?1:-1)
    })
  }
  private async power(c:ScriptContext) {
    this.phase='power'
    await c.lock(true)
    await c.shot(v(9,-1,-48),v(0,-4,-60),900)
    await c.shake(2800,.21)
    void c.sfx('rumble')
    await c.wait(1500)
    await c.bubble(3,"It's ALIVE!")
    await c.bubble(2,'Nobody say that again.')
    await c.pan(v(4,0,-71),v(0,-7,-81),2000)
    await c.bubble(0,"The lift's still locked.")
    await c.follow()
    this.phase='seal'
    for(const s of this.crankSpots) s.active=true
    await c.lock(false)
    await c.setObjective('Line up the seal')
    await c.hint('Every crank turns more than one ring. Point all three sun marks at the shaft.',7000)
  }

  private chambers() {
    this.ledge(-29,-4.4,-63,9.6,4.8)
    this.nearby(-29,-60,25,()=>this.boost(-29,-60.25))
    const gallery=this.prop('core',-30.7,-65,-4.06)
    this.spot('collectible','6b-gallery',v(-32.4,-4,-66))
    this.volume('6b-gallery-enter',v(-25,-7,-61),v(1.5,2,6),
      c=>c.bubble(1,"It's up there. Of course it's up there."))

    this.boxes([[27,-5,-56.75,.66,6,5.5],[27,-5,-65.25,.66,6,5.5],[27,-3.5,-61,.66,3,3],
      [31.5,-7.9,-61,1.65,.2,1.65],[15,-10.4,-80,1.7,.2,1.7]],this.masonry)
    const plate=this.plate('vault',20,-55)
    this.details.push({mesh:plate.mesh,at:plate.mesh.position,range:25})
    const gate=this.gate('vault',27,-6.5,-61,.65,3,3)
    for(const [x,z] of [[17,-52],[18,-67]]) this.prop('crate',x,z)
    const vault=this.prop('core',31.5,-61,-7.46)
    this.spot('collectible','6b-vault',v(32.5,-7.64,-65.7))
    let weight:Loose|undefined,rest=0
    let tried=false,hinted=false
    this.machines.push(({p})=>{
      if(plate.locked) return
      // Keep the way out clear even if a friend was holding the gate from outside.
      gate.open(plate.pressed || (p.x>27 && p.z<-54 && p.z>-68))
      const prop=plate.pressed?this.loose.find(q=>!q.held && onPlate(plate,q.p) && q.motion.v.lengthSq()<.25):undefined
      if(prop!==weight) {
        weight=prop
        rest=0
      }
      if(weight && (rest+=STEP)>=.6) {
        plate.locked=true
        this.alerts.push(async c=>{
          void c.sfx('plate')
          void c.sfx('stone_slide')
          await c.bubble(2,"That'll hold it.")
        })
      }
      if(hinted) return
      if(onPlate(plate,p)) tried=true
      if(tried && !plate.pressed) {
        hinted=true
        this.alerts.push(async c=>{
          await c.bubble(2,'It needs something heavy on it.')
          await c.bubble(3,"I'm heavy!")
          await c.bubble(1,"You're not staying here forever, Kai.")
        })
      }
    })

    // A shallow service ramp over the pit's steep north bank clears the core
    // held 92 cm ahead of the carrier.
    const ramp=new T.Mesh(new T.BoxGeometry(7,.16,Math.hypot(5,2.5)),this.masonry)
    ramp.rotation.x=-Math.atan(.5)
    ramp.position.set(15,-9.32,-76.5)
    this.add(ramp)
    this.physics.fixed(R.ColliderDesc.cuboid(3.5,.08,Math.hypot(5,2.5)/2)
      .setRotation(ramp.quaternion).setTranslation(15,-9.32,-76.5))
    const pool=this.pool(15,-79,10,10,-8.3,undefined,0x3e9fae)
    const core=this.prop('core',15,-80,-9.96)
    for(const {mesh} of [gallery,vault,core]) this.details.push({mesh,at:mesh.position,range:29})
    core.motion.body.setBodyType(R.RigidBodyType.Fixed,true)
    this.loose.splice(this.loose.indexOf(core),1)
    const cradle=new T.Mesh(new T.TorusGeometry(.36,.1,6,16).rotateX(PI/2),this.bronze)
    cradle.position.set(15,-10.19,-80)
    const pieces:T.BufferGeometry[]=[new T.TorusGeometry(1,.1,8,24),new T.CylinderGeometry(.23,.23,.5,8).rotateX(PI/2)]
    for(let i=0;i<4;i++) pieces.push(new T.BoxGeometry(.1,2.4,.11).rotateZ(i*PI/4))
    const wheel=new T.Mesh(mergeGeometries(pieces),this.bronze)
    wheel.position.set(16,-6.8,-72.5)
    this.nearby(16,-75,25,()=>this.add(cradle,wheel))
    this.spot('collectible','6b-cistern',v(18.3,-10.14,-82),{radius:1})
    let drain=0
    this.spot('examine','6b-wheel',v(16,-7,-72),{label:'Turn',script:async c=>{
      await c.lock(true)
      await this.gather(c,v(16,-7.36,-72.5))
      await c.shot(v(11,-3,-69),v(15,-8,-76),850)
      await c.bubble(0,'All together! PUSH!')
      void c.sfx('stone_slide')
      drain=4
      await c.waitFor('dry',Infinity)
      await c.bubble(1,'Teamwork!')
      await c.bubble(3,'I was mostly moral support.')
      await c.follow()
      await c.lock(false)
    }})
    this.machines.push(()=>{
      if(drain<=0) return
      drain=Math.max(0,drain-STEP)
      wheel.rotation.z=(drain-4)*PI
      pool.setLevel(-10.8+2.5*drain/4)
      if(drain>0) return
      pool.remove()
      core.motion.body.setBodyType(R.RigidBodyType.Dynamic,true)
      this.loose.push(core)
      this.signals.add('dry')
    })
  }

  /** Game.gather walks for up to eight seconds. Recover any bot stranded behind a wall. */
  private async gather(c:ScriptContext,at:T.Vector3) {
    await c.gather(at)
    this.friends.forEach((friend,i)=>{
      if(friend.p.distanceTo(at)>2.25 || friend.doll) {
        const a=i*1.57+.8
        ;(friend as Character).place(v(at.x+1.3*Math.sin(a),at.y,at.z+1.3*Math.cos(a)))
      }
    })
  }

  private seal() {
    const bands:T.Group[]=[]
    const gold=this.art.toon(0xffdf88,'bronze')
    const sun=new T.MeshBasicMaterial({color:0xffd758})
    const dial=new T.Group()
    dial.position.set(0,-7.94,-80)
    this.add(dial)
    let state=[3,1,1],pulls=0,last=-1,moving=0,sink=0
    for(let i=0;i<3;i++) {
      const band=new T.Group()
      const r=.95+.8*i
      const stone=new T.Mesh(new T.RingGeometry(r-.35,r+.35,48).rotateX(-PI/2),this.masonry)
      const rim=new T.Mesh(new T.TorusGeometry(r+.35,.047,5,48).rotateX(PI/2),gold)
      const rays:T.BufferGeometry[]=[new T.CylinderGeometry(.18,.18,.05,12)]
      for(let j=0;j<4;j++) rays.push(new T.BoxGeometry(.056,.04,.6).rotateY(j*PI/4))
      const mark=new T.Mesh(mergeGeometries(rays),sun)
      mark.position.set(0,.053,-r)
      band.add(stone,rim,mark)
      band.rotation.y=-state[i]*PI/2
      bands.push(band)
      dial.add(band)
    }
    const arrow=new T.Mesh(new T.ConeGeometry(.45,.92,3).rotateX(-PI/2),gold)
    arrow.position.set(0,-7.89,-83.5)
    arrow.scale.y=.26
    this.add(arrow)
    for(const [i,[x,z,yaw]] of [[-6,-77,PI/2],[6,-77,-PI/2],[0,-72,PI]].entries()) {
      const {spot}=this.lever('6b-crank'+i,x,z,yaw,()=>{
        state=turn(state,i)
        moving=.6
        last=i
        pulls++
        if(solved(state)) for(const s of this.crankSpots) this.deactivate(s.id)
      },{kind:'crank',label:['Turn A','Turn B','Turn C'][i]})
      const pull=spot.script!
      spot.active=false
      spot.script=async c=>{
        if(this.phase!=='seal') return
        void c.sfx('stone_slide')
        await pull(c)
        if(solved(state)) await this.soundAlarm(c)
        else if(pulls===6) await c.bubble(2,'Only the west crank turns the inner ring. Start there.')
      }
      this.crankSpots.push(spot)
    }
    this.machines.push(()=>{
      if(moving>0) {
        moving=Math.max(0,moving-STEP)
        for(const i of CRANKS[last]) bands[i].rotation.y=(S(moving,0,.6)-state[i])*PI/2
      } else if(solved(state) && sink<1) {
        sink=Math.min(1,sink+STEP)
        gold.emissive.set(0xffac21)
        dial.position.y=-7.94-.3*S(sink,0,1)
        dial.visible=sink<1
      }
    })
  }

  private async soundAlarm(c:ScriptContext) {
    this.phase='alarm'
    await c.lock(true)
    await c.shot(v(0,2,-74),v(0,-8,-81),650)
    await c.shake(3000,.28)
    void c.sfx('rumble')
    void c.sfx('steam')
    await c.wait(1250)
    await c.pan(v(-2,-3,-83),v(0,-7,-98),1400)
    for(let i=0;i<3;i++) {
      void c.sfx('bell')
      await c.wait(740)
    }
    void c.sfx('voices')
    await c.caption('The whole town heard it.')
    await c.bubble(2,'…Are those bells?')
    await c.shot(v(-12,-4,-50),v(-25,-6,-46),0)
    await c.bubble(1,"That's an alarm. That is DEFINITELY an alarm.")
    await c.follow()
    await c.bubble(0,'The lift! GO!')
    this.zones[1].music='chase'
    await c.playMusic('chase')
    await c.checkpoint(v(0,-7.36,-80))
    this.phase='escape'
    await c.setObjective('Get to the lift!')
    await c.lock(false)
  }

  private escape() {
    const door=this.block(-25,-5,-46,.56,6,6,this.masonry)
    const carving=this.decal('temple_door',-24.7,-5,-46,5.8,6,PI/2)
    this.name('6b-door',[door.collider],[door.mesh,carving])
    const crowd=this.crowd('lizard_guard',6,1.5,2,4,[864,192])
    crowd.mesh.visible=false
    const runners=Array.from({length:4},()=>({p:v(-24,-8,-46),leg:0}))
    const path=[v(-10,-8,-62),v(-3,-8,-84)]
    const smoke=this.cloud('smoke',6,0xe3f4ff)
    const dust=this.cloud('dust',4,0xffce86)
    this.nearby(-24,-46,36,()=>this.add(...dust))
    const vents=[-3,3].map(x=>new T.Matrix4().makeTranslation(x,-8,-85))
    this.instances(new T.CylinderGeometry(.45,.6,.34,10),this.bronze,vents)
    this.nearby(-5,-88,24,()=>{
      this.handle=this.lever('6b-lift',-5,-88,0,()=>{}).spot
      this.deactivate(this.handle.id)
    })
    this.volume('6b-board',v(0,-7.4,-98),v(3.2,1,3.2),c=>this.board(c),{when:()=>{
      const p=this.friends[0]?.p
      return this.phase==='escape' && !!p && Math.hypot(p.x,p.z+98)<=3
    }})
    this.caught=async c=>{
      this.phase='caught'
      await c.lock(true)
      void c.sfx('spotted')
      await c.bubble(1,"They've got— no!")
      await c.respawn()
      this.chaseTime=0
      this.show('6b-door')
      crowd.mesh.visible=false
      for(const r of runners) {
        r.p.set(-24,-8,-46)
        r.leg=0
      }
      this.phase='escape'
      await c.lock(false)
    }
    this.machines.push(leader=>{
      if(this.phase==='alarm' || this.phase==='escape') {
        for(const [i,puff] of smoke.entries()) {
          const f=(this.powerTime*.54+i/smoke.length)%1
          puff.visible=true
          puff.scale.setScalar(.4+2.6*f)
          puff.position.set((i%2?1:-1)*(3+f),-8+4*f,-85)
          puff.material.opacity=.6*(1-f)
        }
      } else if(smoke[0].visible) for(const puff of smoke) puff.visible=false
      const running=this.phase==='escape'
      if(!running && this.phase!=='rising') return
      const before=this.chaseTime
      this.chaseTime+=STEP
      if(before<2 && this.chaseTime>=2) {
        this.hide('6b-door')
        crowd.mesh.visible=true
        this.alerts.push(c=>c.sfx('collapse'))
      }
      // The rocks remain after a catch. Never pile another set on top of them.
      if(running && !this.signals.has('debris') && this.chaseTime>=.55) {
        this.signals.add('debris')
        this.alerts.push(async c=>{
          await c.shake(3400,.16)
          await c.debris({x:-1.5,y:-8,z:-86,width:5,depth:3,height:5})
          await c.wait(1350)
          await c.debris({x:1.6,y:-8,z:-93,width:5,depth:3,height:6})
        })
      }
      if(!crowd.mesh.visible) return
      for(const [i,puff] of dust.entries()) {
        const f=this.chaseTime-2
        puff.visible=f<1.5
        puff.position.set(-24+2*f,-7+f*i*.55,-48+i)
        puff.scale.setScalar(1+2*f)
        puff.material.opacity=Math.max(0,.8-f*.54)
      }
      for(const [i,r] of runners.entries()) {
        const t=this.chaseTime-2-i*.6
        const p=r.p
        const target=path[r.leg]??(running?leader.p:undefined)
        const dx=(target?.x??(i-1.5)*1.1)-p.x,dz=(target?.z??-89)-p.z
        const d=Math.hypot(dx,dz),step=3.8*STEP
        if(t>=0 && d>0) {
          p.x+=dx*Math.min(1,step/d)
          p.z+=dz*Math.min(1,step/d)
          if(d<=step && r.leg<path.length) r.leg++
        }
        const frame=t>=0 && d>step?1+Math.floor(t*11)%4:0
        crowd.set(i,p.x,-8,p.z,frame,dx<0,t>=0?1:0)
        if(running && t>=0 && Math.hypot(leader.p.x-p.x,leader.p.z-p.z)<1.3) {
          this.alerts.push(this.caught)
          break
        }
      }
    })
  }

  private cloud(key:string,n:number,color:number) {
    const map=texture(key,()=>{})
    return Array.from({length:n},()=>{
      const puff=new T.Sprite(new T.SpriteMaterial({map,color,depthWrite:false,transparent:true}))
      this.add(puff)
      puff.visible=false
      return puff
    })
  }

  private async board(c:ScriptContext) {
    this.phase='boarding'
    await c.lock(true)
    await this.gather(c,v(0,-7.36,-98))
    await c.shot(v(-2,-6,-85),v(-5,-7,-88),450)
    this.wave=true
    await this.handle.script!(c)
    await c.bubble(3,'Sketch! Come with us!')
    await c.wait(700)
    await c.shot(this.rideEye,this.rideTarget,0)
    this.phase='rising'
    await c.bubble(0,'Thank you, Sketch.')
    await c.bubble(3,'Up! Up is where home is!')
    await c.bubble(1,'Is it supposed to make that noise?')
    await c.waitFor('breakdown',Infinity)
    await c.shake(900,.28)
    void c.sfx('crumble')
    await c.bubble(2,'No no no no—')
    await c.bubble(1,"Halfway. We're HALFWAY.")
    await c.shot(v(-2,25,-101),v(1,21,-91),900)
    await c.bubble(0,'Then we climb the rest.')
    this.zones[2].music='ascent'
    await c.playMusic('ascent')
    this.spawnYaw=0
    await c.checkpoint(v(0,stuck+.64,-98))
    await this.climb(c)
    await c.follow(PI-this.spawnYaw)
    await c.lock(false)
  }

  // ---- 6c · The broken lift ---------------------------------------------------------------
  private async climb(c:ScriptContext) {
    await c.setObjective('Climb the shaft')
    await c.hint('Jump the gaps. A friend can throw you up at a gold ring.',6000)
  }

  private platform(stage:Stage) {
    const y=stage==='6c'?stuck:floor
    this.lift=this.physics.create(R.RigidBodyDesc.kinematicVelocityBased().setTranslation(0,y-.25,-98),
      R.ColliderDesc.cylinder(.25,3.2),scenery)
    const parts:T.BufferGeometry[]=[]
    for(const r of [1,2.95,3.16]) parts.push(new T.TorusGeometry(r,.064,5,48).rotateX(PI/2).translate(0,.24,0))
    const bulbs:T.BufferGeometry[]=[]
    for(let i=0;i<12;i++) {
      parts.push(new T.BoxGeometry(.12,.52,2.16).translate(0,0,2.08).rotateY(i*PI/6))
      bulbs.push(new T.CylinderGeometry(.1,.14,.12,8).translate(0,.3,3).rotateY(i*PI/6))
    }
    const lights=new T.MeshBasicMaterial({color:0xffb326})
    this.deck.add(new T.Mesh(new T.CylinderGeometry(3.2,3.2,.5,48),this.masonry),
      new T.Mesh(mergeGeometries(parts),this.bronze),new T.Mesh(mergeGeometries(bulbs),lights))
    this.add(this.deck)
    const sparks=this.cloud('spark',10,0xffb847)
    const velocity=v(0,0,0)
    this.machines.push(()=>{
      const y=this.lift.p.y+.25
      // Camera.shot keeps both locations by reference, including through the jolt.
      this.rideEye.y=y+3
      this.rideTarget.y=y+1
      lights.color.setHex(this.phase==='alarm' && Math.sin(this.powerTime*12)>0?0xffffff:
        this.phase==='cores'?0x453325:0xffba38)
      if(this.phase==='rising') {
        this.departing+=STEP
        if(this.departing>1.1 && this.sketch.sprite.visible) {
          this.wave=false
          this.sketch.place(this.sketch.p.x-STEP*3,-87.7)
          if(this.sketch.p.x<-9) this.sketch.sprite.visible=false
        }
        if(y>=stuck+.599) {
          this.signals.add('breakdown')
          this.sparks=1
          this.phase='jolt'
        } else velocity.y=Math.min(2.2,(stuck+.6-y)/STEP)
      }
      if(this.phase==='jolt') {
        velocity.y=Math.max(-3,(stuck-y)/STEP)
        if(y<=stuck+.001) {
          velocity.y=0
          this.phase='climb'
        }
      }
      if(velocity.y || this.lift.v.y) this.lift.body.setLinvel(velocity,true)
      if(this.sparks>0) {
        this.sparks=Math.max(0,this.sparks-STEP)
        const f=1-this.sparks
        for(const [i,spark] of sparks.entries()) {
          spark.visible=this.sparks>0
          spark.position.set(Math.sin(i*4)*(2.8+f),y+f*(4+i*.4)-7*f*f,Math.cos(i*4)*(2.8+f)-98)
          spark.scale.setScalar(.55*this.sparks)
        }
      }
    })
  }

  private shaft() {
    this.well(0,-98,9,-8.5,52,{rough:.032,openings:[
      {yaw:0,width:8,bottom:-8.5,top:2},{yaw:PI,width:4,bottom:49.5,top:54},
      {yaw:-PI/2,width:3.8,bottom:35,top:40.5},
    ]})
    const rails:T.Matrix4[]=[]
    for(const x of [-5.5,5.5]) for(const z of [-104.7,-91.3]) {
      rails.push(new T.Matrix4().makeScale(.2,60,.25).setPosition(x,22,z))
    }
    this.instances(new T.BoxGeometry(),this.bronze,rails)
    this.boxes([
      [0,20.76,-91.1,3.2,.48,4.4], // L1 reaches inward to r=4.7.
      [-11,36.2,-98,2,.5,3.8],[-12,37.3,-98,.4,4,4.5],
      [-10.5,37.3,-96,3.5,4,.4],[-10.5,37.3,-100,3.5,4,.4],[-10.5,39.35,-98,3.5,.4,4.5],
      [0,49.36,-112.5,1.65,.48,13.6],[0,49.36,-113.05,4.4,.48,12.5],
    ],this.masonry)
    this.boost(7.42,-95.35,undefined,24.6)
    this.ledge(7.42,28.2,-98,3.05,3.65,24.6)
    this.volume('6c-throw',v(7.3,25,-94.5),v(1.7,1.2,1.6),c=>c.bubble(2,'Throw me! Gently!'))
    this.spot('collectible','6c-nook',v(-11.15,36.86,-98))
    this.spot('collectible','6c-top',v(1.45,50,-109))
    this.spiral()
    this.tube([[0,-107,49.6,2.25,3.8],[0,-113,49.6,2.2,4],[0,-119,49.6,2.1,4.5]],
      {cap:true,rough:.06})
    this.glow(0,51,-116,0x9edaff,14,12)
    this.volume('6c-noodles',v(3,49,-105),v(2,2,2),c=>c.bubble(1,'My arms are noodles.'))
    this.volume('6c-end',v(0,50.4,-114),v(3,2,1),async c=>{
      await c.lock(true)
      await c.bubble(0,'Everyone here? Everyone.')
      await c.bubble(2,'Where does it go?')
      await c.bubble(0,"Up. That's all I need.")
      await c.caption('The machine had carried them halfway. The rest was up to them.')
      await c.gotoArea()
    })
  }

  /** Arc lengths in metres along r=8, measured from L1 toward the east. Each
   * flight is a continuous ribbon with matching collision triangles. */
  private spiral() {
    const brackets:T.Matrix4[]=[],lips:T.Matrix4[]=[],stairs:T.BufferGeometry[]=[]
    const point=(s:number,y:number,r=8)=>v(r*Math.sin(s/8),y,-98+r*Math.cos(s/8))
    const flight=(from:number,to:number,low:number,high:number)=>{
      const n=Math.ceil((to-from)/.75)
      const positions:number[]=[],uv:number[]=[],index:number[]=[]
      for(let j=0;j<=n;j++) {
        const s=lerp(from,to,j/n),y=lerp(low,high,j/n)
        for(const d of [0,.32]) for(const r of [7.2,9.15]) {
          const p=point(s,y-d,r)
          positions.push(p.x,p.y,p.z)
          uv.push((r-7.2)/2+d,s/2)
        }
        const a=4*j
        if(j) {
          // Top, inward face and underside. The outside edge is buried in the well.
          index.push(a-4,a-3,a,a,a-3,a+1, a-2,a-4,a,a-2,a,a+2, a-2,a+2,a-1,a-1,a+2,a+3)
          if(j%3===1) brackets.push(new T.Matrix4().makeRotationY(s/8).setPosition(point(s,y-.42)))
        }
        if(!j) index.push(0,2,1,1,2,3)
        if(j===n) index.push(a,a+1,a+2,a+1,a+3,a+2)
      }
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
      geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      geo.setIndex(index)
      stairs.push(geo)
      this.physics.fixed(R.ColliderDesc.trimesh(new Float32Array(positions),new Uint32Array(index)))
    }
    const gap=(s:number,y:number)=>{
      for(const side of [0,1]) {
        const a=s+side*1.2
        lips.push(new T.Matrix4().makeRotationY(a/8).setPosition(point(a,y+side*.4)))
      }
    }
    flight(1,9.9,21,24.6)
    flight(9.9,4*PI,24.6,24.6)
    // The straight catch pad spans the missing stair at the east wall.
    // Leave 1.2 m level before each bronze lip, keeping the ramps below 25° at r=8.
    flight(16,22.8,28.2,31.35)
    flight(22.8,24,31.35,31.35)
    gap(24,31.35)
    flight(25.2,36,31.75,36.2)
    flight(36,37.7,36.2,36.2)
    flight(37.7,45,36.2,39.2)
    // A separate breakaway slab spans 45..46.6.
    flight(46.6,50,39.2,40.75)
    flight(50,51.2,40.75,40.75)
    gap(51.2,40.75)
    flight(52.4,61.4,41.15,45.05)
    flight(61.4,63,45.05,45.05)
    flight(63,66.4,45.05,46.6)
    flight(66.4,67.6,46.6,46.6)
    gap(67.6,46.6)
    flight(68.8,74.7,47,49.6)
    flight(74.7,24*PI,49.6,49.6)
    const steps=mergeGeometries(stairs).toNonIndexed()
    steps.computeVertexNormals()
    this.add(new T.Mesh(steps,this.masonry))
    this.instances(new T.BoxGeometry(.23,.25,2.1),this.bronze,brackets)
    this.instances(new T.BoxGeometry(.13,.1,1.93),new T.MeshBasicMaterial({color:0xffb948}),lips)
    for(const [i,p] of [v(7.42,28.2,-99.85),point(36.85,36.2),point(62.2,45.05)].entries()) {
      this.glow(p.x,p.y+1.6,p.z,0x75ddff,5,6)
      this.volume('6c-landing'+i,v(p.x,p.y+.55,p.z),v(1.4,.55,1.35),async c=>{
        this.spawnYaw=[PI,0,PI][i]
        await c.checkpoint(v(p.x,p.y+.64,p.z))
      },{when:()=>this.checkpoint.y<p.y})
    }
    const at=point(45.8,39,8.1)
    const slab=this.block(at.x,at.y,at.z,1.88,.4,2.04,this.art.toon(0xc47c54,'temple_stone'))
    slab.mesh.rotation.y=45.8/8
    slab.collider.setRotation(slab.mesh.quaternion)
    let drop=-1
    this.machines.push(({p})=>{
      if(drop<0) {
        if(Math.abs(p.y-39.77)>.12 || p.distanceToSquared(at)>2) return
        drop=0
        this.alerts.push(c=>c.bubble(3,"That one's going—"))
      }
      drop+=STEP
      if(drop>=1 && slab.collider.isEnabled()) {
        slab.collider.setEnabled(false)
        this.alerts.push(c=>c.sfx('crumble'))
      }
      const t=Math.max(0,drop-1)
      slab.mesh.position.y=at.y+.03*Math.sin(drop*45)-8.5*t*t
      slab.mesh.visible=t<1.4
    })
    // A lower turn can catch a fall well above the bottom, even as a ragdoll.
    let recovering=false
    this.machines.push(({p})=>{
      if(this.phase!=='climb' || recovering || p.y>=this.checkpoint.y-4) return
      recovering=true
      this.alerts.push(async c=>{
        await c.lock(true)
        drop=-1
        slab.mesh.position.copy(at)
        slab.mesh.visible=true
        slab.collider.setEnabled(true)
        await c.respawn()
        await c.lock(false)
        recovering=false
      })
    })
  }

  update(_time:number,party:readonly Actor[]) {
    const leader=party[0]
    if(!leader) return
    this.friends=party
    // Keep fallen bots available for the throw, even when all three miss L1.
    if(this.phase==='climb') for(let i=1;i<party.length;i++) {
      const bot=party[i] as Character
      if(bot.p.y<18 && !bot.heldBy && !bot.held) bot.place(this.checkpoint,this.spawnYaw)
    }
    const s=this.sketch
    const reading=this.held && leader.p.z>-16 && s.p.z===-11
    if(s.sprite.visible && !reading && !this.departing && (this.revealed || s.p.z>-30)) {
      // A runner can pass the carving before Sketch gets there.
      s.update(STEP,leader.p.z<-15 && s.p.z>=-11?s:leader)
    }
    for(const run of this.machines) run(leader)
  }

  draw(alpha:number,t:number,eye:T.Vector3,player:T.Vector3) {
    super.draw(alpha,t,eye,player)
    this.lift.interpolate(this.deck,alpha)
    const hall=S(-player.z,28,39),shaft=S(player.y,0,9)*hall,warm=this.warmth*hall
    this.fog.color.copy(moods[0]).lerp(moods[1],hall).lerp(moods[2],warm).lerp(moods[3],shaft)
    this.fog.density=lerp(.05,.03,hall)-.01*Math.max(warm,shaft)
    this.fill.intensity=lerp(.9+1.3*warm,1.85,shaft)
    this.fill.color.setHex(shaft>.5?0xb9deff:0xffe5c5)
    for(const {mesh,at,range} of this.details) mesh.visible=eye.distanceToSquared(at)<range*range
    for(const prop of this.loose) if(prop.kind!=='core') prop.mesh.visible=eye.distanceToSquared(prop.p)<28*28
    for(const spot of this.spots) spot.mesh.visible=spot.active && player.distanceToSquared(spot.at)<22*22
    const s=this.sketch
    if(s.sprite.visible) {
      const right=this.right.subVectors(player,eye).setY(0).normalize()
      right.set(-right.z,0,right.x)
      s.draw(t,right)
      if(this.wave || this.departing || (s.p.z<-87 && s.p.distanceToSquared(player)<16)) {
        const map=s.sprite.material.map!
        const frame=this.departing>1.1?1+Math.floor(t*7)%2:3
        map.offset.x=(frame+(map.repeat.x<0?1:0))/4
      }
    }
  }
}
