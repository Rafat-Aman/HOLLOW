import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { Chapter5 } from '../src/chapters/ch5'
import { Chapter6 } from '../src/chapters/ch6'
import { Epilogue } from '../src/chapters/epilogue'
import { Character, headlamp } from '../src/characters/Character'
import { MOVE, STEP } from '../src/config'
import { Intent } from '../src/controllers/InputSource'
import { Game } from '../src/game/Game'
import * as album from '../src/game/PhotoAlbum'
import { sound } from '../src/game/systems/Audio'
import { ScriptRunner, WorldEvents } from '../src/game/systems/Script'
import { down, Group } from '../src/physics/World'
import { release, take, toss } from '../src/social/Grab'
import { Companion, stepCompanion } from '../src/world/Companion'
import { hears } from '../src/world/Guard'
import { captures, CRUMBLE_FALL, crumbleTick, impact, Kit, onPlate, ventPhase, type CrumbleClock } from '../src/world/Kit'
import { CRANKS, presses, solved, turn } from '../src/world/Rings'
import { Town } from '../src/world/Town'

// Keep the real scene and physics in Node, without creating canvases.
vi.mock('../src/ui/dom',()=>({}))
vi.mock('../src/render/Art',async importOriginal=>({
  ...await importOriginal<typeof import('../src/render/Art')>(),
  texture:()=>new T.Texture(),
  Art:class {
    tile() {return new T.Texture()}
    light() {return new T.Sprite()}
    toon() {return new T.MeshToonMaterial()}
    outlined(geometry:T.BufferGeometry,material:T.Material) {return new T.Mesh(geometry,material)}
    blob() {return ()=>{}}
  },
}))

const origin={x:0,z:0}
it('hears sounds in any direction up to the radius',()=>{
  expect(hears(origin,{x:-3,z:4},5)).toBe(true)
  expect(hears(origin,{x:-3,z:4.01},5)).toBe(false)
})

it('requires both a hard speed drop and downward motion on the previous tick',()=>{
  const still=new T.Vector3()
  expect(impact(new T.Vector3(4,-3,0),still)).toBe(true)
  expect(impact(new T.Vector3(0,-6,0),new T.Vector3(0,2,0))).toBe(false)
  expect(impact(new T.Vector3(0,-2,8),still)).toBe(false)
  expect(impact(new T.Vector3(0,6,0),still)).toBe(false)
})

it('tests the whole plate footprint from the surface through 1.3 m above it',()=>{
  const plate={x:1,y:-8,z:2,w:2,d:3}
  expect(onPlate(plate,{x:0,y:-8,z:3.5})).toBe(true)
  expect(onPlate(plate,{x:2,y:-6.7,z:.5})).toBe(true)
  for(const [x,y,z] of [[2.01,-7,2],[1,-7,.49],[1,-8.01,2],[1,-6.69,2]]) {
    expect(onPlate(plate,{x,y,z})).toBe(false)
  }
})

it.each([[false,1.2],[true,1]] as const)('captures cores in a 3D radius (held=%s, radius=%s)',(held,radius)=>{
  const at={x:0,y:0,z:0}
  expect(captures(at,{...at,y:radius},held)).toBe(true)
  expect(captures(at,{...at,y:radius,x:.01},held)).toBe(false)
  expect(captures(at,{x:.5,y:.5,z:.5},held)).toBe(true)
})

describe('linked rings',()=>{
  it('solves the starting seal with A, B, B, C in every order',()=>{
    const start=[3,1,1]
    expect(CRANKS).toEqual([[0,1],[1,2],[2]])
    expect(presses(start)).toEqual([1,2,1])
    expect(turn(start,0)).toEqual([0,2,1])
    expect(solved(start)).toBe(false)
    for(let a=0;a<4;a++) for(let c=0;c<4;c++) if(a!==c) {
      const order=[1,1,1,1]
      order[a]=0
      order[c]=2
      expect(order.reduce(turn,start)).toEqual([0,0,0])
    }
  })
  it('finds a solution in at most three pulls per crank for all 64 states',()=>{
    for(let n=0;n<64;n++) {
      let state=[n%4,Math.floor(n/4)%4,Math.floor(n/16)]
      presses(state).forEach((count,crank)=>{
        expect([0,1,2,3]).toContain(count)
        for(let i=0;i<count;i++) state=turn(state,crank)
      })
      expect(solved(state)).toBe(true)
    }
  })
})

describe('companion route',()=>{
  const start={...origin,index:0,waited:0}
  it('slows down beyond 9 m and stops at the last waypoint',()=>{
    const route=[origin,{x:0,z:6}]
    expect(stepCompanion(route,start,1,{x:0,z:-9}).z).toBeCloseTo(2.6)
    expect(stepCompanion(route,start,1,{x:0,z:-10}).z).toBeCloseTo(1.6)
    expect(stepCompanion(route,start,1,{x:0,z:10}).z).toBeCloseTo(2.6)
    expect(stepCompanion(route,start,5,origin)).toMatchObject({z:6,walking:false})
  })
  it('waves until the leader comes within 4 m',()=>{
    const route=[origin,{x:5,z:0,wait:'leader',wave:true},{x:10,z:0}] as const
    const waiting=stepCompanion(route,start,3,origin)
    expect(waiting).toMatchObject({x:5,walking:false,waving:true})
    expect(stepCompanion(route,waiting,1,{x:1,z:0})).toMatchObject({x:7.6,walking:true,waving:false})
  })
  it('counts only time at the waypoint toward a timed wait',()=>{
    const route=[origin,{x:2.6,z:0,wait:2,wave:true},{x:8,z:0}]
    const waiting=stepCompanion(route,start,2,origin)
    expect(waiting).toMatchObject({x:2.6,waited:1,waving:true})
    expect(stepCompanion(route,waiting,1.5,origin).x).toBeCloseTo(3.9)
  })
})

describe('area mechanics',()=>{
  let kit:Kit
  beforeAll(async()=>{await R.init()})
  beforeEach(()=>{kit=new Kit()})
  afterEach(()=>{vi.restoreAllMocks();kit.dispose()})

  it('keeps a repeatable prompt active without queuing extra pulls during its script',async()=>{
    let release!:()=>void
    const wait=new Promise<void>(done=>{release=done})
    const sfx=vi.fn(),pull=vi.fn()
    const scripts=new ScriptRunner(new WorldEvents({sfx,wait:()=>wait}))
    const {spot}=kit.lever('turn',0,0,Math.PI/2,pull,{kind:'crank',label:'Turn'})
    const player=new Character(0,kit,new Intent(),spot.at)
    player.input.interact=true
    // Exercise Game's interaction path without starting the browser loop.
    const game=Object.assign(Object.create(Game.prototype),{area:kit,scripts,camera:{photo:false}})
    game.social(player)
    game.social(player)
    await Promise.resolve()
    game.social(player)
    expect(game.action).toBe('Turn')
    expect(spot.active).toBe(true)
    expect(sfx).toHaveBeenCalledWith('lever')
    release()
    await scripts.run(async()=>{})
    expect(pull).toHaveBeenCalledTimes(1)
    game.social(player)
    await scripts.run(async()=>{})
    expect(pull).toHaveBeenCalledTimes(2)
    kit.deactivate(spot.id)
    const once=kit.spot('examine','once',spot.at)
    game.social(player)
    expect(once.active).toBe(false)
  })

  it.each(['lever','crank'] as const)('animates a %s through one 700 ms cycle',async kind=>{
    const {mesh,spot}=kit.lever('handle',0,0,0,()=>{},{kind})
    const wait=vi.fn()
    await spot.script!(new WorldEvents({sfx:()=>{},wait}).context)
    expect(wait).toHaveBeenCalledWith(700)
    const arm=mesh.children.at(-1)!
    for(let i=1;i<=21;i++) kit.step(i*STEP,[])
    if(kind==='crank') expect(arm.rotation.z).toBeCloseTo(-Math.PI)
    else expect(arm.rotation.x).toBeGreaterThan(Math.PI/2)
    for(let i=22;i<=42;i++) kit.step(i*STEP,[])
    expect(arm.rotation.x).toBeCloseTo(0)
    expect(arm.rotation.z).toBeCloseTo(kind==='crank'?-2*Math.PI:0)
  })

  it('presses once across a handoff from a friend to a crate and resets when clear',()=>{
    const sfx=vi.spyOn(sound,'sfx')
    kit.at(10,0,5)
    const plate=kit.plate('vault',1,2)
    const friend={p:new T.Vector3(11,.57,7),input:{crouch:false}}
    const y=plate.mesh.position.y
    kit.step(0,[{...friend,doll:{}}])
    expect(plate.pressed).toBe(false)
    kit.step(STEP,[friend])
    expect(plate.pressed).toBe(true)
    expect(plate.mesh.position.y).toBeCloseTo(y-.05)
    const crate=kit.prop('crate',1,2)
    kit.step(2*STEP,[])
    expect(kit.signals.has('plate:vault')).toBe(true)
    expect(sfx).toHaveBeenCalledExactlyOnceWith('plate')
    crate.p.x+=2
    kit.step(3*STEP,[])
    expect(kit.signals.has('plate:vault')).toBe(false)
    expect(plate.mesh.position.y).toBe(y)
  })

  it('snaps one released core into a socket and keeps its lamp and fixed body there',()=>{
    const socket=kit.socket('west',1,1,2)
    const crate=kit.prop('crate',1,2,1)
    const core=kit.prop('core',2.1,2,1)
    const friend=new Character(1,kit,new Intent(),new T.Vector3(2.1,.68,1.08))
    expect(core.motion.body.mass()).toBeCloseTo(3)
    expect(core.motion.body.collider(0).radius()).toBeCloseTo(.3)
    take(friend,core)
    kit.step(0,[friend])
    expect(socket.filled).toBe(false)
    release(friend)
    const spare=kit.prop('core',1.6,2,1)
    kit.step(STEP,[])
    kit.finish()
    kit.step(2*STEP,[])
    expect(kit.loose).toEqual([crate,spare])
    expect(socket.filled).toBe(true)
    expect(kit.signals.has('socket:west')).toBe(true)
    expect(core.motion.body.isFixed()).toBe(true)
    expect(core.p).toEqual(socket.at)
    kit.draw(1,0,new T.Vector3(),socket.at)
    expect(core.mesh.position).toEqual(socket.at)
    expect(kit.scene.children.find(o=>o instanceof T.PointLight)?.position).toEqual(socket.at)
  })

  it('lights an empty rim near a core and releases the real grip joint before capture',()=>{
    const socket=kit.socket('east',0,1,0)
    const rim=socket.mesh.children[0] as T.Mesh<T.BufferGeometry,T.MeshToonMaterial>
    const friend=new Character(2,kit,new Intent(),new T.Vector3(0,.68,-1.75))
    const core=kit.prop('core',0,-2.9,1)
    kit.step(0,[friend])
    expect(rim.material.emissiveIntensity).toBeGreaterThan(0)
    core.p.z=-3.1
    kit.step(STEP,[friend])
    expect(rim.material.emissiveIntensity).toBe(0)
    core.motion.body.setTranslation({x:0,y:1,z:-.83},true)
    core.motion.reset()
    take(friend,core)
    const grip=friend.joint!
    expect(grip.isValid()).toBe(true)
    kit.step(2*STEP,[friend])
    kit.physics.step()
    expect(grip.isValid()).toBe(false)
    expect(friend.joint).toBeUndefined()
    expect(friend.held).toBeUndefined()
    expect(core.held).toBe(false)
    expect(core.p).toEqual(socket.at)
    expect(core.motion.body.isFixed()).toBe(true)
    expect(kit.loose).not.toContain(core)
    expect(socket.filled).toBe(true)
    expect(rim.material.emissiveIntensity).toBe(0)
  })

  it('slides at 3 m/s and waits for both a character and a protruding crate before closing',()=>{
    const sfx=vi.spyOn(sound,'sfx')
    const gate=kit.gate('vault',0,1.5,0,.5,3,3)
    kit.wall(0,-.5,0,10,1,10,false)
    const friend=new Character(0,kit,new Intent(),new T.Vector3(3,.6,0))
    const crate=kit.prop('crate',3,2)
    const tick=(n:number)=>{
      for(let i=0;i<n;i++) {
        kit.step(i*STEP,[friend])
        kit.physics.step()
      }
    }
    gate.open(true)
    tick(30)
    expect(gate.motion.p.y).toBeCloseTo(3)
    expect(gate.isOpen).toBe(false)
    tick(30)
    expect(gate.isOpen).toBe(true)
    friend.warp(new T.Vector3(0,.6,0))
    gate.open(false)
    tick(5)
    expect(gate.motion.p.y).toBeCloseTo(4.5)
    crate.motion.body.setTranslation({x:.55,y:.5,z:1},true)
    tick(1)
    friend.warp(new T.Vector3(3,.6,0))
    tick(5)
    expect(gate.motion.p.y).toBeCloseTo(4.5)
    expect(sfx).toHaveBeenCalledExactlyOnceWith('stone_slide')
    crate.motion.body.setTranslation({x:3,y:.5,z:2},true)
    tick(61)
    expect(gate.motion.p.y).toBeCloseTo(1.5)
    expect(sfx).toHaveBeenCalledTimes(2)
  })

  it('moves and removes the surface and swim volume using the original pool coordinates',()=>{
    kit.at(3,5,4)
    const pool=kit.pool(0,0,4,6,1)
    kit.finish()
    pool.setLevel(-2)
    kit.physics.step()
    expect(kit.waves.children[0].position.y).toBe(3)
    expect(kit.water[0].level).toBe(3)
    expect(kit.water[0].collider.translation()).toMatchObject({x:3,y:1,z:4})
    pool.remove()
    expect(kit.waves.children).toHaveLength(0)
    expect(kit.water).toHaveLength(0)
    expect(kit.physics.world.colliders.len()).toBe(0)
  })

  it('cuts arched entrances across the well seam and through the top rim',()=>{
    kit.zone('shaft')
    kit.at(2,1,-3)
    kit.wall(14,10,0,2,4,2)
    kit.well(0,0,9,-8.5,52,{rough:0,openings:[
      {yaw:0,width:8,bottom:-8.5,top:2},{yaw:Math.PI,width:4,bottom:49.5,top:54},
    ]})
    kit.finish()
    const ray=(x:number,y:number,z=1)=>kit.physics.ray({x:2+x,y:1+y,z:-3},{x:0,y:0,z},12,Group.camera)
    expect(ray(0,0)).toBeNull()
    expect(ray(0,1.8)).toBeNull()
    expect(ray(3.5,1.8)).not.toBeNull()
    expect(ray(0,3)!.timeOfImpact).toBeCloseTo(9)
    expect(ray(0,49,-1)).not.toBeNull()
    expect(ray(0,50,-1)).toBeNull()
    expect(kit.physics.ray({x:2,y:55,z:-3},down,70)).toBeNull()
    expect(kit.scene.getObjectByName('shaft')!.children).toHaveLength(1)
  })

  it('only adds colliders for solid houses and reports the walkable summit in world space',()=>{
    const town=new Town(kit)
    expect(town.houses([[0,0,1,0]])[0].top).toBeCloseTo(3.95)
    expect(kit.physics.world.colliders.len()).toBe(0)
    kit.at(10,2,4)
    const [roof]=town.houses([[1,2,1,.4]],{solid:true})
    expect(roof).toMatchObject({x:11,z:6,radius:2.1})
    expect(roof.top).toBeCloseTo(2.45+.45*roof.radius)
    kit.physics.step()
    expect(kit.physics.world.colliders.len()).toBe(2)
    const hit=kit.physics.ray({x:11,y:6,z:6},down,6,Group.camera)!
    expect(6-hit.timeOfImpact).toBeCloseTo(roof.top)
    expect(kit.physics.ray({x:12.7,y:6,z:6},down,6)!.normal.y).toBeGreaterThan(MOVE.slopeCos)
    expect(kit.physics.ray({x:8,y:1,z:6},{x:1,y:0,z:0},3)!.timeOfImpact).toBeCloseTo(1.95)
  })

  it('resumes the interrupted patrol after inspecting a fixed sound location',()=>{
    const guard=kit.guard({path:[[0,0],[5,0]],speed:1})
    guard.update(2,undefined)
    const at=new T.Vector3(2,0,3)
    kit.noise(at)
    at.z=9
    expect(guard.update(1,{p:new T.Vector3(2,.57,3),input:{crouch:false}})).toBe(true)
    expect(guard.p.z).toBe(1)
    kit.noise(new T.Vector3(2,0,4))
    guard.update(1,undefined)
    expect(guard.p.z).toBe(2)
    guard.update(4,undefined)
    guard.update(2,undefined)
    expect(guard.p).toEqual(new T.Vector3(2,0,0))
    guard.update(1,undefined)
    expect(guard.p.x).toBe(3)
  })

  it('returns a redirected standing guard to the original post and facing',()=>{
    const guard=kit.guard({path:[[0,0]],speed:1,yaw:1,look:0})
    guard.investigate({x:0,z:3})
    guard.update(1,undefined)
    guard.investigate({x:3,z:1})
    guard.update(2,undefined)
    guard.update(1,undefined)
    expect(guard.yaw).toBeGreaterThan(Math.PI/2)
    guard.update(3,undefined)
    guard.update(3,undefined)
    guard.update(STEP,undefined)
    expect(guard.p).toEqual(new T.Vector3())
    expect(guard.yaw).toBe(1)
  })

  it.each([4,5])('ignores settling props and respects Chapter %i impact behaviour',chapter=>{
    kit.chapter=chapter
    const prop=kit.prop('crate',1,2)
    const noise=vi.spyOn(kit,'noise')
    function land(t:number) {
      prop.motion.v.y=-7
      kit.step(t,[])
      prop.motion.v.y=0
      kit.step(t+STEP,[])
    }
    land(100)
    expect(noise).not.toHaveBeenCalled()
    for(let i=2;i<60;i++) kit.step(100+i*STEP,[])
    land(101)
    if(chapter===4) expect(noise).not.toHaveBeenCalled()
    else expect(noise).toHaveBeenCalledExactlyOnceWith(prop.p)
  })

  it('stands until started and finishes on arrival even with a final wait',()=>{
    const guide=new Companion(kit,kit.scene,[origin,{x:-2,z:0,wait:3,wave:true}])
    const leader={p:new T.Vector3()}
    guide.update(1,leader)
    expect(guide.p.x).toBe(0)
    expect(guide.done).toBe(false)
    guide.start()
    guide.update(1,leader)
    expect(guide.p.x).toBe(-2)
    expect(guide.done).toBe(true)
  })
})

describe('Chapter 5 crossings',()=>{
  let area:Chapter5
  beforeAll(async()=>{await R.init()})
  beforeEach(()=>{area=new Chapter5('5b')})
  afterEach(()=>area.dispose())

  function player(x:number,z:number) {
    const input=new Intent()
    const leader=new Character(0,area,input,new T.Vector3(x,.65,z))
    let time=0
    function tick(frames=1) {
      for(let i=0;i<frames;i++) {
        time+=STEP
        leader.tick(time)
        input.clearEdges()
        area.step(time,[leader])
        area.physics.step()
      }
    }
    tick(90)
    return {leader,input,tick}
  }

  it('can jump the steps, walk the moving deck and descend the far side',()=>{
    const {leader,input,tick}=player(24,-44)
    for(const z of [-54,-70]) {
      const roof=area.physics.ray({x:24,y:6,z},down,6,Group.world)!
      expect(6-roof.timeOfImpact).toBeCloseTo(3.395)
    }
    input.z=-1
    let crossed=false
    for(let i=0;i<780 && leader.p.z>-78;i++) {
      // Jump against each riser. Walk normally once on the cap.
      if(leader.grounded && leader.p.z>-53 && Math.abs(leader.v.z)<.1) input.jump=input.pressed=true
      tick()
      if(Math.abs(leader.p.z+62)<.1 && leader.p.y>3) crossed=true
    }
    expect(crossed).toBe(true)
    expect(leader.p.z).toBeLessThanOrEqual(-78)
    expect(leader.doll).toBeUndefined()
    expect(area.alerts).toHaveLength(0)
  })

  it('draws the west guard east with a normal crate throw',()=>{
    const {leader,tick}=player(-19,-50.9)
    const crate=area.loose.find(p=>Math.abs(p.p.x+19)<.1)!
    const guard=area.guards.find(g=>g.p.x===-26)!
    take(leader,crate)
    tick(45)
    expect(guard.p.x).toBe(-26)
    toss(leader,new T.Vector3(0,-.24,-1))
    tick(180)
    expect(crate.p.z).toBeLessThan(-55)
    expect(guard.p.x).toBeGreaterThan(-24)
    expect(guard.p.z).toBeGreaterThan(-62)
  })
})

describe('Chapter 6 crossings',()=>{
  beforeAll(async()=>{await R.init()})
  let area:Chapter6
  afterEach(()=>area.dispose())

  function party(stage:'6b'|'6c') {
    area=new Chapter6(stage)
    const friends=area.spawn.map((p,i)=>new Character(i,area,new Intent(),p))
    let time=0
    function tick(frames=1) {
      for(let j=0;j<frames;j++) {
        time+=STEP
        for(const c of friends) {
          c.tick(time)
          c.input.clearEdges()
        }
        area.step(time,friends)
        area.physics.step()
      }
    }
    tick(20)
    return {leader:friends[0],helper:friends[1],tick}
  }

  it('releases the vault plate after a friend steps off or a weight leaves too soon',()=>{
    const {leader,tick}=party('6b')
    leader.place(new T.Vector3(20,-7.36,-55))
    tick(90)
    expect(area.signals.has('plate:vault')).toBe(true)
    leader.place(area.spawn[0])
    tick(90)
    expect(area.signals.has('plate:vault')).toBe(false)
    const crate=area.loose.find(p=>p.kind==='crate')!
    crate.motion.body.setTranslation({x:20,y:-7.6,z:-55},true)
    tick(30)
    expect(area.signals.has('plate:vault')).toBe(true)
    crate.motion.body.setTranslation({x:17,y:-7.5,z:-52},true)
    tick(90)
    expect(area.signals.has('plate:vault')).toBe(false)
    expect(area.physics.ray({x:26,y:-7,z:-61},{x:1,y:0,z:0},2,Group.world)).not.toBeNull()
  })

  it('keeps the vault open after a settled crate is knocked off the plate',()=>{
    const {tick}=party('6b')
    const crate=area.loose.find(p=>p.kind==='crate')!
    crate.motion.body.setTranslation({x:20,y:-7.5,z:-55},true)
    tick(90)
    expect(area.signals.has('plate:vault')).toBe(true)
    const doorway=()=>area.physics.ray({x:26,y:-7,z:-61},{x:1,y:0,z:0},2,Group.world)
    expect(doorway()).toBeNull()
    crate.motion.body.setTranslation({x:17,y:-7.5,z:-52},true)
    tick(90)
    expect(area.signals.has('plate:vault')).toBe(true)
    expect(doorway()).toBeNull()
  })

  it('recovers once from a lower flight above y=18 and restores the broken slab',async()=>{
    const {leader,tick}=party('6c')
    area.checkpoint.set(-7.95,36.84,-98.85)
    const slab=new T.Vector3(8.1*Math.sin(45.8/8),39.84,-98+8.1*Math.cos(45.8/8))
    leader.place(slab)
    tick(70)
    expect(area.physics.ray(slab,down,1,Group.world)).toBeNull()
    area.alerts.length=0
    leader.place(new T.Vector3(0,21.6,-91.1))
    tick(10)
    const respawn=vi.fn(()=>leader.place(area.checkpoint))
    const events=new WorldEvents({lock:()=>{},respawn})
    for(const script of area.alerts) await script(events.context)
    expect(respawn).toHaveBeenCalledTimes(1)
    tick()
    expect(area.physics.ray(slab,down,1,Group.world)).not.toBeNull()
  })

  it('leaves at least a metre of level stone before each jump',()=>{
    party('6c')
    for(const [lip,y] of [[24,31.35],[51.2,40.75],[67.6,46.6]]) {
      for(const offset of [1.1,.6,.05]) {
        const angle=(lip-offset)/8
        const above={x:8*Math.sin(angle),y:y+1,z:-98+8*Math.cos(angle)}
        expect(area.physics.ray(above,down,2,Group.world)?.timeOfImpact).toBeCloseTo(1)
      }
    }
  })

  it.each(['6b','6c'] as const)('lands a bot throw on the high shelf in %s',stage=>{
    const {leader,helper,tick}=party(stage)
    const mark=area.boosts.find(b=>stage==='6b'?b.at.y<0:b.at.y>20)!
    helper.warp(mark.at)
    helper.yaw=Math.PI
    take(helper,leader,true)
    tick(37)
    toss(helper,mark.dir,true)
    tick(175)
    const edge=area.ledges.find(e=>e.x===mark.at.x)!
    expect(leader.doll).toBeUndefined()
    expect(leader.p.z).toBeLessThan(edge.z)
    expect(leader.p.y).toBeCloseTo(edge.y+MOVE.half,1)
  })

  it('jumps from the stopped lift to L1 and walks up to the boost',()=>{
    const {leader,tick}=party('6c')
    expect(area.zoneAt(leader.p)).toBe('shaft')
    leader.input.z=1
    tick(37)
    leader.input.jump=leader.input.pressed=true
    tick(51)
    leader.input.z=0
    leader.input.jump=false
    tick(30)
    expect(leader.p.y).toBeCloseTo(21+MOVE.half,1)
    expect(leader.p.z).toBeGreaterThan(-93.3)
    const target=new T.Vector3()
    for(let n=0;n<250;n++) {
      const angle=Math.atan2(leader.p.x,leader.p.z+98)
      if(angle>1.23) break
      target.set(8*Math.sin(angle+.12),leader.p.y,-98+8*Math.cos(angle+.12)).sub(leader.p).normalize()
      leader.input.x=target.x
      leader.input.z=target.z
      tick()
    }
    expect(leader.p.distanceTo(area.boosts.find(b=>b.at.y>20)!.at)).toBeLessThan(1.2)
  })
})

describe('Chapter 7 engine',()=>{
  beforeAll(async()=>{await R.init()})
  let kit:Kit
  beforeEach(()=>{kit=new Kit()})
  afterEach(()=>{vi.restoreAllMocks();kit.dispose()})
  function run(friends:Character[],from=0) {
    let time=from
    return (frames=1)=>{
      for(let j=0;j<frames;j++) {
        time+=STEP
        for(const c of friends) {
          c.tick(time)
          c.input.clearEdges()
        }
        kit.step(time,friends)
        kit.physics.step()
      }
    }
  }

  it('cycles a vent through blast, idle and warn, shifted by its phase',()=>{
    const at=(t:number,phase=0)=>ventPhase(t,4.5,1.2,.8,phase)
    expect([at(0),at(1.19),at(1.2),at(3.69),at(3.71),at(4.49),at(4.5)])
      .toEqual(['blast','blast','idle','idle','warn','warn','blast'])
    expect(at(0,3.8)).toBe('warn')
    expect(at(.7,3.8)).toBe('blast')
    expect(at(-.5)).toBe('warn')
  })

  it('counts a stepped-on crumble down from the first touch and lets it go once',()=>{
    const clock:CrumbleClock={stage:'solid',timer:0}
    for(let i=0;i<60;i++) expect(crumbleTick(clock,STEP,true)).toBe(false)
    expect(clock.stage).toBe('solid')
    let fell=0
    for(let i=1;i<=30;i++) if(crumbleTick(clock,STEP,i===1,.5)) {
      fell++
      expect(i).toBe(30)
    }
    expect(fell).toBe(1)
    expect(clock.stage).toBe('falling')
    for(let i=0;i<Math.ceil(CRUMBLE_FALL/STEP)+1;i++) expect(crumbleTick(clock,STEP,true,.5)).toBe(false)
    expect(clock.stage).toBe('gone')
  })

  it('drops a stepped-on plank under a friend and restores it in place',()=>{
    const plank=kit.crumble(0,2,0,1.6,.12,1.6,{step:.5})
    kit.finish()
    const friend=new Character(0,kit,new Intent(),new T.Vector3(0,2.06+MOVE.half+.02,0))
    const tick=run([friend])
    tick(20)
    expect(plank.fallen).toBe(true)
    expect(friend.p.y).toBeGreaterThan(2.5)
    tick(40)
    expect(kit.physics.ray(new T.Vector3(.5,3,.5),down,2,Group.world)).toBeNull()
    expect(friend.p.y).toBeLessThan(1.5)
    kit.restoreCrumbles()
    expect(plank.fallen).toBe(false)
    kit.render(1,1)
    kit.physics.step()
    expect(kit.physics.ray(new T.Vector3(.5,3,.5),down,2,Group.world)?.timeOfImpact).toBeCloseTo(.94,2)
  })

  it('keeps a friend crouched under a low ceiling until there is room to stand',()=>{
    kit.wall(0,-.5,0,12,1,12)
    kit.wall(0,1.66,0,3,1.2,2)
    kit.finish()
    const friend=new Character(0,kit,new Intent(),new T.Vector3(0,MOVE.half+.02,0))
    const tick=run([friend])
    friend.input.crouch=true
    tick(30)
    expect(friend.crouching).toBe(true)
    friend.input.crouch=false
    tick(30)
    expect(friend.crouching).toBe(true)
    expect(friend.p.y).toBeLessThan(MOVE.half+.05)
    friend.input.z=1
    tick(150)
    expect(friend.p.z).toBeGreaterThan(1.6)
    expect(friend.crouching).toBe(false)
  })

  it('tilts a crumble so positive pitch raises its +z end',()=>{
    kit.crumble(0,0,0,1,.1,4,{pitch:.3})
    kit.finish()
    const high=kit.physics.ray(new T.Vector3(0,3,1.5),down,5,Group.world)!.timeOfImpact
    const low=kit.physics.ray(new T.Vector3(0,3,-1.5),down,5,Group.world)!.timeOfImpact
    expect(high).toBeLessThan(low-.8)
  })

  it('throws a friend standing on a floor vent upward without a flop on the way down',()=>{
    kit.wall(0,-.5,0,12,1,12,false)
    kit.vent('v',0,0,{y:0,period:6,blast:1,warn:.5,phase:5.9})
    const crate=kit.prop('crate',.3,.3,1.4)
    kit.finish()
    const friend=new Character(0,kit,new Intent(),new T.Vector3(0,.24+MOVE.half+.02,0))
    const tick=run([friend])
    tick(5)
    expect(friend.p.y).toBeLessThan(1.2)
    tick(20)
    expect(friend.v.y).toBeGreaterThan(5)
    expect(friend.immunity).toBeGreaterThan(1)
    expect(crate.p.y).toBeGreaterThan(1.6)
    let top=0
    for(let i=0;i<150;i++) {
      tick()
      top=Math.max(top,friend.p.y)
      expect(friend.doll).toBeUndefined()
    }
    expect(top).toBeGreaterThan(4)
    expect(friend.grounded).toBe(true)
  })

  it('knocks a friend over with a side vent during its blast only',()=>{
    kit.wall(0,-.5,0,12,1,12,false)
    kit.vent('side',0,0,{y:0,dir:{x:1,z:0},period:4,blast:1,warn:.5,phase:2})
    kit.finish()
    const friend=new Character(0,kit,new Intent(),new T.Vector3(1.2,MOVE.half+.02,0))
    const tick=run([friend])
    tick(30)
    expect(friend.doll).toBeUndefined()
    tick(95)
    expect(friend.doll).toBeDefined()
    tick(20)
    expect(friend.p.x).toBeGreaterThan(2.5)
  })

  it('keeps a full headlamp steady and blinks a weak one now and then',()=>{
    for(let i=0;i<600;i++) expect(headlamp(1,i%2,i/60,2)).toBe(1)
    expect(headlamp(0,1,3,1)).toBe(0)
    let off=0
    for(let i=0;i<1200;i++) if(headlamp(.5,.4,i/60,1)===0) off++
    expect(off).toBeGreaterThan(60)
    expect(off).toBeLessThan(600)
    const friend=new Character(1,kit,new Intent(),new T.Vector3(0,1,0))
    friend.draw(1,0)
    expect(friend.rig.lamp.intensity).toBe(12)
    kit.lamps[1]=0
    friend.draw(1,0)
    expect(friend.rig.lamp.intensity).toBe(0)
  })

  it('calls the area respawn hook once the party is back at the checkpoint',async()=>{
    const friend=new Character(0,kit,new Intent(),new T.Vector3(5,-30,5))
    kit.checkpoint.set(1,2,3)
    const seen:number[]=[]
    kit.respawned=()=>{seen.push(friend.p.y)}
    const reset=vi.fn()
    const game=Object.assign(Object.create(Game.prototype),{area:kit,party:[friend],changing:false,
      tmp:new T.Vector3(),hud:{fade:async()=>{}},camera:{reset}})
    await game.respawn()
    expect(seen).toEqual([2])
    expect(reset).toHaveBeenCalledTimes(1)
  })

  it('draws drifting leaves along the path and a waterfall without new lights',()=>{
    const leaves=kit.breeze([[0,1,0],[0,1,-10]],{count:8,spread:.5})
    kit.waterfall(0,-12,4,6,0)
    kit.vent('v',3,0,{y:0})
    kit.finish()
    kit.render(1,2.5)
    const m=new T.Matrix4(),p=new T.Vector3()
    for(let i=0;i<8;i++) {
      leaves.mesh.getMatrixAt(i,m)
      p.setFromMatrixPosition(m)
      expect(Math.abs(p.x)).toBeLessThanOrEqual(.5)
      expect(p.z).toBeGreaterThan(-10.6)
      expect(p.z).toBeLessThan(.6)
    }
    leaves.visible=false
    expect(leaves.mesh.visible).toBe(false)
    let lights=0
    kit.scene.traverse(o=>{if((o as T.Light).isLight) lights++})
    expect(lights).toBe(0)
  })
})

describe('Epilogue',()=>{
  beforeAll(async()=>{await R.init()})
  let yard:Epilogue
  beforeEach(()=>{yard=new Epilogue()})
  afterEach(()=>{
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    yard.dispose()
  })

  it('walks up the porch steps from the lawn without jumping',()=>{
    const input=new Intent()
    const friend=new Character(0,yard,input,yard.spawn[0])
    for(let i=0;i<70;i++) {
      input.z=i>10 && friend.p.z<8?1:0
      friend.tick(i*STEP)
      yard.step(i*STEP,[friend])
      yard.physics.step()
    }
    expect(friend.p.z).toBeGreaterThan(7)
    expect(friend.p.y).toBeCloseTo(.45+MOVE.half,1)
  })

  it.each([0,2,8])('plays through to the end with %i album photos',async count=>{
    // Zero exercises PhotoAlbum without IndexedDB. The others are in newest-first order.
    const photos=Array.from({length:count},(_,i)=>'data:image/jpeg;base64,'+i)
    if(count) vi.spyOn(album,'photos').mockResolvedValue(photos)
    vi.stubGlobal('Image',class {
      width=1536
      height=1024
      onload!:()=>void
      set src(url:string) {this.url=url;this.onload()}
      url=''
    })
    const screen=yard.scene.getObjectByName('sheet') as T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>
    const drawImage=vi.fn()
    const ctx={canvas:{},drawImage,fillRect:vi.fn(),putImageData:vi.fn(),
      getImageData:(_x:number,_y:number,w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)})}
    screen.material.map!.image={getContext:()=>ctx}
    const wait=vi.fn(),panel=vi.fn(),gotoArea=vi.fn()
    const noop=()=>{}
    const events=new WorldEvents({lock:noop,playMusic:noop,setObjective:noop,shot:noop,walkTo:noop,
      emote:noop,sfx:noop,wait,bubble:noop,face:noop,pan:noop,panel,fade:noop,gotoArea})
    await yard.spots.find(s=>s.id==='e-projector')!.script!(events.context)
    const sources=drawImage.mock.calls.map(([image])=>image.url).filter(url=>url?.startsWith('data:'))
    expect(sources).toEqual(photos.slice(0,6))
    const extra=count>4?[500,500]:[]
    expect(wait.mock.calls.flat()).toEqual([1600,1600,1000,1000,...extra,2000,3000,1600])
    expect(drawImage.mock.lastCall?.[0].url).toMatch(/photo_town\.jpg$/)
    expect(panel.mock.calls).toEqual([['carving_four',6000],['',4200,'Some places are waiting to be discovered.'],
      ['',5200,'Others are waiting for someone to return.']])
    expect(gotoArea).toHaveBeenCalledExactlyOnceWith()
  })
})

describe('Chapter worlds',()=>{
  beforeAll(async()=>{await R.init()})

  // deactivate(id) switches off every spot, volume and deterrent with that id: a rock that shares
  // an id with a look spot or a checkpoint vanishes when the other is used.
  it('gives every spot, volume and deterrent its own id',async()=>{
    const {areas}=await import('../src/chapters')
    for(const stage of ['1a','2a','3a','4a','5a','6a','7a','8a']) {
      const area=areas[stage]()
      const ids=[...area.spots,...area.volumes,...area.deterrents].map(i=>i.id)
      const twice=ids.filter((id,i)=>ids.indexOf(id)!==i)
      expect(twice,stage).toEqual([])
      area.dispose()
    }
  },60000)
})
